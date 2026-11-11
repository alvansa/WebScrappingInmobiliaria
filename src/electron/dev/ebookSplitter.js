// ebookSplitter.js — herramienta de desarrollo.
//
// Descompone el "ebook" de una causa (el PDF completo que genera la OJV, con portada
// y tabla de contenidos) en los documentos que lo forman: un escrito, una
// resolución, un certificado, etc. Cada parte trae el texto tal como lo entregaría
// ProcesarBoletin.convertPdfToText si ese documento se hubiera descargado solo, para
// poder pasarla por el mismo procesamiento que usa pjud.
//
// El flujo de producción NO usa el ebook (se descargan los documentos de a uno);
// esto solo sirve para probar los extractores con documentos reales.

const fs = require('fs');
const pdfjsLib = require('pdfjs-dist/legacy/build/pdf.js');
const { readPageItems, joinItems } = require('#utils/pdfTextItems.js');

// Mismo orden de preferencia que selectCuaderno() de consultaCausaPlay.js.
const CUADERNOS_AUTO = ['Apremio', 'Concursal', 'Principal'];

const REGEX_ENTRADA_TOC = /^(\d+(?:\.\d+)+)\.\s+(.+?)\s+-\s+(\d{2}\/\d{2}\/\d{4})\s+\(Folio\s+(\d+)\)\s+(\d+)$/;
const REGEX_CUADERNO_TOC = /^(\d+)\.\s+(.+?)\s+(\d+)$/;
const REGEX_PAGINA_IMPRESA = /^P[aá]gina\s+(\d+)$/i;

/* ------------------------------------------------------------------ */
/*  Lectura del PDF                                                    */
/* ------------------------------------------------------------------ */

// Devuelve las páginas del PDF como listas de items. Es la misma lectura y la misma
// unión de texto que usa ProcesarBoletin.pdfToTextPdfParse (utils/pdfTextItems.js).
async function readPagesItems(filePath) {
    const data = new Uint8Array(fs.readFileSync(filePath));
    const doc = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;

    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
        pages.push(await readPageItems(await doc.getPage(i), pdfjsLib));
    }
    return pages;
}

/* ------------------------------------------------------------------ */
/*  Portada y tabla de contenidos                                      */
/* ------------------------------------------------------------------ */

function parseCover(coverText) {
    const lines = coverText.split('\n').map((l) => l.trim()).filter(Boolean);
    const after = (label) => {
        const index = lines.findIndex((l) => l.toLowerCase() === label.toLowerCase());
        return index >= 0 ? lines[index + 1] || null : null;
    };
    return {
        tribunal: lines[0] || null,
        rol: after('ROL:'),
        caratulado: after('Caratulado:'),
        procedimiento: after('Procedimiento:'),
        materia: after('Materia:'),
    };
}

// Lee las páginas de la tabla de contenidos (las que parten con ese título).
// Devuelve las entradas, los cuadernos y el índice de la última página del TOC.
function parseToc(pagesText) {
    const first = pagesText.findIndex((t) => /^\s*Tabla de contenidos/i.test(t));
    if (first === -1) {
        return { entries: [], cuadernos: {}, lastPage: -1, unparsed: [] };
    }

    let lastPage = first;
    while (lastPage + 1 < pagesText.length && /^\s*Tabla de contenidos/i.test(pagesText[lastPage + 1])) {
        lastPage++;
    }

    const entries = [];
    const cuadernos = {};
    const unparsed = [];
    for (let p = first; p <= lastPage; p++) {
        for (const raw of pagesText[p].split('\n')) {
            const line = raw.trim();
            if (!line || /^Tabla de contenidos/i.test(line)) continue;

            const entry = line.match(REGEX_ENTRADA_TOC);
            if (entry) {
                const [, numero, titulo, fecha, folio, pagina] = entry;
                entries.push({
                    numero,
                    cuadernoNumero: numero.split('.')[0],
                    titulo,
                    fecha,
                    folio: Number(folio),
                    paginaImpresa: Number(pagina),
                });
                continue;
            }
            const cuaderno = line.match(REGEX_CUADERNO_TOC);
            if (cuaderno) {
                cuadernos[cuaderno[1]] = cuaderno[2];
                continue;
            }
            if (/^\d+(\.\d+)+\./.test(line)) unparsed.push(line);
        }
    }
    return { entries, cuadernos, lastPage, unparsed };
}

/* ------------------------------------------------------------------ */
/*  División en partes                                                 */
/* ------------------------------------------------------------------ */

// "Página N" aparece como línea propia, al inicio o al final de la página.
function printedPageNumber(pageText) {
    const lines = pageText.split('\n').map((l) => l.trim()).filter(Boolean);
    for (const line of [lines[0], lines[lines.length - 1]]) {
        const match = line && line.match(REGEX_PAGINA_IMPRESA);
        if (match) return Number(match[1]);
    }
    return null;
}

function median(numbers) {
    const sorted = [...numbers].sort((a, b) => a - b);
    return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
}

// pagesItems: salida de readPagesItems. Es una función pura para poder probarla
// sin tener un PDF.
function splitEbook(pagesItems) {
    const warnings = [];
    const pagesText = pagesItems.map((items) => joinItems([items]));

    const cover = parseCover(pagesText[0] || '');
    const toc = parseToc(pagesText);
    if (toc.entries.length === 0) {
        throw new Error('No se encontró la tabla de contenidos: ¿es el ebook de una causa de la OJV?');
    }
    for (const line of toc.unparsed) {
        warnings.push(`Línea del índice sin interpretar: "${line}"`);
    }

    // Número impreso en el pie -> índice real de la página en el PDF.
    const printedToIndex = new Map();
    for (let i = toc.lastPage + 1; i < pagesText.length; i++) {
        const printed = printedPageNumber(pagesText[i]);
        if (printed !== null && !printedToIndex.has(printed)) printedToIndex.set(printed, i);
    }
    const offset = median([...printedToIndex].map(([printed, index]) => index - printed));

    const starts = toc.entries.map((entry) => {
        const found = printedToIndex.get(entry.paginaImpresa);
        if (found !== undefined) return found;
        warnings.push(`No se halló la página impresa ${entry.paginaImpresa} (${entry.numero}); se estimó por desplazamiento.`);
        return Math.min(entry.paginaImpresa + offset, pagesItems.length - 1);
    });

    const parts = toc.entries.map((entry, i) => {
        const start = starts[i];
        const nextStart = i + 1 < starts.length ? starts[i + 1] : pagesItems.length;
        const end = Math.max(start, nextStart - 1);
        return {
            ...entry,
            cuaderno: toc.cuadernos[entry.cuadernoNumero] || `Cuaderno ${entry.cuadernoNumero}`,
            paginas: [start + 1, end + 1], // 1-based, como se ve en el visor
            text: joinItems(pagesItems.slice(start, end + 1)),
        };
    });

    return { cover, parts, warnings };
}

async function readEbook(filePath) {
    return splitEbook(await readPagesItems(filePath));
}

/* ------------------------------------------------------------------ */
/*  Selección y orden                                                  */
/* ------------------------------------------------------------------ */

// cuaderno: 'auto' (Apremio > Concursal > Principal, como el scraper), 'todos'/'' o
// un texto que debe estar contenido en el nombre del cuaderno.
// newestFirst: ordena por folio descendente, que es como se recorre la tabla Historia.
function selectParts(parts, { cuaderno = 'auto', newestFirst = true } = {}) {
    const nombres = new Map(); // numero -> nombre, en orden de aparición
    for (const part of parts) nombres.set(part.cuadernoNumero, part.cuaderno);

    let selected = parts;
    let cuadernoElegido = 'todos';
    const filtro = (cuaderno || 'todos').trim().toLowerCase();

    if (filtro === 'auto') {
        for (const buscado of CUADERNOS_AUTO) {
            const hallado = [...nombres].find(([, nombre]) => nombre.includes(buscado));
            if (hallado) {
                selected = parts.filter((p) => p.cuadernoNumero === hallado[0]);
                cuadernoElegido = hallado[1];
                break;
            }
        }
    } else if (filtro !== 'todos') {
        selected = parts.filter((p) => p.cuaderno.toLowerCase().includes(filtro));
        cuadernoElegido = cuaderno.trim();
    }

    // Los folios reinician en cada cuaderno, así que primero se agrupa por cuaderno.
    const sorted = [...selected].sort(
        (a, b) =>
            Number(a.cuadernoNumero) - Number(b.cuadernoNumero) ||
            (newestFirst ? b.folio - a.folio : a.folio - b.folio),
    );
    return { parts: sorted, cuaderno: cuadernoElegido };
}

module.exports = { readEbook, readPagesItems, splitEbook, selectParts, parseToc, parseCover, joinItems };
