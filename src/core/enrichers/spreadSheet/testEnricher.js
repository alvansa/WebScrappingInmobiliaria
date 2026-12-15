const SpreadSheetManager = require('./SpreadSheetManager');
const DataEnricher = require('./DataEnricher');
const CasoBuilder = require('#models/caso/casoBuilder.js');
const config = require('#config');

const {logger} = require('#utils/logger.js')


async function main(){
    const caso1 = new CasoBuilder(new Date(), 'PJUD', config.PJUD)
        .conCausa('C-4835-2024')
        .conJuzgado('2° JUZGADO DE LETRAS DE LOS ANGELES')
        .construir();

    const casoRol2 = new CasoBuilder(new Date(), "PJUD", config.PJUD)
        .conComuna('Santiago')
        .conRol('324-415')
        .construir();

    const casos = [caso1, casoRol2];
    const data = await SpreadSheetManager.processData(false);
    const enricher = new DataEnricher();
    enricher.enrichWithSpreadsheetData(casos, data);

    for(let caso of casos){
        logger.info(caso.toObject());
    }

}
main();