const { repairAccentItems, joinItems } = require('#utils/pdfTextItems.js');

// Items como los entrega pdfjs: cada carácter de la fuente principal mide 6 unidades
// (500/1000 em a tamaño 12) y las tildes vienen en otra fuente.
const Y = 700;
const item = (str, x, width, fontName = 'f1', y = Y) => ({ str, x, y, width, size: 12, fontName });
const accent = (str, x, width = 6) => item(str, x, width, 'f3');
const textOf = (items) => joinItems([items]);
const NO_WIDTHS = new Map(); // sin tabla de glifos se usa el ancho por defecto de 6 unidades

describe('repairAccentItems', () => {
    test('devuelve la tilde a su lugar cuando el hueco está dentro de la palabra ("m nimo")', () => {
        const items = [item('m nimo', 100, 36), accent('í', 106, 3.3), item(' ', 109.3, 30, 'f3')];
        expect(textOf(repairAccentItems(items, NO_WIDTHS))).toBe('mínimo');
    });

    test('con dos tildes en el mismo item pone cada una en su hueco', () => {
        const items = [item('t ngase pres nte', 100, 96), accent('é', 106), accent('é', 172)];
        expect(textOf(repairAccentItems(items, NO_WIDTHS))).toBe('téngase presénte');
    });

    test('la tilde que cae justo al final de una palabra queda pegada a ella', () => {
        // "notific" + espacio con el hueco de la tilde + "por"
        const items = [item('notific', 100, 42), item(' ', 142, 13.7), item('por', 155.7, 18), accent('ó', 142)];
        expect(textOf(repairAccentItems(items, NO_WIDTHS))).toBe('notificó por');
    });

    test('si el espacio siguiente era solo el hueco de la tilde, lo descarta', () => {
        const items = [item('ESTACI', 100, 36), item(' ', 136, 9.7), item('N CENTRAL', 145.7, 54), accent('Ó', 136.3, 9.3)];
        expect(textOf(repairAccentItems(items, NO_WIDTHS))).toBe('ESTACIÓN CENTRAL');
    });

    test('también reubica símbolos como el grado de "N°"', () => {
        const items = [item('N', 100, 6), item(' ', 106, 4.8), item('6423', 110.8, 24), accent('°', 106.2, 4.8)];
        expect(textOf(repairAccentItems(items, NO_WIDTHS))).toBe('N°6423');
    });

    test('no confunde el espacio de relleno que cae dentro de otro texto con un borde de palabra', () => {
        // El relleno que pdfjs deja tras la primera tilde termina justo donde cae la segunda.
        const items = [
            item('t ngase y acompa ado', 100, 120),
            accent('é', 106, 5.3),
            item(' ', 111.3, 84.7, 'f3'),
            accent('ñ', 196),
        ];
        expect(textOf(repairAccentItems(items, NO_WIDTHS))).toBe('téngase y acompañado');
    });

    test('una tilde que ya está en su lugar no se toca', () => {
        const items = [item('caf', 100, 18), accent('é', 118)];
        expect(repairAccentItems(items, NO_WIDTHS)).toEqual(items);
    });

    test('un texto sin tildes sueltas queda idéntico', () => {
        const items = [item('Santiago', 100, 48), item(' ', 148, 3), item('de', 151, 12)];
        expect(repairAccentItems(items, NO_WIDTHS)).toEqual(items);
    });

    test('si no encuentra dónde va la tilde la deja como estaba en vez de adivinar', () => {
        const items = [item('mensaje', 100, 42), accent('é', 300)];
        expect(repairAccentItems(items, NO_WIDTHS)).toEqual(items);
    });

    test('no modifica los items de entrada', () => {
        const items = [item('m nimo', 100, 36), accent('í', 106, 3.3)];
        const copy = JSON.parse(JSON.stringify(items));
        repairAccentItems(items, NO_WIDTHS);
        expect(items).toEqual(copy);
    });
});

describe('joinItems', () => {
    test('salta de línea cuando cambia la Y y no entre items de la misma línea', () => {
        const items = [item('Hola', 100, 24), item(' ', 124, 3), item('mundo', 127, 30), item('Segunda línea', 100, 70, 'f1', 680)];
        expect(textOf(items)).toBe('Hola mundo\nSegunda línea');
    });

    test('arrastra la Y entre páginas, como el algoritmo original', () => {
        const page1 = [item('fin de página', 100, 70)];
        const page2 = [item(' sigue', 170, 30)];
        expect(joinItems([page1, page2])).toBe('fin de página sigue');
    });
});
