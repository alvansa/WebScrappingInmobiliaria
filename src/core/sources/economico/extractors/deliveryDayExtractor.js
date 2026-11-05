const { formatDiaEntrega } = require('./diaEntregaFormat');
const { normalizeAviso } = require('./normalizeAviso');

// ---------------------------------------------------------------------------
// Extractor general del plazo de entrega del vale vista.
//
// En vez de un patrón por cada redacción, el plazo se arma con piezas:
//   [encabezado opcional]  +  DÍA ANTERIOR AL REMATE  +  [rango horario opcional]
//   - encabezado:  "a más tardar [a las 12:00 horas] del", "hasta [las 12 hrs.] del",
//                  "entre las 9:00 y las 13:00 horas del"
//   - día:         "día [hábil] [inmediatamente] anterior|precedente a|al [la fecha] [fijad(o|a) para] [el|la]
//                   [realización de la] subasta|remate"  |  "día fijado para la subasta" | "mismo día de la subasta"
//   - sin destino: "el día anterior entre 11:00 y 12:00 horas" (solo si le sigue un rango horario)
//   - fecha:       "jueves 3 de diciembre de 2026 hasta las 14:00 horas"
//   - horas antes: "veinticuatro horas de anticipación a la fecha fijada para el remate"
//   - rango:       ", entre las 12 y 14 horas" | ", entre las 08:30 y las 12:30 hrs" | ", hasta las 14:00 horas"
// Se busca en la ventana que sigue a cada mención de "vale vista" y gana la primera
// coincidencia, así no se toman plazos de otros trámites (cupones, correos, OJV) que van después.
// ---------------------------------------------------------------------------
const HORA = String.raw`\d{1,2}(?:[:.]\d{2})?`;
const UNIDAD = String.raw`(?:horas|hrs)\.?`;
const RANGO = String.raw`entre\s+(?:las\s+)?${HORA}\s+y\s+(?:las\s+)?${HORA}\s*${UNIDAD}`;
const ENCABEZADO = String.raw`(?:(?:a\s+m[aá]s\s+tardar|hasta)\s+(?:a\s+)?(?:las\s+${HORA}\s*${UNIDAD}\s+)?(?:el\s+)?|${RANGO}\s+)?(?:del?\s+)?`;
// (la preposición es opcional: "anterior fecha subasta") "a la subasta" | "al fijado para el remate" | "a la fecha de la subasta" | "a la realización de la subasta"
const A_LA_SUBASTA = String.raw`(?:(?:a|al)\s+)?(?:la\s+)?(?:fecha\s+)?(?:fijad[oa]\s+(?:para\s+)?(?:el\s+|la\s+)?)?(?:de\s+la\s+|del\s+)?(?:realizaci[oó]n\s+de\s+la\s+)?(?:subasta|remate)`;
const DIA_ANTERIOR = String.raw`d[ií]a\s+(?:h[aá]bil\s+)?(?:inmediatamente\s+)?(?:anterior|precedente)\s+${A_LA_SUBASTA}`;
// "el día fijado para la subasta" | "el mismo día de la subasta" (se entrega el mismo día del remate)
const DIA_MISMO = String.raw`(?:mismo\s+)?d[ií]a\s+(?:fijado|se[ñn]alado|se[ñn]alada|fijada)\s+para\s+(?:la\s+|el\s+)?(?:subasta|remate)|mismo\s+d[ií]a\s+(?:de|del)\s+(?:la\s+)?(?:subasta|remate)`;
// "los días martes o jueves anterior a la realización de la subasta, según correspondiere" (el "los días" es opcional: "martes y jueves anterior a subasta")
const SEMANA = String.raw`(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado)`;
const DIA_SEMANA = String.raw`(?:(?:los\s+)?d[ií]as?\s+)?${SEMANA}(?:\s*(?:,|y|o)\s*${SEMANA})*\s*,?\s*(?:inmediatamente\s+)?anteriore?s?\s+${A_LA_SUBASTA}(?:,?\s*seg[uú]n\s+correspondiere)?`;
// "el día anterior entre 11:00 y 12:00 horas": sin "a la subasta"; solo vale si inmediatamente sigue un rango horario,
// para no capturar "el día anterior a este" (link de conexión).
const DIA_ANTERIOR_SIN_DESTINO = String.raw`d[ií]a\s+(?:h[aá]bil\s+)?(?:inmediatamente\s+)?(?:anterior|precedente)(?=,?\s*${RANGO})`;
// "jueves 3 de diciembre de 2026 hasta las 14:00 horas": fecha explícita; exige horario a continuación
// para no tomar la fecha del remate misma.
const MESES = 'enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre';
const HASTA_HORA = String.raw`hasta\s+(?:las\s+)?${HORA}\s*${UNIDAD}`;
const DIA_FECHA = String.raw`(?:d[ií]a\s+)?(?:${SEMANA}\s+)?\d{1,2}\s+de\s+(?:${MESES})(?:\s+(?:de|del)\s+(?:a[ñn]o\s+)?\d{4})?(?=,?\s*(?:${HASTA_HORA}|${RANGO}))`;
// "veinticuatro horas de anticipación a la fecha fijada para el remate"
const HORAS_ANTES = String.raw`(?:veinticuatro|cuarenta\s+y\s+ocho|setenta\s+y\s+dos|noventa\s+y\s+seis|\d{1,3})\s+horas\s+(?:de\s+)?(?:anticipaci[oó]n|antelaci[oó]n|antes)\s+${A_LA_SUBASTA}`;
const DIA = String.raw`(?:${DIA_ANTERIOR}|${DIA_MISMO}|${DIA_SEMANA}|${DIA_ANTERIOR_SIN_DESTINO}|${HORAS_ANTES}|${DIA_FECHA})`;
const REGEX_PLAZO = new RegExp(`(${ENCABEZADO}${DIA}(?:,?\\s*(?:${RANGO}|${HASTA_HORA}))?)`, 'i');
const VENTANA_VALE_VISTA = 400;

// "N días hábiles de anticipación" asociado al vale vista / garantía.
// Se descarta si la frase habla de la publicación de avisos ("certificadas con dos días hábiles de anticipación a su realización").
const REGEX_ANTICIPACION = /((?:a\s+lo\s+menos\s+|con\s+(?:a\s+lo\s+menos\s+)?|m[ií]nimo\s+(?:de\s+)?)?(?:\d{1,2}|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s*d[ií]as?\s*h[aá]biles?\s*(?:de\s+)?(?:anticipaci[oó]n|antelaci[oó]n)(?:\s+(?:a|de)\s+la\s+(?:fecha\s+(?:de\s+la\s+|del\s+|de\s+)?)?(?:subasta|remate))?)/gi;
const REGEX_GARANTIA = /vale\s*vista|garant[ií]a|cauci[oó]n|cup[oó]n/i;
const REGEX_PUBLICACION = /publicaci[oó]n|publicad[oa]s?|avisos?\b|certificad[oa]s?|certificaci[oó]n|hipotecas|gravámenes|diario/i;

function extractAnticipacionDiasHabiles(data) {
    for (const match of data.matchAll(REGEX_ANTICIPACION)) {
        const previo = data.substring(Math.max(0, match.index - 300), match.index);
        const cercano = data.substring(Math.max(0, match.index - 150), match.index);
        if (REGEX_GARANTIA.test(previo) && !REGEX_PUBLICACION.test(cercano)) {
            return match;
        }
    }
    return null;
}

// Los patrones genéricos de "día anterior a la subasta" solo valen si el vale vista / garantía está cerca antes;
// si no, pueden tomar otros plazos del aviso (p.ej. "el certificado de dominio ... antes de las 14:00 del día anterior a la subasta").
const conContexto = (re) => (data) => {
    const regex = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    for (const match of data.matchAll(regex)) {
        const previo = data.substring(Math.max(0, match.index - 300), match.index);
        const cercano = data.substring(Math.max(0, match.index - 150), match.index);
        if (REGEX_GARANTIA.test(previo) && !REGEX_PUBLICACION.test(cercano)) {
            return match;
        }
    }
    return null;
};

function extractPlazoGeneral(data) {
    const anclas = /vale\s*vista/gi;
    let ancla;
    while ((ancla = anclas.exec(data)) !== null) {
        // La ventana limita dónde puede EMPEZAR el plazo, pero el match puede terminar más allá
        // (p.ej. el rango horario al final de la frase).
        const plazo = data.substring(ancla.index).match(REGEX_PLAZO);
        if (plazo && plazo.index <= VENTANA_VALE_VISTA) {
            // Si justo antes se habla de certificados/publicaciones, el plazo es de otro trámite
            const inicio = ancla.index + plazo.index;
            const cercano = data.substring(Math.max(0, inicio - 150), inicio);
            if (REGEX_PUBLICACION.test(cercano)) {
                continue;
            }
            return plazo;
        }
    }
    return null;
}

// Los patrones antiguos devuelven el grupo 1 (la frase que ellos mismos delimitan). Los que no
// tienen un grupo que contenga la frase completa se marcan con completo() y devuelven todo el match
// (antes devolvían una palabra suelta: " el", "dos", "jueves").
const completo = (re) => ({ re, completo: true });
// Igual que completo() pero exige contexto de vale vista/garantía (ver conContexto).
const completoContexto = (re) => ({ re: conContexto(re), completo: true });

// Plazo tal como viene escrito en el aviso (sin abreviar).
function extractDeliveryDayRaw(data, isDebug = false) {
    data = normalizeAviso(data);
    if (!data) return null;
    // console.log("Data: ",data);
    const regexDiaEntrega = [
        /vale\s*vista.{1,200}el\s*(d[ií]a\s*\w{1,}\s*\d{1,2}\s*de\s\w{1,}\s*de\s*\d{4},?\s*entre\s*las\s*\d{1,2}:\d{1,2}\s*y\s*las\s*\d{1,2}:\d{1,2}\s*horas)/i,
        // vale vista el dia [numero] de [mes] , entre las [hora] y [hora] horas
        /vale\s*vista.{1,}(a\s*m[aá]s\s*tardar\s*(?:el\s*d[íi]a\s*\w{1,}|a\s*las\s*\d{1,2}:\d{2}\s*horas\s*del\s*d[íi]a\s*h[aá]bil)?\s*anterior\s*a\s*la\s*subasta)/i,
        // vale vista a mas tardar (el dia [dia] | a las [hora] horas del dia habil anterior) anterior a la subasta 
        /vale\s*vista.{1,200}(d[íi]a\s*(?:inmediatamente\s*)?(?:precedente|anterior)\s*.{1,100}\s*(?:subasta|remate)(?:,?\s*entre\s*las\s*\d{1,2}:\d{2}\s*y\s*(?:las\s*)?\d{1,2}:\d{2}\s*horas))/i,
        // vale vista dia inmediateante anterior al remate entre las [hora] y [hora].
        /vale\s*vista.{1,200}(fijado\s*el\s*\d{1,2}\s*(?:de\s*)?\w{1,}\s*(?:de\s*)?\d{2,}(?:,?\s*entre\s*\d{1,2}:\d{2}\s*y\s*\d{1,2}:\d{2}\s*horas))/i,
        // 
        /vale\s*vista.{1,200}(susceptible\s*de\s*ser\s*endosado\s*al\s*momento\s*de\s*la\s*subasta)/i,
        /vale\s*vista.{1,200}entrega\s*material\s*deber[áa]\s*verificarse\s*(el\s*d[ií]a\s*\w{1,}\s*inmediatamente\s*anterior\s*a\s*la\s*fecha\s*de\s*la\s*subasta(?:,?\s*entre\s*las\s*\d{1,2}:\d{2}\s*y\s*(?:las\s*)?\d{1,2}:\d{2}\s*horas)?)/i,
        /vale\s*vista.{1,200}(los\s*d[ií]as\s*martes\s*y\s*jueves,\s*anterior\s*a\s*la\s*realizaci[oó]n\s*de\s*la\s*subasta,\s*seg[uú]n\s*correspondiere,\s*entre\s*las\s*\d{1,2}:\d{2}\s*y\s*las\s*\d{1,2}:\d{2}\s*horas)/i,
        /vale\s*vista.{1,}(con\s*\d{1,2}\s*horas\s*de\s*antelaci[óo]n\s*a\s*la\s*subasta)/i,
        /vale\s*vista.{1,}?(los\s*d[ií]as\s*\w+\s*y\s*\w+.*?entre\s*las\s*\d{1,2}:\d{2}\s*y\s*(?:las\s*)?\d{1,2}:\d{2}\s*horas)/i,
        completoContexto(/(dos|tres|cuatro|cinco|seis|siete)\sdías\shábiles\s(antes)/i),
        // "a lo menos 3 días hábiles de anticipación a la fecha del remate" | "tres días hábiles de antelación a la subasta"
        // Solo vale si habla del vale vista/garantía (no de la publicación de avisos u otros trámites).
        // Va antes de los patrones genéricos "día anterior" para que no capture "el día anterior a este" (link de conexión).
        extractAnticipacionDiasHabiles,
        // Plazo general: "[a más tardar|hasta las H] [entre las H y H] del día [hábil] anterior a la subasta [, entre las H y H]"
        // cerca de la mención al vale vista (ver extractPlazoGeneral).
        extractPlazoGeneral,
        completoContexto(/día\s(lunes|martes|miércoles|jueves|viernes)\s(inmediatamente\s)?(anterior\s)(a\sla\sfecha\s)?(de\sla\ssubasta|del\sremate)/i),
        completoContexto(/(?:(?:veinticuatro|cuarenta y ocho|setenta y dos|noventa y seis)\s*horas(\s*[,a-zA-ZáéíóúñÑ-]+){1,8}\s*remate)/i),
        completoContexto(/hasta\s*el\s*día\s*(\w+)\s*de\s*la\s*semana\s*anterior/i),
        completoContexto(/(?<!:|.)\d{2}\s*horas(\s*[,a-zA-ZáéíóúñÑ-]+){1,12}\s*(subasta|remate)/i),
        completoContexto(/((día|dia)\s*(precedente|anterior))\s*(\s*[,a-zA-ZáéíóúñÑ-]+){1,12}\s*(subasta|remate)/i),
        completoContexto(/(?:un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s*día\s*(hábil(?:es)?\s*)?(?:[,a-zA-ZáéíóúñÑ-]+\s*){1,6}(inmediatamente\s*)?(anteriore?s?)/i),
        completo(/presentar\s*el\s*vale\s*vista\s*el\s*d[ií]a\s*(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\s*\d{1,2}\s*de\s*[a-zA-Záéíóú]{4,10}\s*de\s*\d{4}/i)
    ]
    /*
        /\d\s*días\s*hábiles(\s*[,a-zA-ZáéíóúñÑ-]+){1,12}\s*(subasta|remate)/i,
     */

    for (let entrada of regexDiaEntrega) {
        // Las entradas pueden ser: regex (grupo 1), completo(regex) (match entero) o una función que devuelve un match
        const esCompleto = entrada && entrada.completo === true;
        const regex = esCompleto ? entrada.re : entrada;
        const diaEntrega = typeof regex === 'function' ? regex(data) : data.match(regex);
        if (diaEntrega) {
            const resultado = (esCompleto ? diaEntrega[0] : diaEntrega[1])?.trim().replace(/[.,;]+$/, '');
            if (isDebug) {
                console.log("Econtrado con regex: ", regex, " y resultado: ", diaEntrega);
                console.log("Dia encontrado: ", resultado);
            }
            if (resultado) return resultado;
        }
    }
    return null;
}

// Plazo en formato corto para el Excel ("14hrs dia anterior", "3 dias antes", "Jueves anterior"...).
function extractDeliveryDay(data, isDebug = false) {
    return formatDiaEntrega(extractDeliveryDayRaw(data, isDebug));
}

module.exports = {extractDeliveryDay, extractDeliveryDayRaw}