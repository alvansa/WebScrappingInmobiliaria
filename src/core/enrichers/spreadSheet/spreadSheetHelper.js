const { mkdir, readFile, writeFile, unlink} = require('fs').promises;
const path = require('path');
const os = require('os');

const logger = require('#utils/logger.js');

async function readClientKeys(credentialsPath) {
    const credentialsFile = await readFile(credentialsPath, 'utf8');
    const keys = JSON.parse(credentialsFile);
    return keys.installed || keys.web;
}
async function readSavedToken() {
    try {
        return JSON.parse(await readFile(obtainToken(), 'utf8'));
    } catch (error) {
        logger.warn(`No se pudo leer el token guardado, se solicitará uno nuevo. ${error.message}`);
        return null;
    }
}

async function saveToken(token) {
    const TOKEN_PATH = obtainToken();
    await mkdir(path.dirname(TOKEN_PATH), { recursive: true });
    await writeFile(TOKEN_PATH, JSON.stringify(token), { mode: 0o600 });
}

function persistRefreshedTokens(client, initial) {
    let current = initial;
    client.on('tokens', (fresh) => {
        current = { ...current, ...fresh };
        saveToken(current).catch((error) =>
            logger.error(`No se pudo guardar el token renovado: ${error.message}`));
    });
}
function obtainToken() {
    const homeDir = os.homedir();
    const TOKEN_PATH = path.join(homeDir, 'Documents', 'infoRemates', 'token.json');
    return TOKEN_PATH;
}

async function deleteSavedToken() {
        try {
            await unlink(obtainToken());
        } catch (error) {
            if (error.code !== 'ENOENT') throw error;
        }
    }

module.exports = {
    readClientKeys,
    readSavedToken,
    saveToken,
    persistRefreshedTokens,
    deleteSavedToken,
    obtainToken
};

