const {contextBridge, ipcRenderer} = require('electron');
const {logger} = require('#utils/logger.js')

contextBridge.exposeInMainWorld('searchAPI', {
  // Funcion del proceso principal que obtiene los remates publicas en las fuentes seleccionadas
  // entre las fechas seleccionadas.
    startProcess: async (startDate, endDate, saveFile, checkedBoxes) => {
        logger.info(`Start Date: ${startDate}, End Date: ${endDate}`);
        try {
            if (!startDate && !endDate) {
                logger.warn("No se ingresaron fechas");
                return 0
            } else if (!startDate) {
                logger.warn("No se ingreso la fecha de inicio");
                return 1;
            } else if (!endDate) {
                logger.warn("No se ingreso la fecha de fin");
                return 2;
            } else if (startDate > endDate) {
                logger.warn("La fecha de inicio es mayor a la fecha de fin");
                return 3;
            } else if (allValuesAllFalse(checkedBoxes)) {
                logger.warn("No se selecciono ninguna opcion");
                return 4;
            } else {
                const filePath = ipcRenderer.invoke('start-proccess', startDate, endDate, saveFile, checkedBoxes)
                return filePath;
            }
        } catch (error) {
            logger.error(`Error al obtener resultados en el index.js: ${error.message}`);
            return null;
        }
    },
    // Selecciona la carpeta donde se guardara el archivo de resultados.
    selectFolder: async () => ipcRenderer.invoke('select-folder-btn'),
    // Detiene el proceso del orquestador y guarda los datos recolectados hasta el momento en un archivo Excel.
    stopProcess: async () => ipcRenderer.invoke('stop-proccess'),
})


function allValuesAllFalse(checkboxes) {
    if(!checkboxes || checkboxes.length === 0) {
        return true
    }
    return false;
//   for(let key in checkboxes) {
//     if(checkboxes[key] == true) {
//       return false;
//     }
//   }
//   return true;
}


