const { splitEbook, selectParts, parseToc, parseCover } = require('#src/electron/dev/ebookSplitter.js');

// Una página del PDF es una lista de items { str, y }; cada línea queda en su propia Y.
function page(...lines) {
    return lines.map((str, i) => ({ str, y: 1000 - i * 10 }));
}

// Ebook mínimo con la misma estructura que el de la OJV: portada, TOC y documentos
// con el pie "Página N".
function buildEbook() {
    return [
        page('9º Juzgado Civil de Santiago', 'Litigantes', 'ROL:', 'C-1-2023 ', 'Caratulado:', 'BANCO/PEREZ', 'Procedimiento:', 'Ejecutivo', 'Materia:', 'Cobro'),
        page(
            'Tabla de contenidos',
            '1. Principal 1',
            '1.1. Escrito: Ingreso demanda - 17/07/2023 (Folio 1) 1',
            '2. Apremio Ejecutivo Obligación de Dar 2',
            '2.1. Resolución: Mero trámite - 30/10/2024 (Folio 2) 2',
            '2.1.1. Escrito: Presenta bases - 28/10/2024 (Folio 1) 3',
        ),
        page('texto de la demanda', 'Página 1'),
        page('NOMENCLATURA : Mero trámite', 'Página 2'),
        page('Página 3', 'texto de las bases', 'mínimo $50.000.000'),
        page('segunda hoja de las bases', 'Página 4'),
    ];
}

describe('parseToc', () => {
    test('lee cuadernos y entradas con folio y página', () => {
        const pagesText = [
            'portada',
            'Tabla de contenidos\n1. Principal 1\n1.1. Escrito: Ingreso demanda - 17/07/2023 (Folio 1) 1\n2. Apremio 2\n2.1.1. Escrito: X - 28/10/2024 (Folio 7) 3',
        ];
        const toc = parseToc(pagesText);
        expect(toc.cuadernos).toEqual({ 1: 'Principal', 2: 'Apremio' });
        expect(toc.entries).toHaveLength(2);
        expect(toc.entries[1]).toMatchObject({ numero: '2.1.1', cuadernoNumero: '2', folio: 7, fecha: '28/10/2024', paginaImpresa: 3 });
    });

    test('avisa de las líneas del índice que no logra interpretar', () => {
        const toc = parseToc(['Tabla de contenidos\n1.1. Entrada rara sin fecha ni folio 3']);
        expect(toc.entries).toHaveLength(0);
        expect(toc.unparsed).toHaveLength(1);
    });
});

describe('parseCover', () => {
    test('obtiene tribunal, rol y caratulado', () => {
        const cover = parseCover('9º Juzgado Civil de Santiago\nROL:\nC-1-2023 \nCaratulado:\nBANCO/PEREZ');
        expect(cover).toMatchObject({ tribunal: '9º Juzgado Civil de Santiago', rol: 'C-1-2023', caratulado: 'BANCO/PEREZ' });
    });
});

describe('splitEbook', () => {
    test('corta el ebook en un documento por entrada del índice', () => {
        const { cover, parts, warnings } = splitEbook(buildEbook());
        expect(warnings).toEqual([]);
        expect(cover.rol).toBe('C-1-2023');
        expect(parts.map((p) => p.numero)).toEqual(['1.1', '2.1', '2.1.1']);
        expect(parts[0].cuaderno).toBe('Principal');
        expect(parts[2].cuaderno).toBe('Apremio Ejecutivo Obligación de Dar');
    });

    test('cada documento abarca desde su página hasta antes del siguiente (páginas 1-based del PDF)', () => {
        const { parts } = splitEbook(buildEbook());
        expect(parts.map((p) => p.paginas)).toEqual([[3, 3], [4, 4], [5, 6]]);
    });

    test('el texto de un documento de varias páginas las incluye todas', () => {
        const { parts } = splitEbook(buildEbook());
        expect(parts[2].text).toContain('texto de las bases');
        expect(parts[2].text).toContain('segunda hoja de las bases');
        expect(parts[1].text).not.toContain('bases');
    });

    test('falla con un mensaje claro si no hay tabla de contenidos', () => {
        expect(() => splitEbook([page('portada'), page('otra cosa')])).toThrow(/tabla de contenidos/i);
    });
});

describe('selectParts', () => {
    const { parts } = splitEbook(buildEbook());

    test('auto elige el cuaderno de apremio, como el scraper', () => {
        const selected = selectParts(parts, { cuaderno: 'auto' });
        expect(selected.cuaderno).toBe('Apremio Ejecutivo Obligación de Dar');
        expect(selected.parts.map((p) => p.numero)).toEqual(['2.1', '2.1.1']);
    });

    test('ordena por folio: descendente por defecto y ascendente si se pide', () => {
        expect(selectParts(parts, { cuaderno: 'auto' }).parts.map((p) => p.folio)).toEqual([2, 1]);
        expect(selectParts(parts, { cuaderno: 'auto', newestFirst: false }).parts.map((p) => p.folio)).toEqual([1, 2]);
    });

    test('todos mantiene los cuadernos agrupados aunque los folios se repitan', () => {
        const selected = selectParts(parts, { cuaderno: 'todos', newestFirst: false });
        expect(selected.parts.map((p) => p.numero)).toEqual(['1.1', '2.1.1', '2.1']);
    });

    test('un texto filtra por el nombre del cuaderno', () => {
        expect(selectParts(parts, { cuaderno: 'principal' }).parts.map((p) => p.numero)).toEqual(['1.1']);
    });
});
