const XLSX = require('xlsx');
const { app, BrowserWindow} = require('electron');
const pie = require('puppeteer-in-electron');
const puppeteer = require('puppeteer-core');

const config = require('#config');
const { fakeDelay} = require('#utils/delay.js');
const logger = require('#utils/logger.js');
const MapasSII = require('#enrichers/mapasSII/MapasSII.js');

const CasoBuilder = require('#models/caso/casoBuilder.js');

const RANGO_EXCEL = `${config.INICIO}5:${config.COMENTARIOS3}`;

class obtainLinkMapa {
    constructor(event, mainWindow, filePath) {
        this.event = event;
        this.browser = null;
        this.link = 'https://oficinajudicialvirtual.pjud.cl/includes/sesion-consultaunificada.php';
        this.page = null;
        this.window = null;
        this.mainWindow = mainWindow;
        this.filePath = filePath;
        this.wb = null;
        this.ws = null;
        this.casos = []
    }
    async process() {
        this.obtainListOfCauses();
        logger.debug(`Cantidad de causas obtenidas desde Excel: ${this.casos.length}`);
        this.browser = await pie.connect(app, puppeteer);
        await this.connectToMapas();
        this.writeChanges();
    }

    obtainListOfCauses() {
        this.wb = XLSX.readFile(this.filePath, { cellDates: true });
        this.ws = this.wb.Sheets[this.wb.SheetNames[0]];
        const lastWrittenRow = XLSX.utils.decode_range(this.ws['!ref']).e.r + 1;
        let lastRow = 1;

        while (lastRow <= lastWrittenRow) {
            let fechaDesc = null;
            let [causa, comuna, rol, avaluo, mapa, skipRowOutside] = this.obtainDataFromRow(lastRow);

            if (skipRowOutside) {
                lastRow++;
                continue;
            }

            const casoExcel = new CasoBuilder(new Date(fechaDesc), "PJUD", config.PJUD)
                .conCausa(causa)
                .conComuna(comuna)
                .conRol(rol)
                .conAvaluoFiscal(avaluo)
                .conMapaSII(mapa)
                .construir();

            this.casos.push(casoExcel)
            lastRow++;
        }
    }


    obtainDataFromRow(lastRow) {
        let skipRow = false;

        const [causa, skip1] = this.obtainCellAndState(config.CAUSA, lastRow, skipRow);
        const [comuna, skip2] = this.obtainCellAndState(config.COMUNA, lastRow, skipRow);
        const [rol, skip3] = this.obtainCellAndState(config.ROL, lastRow, skipRow)
        const [avaluo, skip4] = this.obtainCellAndState(config.AVALUO_FISCAL, lastRow, skipRow)
        const [mapa, skip5] = this.obtainCellAndState(config.OTRA_DEUDA, lastRow, skipRow)
        skipRow = skipRow || skip1 || skip2 || skip3 || skip4 || skip5;

        //Normalizar el texto de la causa que puede venir modificado por alguien del excel.
        if (causa && comuna && rol) {
            return [causa, comuna, rol, avaluo, mapa, skipRow];
        } else {
            return [causa, comuna, rol, avaluo, mapa, skipRow];
        }
    }

    obtainCellAndState(cell, lastRow, skipRow) {
        let skip = false;
        let cellValue = this.ws[`${cell}${lastRow}`];
        if (cellValue) {
            cellValue = cellValue.v.toString();
        } else {
            skip = true;
            cellValue = "";
        }
        skip = skip || skipRow;

        return [cellValue, skip];
    }
    async connectToMapas() {
        let mapasSII = null;
        try {
            logger.info("Obteniendo datos de Mapas SII");
            mapasSII = new MapasSII(null, this.browser);
            await mapasSII.init();
            for (let caso of this.casos) {
                if (caso.rolPropiedad !== null && caso.comuna !== null) {
                    try {
                        logger.debug(`Procesando caso con rol: ${caso.rolPropiedad} en comuna: ${caso.comuna}`);
                        await mapasSII.obtainDataOfCause(caso);
                        await fakeDelay(2, 5);
                    }catch (error) {
                        logger.error(`Error procesando caso ${caso.rolPropiedad}: ${error.message}`);
                        continue;
                    }
                }
            }
        } catch (error) {
            logger.warn('Error al obtener resultados en Mapas:', error);
        } finally {
            if (mapasSII) {
                logger.debug("Finalizando proceso de Mapas SII");
                mapasSII.finishPage()
            }
        }
        return;
    }
    writeChanges() {
        let lastRow = 5;
        while (this.ws[`${config.CAUSA}${lastRow}`]) {
            let causa = this.ws[`${config.CAUSA}${lastRow}`].v;
            let isLinkMapEmpty = this.ws[`${config.OTRA_DEUDA}${lastRow}`]? false : true;
            let isAvaluoEmpty = !this.ws[`${config.AVALUO_FISCAL}${lastRow}`];

            for (let caso of this.casos) {
                if (caso.causa == causa) {
                    logger.debug(`Procesando fila ${lastRow} con causa ${causa}`);
                    if (caso.linkMap && isLinkMapEmpty) {
                        logger.debug(`Fila ${lastRow}: no tiene mapa y el nuevo es ${caso.linkMap}`);
                        this.ws[`${config.OTRA_DEUDA}${lastRow}`] = { v: caso.linkMap, t: 's' };
                    }else{
                        logger.debug(`Fila ${lastRow}: ya tiene mapa y es ${this.ws[`${config.OTRA_DEUDA}${lastRow}`]}`);
                    }
                    if (caso.AVALUO_FISCAL && !isAvaluoEmpty) {
                        this.ws[`${config.AVALUO_FISCAL}${lastRow}`] = { v: caso.avaluoPropiedad, t: 's' };
                    }
                }
            }
            lastRow++;
        }
        this.ws[`!ref`] = RANGO_EXCEL + lastRow;
        const fileName = this.filePath.split('.')[0];
        const newFilePath = fileName + 'CambioMapa' + '.xlsx';
        XLSX.writeFile(this.wb, newFilePath, { cellDates: true });
        logger.info(`Cambios escritos en el archivo: ${newFilePath} con ultima fila ${lastRow}`);
    }
    openWindow(window) {
        const isVisible = true;
        window = new BrowserWindow({
            show: isVisible,// Ocultar ventana para procesos en background
        });
        return window;
    }
}

module.exports = obtainLinkMapa;