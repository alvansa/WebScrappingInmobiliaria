const convertWordToNumbers = require('#utils/convertWordToNumbers.js');
const logger = require('#utils/logger.js');
const { comunas } = require('#models/caso/datosLocales.js');
const { cleanDirection, separarCalle, REGEX_CALLE } = require('./directionClean.js');
const { isNumber } = require('puppeteer-core');

let isDev = false;

// "comuna de <nombre>" tomando el nombre completo de la comuna (San Pedro de la Paz, Las Condes...)
// y no solo la primera palabra. Las comunas más largas se prueban primero.
const COMUNAS_ALTERNATIVAS = [...new Set(comunas.map(c => c.toLowerCase()))]
    .sort((a, b) => b.length - a.length)
    .map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'))
    .join('|');
const REGEX_COMUNA = new RegExp(`comuna(?:\\s*de)?\\s*(?:${COMUNAS_ALTERNATIVAS}|\\w{1,})`, 'i');

const REGEX_VEHICULO = /\b(?:station\s+wagon|veh[ií]culos?|camioneta|motocicleta|placa\s+[a-z]{2,4}\.?\d{2,4}|marca\s+\S+\s+modelo)\b/i;

const NUMBER_CONFIG = {
    keywords: new Set(['numero', 'número', 'num', 'nro','n°', 'dp', 'bod', 'est']),
    specialWords: new Set(['y','-']),
    patterns: new Set([
        'cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve',
        'diez','once','doce','trece','catorce','quince','veinte','veinti',
        'treinta','cuarenta','cincuenta','sesenta','setenta','ochenta',
        'noventa','cien','cientos','quinientos','mil','miles'
    ])
};

function extractDirection(data) {
    // Remates de vehículos u otros bienes muebles: no tienen dirección de inmueble
    if (REGEX_VEHICULO.test(data)) {
        return null;
    }
    const dataNormalizada = data
        .replace(/(\d+)\.(\d+)/g, '$1$2') // Elimina puntos en números (ej. 1.000 -> 1000)
        // .replace(/registro\s*(?:de\s*)?propiedad\s*/i," ")    
        .toLowerCase();

    // Los anclas nuevos van al final para no alterar los avisos que ya se resolvían con los anteriores.
    const palabrasClave = ['propiedad', 'inmueble', 'departamento', 'casa', 'parcela',
        'oficinas?(?!\\s+judicial)', 'local', 'sitio', 'bodega', 'lote', 'estacionamiento'];
    const regexComuna = REGEX_COMUNA;
    const regexEndByRegion = /regi[oó]n\s*de\s*[\wáéíóúñü]{1,}/i;
    const regexConservador = /del\s*conservador\s*de\s*bienes\s*ra[ií]ces/i
    const regexPunto = /\./i;
    const direcciones = [];
    let direccionFinal;

    const regexFinales = [
        regexEndByRegion,
        regexComuna,
        regexConservador,
        regexPunto
    ]

    // Se junta el candidato de cada ancla y se prefiere el que contenga una calle con número;
    // si ninguno la tiene, el primero (comportamiento anterior).
    const candidatos = [];
    for (let palabra of palabrasClave) {
        const regex = new RegExp(`(?<!registro de )\\b${palabra}\\b`, 'g');
        const match = regex.exec(dataNormalizada);

        if (!match) {
            continue;
        }

        const index = match.index;
        const matchedLength = match[0].length
        if (isPrecededByExclusion(dataNormalizada, index, matchedLength)) {
           continue;
        }

        const direccionTemporal = dataNormalizada.substring(index);
        for(let regex of regexFinales){
            direccionFinal = obtainFinalDirection(direccionTemporal, regex)
            if(direccionFinal){
                candidatos.push(direccionFinal);
                break;
            }
        }
        if (candidatos.length && separarCalle(candidatos.at(-1))) {
            return candidatos.at(-1);
        }
    }

    // Ningún ancla dio una calle: se busca la calle directamente en el aviso (p.ej. "... ubicado en calle X n° 5")
    const desdeCalle = direccionDesdeCalle(dataNormalizada);
    if (desdeCalle) {
        return desdeCalle;
    }
    if (candidatos.length) {
        return candidatos[0];
    }

    if (direcciones.length > 0) {
        return direcciones.at(-1);
    }

    return null;
}


// Busca "calle/avd/pasaje ... n° N" en todo el aviso (ignorando la dirección del tribunal) y arma la dirección desde ahí.
function direccionDesdeCalle(dataNormalizada) {
    const regex = new RegExp(REGEX_CALLE.source, 'gi');
    let match;
    while ((match = regex.exec(dataNormalizada)) !== null) {
        if (/hu[eé]rfanos/i.test(match[0])) continue; // dirección del tribunal
        const tramo = dataNormalizada.substring(match.index, match.index + 260);
        const limpia = cleanExtraWords(adaptDirectionToExcel(tramo));
        if (limpia && limpia.length >= 8) return limpia;
    }
    return null;
}

//Funcion que dado un index del texto revisara que sea valida y si es asi devuelve la direccion a escribir, 
//En caso de que no lo sea devuelve false;
function obtainFinalDirection(text, regex){
    let direccionFinal;
    const index = obtainIndexByRegex(text, regex)
    if (!index) {
        return false
    }
    direccionFinal = text.substring(0, index);
    if(direccionFinal.length < 60){
        return false;
    }
    return cleanExtraWords(adaptDirectionToExcel(direccionFinal));
}

function obtainIndexByRegex(text,regex){
    const matchedRegex = text.match(regex);
    if(matchedRegex){
        return (matchedRegex.index + matchedRegex[0].length);
    }else{
        return null;
    }
}
// Funcion para asegurarse que el texto sea valido para buscar direccion
// Devuelve true si encuentra exclusion y el texto no es valido
function isPrecededByExclusion(texto, currentIndex, indexLength) {
    const preExclusiones = ['registro de ', 'conservador de ', 'oficina de', 'cbr de','registro ', 'documentos de '];
    const postExclusiones = [' será subastado', ' sera subastado', ' a subastarse', ' inscrita', ' inscrito', ' está', ' se encuentra', ' se encuentran'];
    const textLength = texto.length;
    for (const exclusion of preExclusiones) {
        const exclusionLength = exclusion.length;
        
        // Verificar si hay suficiente texto antes para contener la exclusión
        if (currentIndex >= exclusionLength) {
            const textoPrevio = texto.substring(currentIndex - exclusionLength, currentIndex);
            if (textoPrevio === exclusion) {
                return true; 
            }
        }
    }
    for (const exclusion of postExclusiones) {
        const exclusionLength = exclusion.length;
        
        // Verificar si hay suficiente texto antes para contener la exclusión
        if ((textLength - currentIndex) >= exclusionLength) {
            const textoPost = texto.substring(currentIndex + indexLength , currentIndex + indexLength + exclusionLength );
            if (textoPost === exclusion) {
                return true; 
            }
        }
    }  
    return false;
}

function adaptDirectionToExcel(direction){
    // Quita la palabra ancla redundante ("el inmueble Departamento..." -> "Departamento...")
    let finalDirection = direction.replace(
        /^\s*(?:el\s+|la\s+|los\s+|las\s+|un\s+|una\s+)?(?:inmueble|propiedad|bien\s+(?:ra[ií]z|inmueble))\s+(?=departamento|casa|parcela|local|oficina|sitio|predio|lote|estacionamiento|bodega|dep\b|dp\b)/i,
        ''
    );
    // Quita "inmueble ubicado en", "propiedad de", etc. cuando lo que sigue es la calle u otra descripción
    finalDirection = finalDirection.replace(/^\s*(?:el\s+|la\s+)?(?:inmueble|propiedad)\s+(?:ubicad[oa]\s+en|de)\s+/i, '');
    const regexEstacionamiento = /derecho\s+de\s+(?:uso\s*(?:,\s*|\s+y\s+)?goc[eé]|goc[eé])(?:\s*(?:,|\s+y\s+|\s*)\s*(?:exclusivo|perpetuo|gratuito|cubierto|accesorio))*(?:\s*(?:,|\s+y\s+))?\s+(?:del?\s+)?estacionamiento\s*/i;
    const matchedEstacionamiento = finalDirection.match(regexEstacionamiento);
    if(matchedEstacionamiento){
        finalDirection = finalDirection.replace(matchedEstacionamiento[0],"Est ");
    }
    finalDirection = shorteningDirection(finalDirection);

    // console.log(`-------------------------Direccion que va a cambiar string por num\n-----------------\n${finalDirection}\n--------------------`)
    finalDirection = changeWordsToNumbers(finalDirection);

    //Normalizar numero de piso (septimo piso -> P7)
    finalDirection = changeFloorNumber(finalDirection)

    //Mueve la calle/avenida al inicio de la direccion
    finalDirection = moveStreetToFront(finalDirection);

    //TODO: agregar limpieza de la direccion (ej: quitar "con acceso principal por", "con acceso vehicular por", "propiedad ubicada en" etc.)
    //finalDirection = cleanExtraWords(finalDirection);

    return finalDirection
}

// Reordena la direccion para que la calle/avenida quede primero.
// "... con acceso principal por avd X n.º 123, de la comuna ..."
//   -> "avd X n.º 123 ... con acceso principal por , de la comuna ..."
function moveStreetToFront(direction){
    if(!direction) return direction;

    const CONNECTOR = String.raw`(?:con\s+)?(?:acceso|entrada|ingreso)\s+(?:principal\s+|peatonal\s+|vehicular\s+|com[uú]n\s+)?(?:por|desde)\s+`;
    // Toma la calle hasta la coma / punto seguido; el "." de "n.º" no corta.
    const regexCalle = new RegExp(`(${CONNECTOR})([^,;]+?)(?=\\s*[,;]|\\s*\\.\\s|\\s*\\.$|$)`, 'i');

    const match = direction.match(regexCalle);
    if(!match) return direction;

    // Si antes del conector ya hay una calle con número ("calle El Portal n° 6450 ... acceso por Avenida X"),
    // esa es la dirección del inmueble y la del acceso (del condominio) no debe pasar al inicio.
    const antes = direction.slice(0, match.index);
    if(new RegExp(REGEX_CALLE.source, REGEX_CALLE.flags.replace('g','')).test(antes)) return direction;

    const calle = match[2].trim().replace(/\s+/g, ' ');
    if(calle.length < 3 || calle.length > 100) return direction;

    const resto = direction
        .replace(match[0], match[1].replace(/\s+$/, ' ')) // conserva el conector, quita la calle
        .replace(/\s{2,}/g, ' ')
        .trim();

    return `${calle} ${resto}`;
}

function changeWordsToNumbers(phrase,isDevLog = false) {
    let isDev = isDevLog;
    // isDev = true;
    if (!phrase) return phrase;

    phrase = phrase.replace(/\s+/ig, " ");

    phrase = phrase.replace(/(\w*)-(\w)/ig,"$1 - $2");

    const spacedPhrase = phrase.split(' ');
    for (let i = 0; i < spacedPhrase.length; i++) {
        // console.log(`Buscando palabra clave en: ${spacedPhrase[i]} es un numero ${isNumberKeyWord(spacedPhrase[i])}`)
        if (!isNumberKeyWord(spacedPhrase[i])) {
            continue;
        }

        for (let j = i + 1; j < spacedPhrase.length; j++) {
            const isLiteralNumber = isaNumber(spacedPhrase[j]);
            if(isLiteralNumber){
                // console.log(`Se rompe con ${spacedPhrase[j]}`)
                break;
            }
            if(isNumberKeyWord(spacedPhrase[j])){
                break;
            }
            //Si encuentra numero empieza a buscar hasta enonctrar una palabra que no sea numero para delimitar el numero
            // if(isDev) logger.info(`Pre ${spacedPhrase}`)
            let {isNumber, normalized} = isWordANumber(spacedPhrase[j], isDev);
            // spacedPhrase[j] = replacePattern();
            // if(isDev) logger.info(`Post ${spacedPhrase}`)

            if (normalized.includes(',')) {
                isNumber = false;
                j++;
            }
            if ((isNumber || j - i <= 1) && j < (spacedPhrase.length - 1)) {
                continue;
            }
            //En caso de que la direccion termine con el numero se toma desde el numero hasta el fin de la frase.
            if(j >= (spacedPhrase.length - 1)){
                j++;
            }
            if(spacedPhrase[(j-1)].toLowerCase() == 'y'){
                j--;
            }
            //Una vez encontrado el fin del numero procesa la frase y cambia las palabras por numeros
            phrase = processAndChangeNumberPhrase(phrase, spacedPhrase, i, j);
            break;
        }
    }
    return phrase;
}

function changeFloorNumber(phrase){
    const posibleRegex = [
        '(([a-zA-Záéíóú]+[\\s]?){2})\\s*piso',
        '([a-zA-Záéíóú]+)\\s*piso',
        'piso\\s+([a-zA-Záéíóú]+)',
        'piso\\s+([a-zA-Záéíóú]+[\\s]?){2}'
    ]

    for(let posible of posibleRegex){
        const regex = new RegExp(posible, 'i');
        const match = phrase.match(regex);
        if(!match) continue;
        const floorToChange = match[1].toLowerCase();

        const FloorNumber = replaceFloorNumber(floorToChange);
        if(FloorNumber){
            phrase = phrase.replace(match[0],FloorNumber);
            break
        }
    }
    return phrase;
}

function shorteningDirection(direction){
    direction = direction
        .replace(/estacionamiento\b/i,"Est")
        .replace(/departamento\b/i,"dp")
        .replace(/bodega\b/i,"bod")
        .replace(/oficina\b/i,"of")
        .replace(/avenida\b/i,"avd")
        .replace(/((n(u|ú)mero|nº|num|nro|n°))/ig,'n° ')

    return direction;
}

function replaceFloorNumber(numberPhrase){
    const opciones = {
        '^primero': 'P1',
        '^primer' : 'P1',
        '^segundo': 'P2',
        'tercero': 'P3',
        '^cuarto': 'P4',
        '^quinto': 'P5',
        '^sexto': 'P6',
        '^septimo': 'P7',
        '^octavo': 'P8',
        '^noveno': 'P9',
        '^decimo': 'P10',
        '^onceavo': 'P11',
        '^doceavo': 'P12',
        '^doce' : 'P12',
        '^treceavo': 'P13',
        '^catorceavo': 'P14',
        '^quinceavo': 'P15',
        '^dieciseisavo': 'P16',
        '^diecisieteavo': 'P17',
        '^dieciochoavo': 'P18',
        '^diecinueveavo': 'P19',
        '^veinteavo': 'P20',
        '^vige|ésimo': 'P20',
        '^vige|ésimo primero': 'P21',
        '^vige|ésimo segundo': 'P22',
        '^vige|ésimo tercer': 'P23',
        '((vig(e|é)simo cuarto)|vig(e|é)simocuarto)': 'P24',
        '\b(vige|ésimo quinto)\b': 'P25',
        '\b(vige|ésimo sexto)\b': 'P26',
        '\b(vige|ésimo septimo)\b': 'P27',
        '\b(vige|ésimo octavo)\b': 'P28',
        '\b(vige|ésimo noveno)\b': 'P29',
        '^trigésimo': 'P30'
     }
     let lastValue;
     
     for(const [key, value] of Object.entries(opciones)){
        const regex = new RegExp(key);
        if(regex.test(numberPhrase)){
            lastValue = value;
        }
     }

     if(lastValue){
        return lastValue;
     }

     return null;
}

// Quita el "texto corrido" del aviso para dejar solo lo útil en la celda de dirección:
//  - la comuna y la región del final (van en su propia columna)
//  - muletillas: "ubicado en", "que corresponde al/a la", "correspondiente a", "inscrito a ..."
//  - comillas y puntuación sobrante
// Si la limpieza deja casi nada, devuelve la dirección original.
function cleanExtraWords(direction){
    return cleanDirection(direction, COMUNAS_ALTERNATIVAS);
}

function normalize(word){
    return word
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

function isNumberKeyWord(word){
    return NUMBER_CONFIG.keywords.has(normalize(word));
}
function processAndChangeNumberPhrase(phrase, spacedPhrase, i, j){
    const numberArray = spacedPhrase.slice(i + 1, j);
    const phraseToChange = numberArray.join(' ');

    // const phraseToChangeNormalized = normalizeText(phraseToChange)
    // const regexPhrase = new RegExp(`n[uú]mero\\s*${phraseToChange}`, "i");
    const phraseWithoutRegex = escapeRegExp(phraseToChange);
    const regexPhrase = new RegExp(escapeRegExp(phraseWithoutRegex), "i");
    const phraseInNumber = convertWordToNumbers(phraseWithoutRegex, isDev);
    if(isNumber(phraseInNumber) && phraseInNumber != 0){
        phrase = phrase.replace(regexPhrase, `${phraseInNumber}`);
        if (isDev) {
            logger.debug("Frase a cambiar: ", phrase, "|", i + 1, j)
        }
    }
    return phrase;
}
function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isaNumber(word){
    
    if(word.endsWith(',')){
        word = word.slice(0,-1);
    }
    return !isNaN(word);
}

function isWordANumber(word){
    let normalized = normalize(word);

    if(NUMBER_CONFIG.specialWords.has(normalized)) {
        return {
            isNumber: true,
            normalized: normalized
        }
    }

    for(const pattern of NUMBER_CONFIG.patterns){
        if(normalized.includes(pattern)) {
            const regex = new RegExp(`(${pattern})`);
            normalized = normalized.replace(regex, " $1 ");
            return {
                isNumber: true,
                normalized: normalized
            }
        }
    }

    return {
        isNumber: false,
        normalized: normalized
    };
}
module.exports = {extractDirection,changeWordsToNumbers, adaptDirectionToExcel, cleanExtraWords}