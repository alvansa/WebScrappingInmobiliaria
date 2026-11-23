const path = require('path');
const os = require('os');
const fs = require('fs');

jest.mock('dotenv', () => ({ config: jest.fn() }));
jest.mock('#utils/logger.js', () => ({
    info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn(),
}));
jest.mock('#utils/EnvLoader.js', () => ({ load: jest.fn(), get: jest.fn() }));
jest.mock('googleapis', () => ({
    google: { auth: { OAuth2: jest.fn() }, sheets: jest.fn() },
}));
jest.mock('@google-cloud/local-auth', () => ({ authenticate: jest.fn() }));
jest.mock('fs', () => ({
    ...jest.requireActual('fs'),
    promises: { readFile: jest.fn(), writeFile: jest.fn() },
    readFileSync: jest.fn(),
    existsSync: jest.fn(),
    mkdir: jest.fn(),
}));

jest.mock('#enrichers/spreadSheet/spreadSheetHelper.js', () => ({
    ...jest.requireActual('#enrichers/spreadSheet/spreadSheetHelper.js'),
    // readClientKeys: jest.fn(),
    // readSavedToken: jest.fn(),
    saveToken: jest.fn(),
    persistRefreshedTokens: jest.fn(),
    // deleteSavedToken: jest.fn(),
}));

const { obtainToken, saveToken} = require('#enrichers/spreadSheet/spreadSheetHelper.js');
const logger = require('#utils/logger.js');
const EnvLoader = require('#utils/EnvLoader.js');
const { google } = require('googleapis');
const { authenticate } = require('@google-cloud/local-auth');
const SpreadSheetManager = require('#enrichers/spreadSheet/SpreadSheetManager.js');

const { readFile, writeFile } = fs.promises;

const SPREADSHEET_ID = 'sheet-id-123';
const CREDENTIALS_PATH = '/fake/credentials.json';
const TOKEN_PATH = '/fake/Documents/infoRemates/token.json';
const ROWS = [['causa', 'juzgado'], ['C-1-2024', '1 Juzgado']];

const CLIENT_KEYS = {
    installed: {
        client_id: 'cid',
        client_secret: 'csecret',
        redirect_uris: ['http://localhost'],
    },
};

const HOUR = 60 * 60 * 1000;
const validToken = (extra = {}) => ({
    access_token: 'at', refresh_token: 'rt', expiry_date: Date.now() + HOUR, ...extra,
});
const expiredToken = (extra = {}) => ({
    access_token: 'at-old', refresh_token: 'rt', expiry_date: Date.now() - HOUR, ...extra,
});

let getMock;

// Simula el disco: ruta -> contenido. Si la ruta no está, lanza ENOENT.
function mockFiles(files) {
    readFile.mockImplementation(async (filePath) => {
        const content = files[filePath];
        if (content === undefined) {
            const error = new Error(`ENOENT: no such file ${filePath}`);
            error.code = 'ENOENT';
            throw error;
        }
        return typeof content === 'string' ? content : JSON.stringify(content);
    });
}

const newLogin = () => ({ credentials: { access_token: 'login-at', refresh_token: 'login-rt' } });

beforeEach(() => {
    jest.clearAllMocks();

    EnvLoader.get.mockImplementation((key) => (key === 'SPREADSHEET_ID' ? SPREADSHEET_ID : ''));

    google.auth.OAuth2.mockImplementation(function (id, secret, redirect) {
        this.args = [id, secret, redirect];
        this.setCredentials = jest.fn();
        this.on = jest.fn();
    });
    getMock = jest.fn().mockResolvedValue({ data: { values: ROWS } });
    google.sheets.mockReturnValue({ spreadsheets: { values: { get: getMock } } });

    authenticate.mockResolvedValue(newLogin());
    writeFile.mockResolvedValue();

    jest.spyOn(SpreadSheetManager, 'getCredentialsPath').mockReturnValue(CREDENTIALS_PATH);
    jest.spyOn(os, 'homedir').mockReturnValue('/fake');
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe('obtainOnlineData', () => {

    describe('configuración', () => {
        test('sin SPREADSHEET_ID lanza error y no toca credenciales ni red', async () => {
            EnvLoader.get.mockReturnValue('');

            await expect(SpreadSheetManager.obtainOnlineData()).rejects.toThrow('SPREADSHEET_ID');

            expect(readFile).not.toHaveBeenCalled();
            expect(google.sheets).not.toHaveBeenCalled();
            expect(jest.spyOn(SpreadSheetManager, 'getAuthorizedClient')).not.toHaveBeenCalled();
        });

        test('carga las variables de entorno antes de leer SPREADSHEET_ID', async () => {
            mockFiles({ [CREDENTIALS_PATH]: CLIENT_KEYS, [TOKEN_PATH]: validToken() });

            await SpreadSheetManager.obtainOnlineData();

            expect(EnvLoader.load).toHaveBeenCalledTimes(1);
            expect(EnvLoader.load.mock.invocationCallOrder[0])
                .toBeLessThan(EnvLoader.get.mock.invocationCallOrder[0]);
        });

        test('si no puede leer credentials.json rechaza sin pedir login', async () => {
            mockFiles({ [TOKEN_PATH]: validToken() });

            await expect(SpreadSheetManager.obtainOnlineData()).rejects.toThrow('ENOENT');

            expect(authenticate).not.toHaveBeenCalled();
        });

        test('credentials.json sin "installed" ni "web" rechaza', async () => {
            mockFiles({ [CREDENTIALS_PATH]: { otra_cosa: {} }, [TOKEN_PATH]: validToken() });

            await expect(SpreadSheetManager.obtainOnlineData()).rejects.toThrow();
        });

        test.each(['installed', 'web'])(
            'construye el cliente OAuth2 con las claves de "%s"',
            async (kind) => {
                mockFiles({
                    [CREDENTIALS_PATH]: { [kind]: CLIENT_KEYS.installed },
                    [TOKEN_PATH]: validToken(),
                });

                await SpreadSheetManager.obtainOnlineData();

                const [client] = google.auth.OAuth2.mock.instances;
                expect(client.args).toEqual(['cid', 'csecret', 'http://localhost']);
            },
        );
    });

    describe('con token guardado vigente', () => {
        test('usa el token guardado y no abre login', async () => {
            const token = validToken();
            mockFiles({ [CREDENTIALS_PATH]: CLIENT_KEYS, [TOKEN_PATH]: token });

            await SpreadSheetManager.obtainOnlineData();

            const [client] = google.auth.OAuth2.mock.instances;
            expect(client.setCredentials).toHaveBeenCalledWith(token);
            expect(authenticate).not.toHaveBeenCalled();
            expect(writeFile).not.toHaveBeenCalled();
        });

        test('un token sin expiry_date se considera vigente', async () => {
            mockFiles({
                [CREDENTIALS_PATH]: CLIENT_KEYS,
                [TOKEN_PATH]: { access_token: 'at', refresh_token: 'rt' },
            });

            await SpreadSheetManager.obtainOnlineData();

            expect(authenticate).not.toHaveBeenCalled();
        });

        test('consulta la hoja "search!A1:AZ" con el cliente OAuth del token', async () => {
            mockFiles({ [CREDENTIALS_PATH]: CLIENT_KEYS, [TOKEN_PATH]: validToken() });

            await SpreadSheetManager.obtainOnlineData();

            const [client] = google.auth.OAuth2.mock.instances;
            expect(google.sheets).toHaveBeenCalledWith({ version: 'v4', auth: client });
            expect(getMock).toHaveBeenCalledWith({
                spreadsheetId: SPREADSHEET_ID,
                range: 'search!A1:AZ',
            });
        });

        test('devuelve las filas de la hoja', async () => {
            mockFiles({ [CREDENTIALS_PATH]: CLIENT_KEYS, [TOKEN_PATH]: validToken() });

            await expect(SpreadSheetManager.obtainOnlineData()).resolves.toEqual(ROWS);
        });

        test.each([
            ['sin "values"', { data: {} }],
            ['con values null', { data: { values: null } }],
        ])('devuelve [] si la hoja viene %s', async (_label, response) => {
            mockFiles({ [CREDENTIALS_PATH]: CLIENT_KEYS, [TOKEN_PATH]: validToken() });
            getMock.mockResolvedValue(response);

            await expect(SpreadSheetManager.obtainOnlineData()).resolves.toEqual([]);
        });
    });

    describe('sin token utilizable', () => {
        test('si no existe token.json pide login, lo guarda y consulta con ese cliente', async () => {
            mockFiles({ [CREDENTIALS_PATH]: CLIENT_KEYS });
            const login = newLogin();
            authenticate.mockResolvedValue(login);
            saveToken.mockResolvedValue();

            const rows = await SpreadSheetManager.obtainOnlineData();

            expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('No se pudo leer el token'));
            expect(authenticate).toHaveBeenCalledWith({
                keyfilePath: CREDENTIALS_PATH,
                scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
            });
            expect(saveToken).toHaveBeenCalledWith(login.credentials);
            expect(google.sheets).toHaveBeenCalledWith({ version: 'v4', auth: login });
            expect(rows).toEqual(ROWS);
        });

        test('si token.json está corrupto lo trata como inexistente y pide login', async () => {
            mockFiles({ [CREDENTIALS_PATH]: CLIENT_KEYS, [TOKEN_PATH]: '{no es json' });

            await SpreadSheetManager.obtainOnlineData();

            expect(authenticate).toHaveBeenCalledTimes(1);
            expect(saveToken).toHaveBeenCalledTimes(1);
        });

        test('si el login falla (usuario cancela) propaga el error y no guarda nada', async () => {
            mockFiles({ [CREDENTIALS_PATH]: CLIENT_KEYS });
            authenticate.mockRejectedValue(new Error('access_denied'));

            await expect(SpreadSheetManager.obtainOnlineData()).rejects.toThrow('access_denied');

            expect(writeFile).not.toHaveBeenCalled();
            expect(getMock).not.toHaveBeenCalled();
        });
    });

    describe('errores de la API', () => {
        test('si Sheets falla propaga el error sin reintentar ni reautenticar', async () => {
            mockFiles({ [CREDENTIALS_PATH]: CLIENT_KEYS, [TOKEN_PATH]: validToken() });
            getMock.mockRejectedValue(new Error('The caller does not have permission'));

            await expect(SpreadSheetManager.obtainOnlineData()).rejects.toThrow('does not have permission');

            expect(getMock).toHaveBeenCalledTimes(1);
            expect(authenticate).not.toHaveBeenCalled();
        });
    });

    // ---- Comportamiento DESEADO --------------------------------------------
    // test.failing pasa mientras el código NO cumpla lo esperado. Cuando lo
    // arregles, estos tests pasarán a "failed": quita el .failing y quedan verdes.
    describe('[DESEADO] pendientes de implementar', () => {
        test('reutiliza el refresh_token: access_token vencido no abre login', async () => {
            mockFiles({ [CREDENTIALS_PATH]: CLIENT_KEYS, [TOKEN_PATH]: expiredToken() });

            await SpreadSheetManager.obtainOnlineData();

            expect(authenticate).not.toHaveBeenCalled();
        });

        test.failing('si Sheets responde 401/invalid_grant, reautentica una vez y reintenta', async () => {
            mockFiles({ [CREDENTIALS_PATH]: CLIENT_KEYS, [TOKEN_PATH]: validToken() });
            const authError = Object.assign(new Error('invalid_grant'), { response: { status: 401 } });
            getMock.mockRejectedValueOnce(authError).mockResolvedValueOnce({ data: { values: ROWS } });

            await expect(SpreadSheetManager.obtainOnlineData()).resolves.toEqual(ROWS);
            expect(authenticate).toHaveBeenCalledTimes(1);
        });

        test('dos llamadas simultáneas sin token abren un solo login', async () => {
            mockFiles({ [CREDENTIALS_PATH]: CLIENT_KEYS });

            await Promise.all([
                SpreadSheetManager.obtainOnlineData(),
                SpreadSheetManager.obtainOnlineData(),
            ]);

            expect(authenticate).toHaveBeenCalledTimes(1);
        });

        test.failing('guarda token.json con permisos 0o600', async () => {
            mockFiles({ [CREDENTIALS_PATH]: CLIENT_KEYS });

            await SpreadSheetManager.obtainOnlineData();

            expect(writeFile).toHaveBeenCalledWith(
                TOKEN_PATH,
                expect.any(String),
                expect.objectContaining({ mode: 0o600 }),
            );
        });
    });
});

describe('processData', () => {
    test('modo online: devuelve { result: true, data } con lo que entregó obtainOnlineData', async () => {
        jest.spyOn(SpreadSheetManager, 'obtainOnlineData').mockResolvedValue(ROWS);

        await expect(SpreadSheetManager.processData()).resolves.toEqual({ result: true, data: ROWS });
        expect(SpreadSheetManager.obtainOnlineData).toHaveBeenCalledTimes(1);
    });

    test('modo online: si obtainOnlineData falla devuelve { result: false, data: mensaje } y lo loguea', async () => {
        jest.spyOn(SpreadSheetManager, 'obtainOnlineData').mockRejectedValue(new Error('sin red'));

        await expect(SpreadSheetManager.processData()).resolves.toEqual({ result: false, data: 'sin red' });
        expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('sin red'));
    });

    describe('modo desarrollo (data.json local)', () => {
        test('lee data.json del directorio del módulo y no llama a Google', async () => {
            const onlineSpy = jest.spyOn(SpreadSheetManager, 'obtainOnlineData');
            fs.existsSync.mockReturnValue(true);
            fs.readFileSync.mockReturnValue(JSON.stringify(ROWS));

            const result = await SpreadSheetManager.processData(true);

            expect(result).toEqual({ result: true, data: ROWS });
            expect(onlineSpy).not.toHaveBeenCalled();
            const [readPath, encoding] = fs.readFileSync.mock.calls[0];
            expect(path.basename(readPath)).toBe('data.json');
            expect(path.basename(path.dirname(readPath))).toBe('spreadSheet');
            expect(encoding).toBe('utf8');
        });

        test('si data.json no existe loguea el error y devuelve result false', async () => {
            fs.existsSync.mockReturnValue(false);
            fs.readFileSync.mockImplementation(() => {
                throw new Error('ENOENT: data.json');
            });

            const result = await SpreadSheetManager.processData(true);

            expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('data.json no encontrado'));
            expect(result.result).toBe(false);
        });

        test('si data.json no es JSON válido devuelve result false', async () => {
            fs.existsSync.mockReturnValue(true);
            fs.readFileSync.mockReturnValue('{roto');

            const result = await SpreadSheetManager.processData(true);

            expect(result.result).toBe(false);
        });
    });
});

describe('obtainToken', () => {
    test('apunta a ~/Documents/infoRemates/token.json', () => {
        expect(obtainToken()).toBe(TOKEN_PATH);
    });

    test('sigue el directorio home del usuario', () => {
        os.homedir.mockReturnValue('/otro/usuario');


        expect(obtainToken()).toBe(TOKEN_PATH.replace('/fake', '/otro/usuario'));
    });
});

describe('getCredentialsPath', () => {
    const originals = {
        platform: Object.getOwnPropertyDescriptor(process, 'platform'),
        defaultApp: process.defaultApp,
        resourcesPath: process.resourcesPath,
    };

    beforeEach(() => {
        SpreadSheetManager.getCredentialsPath.mockRestore();
    });

    afterEach(() => {
        Object.defineProperty(process, 'platform', originals.platform);
        process.defaultApp = originals.defaultApp;
        if (originals.resourcesPath === undefined) delete process.resourcesPath;
        else process.resourcesPath = originals.resourcesPath;
    });

    test('en desarrollo (process.defaultApp) apunta al credentials.json del repo', () => {
        process.defaultApp = true;

        expect(SpreadSheetManager.getCredentialsPath()).toBe(
            path.join(process.cwd(), 'src', 'core', 'enrichers', 'spreadSheet', 'credentials.json'),
        );
    });

    test.each(['darwin', 'win32', 'linux'])(
        'empaquetado en %s usa resourcesPath/credentials.json',
        (platform) => {
            process.defaultApp = false;
            process.resourcesPath = '/app/resources';
            Object.defineProperty(process, 'platform', { value: platform });

            expect(SpreadSheetManager.getCredentialsPath())
                .toBe(path.join('/app/resources', 'credentials.json'));
        },
    );
});

