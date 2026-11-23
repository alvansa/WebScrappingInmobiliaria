const {changeWordsToNumbers} = require('#sources/economico/extractors/directionExtractor');
const {extractAuctionDate} = require('#sources/economico/extractors/auctionDateExtractor');
const {processMortageBank} = require('#src/pdfProcess/extractors/mortageBank');
const {extractDirection, adaptDirectionToExcel} = require('#sources/economico/extractors/directionExtractor.js');
//TODO: Agregar test para probar los extractores de pjudPDfData
// const PjudPdfData = require('#sources/pjud/PjudPdfData');
const extractors = require('#src/pdfProcess/extractors/index');
const {normalizeText} = require('#utils/textNormalizers');
const {loadFile} = require('../loadFile.js')


const txGP = require('../textos/GP');
// TODO: Agregar test para probar demandas
// const DEMANDA = require('../textos/DM');
const extracto = require('../textos/Extracto');
 


describe('test de convertir frases con n°s escritos en palabras a numeros',()=>{
    test('Partes nulas',()=>{
        expect(changeWordsToNumbers(null)).toBeNull();
    });

    test('Test n° uno con varias direcciones' , ()=>{
        const texto = 'inmueble consistente en el departamento n° ciento tres del primer piso del edificio n° cuatro y del Est n° ochenta y seis del segundo subterráneo del condominio parque tobalaba ii ubicado en avenida tobalaba n° siete mil trescientos once, comuna de la';
        const res = changeWordsToNumbers(texto);
        expect(res).toBe('inmueble consistente en el departamento n° 103 del primer piso del edificio n° 4 y del Est n° 86 del segundo subterráneo del condominio parque tobalaba ii ubicado en avenida tobalaba n° 7311 comuna de la');
    });

    // test('Test n° dos con varias direcciones' , ()=>{
    //     const texto = 'inmuebles de calle el parrón n° doscientos veinticuatro, doscientos cuarenta y cuatro, doscientos sesenta y cuatro- a y doscientos sesenta y cuatro-b, de la comuna de la';
    //     const res = changeWordsToNumbers(texto);
    // });

    test('Test n° tres con varias direcciones' , ()=>{
        const texto = 'propiedad de la demandada doña angelica nataly villanueva galvez y que consiste en el departamento n° cuatrocientos dieciséis del cuarto piso y del estacionamiento n° e cero ciento veintitrés del segundo subterráneo, ambos del conjunto habitacional denominado doña petronila, con acceso por calle santa petronila n° treinta y dos, comuna de estaci Est santa petronila 32 est 123';
        const res = changeWordsToNumbers(texto);
        expect(res).toBe('propiedad de la demandada doña angelica nataly villanueva galvez y que consiste en el departamento n° 416 del cuarto piso y del estacionamiento n° 123 del segundo subterráneo, ambos del conjunto habitacional denominado doña petronila, con acceso por calle santa petronila n° 32 comuna de estaci Est santa petronila 32 est 123');
    });

    test('Test n° cuatro con varias direcciones' , ()=>{
        const texto = 'departamento n° mil quinientos seis a del décimo quinto piso y de la bodega n° doscientos cincuenta del tercer subterráneo, del edificio con acceso por calle cóndor n° setecientos noventa y tres, de la segunda etapa del condominio nueva era san francisco, comuna de santiago Est condor 793 box 121 BOD';
        const res = changeWordsToNumbers(texto);
        expect(res).toBe('departamento n° 1506 a del décimo quinto piso y de la bodega n° 250 del tercer subterráneo, del edificio con acceso por calle cóndor n° 793 de la segunda etapa del condominio nueva era san francisco, comuna de santiago Est condor 793 box 121 BOD');
    });

    test('Test n° cinco con varias direcciones' , ()=>{
        const texto = 'parcela n° veintiuno originada de la división de la parcela n° cuarenta y dos de la colonia peñaflor, comuna de pe';
        const res = changeWordsToNumbers(texto);
        expect(res).toBe('parcela n° 21 originada de la división de la parcela n° 42 de la colonia peñaflor, comuna de pe');
    });

    test('Test n° seis con varias direcciones' , ()=>{
        const texto = 'departamento n° ochocientos veintiuno del piso octavo de la torre oriente, de la bodega n° noventa y cuatro del segundo subterráneo y del Est n° nueve del primer piso, todos del denominado edificio novo, con acceso principal por calle portugal n° quinientos sesenta y cuatro, comuna de santiago';
        const res = changeWordsToNumbers(texto);
        expect(res).toBe('departamento n° 821 del piso octavo de la torre oriente, de la bodega n° 94 del segundo subterráneo y del Est n° 9 del primer piso, todos del denominado edificio novo, con acceso principal por calle portugal n° 564 comuna de santiago');
    });

    test('Test artificial con n° simple' , ()=>{
        const texto = 'propiedad con el n° siete';
        const res = changeWordsToNumbers(texto);
        expect(res).toBe('propiedad con el n° 7');
    });

    test('Test artificial con n° simple en propiedad y estacionamiento' , ()=>{
        const texto = 'propiedad con el n° siete y estacionamiento n° trece';
        const res = changeWordsToNumbers(texto);
        expect(res).toBe('propiedad con el n° 7 y estacionamiento n° 13');
    });

    test('Test artificial con n° que incluye un y' , ()=>{
        const texto = 'propiedad con el n° siete mil trescientos treinta y uno';
        const res = changeWordsToNumbers(texto);
        expect(res).toBe('propiedad con el n° 7331');
    });

    test('Otro test con causa de emol C-6782-2025 4/11' , ()=>{
        const texto = 'departamento n° mil ciento siete del piso undécimo y del Est n° e cero veintiuno del piso primero, ambos del conjunto habitacional denominado edificio novo, con ingreso por calle santa petronila n° treinta y ocho, comuna de estaci';
        const res = changeWordsToNumbers(texto);
        expect(res).toBe('departamento n° 1107 del piso undécimo y del Est n° 21 del piso primero, ambos del conjunto habitacional denominado edificio novo, con ingreso por calle santa petronila n° 38 comuna de estaci');
    });

    test('Otro test con causa de emol C-12721-2024 4/11' , ()=>{
        //TODO: Agregar revision del 320 de este caso
        const texto = 'departamento n° setecientos seis del séptimo piso y el Est n° veintidós en conjunto con la bodega n° treinta y tres, ambos del primer subterráneo, todos del edificio denominado plaza de agua o edificio argomedo trescientos veinte con acceso principal por calle argomedo n° trescientos veinte, comuna de santiago';
        const res = changeWordsToNumbers(texto);
        expect(res).toBe('departamento n° 706 del séptimo piso y el Est n° 22 en conjunto con la bodega n° 33 ambos del primer subterráneo, todos del edificio denominado plaza de agua o edificio argomedo trescientos veinte con acceso principal por calle argomedo n° 320 comuna de santiago');
        
    });

    test('Test artificial para n° x' , ()=>{
        const texto = 'Parcela n° 345';
        const res = changeWordsToNumbers(texto);
        expect(res).toBe('Parcela n° 345')
    });

    test('Test artificial para n° x seguido coma' , ()=>{
        const texto = 'Parcela n° 345,';
        const res = changeWordsToNumbers(texto);
        expect(res).toBe('Parcela n° 345,')
    });

    test('Test artificial para dos no conversiones de n°' , ()=>{
        const texto = 'Parcela n° 345 que colide con edificio tralala y estacionamiento n 35';
        const res = changeWordsToNumbers(texto);
        expect(res).toBe('Parcela n° 345 que colide con edificio tralala y estacionamiento n 35')
    });

    test('Test artificial para una conversion y una no conversion' , ()=>{
        const texto = 'Parcela n° trescientos cuarenta y cinco que colide con edificio tralala y estacionamiento n 35';
        const res = changeWordsToNumbers(texto);
        expect(res).toBe('Parcela n° 345 que colide con edificio tralala y estacionamiento n 35')
    });

    test('Test artificial para una no conversion y una conversion' , ()=>{
        const texto = 'Parcela n° 345 que colide con edificio tralala y estacionamiento n° treinta y cinco';
        const res = changeWordsToNumbers(texto);
        expect(res).toBe('Parcela n° 345 que colide con edificio tralala y estacionamiento n° 35')
    });

    test('Test artificial para probar n° que incluye un "y" al final de la descripcion del numero' , ()=>{
        const texto = 'Departamento n° mil quinientos veinte y un estacionamiento n° trescientos dos';
        const res = changeWordsToNumbers(texto);
        expect(res).toBe('Departamento n° 1520 y un estacionamiento n° 302')
    });

    test('Test para probar cuando el n° termina con un "-{letra}"' , ()=>{
        const texto = 'la propiedad consistente en el departamento n° mil ochocientos siete-C';
        const res = changeWordsToNumbers(texto);
        expect(res).toBe('la propiedad consistente en el departamento n° 1807')
    });

    // test('Test para probar cuando se mezclan n°s' , ()=>{
        //TODO: Agregar test para probar cuando se mezclan n°s escritos en palabras y n°s escritos en numeros 
        // const texto = 'la propiedad consistente en el departamento n° dosmil quinientos';
        // const res = changeWordsToNumbers(texto);
        // expect(changeWordsToNumbers(texto)).toBe('la propiedad consistente en el departamento n° 2500')
   // });


    test('Test para probar n° veinticuatro', ()=>{
        const texto = 'dp veinticuatro del P2 y la bod quince del primer subterráneo, del edificio ubicado en avd manquehue norte n° quinientos cincuenta y cinco, denominado edificio los cedros, comuna de las';
        const rest = changeWordsToNumbers(texto,true);
        expect(rest).toBe('dp 24 del P2 y la bod 15 del primer subterráneo, del edificio ubicado en avd manquehue norte n° 555 denominado edificio los cedros, comuna de las');
    });

});

describe('test para extraer fecha de remate',()=>{

    test('test prueba para verificar si obtiene del resumen', ()=>{
        const text = 'Mensaje desde el browser Remate: 19º Juzgado Civil Santiago Huérfanos 1409, Piso 5, en causa Rol C-13993-2023 el 14 octubre 2025 a las 13:00 hrs se realizará subasta vía plataforma videoconferencia Zoom propiedad Pasaje Lloret Nº 8019, Conjunto Habitacional Jardín Poniente, Comuna Renca, inscrito a Fojas 15121 Nº 24089 Regi';
        const res = extractAuctionDate(text);
        expect(res).toBe('14 octubre 2025')
    });

    test('test prueba para verificar si obtiene del resumen', ()=>{
        const text = 'Remate: Primer Juzgado Civil De Santiago, Huérfanos 1409, piso 15 santiago, rematará 21 de octubre de 2025 a las 14:50 horas, departamento nº 2.619 del 26º piso y de la bodega nº 74 del 1º subterráneo, ambos de la torre oriente del edificio Portal Independencia, 2º etapa, con acceso por Avenida Inde';
        const res = extractAuctionDate(text);
        expect(res).toBe('21 de octubre de 2025')
    });

    test('test para obtener fecha de remate que antes no encontraba', ()=>{
        const text = ' tribunal que subasta: Segundo Juzgado de Letras de Curicó. Fecha del remate: 15/09/2026 hora del remate: 12:00 horas. Qué se remata: El Departamento número mil ciento dos, del';
        const res = extractAuctionDate(text);
        expect(res).toBe('15/09/2026')
    });

    test('test para obtener fecha de remate estilo "remate 28/8/2026"', ()=>{
        const text = 'Remate 28/8/2026 vía zoom 16.15 horas';
        const res = extractAuctionDate(text);
        expect(res).toBe('28/8/2026')
    });

    test('test para obtener fecha de remate estilo "[DIA] 28/8/2026"', ()=>{
        const text = 'Lunes 28/8/2026 vía zoom 16.15 horas';
        const res = extractAuctionDate(text);
        expect(res).toBe('28/8/2026')
    });

    test('test para obtener fecha de remate estilo "rematará 28/8/2026"', ()=>{
        const text = 'piso 2, rematará 02/09/2026, 13:15 hrs., por plataforma Zoom, ID:';
        const res = extractAuctionDate(text);
        expect(res).toBe('02/09/2026')
    });
    
    test('test para obtener fecha de remate estilo "rematara 28/8/2026"', ()=>{
        const text = 'piso 2, rematara 02/09/2026, 13:15 hrs., por plataforma Zoom, ID:';
        const res = extractAuctionDate(text);
        expect(res).toBe('02/09/2026')
    });

    test('test para obtener fecha de remate estilo "subasta 28/8/2026"', ()=>{
        const text = 'piso 2, subasta 02/09/2026, 13:15 hrs., por plataforma Zoom, ID:';
        const res = extractAuctionDate(text);
        expect(res).toBe('02/09/2026')
    });

    test('test para obtener fecha de remate estilo "subastara 28/8/2026"', ()=>{
        const text = 'piso 2, subastara 02/09/2026, 13:15 hrs., por plataforma Zoom, ID:';
        const res = extractAuctionDate(text);
        expect(res).toBe('02/09/2026')
    });

    test('año con separador de miles "2.025"', () => {
        const text = 'El Juzgado de Letras de Illapel, subastará día 29 de Agosto de 2.025, 12:00 horas, a través sistema videoconferencia';
        expect(extractAuctionDate(text)).toBe('29 de Agosto de 2025');
    });

    test('captura "Fecha del remate: dd/mm/yyyy"', () => {
        const text = 'tribunal que subasta: Segundo Juzgado de Letras de Curicó. Fecha del remate: 15/09/2026 hora del remate: 12:00 horas.';
        expect(extractAuctionDate(text)).toBe('15/09/2026');
    });

    test('no confunde la hora con la fecha', () => {
        expect(extractAuctionDate('hora del remate: 12:00 horas')).toBeNull();
    });

    test('descarta fechas numéricas inválidas', () => {
        expect(extractAuctionDate('Fecha del remate: 45/99/2026')).toBeNull();
    });

});

describe('test para extraer el banco que tiene la hipoteca del GP', ()=>{

    test('Test para obtener el banco Security', ()=>{
        const text = txGP.textoGP1;
        const banco = processMortageBank(text);
        expect(banco).toBe('Security');
    });

    test('Test para obtener el banco de credito e inversiones', ()=>{
        const text = txGP.textoGP2;
        const banco = processMortageBank(text);
        expect(banco).toBe('BCI');
    });

    test('Test para obtener el banco cuando no lo encuentra y es nulo', ()=>{
        const text = txGP.textoGP3;
        const banco = processMortageBank(text);
        expect(banco).toBeNull();
    });
    
    test('Test para obtener el banco bbva o bilbao vizcaya argentaria', ()=>{
        const text = txGP.textoGP5;
        const banco = processMortageBank(text);
        expect(banco).toBe('BBVA');
    });

    test('Test para obtener el banco santander sin espacios', ()=>{
        const text = txGP.texto12Santiago;
        const banco = processMortageBank(text);
        expect(banco).toBe('Scotiabank');
    });

    test('Test para obtener el banco BCI con una "hipoteca en favor"', ()=>{
        const text = txGP.GP668;
        const banco = processMortageBank(text);
        expect(banco).toBe('BCI');
    });

    test('Test para obtener el banco estado', ()=>{
        const text = txGP.GP6562;
        const banco = processMortageBank(text);
        expect(banco).toBe('Estado');
    });

    test('Test para obtener el banco estado', ()=>{
        const text = txGP.GP546;
        const parte = 'FONDO DE INVERSION ACTIVA DEUDA HIPOTECARIA CON SUBSIDIO HABITACIONAL II';
        const banco = processMortageBank(text, parte);
        expect(banco).toBe('Fondo De Inversion Activa Deuda Hipotecaria Con Subsidio Habitacional Ii');
    });

    test('Test para obtener el banco falabella con el acreedor y no punto', ()=>{
        const text = txGP.GP1361;
        const banco = processMortageBank(text);
        expect(banco).toBe('Falabella');
    });

    test('Test para obtener el banco BBVA cuando este fallaba', ()=>{
        const text = txGP.GP246;
        const banco = processMortageBank(text);
        expect(banco).toBe('BBVA');
    });

    test('Test para obtener el banco estado con hipoteca de primer grado', ()=>{
        const text = txGP.GP1655;
        const banco = processMortageBank(text);
        expect(banco).toBe('Estado');
    });
    
    test('Test para obtener el banco de Chile', ()=>{
        const text = txGP.GP3657;
        const banco = processMortageBank(text);
        expect(banco).toBe('Banco De Chile');
    });

    test('Test para obtener el banco estado con segunda hipoteca', ()=>{
        const text = txGP.GP899;
        const banco = processMortageBank(text);
        expect(banco).toBe('Estado');
    });

    test('Test para obtener el banco BCI con puntos de por medio por las fojas', ()=>{
        const text = txGP.GP973;
        const banco = processMortageBank(text);
        expect(banco).toBe('BCI');
    });

    test('Test para obtener el banco Estado como primera hipoteca', ()=>{
        const text = txGP.GP33;
        const banco = processMortageBank(text);
        expect(banco).toBe('Estado');
    });

    test('Test para obtener el banco Santander con hipotecas', ()=>{
        const text = txGP.GP5051;
        const banco = processMortageBank(text);
        expect(banco).toBe('Santander');
    });

    test('Test para obtener el hipotecario que no es un banco', ()=>{
        const text = txGP.GP6782;
        const banco = processMortageBank(text,null);
        expect(banco).toBeNull();
    });

    test('Test para obtener que no registra anotaciones', ()=>{
        const text = txGP.gp_sin_anotaciones;
        const banco = processMortageBank(text,null);
        expect(banco).toBe('Sin banco hipotecario');
    });
});

describe('Test para obtener el texto de la demanda', ()=>{

    test('Test para texto de demanda que la deuda esta separada por espacios', async ()=>{
        // const pjud = new PjudPdfData(null,null,null);
        const demanda = await loadFile('Demandas','mutuo1')
        const normDemanda = normalizeText(demanda);
        const deuda = extractors.mortageDebt(normDemanda);
        expect(deuda).toBe('2488 uf');

    })
})

describe('Test para probar la direccion y adaptacion a excel', () =>{

    test('Test de piso y cambio de piso por n°', ()=>{
        const direccion = extractDirection(extracto.ex11393)
        expect(direccion).toBe('avd manquehue norte n° 555, dp 24 del P2 y la bod 15 del primer subterráneo, edificio los cedros');
    });

    describe('Test de adaptaciones al excel centrados en el cambio de piso', ()=>{

        test('Test de cambio caso "primer piso', ()=>{
            const direccion = adaptDirectionToExcel('dp 24 del primer piso y la bod 15 del primer subterráneo');
            expect(direccion).toBe('dp 24 del P1 y la bod 15 del primer subterráneo');
        })

        test('Test de cambio caso "vigesimocuarto piso', ()=>{
            const direccion = adaptDirectionToExcel('departamento 24 del vigesimocuarto piso y la bod 15 del primer subterráneo ubicado en avd manquehue norte n° 555 denominado edificio los cedros.');
            expect(direccion).toBe('dp 24 P24 y la bod 15 del primer subterráneo ubicado en avd manquehue norte n° 555 denominado edificio los cedros.');
        })

        test('Test de cambio caso "piso vigesimocuarto', ()=>{
            const direccion = adaptDirectionToExcel('departamento 24 del piso vigesimocuarto y la bod 15 del primer subterráneo ubicado en avd manquehue norte n° 555 denominado edificio los cedros.');
            expect(direccion).toBe('dp 24 del P24 y la bod 15 del primer subterráneo ubicado en avd manquehue norte n° 555 denominado edificio los cedros.');
        })
    })

});


describe('test para extraer plazo de entrega del vale vista', () => {
    const {extractDeliveryDayRaw: extractDeliveryDay} = require('#sources/economico/extractors/deliveryDayExtractor');

    test('"a lo menos N días hábiles de anticipación" no se confunde con "el día anterior a este"', () => {
        const texto = "solo a través de vale vista bancario a la orden de este Tribunal. Debiendo cada postor entregar dicho documento materialmente en el mesón del tribunal con a lo menos 3 días hábiles de anticipación a la fecha del remate, y en el mismo acto señalar correo. La Coordinación publicará link de conexión del remate a más tardar el día anterior a este";
        expect(extractDeliveryDay(texto)).toBe('con a lo menos 3 días hábiles de anticipación a la fecha del remate');
    });

    test('"tres días hábiles de antelación a la subasta"', () => {
        expect(extractDeliveryDay('vale vista con tres días hábiles de antelación a la subasta')).toBe('con tres días hábiles de antelación a la subasta');
    });
    test('"entre las 9:00 y las 13:00 horas del día anterior a la realización de la subasta"', () => {
        const texto = "deberá entregar el vale vista materialmente en el tribunal, entre las 9:00 y las 13:00 horas del día anterior a la realización de la subasta. Se requiere de un computador";
        expect(extractDeliveryDay(texto)).toBe('entre las 9:00 y las 13:00 horas del día anterior a la realización de la subasta');
    });
    test('"el día hábil anterior a la fecha fijada para el remate, entre las 08:30 y las 12:30 hrs" (ignora el plazo de los cupones)', () => {
        const texto = "1) mediante la entrega del vale vista a la orden del tribunal por la suma. La entrega del vale vista a la orden del tribunal, deberá efectuarse en forma presencial ante la Sra. Secretaria del tribunal, el día hábil anterior a la fecha fijada para el remate, entre las 08:30 y las 12:30 hrs, en cuyo poder quedará en custodia. En relación a los cupones de pago, a más tardar el día hábil anterior a la subasta, hasta las 12:30 hrs";
        expect(extractDeliveryDay(texto)).toBe('día hábil anterior a la fecha fijada para el remate, entre las 08:30 y las 12:30 hrs');
    });
    test('"a más tardar a las 12:00 horas del día anterior al fijado para el remate"', () => {
        const texto = "a través de vale vista tomado a la orden del tribunal. Dicho vale vista deberáentregarse presencialmente a la señora Secretaria del Tribunal, a más tardar a las 12:00 horas del día anterior al fijado para el remate. Asimismo, para efectos de dar cumplimiento";
        expect(extractDeliveryDay(texto)).toBe('a más tardar a las 12:00 horas del día anterior al fijado para el remate');
    });
    test('"el día anterior al fijado para la subasta, entre las 12 y 14 horas" (horas sin minutos)', () => {
        const texto = "mediante vale vista tomado en cualquier Banco de la plaza a la orden del 7º Juzgado Civil de Santiago, con indicación del tomador. El vale vista deberá presentarse materialmente en la Secretaría del Tribunal, el día anterior al fijado para la subasta, entre las 12 y 14 horas, debiendo registrar su correo electrónico";
        expect(extractDeliveryDay(texto)).toBe('día anterior al fijado para la subasta, entre las 12 y 14 horas');
    });
    test('"hasta las 12 hrs. del día hábil anterior a la fecha fijada para el remate" (ignora las otras horas del aviso)', () => {
        const texto = "consignar garantía suficiente para participar de la subasta, por el 10% del mínimo, mediante vale vista a nombre del Tercer Juzgado Civil de Santiago, Rut Nº 60.306.003-2, hasta las 12 hrs. del día hábil anterior a la fecha fijada para el remate. Asimismo, los postores, a más tardar a las 15 hrs. del día hábil anterior al remate, deberán manifestar su intención";
        expect(extractDeliveryDay(texto)).toBe('hasta las 12 hrs. del día hábil anterior a la fecha fijada para el remate');
    });
    describe('extractos completos (tests/textos/PlazoVV.js)', () => {
        const casos = require('../textos/PlazoVV');
        casos.forEach(({texto, plazoVV}, idx) => {
            test(`extracto ${idx + 1}: ${plazoVV}`, () => {
                expect(extractDeliveryDay(texto)).toBe(plazoVV);
            });
        });
    });

    describe('variantes de redacción no vistas antes', () => {
        test('"hasta las 11:30 horas del día hábil inmediatamente anterior a la subasta"', () => {
            expect(extractDeliveryDay('mediante vale vista a la orden del tribunal, hasta las 11:30 horas del día hábil inmediatamente anterior a la subasta.'))
                .toBe('hasta las 11:30 horas del día hábil inmediatamente anterior a la subasta');
        });
        test('"a más tardar el día anterior al remate"', () => {
            expect(extractDeliveryDay('el vale vista deberá entregarse a más tardar el día anterior al remate, en secretaría'))
                .toBe('a más tardar el día anterior al remate');
        });
        test('"el mismo día de la subasta" (entrega el día del remate)', () => {
            expect(extractDeliveryDay('el vale vista deberá presentarse en secretaría el mismo día de la subasta, entre las 9:00 y las 10:00 horas'))
                .toBe('mismo día de la subasta, entre las 9:00 y las 10:00 horas');
        });
        test('no toma "el día anterior a este" (link de conexión) si no es del vale vista', () => {
            expect(extractDeliveryDay('garantía mediante vale vista bancario. El link se publicará a más tardar el día anterior a este'))
                .toBeNull();
        });
    });
    describe('no confundir otros plazos del aviso con el del vale vista', () => {
        test('"dos días hábiles de anticipación" de la publicación de avisos no es el plazo del vale vista', () => {
            const texto = "3º) Para participar en la subasta deberá rendir caución acompañando un vale vista a la orden del Tribunal, por el 10% del mínimo. 14º) Se hace presente que las publicaciones de los avisos del remate deberán estar agregadas a los autos y certificadas a lo menos con dos días hábiles de anticipación a su realización. 16º) La parte demandante deberá acompañar el certificado de dominio vigente a más tardar antes de las 14:00 horas del día anterior a la subasta, todo bajo apercibimiento de decretar la suspensión del remate.";
            expect(extractDeliveryDay(texto)).toBeNull();
        });
        test('el plazo del certificado de dominio (con "apercibimiento") tampoco', () => {
            expect(extractDeliveryDay('vale vista a la orden del Tribunal. La parte demandante acompañará el certificado de hipotecas a más tardar el día anterior a la subasta, bajo apercibimiento de suspensión')).toBeNull();
        });
    });
});

describe('direccion: anclas nuevas y comunas compuestas', () => {
    test('oficinas con "ubicado en calle"', () => {
        const texto = "rematará 11 de noviembre de 2026, Oficinas Nº 902 y 904, ambas del noveno piso, del Edificio Galaxy Center, ubicado en calle Monjitas Nº 527 y 537, comuna de Santiago, Región Metropolitana, de acuerdo al plano";
        expect(extractDirection(texto)).toBe('calle monjitas n° 527 - 537, oficinas n° 902 y 904, P9, edificio galaxy center');
    });
    test('quita "que corresponde al", comuna y región; abrevia manzana', () => {
        const texto = "el inmueble ubicado en Calle Juan Emar Nº 1069, que corresponde al Sitio 7 de la Manzana H, Loteo Escritor Juan Emar, comuna de San Pedro de La Paz, inscrito a fojas 12178";
        expect(extractDirection(texto)).toBe('calle juan emar n° 1069, sitio 7 mz h, loteo escritor juan emar');
    });
    test('"Propiedad inscrita" no es el ancla; usa la parcela', () => {
        const texto = "la parcela número nueve y el sitio número uno del proyecto de parcelación El Progreso, ubicado en la comuna de Nogales, Región De Valparaíso, además de bienes comunes. Propiedad inscrita a fojas 2376 número 1792";
        expect(extractDirection(texto)).toBe('parcela n° 9 y el sitio n° 1 del proyecto de parcelación el progreso');
    });
});

describe('cleanExtraWords: elimina el texto corrido de la dirección', () => {
    const {cleanExtraWords} = require('#sources/economico/extractors/directionExtractor.js');
    test('quita comuna y región finales', () => {
        expect(cleanExtraWords('avd providencia n° 1234, dp 501, comuna de providencia, región metropolitana')).toBe('avd providencia n° 1234, dp 501');
    });
    test('quita "ubicado en" y "que corresponde a la"', () => {
        expect(cleanExtraWords('casa ubicada en calle los aromos n° 45, que corresponde a la parcela 3')).toBe('calle los aromos n° 45, casa, parcela 3');
    });
    test('quita inscripción y conservador', () => {
        expect(cleanExtraWords('pasaje x n° 10, inscrito a fojas 123 del conservador de bienes raíces')).toBe('pasaje x n° 10');
    });
    test('si la limpieza deja casi nada devuelve el original', () => {
        expect(cleanExtraWords('comuna de santiago')).toBe('comuna de santiago');
    });
    test('null/vacío', () => {
        expect(cleanExtraWords(null)).toBeNull();
        expect(cleanExtraWords('')).toBe('');
    });
});

describe('test para extraer monto mínimo', () => {
    const {extractMinAmount} = require('#sources/economico/extractors/minAmountExtractor');

    test('"Postura $ 40.259.754." (sin la palabra mínimo)', () => {
        expect(extractMinAmount('Conservador de Bienes Raíces de Viña del Mar. Postura $ 40.259.754. Saldo de precio remate dentro de 5 días hábiles')).toEqual({monto: '40.259.754', moneda: 'Pesos'});
    });

    test('"Postura mínima: $ 40.259.754"', () => {
        expect(extractMinAmount('inscrito a fojas 8295. Postura mínima: $ 40.259.754. Saldo de precio')).toEqual({monto: '40.259.754', moneda: 'Pesos'});
    });

    test('no toma el incremento de posturas como mínimo', () => {
        expect(extractMinAmount('El postor deberá realizar posturas en una suma igual o superior a $ 300.000, pesos.')).toBeNull();
    });

    test('el mínimo en UF sigue ganando sobre costas en pesos', () => {
        expect(extractMinAmount('Mínimo para las posturas es 398,322141 UF, más la suma de $ 1.189.800 pesos por costas.')).toEqual({monto: '398,322141', moneda: 'UF'});
    });
});

describe('normalizeAviso y plazo con errores de tipeo', () => {
    const {normalizeAviso} = require('#sources/economico/extractors/normalizeAviso');
    const {extractDeliveryDayRaw: extractDeliveryDay} = require('#sources/economico/extractors/deliveryDayExtractor');

    test('separa palabras pegadas', () => {
        expect(normalizeAviso('la realización dela subasta. Dicho vale deberáentregarse y se restituirásu garantía'))
            .toBe('la realización de la subasta. Dicho vale deberá entregarse y se restituirá su garantía');
    });
    test('no rompe "deberán" ni "serán"', () => {
        expect(normalizeAviso('los postores deberán asistir y serán admitidos')).toBe('los postores deberán asistir y serán admitidos');
    });
    test('es idempotente', () => {
        const una = normalizeAviso('realización dela  subasta');
        expect(normalizeAviso(una)).toBe(una);
    });
    test('plazo con "realización dela subasta"', () => {
        expect(extractDeliveryDay('deberá entregar el vale vista materialmente en el Tribunal, entre las 9:00 y las 13:00 horas del día anterior a la realización dela subasta. La subasta'))
            .toBe('entre las 9:00 y las 13:00 horas del día anterior a la realización de la subasta');
    });
});

describe('plazo: piezas nuevas', () => {
    const {extractDeliveryDayRaw: extractDeliveryDay} = require('#sources/economico/extractors/deliveryDayExtractor');
    test('"el día anterior entre 11:00 y 12:00 horas" (sin destino) pero no "el día anterior a este"', () => {
        expect(extractDeliveryDay('Caución 10% en vale vista a la orden del tribunal, entregado el día anterior entre 11:00 y 12:00 horas, junto con copia')).toBe('día anterior entre 11:00 y 12:00 horas');
        expect(extractDeliveryDay('Garantía en vale vista. El link se publicará el día anterior a este')).toBeNull();
    });
    test('fecha explícita con hora límite', () => {
        expect(extractDeliveryDay('mediante vale vista. Entrega vale vista jueves 3 de diciembre de 2026 hasta las 14:00 horas. El saldo')).toBe('jueves 3 de diciembre de 2026 hasta las 14:00 horas');
    });
    test('la fecha del remate sin horario de entrega no se toma como plazo', () => {
        expect(extractDeliveryDay('se rematará el 16 de noviembre de 2026 a las 12:00 horas. Garantía mediante vale vista a la orden del tribunal.')).toBeNull();
    });
    test('"N horas de anticipación a la fecha fijada para el remate" devuelve la frase completa', () => {
        expect(extractDeliveryDay('vale vista a la orden del tribunal con veinticuatro horas de anticipación a la fecha fijada para el remate'))
            .toBe('veinticuatro horas de anticipación a la fecha fijada para el remate');
    });
});

describe('plazo: patrones antiguos devuelven la frase completa', () => {
    const {extractDeliveryDayRaw: extractDeliveryDay} = require('#sources/economico/extractors/deliveryDayExtractor');
    test('"dos días hábiles antes" no devuelve solo "dos"', () => {
        expect(extractDeliveryDay('presentar garantía dos días hábiles antes del remate')).toBe('dos días hábiles antes');
    });
});

describe('direccion: calle siempre al inicio y sin texto corrido (avisos reales)', () => {
    const {REGEX_CALLE, cleanDirection} = require('#sources/economico/extractors/directionClean.js');
    const casos = require('../textos/Direcciones');
    const { procesarDatosRemate } = require('#sources/economico/datosRemateEmol.js');
    const Caso = require('#models/caso/caso.js');

    casos.forEach(({texto, direccion}, idx) => {
        test(`aviso ${idx + 1}: ${direccion.slice(0, 50)}`, () => {
            const caso = new Caso(new Date('2026-11-04'), new Date('2026-11-04'), 'x', 1);
            caso.texto = texto;
            procesarDatosRemate(caso);
            expect(caso.toObject().unitDireccion).toBe(direccion);
        });
    });

    test('la calle queda al inicio aunque el aviso la nombre después', () => {
        expect(cleanDirection('dp 24 del primer piso y la bod 15, ubicado en calle los robles n° 123, edificio central')).toBe('calle los robles n° 123, dp 24 del P1 y la bod 15, edificio central');
    });
    test('quita "calle" duplicada y normaliza avenida', () => {
        expect(cleanDirection('calle avenida providencia n° 100, dp 5')).toBe('avd providencia n° 100, dp 5');
    });
    test('número de calle en palabras y con guion', () => {
        expect(cleanDirection('casa en avenida la siembra n° cinco mil doscientos ochenta y cinco guion cuarenta')).toBe('avd la siembra n° 5285 - 40, casa');
    });
    test('quita nombres de personas y rut', () => {
        expect(cleanDirection('propiedad del demandado don césar esteban esparza ortiz, rut: 16409.659 - 9, consiste en la unidad n° 21, avd víctor troncoso n° 356')).toBe('avd víctor troncoso n° 356, unidad n° 21');
    });
    test('calle sin tipo de vía introducida por "ubicado en" ("Conde Del Maule nº 4470")', () => {
        expect(cleanDirection('dp n° 1317 y derechos comunes, ubicado en conde del maule n° 4470, estación central')).toBe('conde del maule n° 4470, dp n° 1317 y derechos comunes');
    });
    test('el nombre de la calle puede llevar "del"', () => {
        expect(cleanDirection('casa, calle camino del mar n° 50')).toBe('calle camino del mar n° 50, casa');
    });
    test('no toma la dirección del tribunal como calle', () => {
        const {extractDirection} = require('#sources/economico/extractors/directionExtractor.js');
        expect(extractDirection('Juzgado Civil, calle Huérfanos 1409, piso 5. Se rematará el inmueble ubicado en calle Los Olmos N° 77, comuna de Ñuñoa, Región Metropolitana, inscrito a fojas 1 número 2 del Registro de Propiedad del año 2020, del Conservador de Bienes Raíces de Santiago'))
            .toBe('calle los olmos n° 77');
    });
    test('un aviso de notificación de bases (sin dirección) devuelve null y no un trozo de cláusula', () => {
        const texto = "Notificación: 3º Juzgado Civil Santiago, en causa Rol C-9575-2023, se modifican las bases de remate. 1º ) Se rematará el inmueble embargado en autos, en el estado material y jurídico en que se encuentra; 2º ) Se fija el mínimo para la subasta en la suma de $ 23.197.287. 3º) Para participar en la subasta, todo postor deberá rendir caución acompañando un vale vista a la orden del Tribunal. La Secretaria.";
        const {extractDirection} = require('#sources/economico/extractors/directionExtractor.js');
        expect(extractDirection(texto)).toBeNull();
    });
});

describe('formato corto del plazo de entrega (diaEntrega)', () => {
    const {formatDiaEntrega} = require('#sources/economico/extractors/diaEntregaFormat');
    const {extractDeliveryDay} = require('#sources/economico/extractors/deliveryDayExtractor');

    test.each([
        ['hasta las 14:00 horas del día hábil anterior a la subasta', '14hrs dia anterior'],
        ['a más tardar a las 12 hrs del día anterior al fijado para el remate', '12hrs dia anterior'],
        ['entre las 8:30 y las 9:30 horas del día inmediatamente anterior a la subasta', '9:30 dia anterior'],
        ['día hábil anterior a la fecha de la subasta', 'dia anterior'],
        ['con a lo menos 3 días hábiles de anticipación a la fecha del remate', '3 dias antes'],
        ['un día hábil de anticipación a la subasta', '1 dia antes'],
        ['veinticuatro horas de anticipación a la fecha fijada para el remate', '24hrs antes'],
        ['con setenta y dos horas de antelación a la subasta', '72hrs antes'],
        ['día jueves inmediatamente anterior a la fecha de la subasta', 'Jueves anterior'],
        ['los días lunes o miércoles anterior a la subasta, hasta las 14:00 horas', '14hrs lunes o miercoles anterior'],
        ['los días martes y jueves, anterior a la realización de la subasta, según correspondiere, entre las 10:00 y las 12:00 horas', '12hrs martes o jueves anterior'],
        ['jueves 3 de diciembre de 2026 hasta las 14:00 horas', '14hrs jueves 3 diciembre 2026'],
        ['día fijado para la subasta entre las 10:00 y 12:00 horas', '12hrs mismo dia'],
    ])('%s -> %s', (raw, esperado) => {
        expect(formatDiaEntrega(raw)).toBe(esperado);
    });

    test('si no reconoce el plazo devuelve el texto original; null se mantiene', () => {
        expect(formatDiaEntrega('susceptible de ser endosado al momento de la subasta')).toBe('susceptible de ser endosado al momento de la subasta');
        expect(formatDiaEntrega(null)).toBeNull();
    });

    test('extractDeliveryDay entrega el formato corto', () => {
        expect(extractDeliveryDay('vale vista a la orden del tribunal, hasta las 11:30 horas del día hábil inmediatamente anterior a la subasta.')).toBe('11:30 dia anterior');
        expect(extractDeliveryDay('vale vista con tres días hábiles de antelación a la subasta')).toBe('3 dias antes');
    });
});


describe('dirección: número de la calle escrito con palabras sin "n°"', () => {
    const {cleanDirection} = require('#sources/economico/extractors/directionClean');
    test('"avd santa rosa cinco mil setecientos cuarenta y uno" pasa a n° 5741 y queda al inicio', () => {
        expect(cleanDirection('dp n° 1202 el P12, torre A, condominio Parque Santa Rosa II, con acceso principal, tanto peatonal como vehicular, por avd Santa Rosa cinco mil setecientos cuarenta y uno'))
            .toBe('avd Santa Rosa n° 5741, dp n° 1202 del P12, torre A, condominio Parque Santa Rosa II');
    });
    test('un nombre de calle con número-palabra seguido de más texto no se convierte', () => {
        expect(cleanDirection('calle uno norte, sitio n° 5')).not.toMatch(/n° 1\b/);
    });
});
