const { contextBridge, ipcRenderer } = require('electron');
const {logger} = require('#utils/logger.js')

contextBridge.exposeInMainWorld('completeInfoAPI', {
  openFileLocal: () => ipcRenderer.invoke('open-dialog-local'),

  completeInfoFromExcel: async(filePath) => {
    try {
      const result = await ipcRenderer.invoke('complete-info-excel', filePath);
      logger.debug("Resultados de la consulta en el preload :", result);
      alert('Listo')
      return result;
    } catch (error) {
      logger.warn(`Error al obtener información del Pjud: ${error}`);
      throw error; // Re-lanzar el error para manejarlo en el lugar donde se llama
    }
  },

});