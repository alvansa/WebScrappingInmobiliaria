
// Buscar el formato de entrega, ya sea vale vista o cupon
function extractDeliveryFormat(data) {
    // Tolera texto sin tildes: pjud pasa el texto normalizado ("cupon").
    const regex = /(vale\s+)(vista)|(cup[oó]n)|(vale a la vista)/i
    const formatoEntrega = data.match(regex);
    if(formatoEntrega){
        return formatoEntrega[0];
    }
}

module.exports = {extractDeliveryFormat}