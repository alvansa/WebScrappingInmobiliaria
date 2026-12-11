const convertWordToNumbers = require('#utils/convertWordToNumbers.js');

// ---------------------------------------------------------------------------
// Limpieza final de la dirección de un aviso:
//   1. pasa a número los "n° siete mil seiscientos sesenta"
//   2. quita nombres de personas/empresas, muletillas y todo lo que viene después de la inscripción
//   3. deja la CALLE (tipo + nombre + número) siempre al inicio:  "calle x n° 123, dp 45 P3, edificio y"
// Trabaja sobre texto en minúsculas (el que deja extractDirection).
// ---------------------------------------------------------------------------

const TIPOS_CALLE = String.raw`(?:calle|avenida|avd|avda|av|pasaje|psje|pje|camino|callej[oó]n|diagonal|alameda|costanera|ruta|paseo|autopista|bulevar|boulevard|sendero)`;
// Palabras que NO pueden ser parte del nombre de una calle (cortan la búsqueda y evitan capturar "calle x que corresponde al sitio n° 5")
const STOP_NOMBRE = String.raw`(?:que|corresponde|consiste|consistente|con|sitio|lote|dp|dpto|departamento|casa|propiedad|comuna|inscrit\w*|ubicad\w*|rol|fojas|piso|oficinas?|local|bodega|parcela|inmueble|condominio|edificio)`;
const REGEX_CALLE = new RegExp(
    String.raw`\b(${TIPOS_CALLE})\b\.?\s+((?:(?!${STOP_NOMBRE}\b)[a-záéíóúüñ'’]+\s+){0,6}?)(?:n[°º]?\s*)?(\d{1,6})(?:\s*(?:-|y|al)\s*(\d{1,6}))?(?!\d)`,
    'i'
);

const NUMWORD = String.raw`(?:cero|uno|una|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieci\w+|veinte|veinti\w+|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|doscientos|trescientos|cuatrocientos|quinientos|seiscientos|setecientos|ochocientos|novecientos|mil)`;
const REGEX_NUMERO_PALABRAS = new RegExp(String.raw`(n[°º]\s*)(${NUMWORD}(?:\s+(?:y\s+)?${NUMWORD})*)(?![a-záéíóúñ])`, 'gi');

const NOMBRE = String.raw`[a-záéíóúüñ]+`;

function numerosEnPalabras(texto) {
    texto = texto
        .replace(/\b(calle|pasaje|camino)\s+(?=(?:avd|avda|avenida|av\.|pasaje)\b)/gi, '')      // "calle avd camino real" -> "avd camino real"
        .replace(/\bn(?=\d)/gi, 'n° ')                                                          // "n4910" -> "n° 4910"
        .replace(REGEX_NUMERO_PALABRAS, (match, prefijo, palabras) => {
            const numero = convertWordToNumbers(palabras);
            return Number.isFinite(Number(numero)) && Number(numero) > 0 ? `${prefijo}${numero}` : match;
        });
    // Número en palabras sin "n°" justo después del nombre de la calle:
    //   "avd santa rosa cinco mil setecientos cuarenta y uno, comuna de ..." -> "avd santa rosa n° 5741, comuna de ..."
    // Solo si lo que sigue a las palabras-número es un corte claro (coma, punto, fin o inicio de otra unidad).
    texto = texto.replace(
        new RegExp(String.raw`\b(${TIPOS_CALLE})\b\.?\s+((?:(?!${STOP_NOMBRE}\b)(?!${NUMWORD}\b)[a-záéíóúüñ'’]+\s+){1,6}?)(${NUMWORD}(?:\s+(?:y\s+)?${NUMWORD})*)(?=\s*(?:[,;.]|$)|\s+(?:comuna|dp|dpto|depto|departamento|oficina|local|casa|torre|block)\b)`, 'gi'),
        (m, tipo, nombre, palabras) => {
            const numero = convertWordToNumbers(palabras);
            return Number.isFinite(Number(numero)) && Number(numero) > 0 ? `${tipo} ${nombre}n° ${numero}` : m;
        });
    // "5285 guion cuarenta" -> "5285 - 40"
    return texto.replace(new RegExp(String.raw`(\d)\s+gui[oó]n\s+(${NUMWORD}(?:\s+(?:y\s+)?${NUMWORD})*|\d+)`, 'gi'),
        (m, d, resto) => `${d} - ${/^\d+$/.test(resto) ? resto : convertWordToNumbers(resto)}`);
}

function normalizarTipoCalle(tipo) {
    const t = tipo.toLowerCase();
    if (['avenida', 'avd', 'avda', 'av'].includes(t)) return 'avd';
    if (['psje', 'pje'].includes(t)) return 'pasaje';
    return t;
}

// Calle sin tipo de vía, solo cuando el aviso la introduce con "ubicado en ..." / "con acceso por ...":
//   "departamento nº 1317, ubicado en Conde Del Maule nº 4470, Estación Central"
const REGEX_CALLE_SIN_TIPO = new RegExp(
    String.raw`\b(?:ubicad[oa]s?|emplazad[oa]s?|acceso)\s+(?:en|por)\s+((?:(?!${STOP_NOMBRE}\b)(?!(?:el|la|los|las|un|una)\s)[a-záéíóúüñ'’]+\s+){1,6}?)(?:n[°º]?\s*)?(\d{1,6})(?:\s*(?:-|y|al)\s*(\d{1,6}))?(?!\d)`,
    'i'
);

// Devuelve { calle, antes, despues } o null si no hay una calle con número.
function separarCalle(texto) {
    let match = REGEX_CALLE.exec(texto);
    let sinTipo = false;
    if (!match) {
        match = REGEX_CALLE_SIN_TIPO.exec(texto);
        sinTipo = true;
    }
    if (!match) return null;
    let completo, tipo, nombre, numero, numero2;
    if (sinTipo) {
        [completo, nombre, numero, numero2] = match;
    } else {
        [completo, tipo, nombre, numero, numero2] = match;
    }
    const nombreLimpio = nombre.trim().replace(/\s+/g, ' ');
    if (!nombreLimpio) return null;
    const prefijo = sinTipo ? '' : `${normalizarTipoCalle(tipo)} `;
    const calle = `${prefijo}${nombreLimpio} n° ${numero}${numero2 ? ` - ${numero2}` : ''}`;
    return {
        calle,
        antes: texto.substring(0, match.index),
        despues: texto.substring(match.index + completo.length),
    };
}

// Todo lo que sigue a estos marcadores es información registral o ajena a la ubicación
const CORTES = [
    /(?:^|[\s,;])(?:el\s+)?dominio\b.*$/i,
    /[,;]?\s*(?:inscrit[oa]s?|inscripci[oó]n)\b.*$/i,
    /[,;]?\s*(?:del\s+)?conservador\s+de\s+bienes\s+ra[ií]ces\b.*$/i,
    /[,;]?\s*adem[aá]s\b.*$/i,
    /[,;]?\s*de\s+acuerdo\s+al?\s+plano\b.*$/i,
    /[,;]?\s*(?:bajo\s+el\s+n[°º]|agregado\s+al\s+final|del\s+registro\s+de\s+documentos)\b.*$/i,
    /[,;]?\s*encabezada\b.*$/i,
    // Historia del predio: "que es uno de los catorce en que se subdividió el predio agrícola ..."
    /[,;]?\s*que\s+(?:a\s+su\s+vez\s+)?es\s+uno\s+d[eo]\b.*$/i,
    /[,;]?\s*(?:la\s+)?(?:manzana|mz)\s+de\s+las\s+calles\b.*$/i,
    /[,;]?\s*regi[oó]n\b.*$/i,
    /[,;]?\s*provincia\b.*$/i,
    /[,;]?\s*(?:ubicad[oa]s?\s+)?(?:en\s+)?(?:la\s+)?(?:de\s+la\s+)?comuna\b.*$/i,
    /[,;]?\s*(?:rol(?:es)?\s+(?:de\s+)?aval[uú]o|rol\s+de\s+aval[uú]o)\b.*$/i,
];

// Frases que se eliminan (la información útil queda en el resto de la oración)
const RUIDO = [
    // Dueños: "propiedad del demandado don X, rut: 1-9, consiste en la unidad ..." -> "unidad ..."
    /(?:de\s+)?propiedad\s+del?\s+(?:demandad[oa]|ejecutad[oa])\b[^]*?consist\w*\s+en\s+(?:el|la|un|una|los|las)?\s*/i,
    /(?:de\s+)?propiedad\s+del?\s+(?:demandad[oa]|ejecutad[oa])\b\s*,?/i,
    new RegExp(String.raw`\b(?:de\s+)?(?:don|do[ñn]a)\s+(?!(?:don|do[ñn]a|de|y|rut)\b)${NOMBRE}(?:\s+(?:de\s+(?:la|los|las)\s+|del\s+)?(?!(?:don|do[ñn]a|de|y|rut|consiste|consistente|dp|casa|unidad|lote|sitio|parcela|departamento|avd|avda|avenida|calle|pasaje)\b)${NOMBRE}){1,4}\s*,?\s*(?:y\s+(?:de\s+)?)?`, 'gi'),
    /\brut\b:?\s*[\d.\-kK\s]+,?/gi,
    // Empresas: "propiedad inversiones y servicios calafquén s.a,"
    /(?:inmueble\s+)?propiedad\s+(?:de\s+)?[^,]*?(?:\bs\.\s?a\.?|\bspa\b|\bltda\.?|\blimitada\b|\bsociedad\s+an[oó]nima\b)\s*,?/i,
    // Superficie ("de superficie común de 158,41 metros cuadrados"): no es parte de la ubicación y su coma decimal parte el texto
    /[,;]?\s*(?:de\s+)?(?:una\s+)?superficie\b[^]*?(?:metros?\s+cuadrados?|mts?\.?\s*2|m2|m²|mt2)/gi,
    // "sitio 17 de manzana o conjunto habitacional X" -> "sitio 17 conjunto habitacional X"
    /\b(?:de\s+)?(?:manzana|mz)\s+o\s+(?=conjunto)/gi,
    // Muletillas
    /\bque\s+(?:le\s+)?corresponde(?:n)?\s+(?:a\s+)?(?:(?:al|a\s+la|a\s+los|a\s+las|el|la|los|las)\s+)?/gi,
    /\bcorrespondiente(?:s)?\s+(?:a\s+)?(?:(?:al|a\s+la|a\s+los|a\s+las)\s+)?/gi,
    /\bconsist(?:e|ente)\s+en\s+(?:el|la|un|una|los|las)?\s*/gi,
    /\bque\s+forma\s+parte\s+d(?:el|e\s+la)\s+/gi,
    /\bpertenecientes?\s+al\s+/gi,
    /\bcuyo\s+acceso\s+(?:principal\s+|peatonal\s+|vehicular\s+|com[uú]n\s+)?es\s+por\s*/gi,
    /\b(?:con\s+)?(?:acceso|entrada|ingreso)\s+(?:principal\s+|peatonal\s+|vehicular\s+|com[uú]n\s+)?(?:por|desde)\b\s*/gi,
    /\bubicad[oa]s?\s+en\s+/gi,
    /\bemplazad[oa]s?\s+en\s+/gi,
    /\bsingularizad[oa]s?\s+(?:como|con\s+el)\s+/gi,
    /\bsignad[oa]s?\s+con\s+el\s+/gi,
    /\bdenominad[oa]s?\s+/gi,
    /\b(?:ambos|ambas|todos|todas)\s+(?:del|de\s+la)\s+/gi,
    /\bdel\s+plano\s+(?:de\s+loteo\s+)?respectivo\b/gi,
    /\bde\s+la\s+comuna\s+de\b\s*/gi,
    /\bedificio\s+construido\s+en\s+el\s+terreno\b[^,]*/gi,
    /\bconstruid[oa]s?\s+en\s+(?:el\s+|la\s+)?/gi,
    /\bdel\s+plano\s+(?:de\s+)?loteo\b/gi,
    /\b(?:el\s+)?inmueble\b\s*,?/gi,
    /["“”«»]/g,
    /^(?:el\s+|la\s+)?(?:inmueble|propiedad|bien\s+ra[ií]z)\b\s*,?\s*(?:que\s+)?(?:a:)?/i,
];

// Trozos que hablan del remate y no de la ubicación (montos, tribunal, bases, cauciones...)
const NO_UBICACION = /\$|\baño\b|\bm[ií]nimo\b|\bsubasta\b|\bremat\w*|\bpostor\w*|\btribunal\b|\bescritura\b|\bcauci[oó]n\b|\bautos\b|\bfolio\b|\bart[ií]culo\b|\bbases\b|\bgarant[ií]a\b/i;

const PALABRAS_UTILES = /\b(?:edificio|condominio|conjunto|villa|poblaci[oó]n|torre|block|loteo|etapa|sector|unidad|casa|dp|dpto|departamento|bod|bodega|est|estacionamientos?|lote|sitio|parcela|hijuela|oficinas?|local|piso|subterr[aá]neo|manzana|mz|vivienda|fundo|porci[oó]n|[aá]rea|resultantes?|proyecto)\b/i;

const PISOS_ORDINALES = {
    primer: 1, primero: 1, segundo: 2, tercer: 3, tercero: 3, cuarto: 4, quinto: 5, sexto: 6,
    septimo: 7, octavo: 8, noveno: 9, decimo: 10, undecimo: 11, duodecimo: 12, vigesimo: 20, trigesimo: 30,
};

function normalizarPisos(t) {
    const sinTilde = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    // "séptimo piso" | "décimo segundo piso" -> P7 | P12
    const ORD = String.raw`(?:primer[oa]?|segund[oa]|tercer[oa]?|cuart[oa]|quint[oa]|sext[oa]|s[eé]ptim[oa]|octav[oa]|noven[oa]|d[eé]cim[oa]|vig[eé]sim[oa]|trig[eé]sim[oa])`;
    const valor = (x) => PISOS_ORDINALES[sinTilde(x).replace(/a$/, 'o')];
    t = t.replace(new RegExp(String.raw`\b(${ORD})(?:\s+(${ORD}))?\s+piso\b`, 'gi'), (m, a, b) => {
        const base = valor(a);
        if (!base) return m;
        const extra = b ? valor(b) : 0;
        if (b && base % 10 !== 0) return m;
        return `P${base + extra}`;
    });
    // "décimo P2" (resto de una conversión previa) -> P12
    t = t.replace(/\b(d[eé]cimo|vig[eé]simo|trig[eé]simo)\s+P(\d)\b/gi, (m, a, d) => `P${PISOS_ORDINALES[sinTilde(a)] + Number(d)}`);
    t = t.replace(/\b(?:del?\s+|el\s+)?(\d{1,2})[°º]?\s+piso\b/gi, 'P$1');
    t = t.replace(/\b(?:del?\s+)?piso\s+(?:n[°º]\s*)?(\d{1,2})\b/gi, 'P$1');
    return t;
}

function limpiarTramo(tramo, comunasRegex) {
    let t = tramo;
    for (const corte of CORTES) t = t.replace(corte, '');
    for (const ruido of RUIDO) t = t.replace(ruido, ' ');
    // Comuna suelta pegada a la calle ("avd balmaceda n° 29, isla de maipo")
    if (comunasRegex) {
        t = t.replace(new RegExp(String.raw`(^|[,;]\s*)(?:${comunasRegex})\s*(?=[,;]|$)`, 'gi'), '$1');
    }
    t = t
        .replace(/\b(?:de\s+la\s+)?manzana\b/gi, 'mz')
        .replace(/\bdel?\s+(?=(?:edificio|condominio|conjunto|loteo|villa|torre|poblaci[oó]n)\b)/gi, '');
    t = normalizarPisos(t);
    t = t.replace(/(\d)\s+el\s+(P\d+)\b/g, '$1 del $2'); // "dp n° 1202 ubicado en el piso 12" -> "dp n° 1202 del P12"
    t = t.replace(/([^\s,;])(?<!\b(?:de|la|del|el|en|y|los|las))\s+(?=(?:edificio|condominio|conjunto\s+habitacional|loteo|villa|torre)\b)/gi, '$1, ');
    // Se descartan trozos sin números ni palabras de ubicación (nombres de personas, frases sueltas)
    t = t
        .split(/\s*[,;]\s*/)
        .map(c => c.trim().replace(/^(?:a:\s*)?(?:y\s+)?(?:en\s+)?(?:de\s+la\s+|del\s+|el\s+|la\s+|los\s+|las\s+)?/i, '').trim())
        .filter(c => c && !NO_UBICACION.test(c) && !/^(?:edificio|condominio|conjunto(?:\s+habitacional)?|torre|loteo|villa)$/i.test(c) && (/\d/.test(c) || PALABRAS_UTILES.test(c)))
        .join(', ');
    return t
        .replace(/\s+,/g, ',')
        .replace(/,(\s*,)+/g, ',')
        .replace(/\s{2,}/g, ' ')
        .replace(/^[\s,;.:\\-]+/, '')
        // "a" suelta al final se descarta, salvo que sea la letra de "mz a", "torre a", "block a"...
        .replace(/(?:[\s,;.:\\-]|\s(?:de|del|en|y|la|el|los|las|al|que|con|por)|(?<!\b(?:mz|torre|block|lote|sitio|etapa|casa|sector|letra))\sa)+$/i, '')
        .trim();
}

// comunasRegex: alternativa "san pedro de la paz|las condes|..." (opcional) para quitar comunas sueltas.
function cleanDirection(direccion, comunasRegex = null) {
    if (!direccion) return direccion;
    let texto = numerosEnPalabras(direccion);

    // La comuna al inicio ("ubicado en la comuna de lo barnechea, calle ...") se descarta primero
    texto = texto.replace(
        /^\s*(?:(?:el\s+)?(?:inmueble|propiedad)\s+)?(?:ubicad[oa]\s+)?(?:en\s+)?(?:la\s+)?comuna\s+(?:de\s+)?(?:[a-záéíóúüñ]+\s+){0,3}?(?=calle|avenida|avd|avda|pasaje|camino|av\.)/i,
        ''
    );
    texto = texto.replace(/^\s*(?:ubicad[oa]\s+)?(?:en\s+)?(?:la\s+)?comuna\s+de\s+[a-záéíóúüñ]+(?:\s+[a-záéíóúüñ]+){0,3}\s*,\s*/i, '');

    const separada = separarCalle(texto);
    let resultado;
    if (separada) {
        let calle = separada.calle;
        let antes = limpiarTramo(separada.antes, comunasRegex);
        let despues = limpiarTramo(separada.despues, comunasRegex);
        // La misma calle repetida en el resto ("avd x n° 400 ... avenida x n° 400 - 3"): se deja una sola vez, con el rango si lo trae
        const repetida = (tramo) => {
            const otra = separarCalle(tramo);
            if (!otra) return tramo;
            const base = (c) => c.replace(/ n° \d+( - \d+)?$/, '');
            if (base(otra.calle) !== base(calle)) return tramo;
            if (/ - \d+$/.test(otra.calle) && !/ - \d+$/.test(calle)) calle = otra.calle;
            return limpiarTramo(`${otra.antes} ${otra.despues}`, comunasRegex);
        };
        antes = repetida(antes);
        despues = repetida(despues);
        resultado = [calle, antes, despues].filter(Boolean).join(', ');
    } else {
        resultado = limpiarTramo(texto, comunasRegex);
    }
    resultado = resultado.replace(/,(\s*,)+/g, ',').replace(/\s{2,}/g, ' ').trim();
    if (resultado.length >= 5) return resultado;
    // Si lo que había era texto del remate (no una ubicación), no hay dirección
    return NO_UBICACION.test(direccion) ? null : direccion;
}

module.exports = { cleanDirection, separarCalle, numerosEnPalabras, REGEX_CALLE };
