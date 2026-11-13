module.exports = {
    // Mide TODOS los archivos de produccion, no solo los que algun test importa.
    // Sin esto, un archivo que ningun test toca es invisible en el reporte.
    collectCoverageFrom: [
        'src/**/*.js',
        'utils/**/*.js',
        '!src/**/test*.js',   // scripts de prueba manual
        '!src/**/*Test.js',
        '!src/electron/**',   // glue de UI (main/preload/renderer), dificil de testear en unitario
    ],
    coverageReporters: ['text-summary', 'lcov'],
    // Freno de mano: si la cobertura baja de estos pisos, jest falla.
    // Subirlos a medida que se agreguen tests.
    // OJO: "global" NO incluye los archivos que tienen umbral propio (los extractores),
    // por eso es mas bajo que el % del resumen (~38% vs ~45%).
    coverageThreshold: {
        global: { statements: 36, branches: 40, functions: 35, lines: 36 },
        './src/core/sources/economico/extractors/': { lines: 85 },
    },
};
