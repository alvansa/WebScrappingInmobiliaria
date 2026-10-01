const { comunas} = require('#models/caso/datosLocales.js');
const { normalizeText } = require('#utils/textNormalizers.js');

const listaPreFrases = [
    "comuna de ",
    "comuna ",
    "comuna y provincia de ",
    "comuna\\s*:\\s*",
    // 'en '
];
// Obtiene la comuna del remate a base de una lista de comunas.
function extractDistrict(data, isPjud = false, isDebug = false) {
    // console.log("Data en getComuna:  :)", data);
    const dataNormalizada = data.toLowerCase();
        
    if(isDebug){
        console.log("Data normalizada en el extract district", dataNormalizada)
        console.log("Esta activo el debug ", isDebug)
        console.log(`Esta activado el modo pjud = ${isPjud}`);
    }
    // if(isDebug) console.log("Data normalizada en getComuna: ",dataNormalizada);
    // if (!isPjud) {
        const listaExtra = [
            "conservador de bienes raíces de ",
            'conservador de bienes raices de ',
            "conservador bienes raíces ",
            "registro de propiedad de ",
            "registro propiedad ",
            "registro propiedad cbr ",
            "Registro de Propiedad del CBR de ",
        ]
        listaPreFrases.push(...listaExtra);
    // }

    for (let preFrase of listaPreFrases) {

        for (let comuna of comunas) {
            comuna = comuna.toLowerCase()

            const fraseNoValida = new RegExp(`domiciliad[oa]\\s*en\\s*la\\s*comuna\\s*de\\s*${comuna}`, 'i');
            if(checkComunaInData(dataNormalizada, comuna, preFrase) && !fraseNoValida.test(dataNormalizada)) {
                return comuna;
            }
        }
    }

    for (let comuna of comunas) {
        const regexEntreComas = new RegExp(`,\\s*${comuna}\\s*,`, "i");
        if (regexEntreComas.test(dataNormalizada)) {
            return comuna;
        }
    }
    return null;
}

function checkComunaInData(data, comuna, preFrase) {
    const regexComuna = new RegExp(`${preFrase}${comuna}(\\b|,|\\s)`, 'i');
    if(comuna == 'san fernando'){
        console.log("Comuna encontrada: ",regexComuna, regexComuna.test(data));
    }
    if(regexComuna.test(data)) {
        return true;
    }

    const comunaPreFrase = preFrase + comuna;
    const comunaSinEspacio = comunaPreFrase.replace(/\s*/g, '');
    if(data.includes(comunaSinEspacio)){
        return true;
    }

    const comunaNormalizada = normalizeText(comuna);
    const comunaNormalizadaPreFrase = preFrase + comunaNormalizada;
    if(data.includes(comunaNormalizadaPreFrase)){
        return true;
    }

    return false;
}

module.exports = {extractDistrict}