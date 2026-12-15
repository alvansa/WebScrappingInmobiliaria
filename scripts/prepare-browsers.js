#!/usr/bin/env node
/**
 * Descarga el navegador headless de Playwright a build/browsers para que
 * electron-builder lo copie dentro del instalador (extraResources -> resources/browsers).
 * En la app empaquetada main.js apunta PLAYWRIGHT_BROWSERS_PATH a esa carpeta,
 * así el cliente no descarga nada.
 *
 * Uso: node scripts/prepare-browsers.js [plataforma] [--dry-run]
 *   plataforma: mac15 (macOS x64) | win64 | omitida = la del equipo que compila.
 *   En macOS hay que indicarla: el runner de CI es arm64 y el .dmg es x64, y sin
 *   ella se descargaría el navegador arm64.
 *   --dry-run: muestra qué descargaría, sin descargar ni tocar build/browsers.
 *
 * Se ejecuta solo desde los scripts make / makeMac / makeWindows de package.json.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const BROWSER = 'chromium-headless-shell'; // el que usa PlaywrightManager con headless: true
const OUTPUT_DIR = path.resolve(__dirname, '..', 'build', 'browsers');
const {logger} = require('#utils/logger.js')

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const platform = args.find((arg) => !arg.startsWith('--'));

const env = { ...process.env, PLAYWRIGHT_BROWSERS_PATH: OUTPUT_DIR };
if (platform) env.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE = platform;

// Carpeta limpia: evita arrastrar al instalador revisiones o plataformas de builds anteriores.
if (!dryRun) fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });

const cli = path.join(path.dirname(require.resolve('playwright-core/package.json')), 'cli.js');
const cliArgs = [cli, 'install', ...(dryRun ? ['--dry-run'] : []), BROWSER];
logger.debug(`Preparando ${BROWSER} (${platform || 'plataforma del equipo'}) en ${OUTPUT_DIR}`);

const result = spawnSync(process.execPath, cliArgs, { env, stdio: 'inherit' });
if (result.status !== 0) {
    logger.error('✘ No se pudo preparar el navegador: el instalador saldría sin él.');
    process.exit(result.status ?? 1);
}

if (!dryRun && !fs.readdirSync(OUTPUT_DIR).some((name) => name.startsWith('chromium_headless_shell-'))) {
    logger.error(`✘ No se encontró chromium_headless_shell-* en ${OUTPUT_DIR}.`);
    process.exit(1);
}
