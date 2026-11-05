const Caso = require('#models/caso/caso.js');
const extractor = require('./extractors/index.js');
const logger = require('#utils/logger.js');
const { normalizeAviso } = require('./extractors/normalizeAviso.js');

//Funcion que procesa los datos de un remate y obtiene la informacion necesaria
function procesarDatosRemate(caso, isDebug = false) {
    // Errores de tipeo del aviso ("dela", "deberáentregarse") se corrigen una vez para todos los extractores.
    // caso.texto queda intacto.
    let texto = normalizeAviso(caso.texto);
    if(isDebug) logger.debug(texto);
    caso.causa = extractor.causa(texto) ? extractor.causa(texto) : extractor.causaVoluntaria(texto);
    caso.juzgado = extractor.partitionJudge(texto) ? "Juez Partidor" : extractor.court(texto);
    caso.porcentaje = extractor.percent(texto);
    caso.formatoEntrega = extractor.deliveryFormat(texto);
    caso.fechaRemate = extractor.auctionDate(texto);
    const montoMoneda = extractor.minAmount(texto, isDebug);
    caso.comuna = extractor.district(texto, false,isDebug);
    caso.tipoDerecho = extractor.rightType(texto);
    caso.direccion = extractor.direction(texto);
    caso.diaEntrega = extractor.deliveryDay(texto, isDebug);
    caso.anno = extractor.year(texto, isDebug);
    caso.rolPropiedad = extractor.propertyId(texto);
    caso.partes = extractor.parties(texto);
    caso.foja = getFoja(texto);
    const numero = getNumero(texto);
    const tipoPropiedad = getTipoPropiedad(texto);

    if(montoMoneda){
        caso.montoMinimo = montoMoneda.monto;
        caso.moneda = montoMoneda.moneda;
    }

    if (numero != null) {
        caso.numero = numero[1];
    }
    if (tipoPropiedad) {
        if (tipoPropiedad === "estacionamiento") {
            caso.tipoPropiedad = "estacionamiento";
        } else {
            caso.tipoPropiedad = tipoPropiedad[0];
        }
    }
}

//FUNCIONES PARA OBTENER INFORMACION DE LOS REMATES
// Obtiene la foja del remate.
function getFoja(data) {
    const regexFoja = /(fojas|fs|fjs)(.)?\s*(N°\s+)?((\d{1,3}.)*)(\d{1,3})/ig;
    const foja = data.match(regexFoja);
    if(foja){ 
        return foja[0]
    }
    return null;
}

// Obtiene el numero del remate.
function getNumero(data) {
    const regexNumero = /fojas\s((?:\d{1,3}.)*\d{1,3}),?\s(?:N(?:°|º)|número)\s*((?:\d{1,3}.)*\d{1,3})[\sdel\saño\s\d{4}]?/i;
    const numero = data.match(regexNumero);
    return numero;
}

function getTipoPropiedad(data) {
    const regexCheckParking = /la\s*propiedad\s*que\s*corresponde\s*al\s*estacionamiento/gi;
    const parking = data.match(regexCheckParking);
    if (parking) {
        return "estacionamiento";
    }
    const regexProperty = /(?:casa|departamento|terreno|parcela|sitio|local|bodega|oficina(?!\s+judicial)|vivienda)/i;
    const propertyType = data.match(regexProperty);
    return propertyType;
}

function emptyCaseEconomico() {
    const caso = new Caso("", "", "", 0);
    return [caso];
}

function normalizeDescription(description) {
    if(!description){
        return null;
    }
    description = description
        .replace(/[\r\n\v\f\u0085\u2028\u2029]/g, ' ')
        .replace(/\s+/g,' ')
        .trim();
    return description
}

module.exports = {
    procesarDatosRemate,
    getFoja,
    getNumero,
    getTipoPropiedad,
    emptyCaseEconomico,
    normalizeDescription
};