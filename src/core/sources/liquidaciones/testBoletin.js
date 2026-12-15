const {getDatosBoletin} = require('./getBoletinConcursal');
const {getPdfData} = require('./procesarBoletin');

const {logger} = require('#utils/logger.js')

async function main(){
    const args = process.argv.slice(2);
    logger.debug(args);
    if(args.length === 0){
        logger.info("No se ingresaron argumentos");
        return;
    }
    if(args[0] === "-d"){
        await obtenerDatos();
    }else if(args[0] === "-p"){
        await testDatosProcesados();
    }else{
        use();
    }
}

async function obtenerDatos(){
    try{
        logger.debug("----------------------------------------------");
        const startDate = new Date('2024/11/19'); // Fecha de inicio
        const endDate = new Date('2024/11/21'); 
        const tiempoInicio = new Date();
        await getDatosBoletin(startDate,endDate);
        const tiempoFin = new Date();
        logger.debug("Tiempo de ejecución para ", (tiempoFin-tiempoInicio)/1000, "segundos");
    }catch (error) {
        logger.error('Error al obtener resultados en el index.js:', error);
    }
}

function use(){
    logger.info("Uso: node testBoletin.js -d para probar la descarga de datos o node testEconomico.js -p para probar el procesamiento de los datos");
}


async function testDatosProcesados(){
    let casos = [];
    // const startDate = formatoFechaBoletin(fechaInicioStr);
    // const endDate = formatoFechaBoletin(fechaFinStr);
    const startDate = new Date('2025/01/17'); // Fecha de inicio
    const endDate = new Date('2025/01/24'); 
    const fechaHoy = new Date();

    try{
        casos = await getPdfData(startDate,endDate,fechaHoy) || [];
    }catch(error){
        logger.error('Error al obtener resultados en el boletin:', error);
    }
    const casosObj = casos.map(caso => caso.toObject());
    logger.debug("Casos: ",casosObj);
}

main()