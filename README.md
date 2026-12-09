# InfoRemates

Aplicación de escritorio que reúne en una sola planilla Excel la información de remates judiciales de propiedades en Chile. Esa información antes se buscaba a mano en distintos sitios web y se extraía leyendo documentos legales en PDF.

Reemplaza aproximadamente 15 a 20 horas semanales de trabajo manual.

## Contexto

InfoRemates nació dentro de una empresa del rubro inmobiliario, a partir de un proceso manual y repetitivo: revisar a diario publicaciones y causas judiciales, leer resoluciones en PDF y llevar los datos a una planilla de seguimiento.

Fue planificado, desarrollado y se mantiene de forma individual, con desarrollo continuo desde noviembre de 2024 y retroalimentación directa de sus usuarios.

## Qué hace

La ventana principal ofrece estas herramientas:

| Herramienta | Descripción |
|---|---|
| **Buscar remate** | Busca remates en un rango de fechas, desde las fuentes que se elijan, y genera un Excel con más de 50 columnas por remate. |
| **Consulta de causa única** | Consulta una causa puntual indicando corte, tribunal, rol y año. |
| **Completar información de Excel** | Completa con datos de las fuentes las filas de un Excel existente. |
| **Comprobar deuda** | Busca remates que habían sido descartados por deuda, a partir de un Excel y una fecha límite. |
| **Ladrillero** | Utilidad auxiliar que revisa movimiento en causas marcadas a partir de un spreadSheet |

## Cómo funciona

```mermaid
flowchart LR
    subgraph Fuentes
        PJUD
        Emol[Emol / Economicos]
        Liquidaciones (boletineconcursal.cl)
    end
    subgraph Enriquecimiento
        Sheets[Planilla de seguimiento]
        SII[Mapas SII]
        DI[DataInmobiliaria]
    end
    Fuentes --> Orq[Orquestador]
    Orq --> Enriquecimiento
    Enriquecimiento --> Excel[Exportador Excel]
```

El flujo está separado en tres tipos de componentes intercambiables que implementa cada módulo:

- **Fuentes (`sources`)**: obtienen los remates desde un sitio y los convierten al modelo común `Caso`.
- **Enriquecedores (`enrichers`)**: completan cada caso con datos de otros sistemas.
  - *Planilla de seguimiento*: lee en modo solo lectura una planilla de Google Sheets y la cruza con los casos nuevos.
  - *Mapas SII*: datos del visor cartográfico del SII.
  - *DataInmobiliaria*: metros útiles y de terreno, y enlaces al mapa y a la ficha del inmueble.
- **Exportador (`exporters`)**: genera el Excel final.

El **orquestador** ([auctionScraperOrchestator.js](src/core/scrapeAuction/auctionScraperOrchestator.js)) recibe las fuentes, los enriquecedores y el exportador por constructor. Ejecuta solo las fuentes seleccionadas por el usuario, tolera que una falle sin detener las demás y reintenta las búsquedas cuando el resultado es incompleto.

### Datos extraídos de los PDF

Las resoluciones y publicaciones judiciales se procesan con extractores específicos en [src/pdfProcess/extractors](src/pdfProcess/extractors): dirección, comuna, rol de la propiedad, avalúo fiscal, monto mínimo, porcentaje, tipo de derecho, formato de entrega, año de compra, banco hipotecario y deuda hipotecaria o por pagaré.

## Fuentes

| Fuente | Estado |
|---|---|
| Poder Judicial (PJUD) | Operativa. Usa Playwright. |
| Emol (Economicos) | Operativa. |
| Liquidaciones (Boletín Concursal) | Operativa. |
| Capital Remates | Implementada, descartado el desarrollo por informacion no relevante o poco precisa |
| Macal | Pendiente. Se implemteno hasta que macal.cl realizo un cambio, solo reserva su lugar en la arquitectura. |
| Públicos y Legales | Pendiente. Implementado pero descartado por poca o nula informacion web |

## Stack

Electron 33 · Node.js 22 · Playwright · Puppeteer · axios y cheerio · pdf.js y pdf-parse · googleapis · xlsx · winston · joi · Jest · ESLint y Prettier · GitHub Actions

## Desarrollo

### Requisitos

- Node.js 22
- Un archivo `credentials.json` (cliente OAuth de escritorio de Google) en `src/core/enrichers/spreadSheet/`, ignorado por git. En el primer uso se abre el inicio de sesión de Google y el token queda guardado en `~/Documents/infoRemates/token.json`.

### Instalación y configuración

```bash
npm install
cp .env.example .env
```

Completa `.env` con los valores indicados en [.env.example](.env.example). Si aparecen errores de módulos nativos, ejecuta `npx electron-rebuild`.

### Ejecución

| Comando | Qué hace |
|---|---|
| `npm start` | Inicia la aplicación. |
| `npm run dev` | Modo desarrollo, con herramientas de prueba. |
| `npm run start:test` | Modo test. |
| `npm run empty` | Genera un Excel vacío, para comprobar el flujo sin consultar las fuentes. |

### Pruebas

```bash
npm test                 # todas
npm run test:unit        # unitarias
npm run test:functional  # funcionales: consultan sitios reales
npm run test:ci          # con reporte de cobertura
```

Hay 579 pruebas automatizadas en 22 suites, con cobertura aproximada del 48 %. Las pruebas funcionales dependen de sitios externos y pueden fallar si una fuente cambia o bloquea el acceso.

### Generar el instalador

```bash
npm run makeWindows
npm run makeMac
```

El script `prepare-browsers` incluye en el instalador el navegador de Playwright, para que la aplicación funcione sin instalar nada más. El instalador contiene la configuración interna necesaria y se entrega de forma privada a los usuarios, por eso este repositorio no publica binarios.

## Mantenimiento y cambios en las fuentes

Como la aplicación depende de sitios de terceros, buena parte del mantenimiento consiste en adaptarse a sus cambios:

- **Julio y agosto de 2026**: refactor a la arquitectura de fuentes, enriquecedores y exportador, y migración de PJUD de Puppeteer a Playwright. Los documentos del PJUD se descargan uno a uno y se procesan con extractores específicos.
- **Emol (Economicos)** cambió la estructura de sus URLs y bloquea los proxies de datacenter (HTTP 403). La consulta se hace directamente, con proxy solo como respaldo (`ECONOMICOS_PROXY_MODE`).
- **DataInmobiliaria** restringió el acceso anónimo en agosto de 2026. La consulta ahora requiere una sesión autenticada.

## Limitaciones conocidas

- Depende de sitios de terceros: un cambio de estructura o un bloqueo puede dejar una fuente fuera de servicio hasta que se adapte.
- Algunas fuentes bloquean ciertas redes, por lo que la aplicación funciona mejor desde una conexión residencial.
- Los extractores de PDF usan expresiones regulares y son sensibles a cambios en el formato de los documentos.
- La interfaz y las integraciones con Electron tienen poca cobertura de pruebas automatizadas.
- Macal no valido ya que cambio la estructura.
- Publicos y legales descartado por bajo mantenimiento de la pagina web.

## Estructura del repositorio

```
src/core/            Fuentes, enriquecedores, exportadores y orquestador
src/models/caso/     Modelo Caso y normalizadores (fechas, números, roles)
src/pdfProcess/      Extractores de datos desde PDF
src/electron/        Proceso principal, ventanas e IPC
utils/               Logger, utilidades de texto, fechas y navegador
config/              Mapeo de columnas del Excel y constantes
tests/               Pruebas unitarias y funcionales
scripts/             Utilidades de build y verificación
```
