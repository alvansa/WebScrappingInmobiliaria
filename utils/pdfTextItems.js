// pdfTextItems.js — lectura de texto de páginas PDF con pdfjs-dist.
//
// Los PDFs que genera la propia OJV (resoluciones, actuaciones, certificados del
// tribunal) dibujan las letras con tilde en una fuente distinta: en el texto principal
// queda un hueco y la letra acentuada viene como un item aparte, después de la línea.
// pdfjs deja el hueco como un espacio y el acento al final, así que "mínimo" sale
// como "m nimo" + "í". repairAccentItems vuelve a poner cada letra en su lugar.

// Un item de un solo carácter no ASCII (á, ñ, °, “…): lo que la OJV dibuja aparte.
const ACCENT_CHAR = /^[^\s\p{ASCII}]$/u;

const FALLBACK_GLYPH_WIDTH = 500; // milésimas de em, solo si la fuente no informó el glifo
const BOUNDARY_TOLERANCE = 1.5; // unidades de página para decir "la tilde cae justo en este borde"
const MAX_DISTANCE = 4; // unidades de página entre la tilde y el hueco elegido dentro de un item
const SCALE_RANGE = [0.85, 1.15]; // tolerancia de la estimación de ancho del texto
const SAME_LINE = 0.5; // diferencia máxima de Y para considerar dos items en la misma línea

// Lee una página como lista de { str, x, y, width, size, fontName } con las tildes
// ya corregidas. `pdfjsLib` se recibe para poder leer los anchos de los glifos.
async function readPageItems(page, pdfjsLib) {
    const content = await page.getTextContent();
    const items = content.items.map((item) => ({
        str: item.str,
        x: item.transform[4],
        y: item.transform[5],
        width: item.width,
        size: Math.hypot(item.transform[0], item.transform[1]),
        fontName: item.fontName,
    }));

    // Solo se consultan los glifos cuando hay tildes sueltas (el caso normal no paga el costo).
    if (!items.some((item) => ACCENT_CHAR.test(item.str))) return items;
    return repairAccentItems(items, await readGlyphWidths(page, pdfjsLib));
}

// Mapa fuente -> (carácter -> ancho en milésimas de em), sacado de las operaciones de dibujo de texto.
async function readGlyphWidths(page, pdfjsLib) {
    const { OPS } = pdfjsLib;
    const operators = await page.getOperatorList();
    const widths = new Map();
    let currentFont = null;

    operators.fnArray.forEach((fn, index) => {
        const args = operators.argsArray[index];
        if (fn === OPS.setFont) {
            currentFont = args[0];
        } else if (fn === OPS.showText && currentFont) {
            if (!widths.has(currentFont)) widths.set(currentFont, new Map());
            const fontWidths = widths.get(currentFont);
            for (const glyph of args[0]) {
                if (glyph && typeof glyph.unicode === 'string' && typeof glyph.width === 'number') {
                    fontWidths.set(glyph.unicode, glyph.width);
                }
            }
        }
    });
    return widths;
}

const isBlank = (item) => item.str.trim() === '';

function sameLine(a, b) {
    return Math.abs(a.y - b.y) < SAME_LINE;
}

// Una tilde "suelta" es la que se dibujó fuera de orden: su X cae antes del final de
// lo que ya se escribió en esa línea. Las que están en su lugar no se tocan.
function isDetachedAccent(items, index) {
    const accent = items[index];
    if (!ACCENT_CHAR.test(accent.str)) return false;
    for (let j = index - 1; j >= 0; j--) {
        const previous = items[j];
        if (!sameLine(previous, accent)) return false;
        if (isBlank(previous) || ACCENT_CHAR.test(previous.str)) continue;
        return previous.x + previous.width - accent.x > BOUNDARY_TOLERANCE;
    }
    return false;
}

// Devuelve los items con las tildes sueltas reubicadas. Si una tilde no se puede
// ubicar con seguridad se deja donde estaba (el comportamiento anterior).
function repairAccentItems(items, glyphWidths) {
    const result = items.map((item) => ({ ...item }));
    const detached = result.map((_, index) => index).filter((index) => isDetachedAccent(result, index));

    const removed = new Set();
    const after = new Map(); // índice del item -> tildes que van justo después
    const before = new Map(); // índice del item -> tildes que van justo antes
    const insideHost = new Map(); // índice del item -> índices de tildes que van dentro de su texto

    // pdfjs deja un espacio de relleno (misma fuente) detrás de cada tilde suelta.
    const dropFillers = (accentIndex) => {
        const font = result[accentIndex].fontName;
        for (let k = accentIndex + 1; k < result.length && isBlank(result[k]) && result[k].fontName === font; k++) {
            removed.add(k);
        }
    };

    for (const index of detached) {
        const accent = result[index];
        const sameLineItems = result
            .map((item, i) => ({ item, i }))
            .filter(({ item, i }) => sameLine(item, accent) && !removed.has(i) && !ACCENT_CHAR.test(item.str) && item.width > 0);
        // Un espacio que cae dentro del texto de otro item es relleno de pdfjs, no un borde real.
        const lineItems = sameLineItems.filter(({ item }) =>
            !isBlank(item) || !sameLineItems.some(({ item: other }) => !isBlank(other) && other.x < item.x - 0.5 && item.x < other.x + other.width - 0.5));

        if (placeAtBoundary(lineItems, accent, index, after, before, removed, result)) {
            removed.add(index);
            dropFillers(index);
            continue;
        }

        const containing = lineItems.filter(({ item }) => !isBlank(item) && item.str.length > 1 && accent.x > item.x && accent.x < item.x + item.width);
        if (containing.length === 1) {
            if (!insideHost.has(containing[0].i)) insideHost.set(containing[0].i, []);
            insideHost.get(containing[0].i).push(index);
        }
    }

    for (const [hostIndex, accentIndexes] of insideHost) {
        const placed = placeInsideItem(result[hostIndex], accentIndexes.map((i) => result[i]), glyphWidths);
        for (const position of placed) {
            removed.add(accentIndexes[position]);
            dropFillers(accentIndexes[position]);
        }
    }

    const output = [];
    result.forEach((item, index) => {
        if (before.has(index)) output.push(...before.get(index));
        if (!removed.has(index)) output.push(item);
        if (after.has(index)) output.push(...after.get(index));
    });
    return output;
}

// La tilde cae justo donde termina un item (o donde empieza el siguiente): va entre ambos.
// Si el item siguiente es un espacio del ancho de la tilde, era solo el hueco: se descarta.
function placeAtBoundary(lineItems, accent, accentIndex, after, before, removed, items) {
    const closest = (distanceOf) => lineItems
        .map(({ item, i }) => ({ i, item, distance: distanceOf(item) }))
        .filter(({ i, distance }) => distance <= BOUNDARY_TOLERANCE && i !== accentIndex)
        // ante un empate se prefiere el item con texto sobre un espacio
        .sort((a, b) => a.distance - b.distance || Number(isBlank(a.item)) - Number(isBlank(b.item)))[0];

    const end = closest((item) => Math.abs(item.x + item.width - accent.x));
    if (end) {
        if (!after.has(end.i)) after.set(end.i, []);
        after.get(end.i).push({ ...accent });

        const gap = items[end.i + 1];
        if (gap && isBlank(gap) && sameLine(gap, accent) && Math.abs(gap.x - accent.x) <= BOUNDARY_TOLERANCE
            && Math.abs(gap.width - accent.width) <= BOUNDARY_TOLERANCE) {
            removed.add(end.i + 1);
        }
        return true;
    }

    const start = closest((item) => Math.abs(item.x - accent.x));
    if (start) {
        if (!before.has(start.i)) before.set(start.i, []);
        before.get(start.i).push({ ...accent });
        return true;
    }
    return false;
}

// Las tildes caen en medio de un item: cada una ocupa el espacio que dejó su hueco dentro del
// texto. Modifica host.str y devuelve las posiciones (dentro de `accents`) que logró colocar.
function placeInsideItem(host, accents, glyphWidths) {
    const fontWidths = glyphWidths.get(host.fontName);
    const chars = [...host.str];

    // Posición X estimada de cada carácter, calibrada con el ancho real del item.
    const offsets = [];
    let total = 0;
    for (const char of chars) {
        offsets.push(total);
        total += ((fontWidths && fontWidths.get(char)) || FALLBACK_GLYPH_WIDTH) * host.size / 1000;
    }
    const scale = total > 0 ? host.width / total : 0;
    if (scale < SCALE_RANGE[0] || scale > SCALE_RANGE[1]) return [];

    // El hueco es un espacio pegado a algún carácter que no es espacio.
    const candidates = chars
        .map((char, i) => ({ char, i }))
        .filter(({ char, i }) => char === ' ' && ((chars[i - 1] || ' ') !== ' ' || (chars[i + 1] || ' ') !== ' '))
        .map(({ i }) => ({ i, x: host.x + offsets[i] * scale }));

    // Las tildes y los huecos mantienen el mismo orden de izquierda a derecha.
    const ordered = accents.map((accent, position) => ({ accent, position })).sort((a, b) => a.accent.x - b.accent.x);
    const assignment = matchInOrder(ordered.map(({ accent }) => accent.x), candidates.map(({ x }) => x));

    const placed = [];
    assignment.forEach((candidate, n) => {
        if (candidate === -1) return;
        chars[candidates[candidate].i] = ordered[n].accent.str;
        placed.push(ordered[n].position);
    });
    host.str = chars.join('');
    return placed;
}

// Empareja cada tilde (xs de las tildes) con un hueco (xs de los huecos) conservando el orden
// y minimizando la distancia total. Devuelve, por tilde, el índice del hueco o -1 si ninguno
// queda a menos de MAX_DISTANCE.
function matchInOrder(accentXs, gapXs) {
    const n = accentXs.length;
    const m = gapXs.length;
    // best[i][j]: costo mínimo de resolver las primeras i tildes usando los primeros j huecos.
    const best = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    const choice = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(null));
    const UNMATCHED = MAX_DISTANCE + 1;

    for (let i = 1; i <= n; i++) {
        for (let j = 0; j <= m; j++) {
            let cost = best[i - 1][j] + UNMATCHED; // la tilde queda sin ubicar
            let pick = 'skip';
            if (j > 0) {
                const distance = Math.abs(accentXs[i - 1] - gapXs[j - 1]);
                if (distance <= MAX_DISTANCE && best[i - 1][j - 1] + distance < cost) {
                    cost = best[i - 1][j - 1] + distance;
                    pick = 'match';
                }
                if (best[i][j - 1] <= cost) {
                    cost = best[i][j - 1];
                    pick = 'left';
                }
            }
            best[i][j] = cost;
            choice[i][j] = pick;
        }
    }

    const result = new Array(n).fill(-1);
    let i = n;
    let j = m;
    while (i > 0) {
        const pick = choice[i][j];
        if (pick === 'match') {
            result[i - 1] = j - 1;
            i--;
            j--;
        } else if (pick === 'left') {
            j--;
        } else {
            i--;
        }
    }
    return result;
}

// Une las páginas con la regla de saltos de línea de siempre: salto cuando cambia la Y.
function joinItems(pagesItems) {
    let text = '';
    let lastY = null;
    for (const items of pagesItems) {
        for (const item of items) {
            text += (lastY !== null && lastY !== item.y ? '\n' : '') + item.str;
            lastY = item.y;
        }
    }
    return text;
}

module.exports = { readPageItems, repairAccentItems, joinItems };
