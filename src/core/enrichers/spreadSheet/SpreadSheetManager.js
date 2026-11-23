const path = require('path');
const process = require('process');
const { authenticate } = require('@google-cloud/local-auth');
const { google } = require('googleapis');
const fs = require('fs');
const { readFileSync } = require('fs');


const logger = require('#utils/logger.js');
require('dotenv').config();

const EnvLoader = require('#utils/EnvLoader.js');

const {readClientKeys, readSavedToken, saveToken, persistRefreshedTokens, deleteSavedToken} = require('./spreadSheetHelper.js');

// The scope for reading spreadsheets.
const SCOPES = ['https://www.googleapis.com/auth/spreadsheets.readonly'];

class SpreadSheetManager {

    static async processData(isDev=false) {
        try {
            if(!isDev){
                const data = await this.obtainOnlineData();
                return {
                    result: true,
                    data: data
                }
            }else{
                const {result: result, data: data} = await this.localData();
                return {
                    result: result,
                    data: data
                }
            }
        } catch (error) {
            logger.error(`Error en spreedSheetManager processData:  ${error.message}`);
            return {result : false, data: error.message};
        }
    }

    static obtainOnlineData() {
        // Si ya hay una descarga en curso, todos esperan la misma promesa
        this._inFlight ??= this._obtain().finally(() => { this._inFlight = null; });
        return this._inFlight;
    }

    static async _obtain() {
        EnvLoader.load();
        const spreadsheetId = EnvLoader.get('SPREADSHEET_ID');
        if (!spreadsheetId) {
            throw new Error("❌ SPREADSHEET_ID no está definido en las variables de entorno.");
        }

        const auth = await this.getAuthorizedClient();
        try {
            return await this.fetchRows(auth, spreadsheetId);
        } catch (error) {
            if (!this.isAuthError(error)) throw error;
            await deleteSavedToken();                         // refresh token muerto
            return this.fetchRows(await this.interactiveLogin(), spreadsheetId);
        }
    }

    static isAuthError(error) {
        const status = error.response?.status ?? error.code;
        const reason = error.response?.data?.error ?? error.message ?? '';
        return status === 401 || /invalid_grant/.test(reason);
    }

    static async getAuthorizedClient() {
        const credentialsPath = this.getCredentialsPath();
        const keys = await readClientKeys(credentialsPath);
        const saved = await readSavedToken();

        if (!saved?.refresh_token) {
            return this.interactiveLogin();                  // primer uso o token inservible
        }

        const { client_id, client_secret, redirect_uris } = keys;
        const client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);

        client.setCredentials(saved);
        persistRefreshedTokens(client, saved);          // el listener de arriba
        return client;                                       // la librería refresca sola al consultar
    }

    static async fetchRows(auth, spreadsheetId) {
        const sheets = google.sheets({ version: 'v4', auth });

        const result = await sheets.spreadsheets.values.get({
            spreadsheetId,
            range: 'search!A1:AZ',
        });

        logger.debug(`Descargadas ${result.data.values?.length || 0} filas`);
        return result.data.values || [];
    }

    static getCredentialsPath() {
    // Determina si estamos en desarrollo o producción
    const isDev = process.defaultApp || /[\\/]electron[\\/]/.test(process.execPath);
    
    if (isDev) {
      // Modo desarrollo
      return path.join(process.cwd(),'src','core','enrichers','spreadSheet','credentials.json');
    //   return path.join(process.cwd(), 'componentes', 'spreadSheet', 'credentials.json');
    } else {
      
      if (process.platform === 'darwin') {
        // macOS: dentro del .app bundle
        logger.debug(`Buscando en: ${path.join(process.resourcesPath, 'credentials.json')}`)
        return path.join(process.resourcesPath, 'credentials.json');
      } else if (process.platform === 'win32') {
        // Windows: en el directorio resources
        return path.join(process.resourcesPath, 'credentials.json');
      } else {
        // Linux
        return path.join(process.resourcesPath, 'credentials.json');
      }
    }
  }

    static async localData() {
        let data;
        const filePath = path.join(__dirname, 'data.json');

        if (!fs.existsSync(filePath)) {
            logger.error(`❌ Archivo data.json no encontrado en: ${filePath}`);
        } else {
            logger.debug("El archivo si existe");
        }
        data = readFileSync(filePath, 'utf8');
        data = JSON.parse(data);
        return {
            result: true,
            data: data
        };

    }

    static async interactiveLogin() {
        const client = await authenticate({
            keyfilePath: this.getCredentialsPath(),
            scopes: SCOPES
        });
        await saveToken(client.credentials);
        persistRefreshedTokens(client, client.credentials);
        return client;
    }


}


module.exports = SpreadSheetManager;