// Limpia errores de tipeo frecuentes en los avisos de remate para que las regex de los
// extractores no fallen por detalles de redacción. Es idempotente y no cambia el significado.
//
// Casos reales vistos en economicos.cl:
//   "realización dela subasta"      -> "realización de la subasta"
//   "deberáentregarse"              -> "deberá entregarse"
//   "restituirásu garantía"         -> "restituirá su garantía"
//   espacios duros (&nbsp;) y saltos de línea dentro de la frase
function normalizeAviso(texto) {
    if (!texto || typeof texto !== 'string') return texto;
    return texto
        .replace(/[   ]/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        // "dela"/"delos"/"delas" pegados (la palabra suelta "dela" no existe en español)
        .replace(/\bdela\b/gi, m => (m[0] === 'D' ? 'De la' : 'de la'))
        .replace(/\bdelas\b/gi, m => (m[0] === 'D' ? 'De las' : 'de las'))
        // futuro con tilde pegado a la palabra siguiente: "deberáentregarse", "restituirásu"
        .replace(/\b(deber[áa]|restituir[áa]|presentar[áa])(?=[a-záéíóúñ]{2,})/gi, '$1 ')
        .replace(/\s+/g, ' ')
        .trim();
}

module.exports = { normalizeAviso };
