const PdfProccess = require('#src/pdfProcess/PdfProcess.js');


class PjudPdfData {
    constructor(caso,mainWindow,isDev=false) {
        this.caso = caso;
        this.mainWindow = mainWindow;
        this.isDev = isDev;
    }

    processInfo(data) {
        return PdfProccess.process(this.caso,data,this.isDev, this.mainWindow);
    }
}

module.exports = PjudPdfData;
// && this.caso.isBienFamiliar
// && this.caso.anno