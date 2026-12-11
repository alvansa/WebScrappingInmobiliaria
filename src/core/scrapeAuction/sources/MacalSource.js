

class MacalSource {
    constructor() {

    }
    
    getName() { return 'macal'; }

    async fetch(_startDate, _endDate, { _event, _mainWindow, _emptyMode, _testMode }) {
        return [];
    }
}


module.exports = MacalSource;