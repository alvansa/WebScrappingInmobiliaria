// Convierte el plazo del vale vista tal como viene en el aviso a un formato corto para el Excel:
//   "hasta las 14:00 horas del día hábil anterior a la subasta"       -> "14hrs dia anterior"
//   "entre las 8:30 y las 9:30 horas del día anterior a la subasta"   -> "9:30 dia anterior"
//   "con a lo menos 3 días hábiles de anticipación al remate"         -> "3 dias antes"
//   "veinticuatro horas de anticipación a la fecha fijada ..."        -> "24hrs antes"
//   "los días lunes o miércoles anterior a la subasta, entre 10 y 14" -> "14hrs lunes o miercoles anterior"
//   "día jueves inmediatamente anterior a la fecha de la subasta"     -> "Jueves anterior"
// Reglas: si el aviso da un rango horario ("entre las 10 y las 12") se anota la hora de cierre (la última).
// Hora entera -> "14hrs"; con minutos -> "9:30". Sin tildes. Si no se reconoce nada se devuelve el texto original.

const NUMERO_PALABRA = {
    un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
    veinticuatro: 24, 'cuarenta y ocho': 48, 'setenta y dos': 72, 'noventa y seis': 96,
};
const NUM = String.raw`\d{1,3}|veinticuatro|cuarenta y ocho|setenta y dos|noventa y seis|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez`;
const SEMANA = 'lunes|martes|miercoles|jueves|viernes|sabado';
const MESES = 'enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre';
const ANTICIPACION = String.raw`(?:de\s+)?(?:anticipacion|antelacion|antes)`;

const sinTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const aNumero = (n) => (/^\d+$/.test(n) ? Number(n) : NUMERO_PALABRA[n]);
const hora = (h, m) => (m && Number(m) !== 0 ? `${Number(h)}:${m}` : `${Number(h)}hrs`);

function horaLimite(t) {
    // "hasta las 14:00 horas" | "a más tardar a las 12 hrs"
    let m = t.match(/(?:hasta|a mas tardar(?: a)?)\s+(?:las\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(?:horas|hrs)/);
    if (m) return hora(m[1], m[2]);
    // rango "entre las 10:00 y las 12:30 horas": se toma la hora de cierre
    m = t.match(/entre\s+(?:las\s+)?\d{1,2}(?:[:.]\d{2})?\s*(?:horas|hrs)?\s*y\s+(?:las\s+)?(\d{1,2})(?:[:.](\d{2}))?/);
    if (m) return hora(m[1], m[2]);
    return null;
}

function anticipacion(t) {
    let m = t.match(new RegExp(String.raw`\b(${NUM})\s+horas\s+${ANTICIPACION}\b`));
    if (m) return `${aNumero(m[1])}hrs antes`;
    m = t.match(new RegExp(String.raw`\b(${NUM})\s+dias?\s+(?:habil(?:es)?\s+)?${ANTICIPACION}\b`));
    if (m) {
        const n = aNumero(m[1]);
        return `${n} ${n === 1 ? 'dia' : 'dias'} antes`;
    }
    return null;
}

function fecha(t) {
    const m = t.match(new RegExp(String.raw`(?:\b(${SEMANA})\s+)?\b(\d{1,2})\s+(?:de\s+)?(${MESES})(?:\s+(?:de|del)?\s*(\d{4}))?`));
    if (!m) return null;
    return [m[1], String(Number(m[2])), m[3], m[4]].filter(Boolean).join(' ');
}

function diasSemana(t) {
    if (!/\banteriore?s?\b/.test(t)) return null;
    const dias = [...new Set(t.match(new RegExp(String.raw`\b(?:${SEMANA})\b`, 'g')) || [])];
    return dias.length ? `${dias.join(' o ')} anterior` : null;
}

function formatDiaEntrega(texto) {
    if (!texto || typeof texto !== 'string') return texto;
    const t = sinTildes(texto.toLowerCase()).replace(/\s+/g, ' ');

    let dia = null;
    const antes = anticipacion(t);
    if (antes) return antes; // "3 dias antes" / "72hrs antes" no llevan hora de cierre

    dia = fecha(t) || diasSemana(t);
    if (!dia && /\bdia\s+(?:habil\s+)?(?:inmediatamente\s+)?(?:anterior|precedente)\b|\banterior\b/.test(t)) dia = 'dia anterior';
    if (!dia && /\bmismo\s+dia\b|\bdia\s+(?:fijado|senalado|señalado)\b/.test(t)) dia = 'mismo dia';
    if (!dia) return texto;

    const h = horaLimite(t);
    const resultado = h ? `${h} ${dia}` : dia;
    // Solo se capitaliza cuando empieza con el día de la semana ("Jueves anterior")
    return new RegExp(`^(?:${SEMANA})\\b`).test(resultado) ? resultado[0].toUpperCase() + resultado.slice(1) : resultado;
}

module.exports = { formatDiaEntrega };
