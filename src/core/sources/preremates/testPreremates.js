const {logger} = require('#utils/logger.js')
const {PreRemates} = require('./obtenerPublicaciones');
const config  =  require("#config");

async function main(){
    const EMAIL = config.EMAIL;
    const PASSWORD = config.PASSWORD;
    try{
        const preRemates = new PreRemates(EMAIL,PASSWORD);
       const casos = await preRemates.getRemates();
        const casosObj = casos.map((caso) => caso.toObject());
        logger.info(`Casos: ${casosObj}`);
    }catch(error){
        logger.error(`Error al obtener resultados: ${error}`);
    }
}

main();