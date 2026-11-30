/**
 * Utilidades compartidas para Planillas, Vouchers y Constancias por Interinato — ENAG
 */
(function (global) {
    'use strict';

    const MESES_ES = [
        'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
        'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
    ];

    /** Normaliza encabezados/cadenas removiendo acentos y caracteres no alfanuméricos. */
    function normalize(str) {
        if (!str) return '';
        return str.toString().toLowerCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]/g, '');
    }

    /** Verifica si un valor corresponde a un número entero de fila (ej. 1 o "1.0"). */
    function esNumeroEmpleado(val) {
        if (val === undefined || val === null) return false;
        const s = val.toString().trim();
        return Boolean(s && /^\d+(?:\.0+)?$/.test(s));
    }

    /** Lee el texto formateado (w) de una celda para preservar ceros a la izquierda (ej. "00043"). */
    function leerTextoCeldaPreservandoCeros(sheet, rowIndex, colIndex, fallbackVal) {
        if (sheet && global.XLSX && global.XLSX.utils && typeof global.XLSX.utils.encode_cell === 'function' && rowIndex >= 0 && colIndex >= 0) {
            const addr = global.XLSX.utils.encode_cell({ r: rowIndex, c: colIndex });
            const cell = sheet[addr];
            if (cell && typeof cell.w === 'string' && cell.w.trim() !== '') {
                return cell.w.trim();
            }
        }
        return fallbackVal !== undefined && fallbackVal !== null ? fallbackVal.toString().trim() : '';
    }

    /** Convierte valores de celda numéricos o con prefijo L. a número flotante. */
    function parseCleanFloat(val) {
        if (val === undefined || val === null || val === '') return 0;
        if (typeof val === 'number') return val;
        const cleaned = val.toString()
            .replace(/L\s*/gi, '')
            .replace(/[^0-9.-]/g, '');
        const num = parseFloat(cleaned);
        return isNaN(num) ? 0 : num;
    }

    /** Redondea un monto monetario a dos decimales. */
    function round2(val) {
        return Math.round((Number(val) + Number.EPSILON) * 100) / 100;
    }

    /** Convierte fechas de Excel (seriales puros, Date o texto) a formato español legible. */
    function parsearFechaIngreso(val) {
        if (val === undefined || val === null || val === '') return '';
        if (typeof val === 'string' && /[a-zA-Z]/.test(val)) return val.trim();
        if (val instanceof Date) {
            return `${val.getDate()} de ${MESES_ES[val.getMonth()]} del ${val.getFullYear()}`;
        }
        const rawStr = val.toString().trim();
        if (/^\d+(?:\.\d+)?$/.test(rawStr)) {
            const num = parseFloat(rawStr);
            if (!isNaN(num) && num > 100 && num < 70000) {
                const date = new Date(Math.round((num - 25569) * 86400 * 1000));
                if (!isNaN(date.getTime())) {
                    return `${date.getUTCDate()} de ${MESES_ES[date.getUTCMonth()]} del ${date.getUTCFullYear()}`;
                }
            }
        }
        return rawStr;
    }

    /** Determina si una columna entre devengado y total de deducciones es una deducción real. */
    function esColumnaDeduccion(header) {
        if (!header) return false;
        const norm = normalize(header);
        if (!norm) return false;

        if (
            ((norm.includes('total') || norm.startsWith('tot')) && (norm.includes('deduc') || norm.includes('descuent') || norm.includes('retenc'))) ||
            norm === 'total' ||
            norm.includes('sueldoneto') ||
            norm.includes('netoapagar') ||
            norm === 'neto' ||
            norm === 'liquido' ||
            norm.includes('totalliquido') ||
            norm.includes('totalapagar')
        ) {
            return false;
        }

        if (
            norm.includes('sueldoasignado') ||
            norm.includes('sueldodevengado') ||
            norm.includes('sueldobase') ||
            norm.includes('salariobase') ||
            norm.includes('sueldomensual') ||
            norm.includes('sueldobruto') ||
            norm.includes('totaldevengado') ||
            norm.includes('salariodevengado') ||
            norm === 'asignado' ||
            norm === 'devengado' ||
            norm === 'sueldo' ||
            norm === 'salario'
        ) {
            return false;
        }

        if (
            norm === 'dias' ||
            norm === 'dt' ||
            norm.includes('diastrabajad') ||
            norm.includes('diaslaborad') ||
            norm.includes('diaspagad') ||
            norm.includes('diasdevengad') ||
            norm.includes('diastrab') ||
            norm.includes('diaslab') ||
            norm.includes('diasdetrabajo') ||
            norm.includes('tiempotrabajado') ||
            norm.includes('diasalmes') ||
            norm.includes('diashabiles')
        ) {
            return false;
        }

        if (
            norm.includes('nombre') ||
            norm.includes('empleado') ||
            norm.includes('colaborador') ||
            norm === 'cargo' ||
            norm === 'cargoopuesto' ||
            norm === 'puesto' ||
            norm === 'puestocargo' ||
            norm === 'numero' ||
            norm === 'num' ||
            norm === 'no' ||
            norm === 'genero' ||
            norm === 'sexo' ||
            norm.includes('numerodepuesto') ||
            norm.includes('numpuesto') ||
            norm.includes('nopuesto') ||
            norm === 'ingreso' ||
            norm === 'fechaingreso' ||
            norm === 'fechadeingreso' ||
            norm === 'reingreso' ||
            norm === 'fechadereingreso' ||
            norm.includes('identidad') ||
            norm === 'dni' ||
            norm === 'rtn' ||
            norm === 'periodo' ||
            norm.includes('periododeinterinato') ||
            norm.includes('periodointerinato') ||
            norm.includes('interinato') ||
            norm.includes('periododecontratacion') ||
            norm.includes('periodocontratacion') ||
            norm.includes('periodecontracion') ||
            norm.includes('contracion') ||
            norm.includes('claveplaza') ||
            norm.includes('clavepor') ||
            norm === 'tipo' ||
            norm === 'contrato' ||
            norm === 'acuerdo' ||
            norm.includes('observacion') ||
            norm.includes('firma')
        ) {
            return false;
        }

        return true;
    }

    /** Elige la hoja más probable de planilla por interinato dentro del libro. */
    function obtenerHojaPredeterminada(workbook) {
        const keywords = ['interinato', 'planilla', 'pago', 'sueldo', 'salario'];
        for (const kw of keywords) {
            const match = workbook.SheetNames.find(name => name.toLowerCase().includes(kw));
            if (match) return match;
        }
        return workbook.SheetNames[0];
    }

    /** Extrae el texto del mes desde el encabezado superior de la planilla (ej. "noviembre del 2026"). */
    function extraerMesDeBanner(rowsData, maxRowIndex) {
        const limit = Math.min(rowsData.length, Math.max(1, maxRowIndex || 10));
        for (let r = 0; r < limit; r++) {
            const row = rowsData[r] || [];
            for (let c = 0; c < row.length; c++) {
                const cell = row[c] ? row[c].toString().trim() : '';
                if (!cell) continue;
                const match = cell.match(/correspondiente\s+al\s+mes\s+de\s+([a-záéíóúñ]+(?:\s+del?\s+\d{4})?)/i);
                if (match && match[1]) {
                    return match[1].replace(/\s+/g, ' ').trim().toLowerCase();
                }
            }
        }
        return '';
    }

    /** Indexa cargos, números de puesto, fechas y periodos a través de todas las hojas del libro. */
    function construirMapaEmpleados(workbook) {
        global.empleadoCargoMap = {};
        global.empleadoNumeroPuestoMap = {};
        global.empleadoIngresoMap = {};
        global.empleadoPeriodoMap = {};

        const keywords = ['interinato', 'planilla', 'pago', 'sueldo', 'salario'];
        const payrollSheets = workbook.SheetNames.filter(name => {
            const lower = name.toLowerCase();
            return keywords.some(kw => lower.includes(kw));
        });
        const sheetsToProcess = payrollSheets.length > 0 ? payrollSheets : workbook.SheetNames;

        sheetsToProcess.forEach(sheetName => {
            try {
                const sheet = workbook.Sheets[sheetName];
                const rowsData = global.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
                if (rowsData.length < 4) return;

                const headerRowIndex = encontrarFilaCabecera(rowsData);
                if (headerRowIndex === -1) return;

                const { headers, startRow } = resolverCabeceras(rowsData, headerRowIndex);
                const idx = mapearIndicesCabecera(headers);
                if (idx.nombreIdx === -1) return;

                const esDobleFila = detectarDobleFila(rowsData, startRow);
                const guardarMeta = (rowA, rowB, rowBIdx) => {
                    const empName = rowA[idx.nombreIdx] ? rowA[idx.nombreIdx].toString().trim().toUpperCase() : '';
                    if (!empName || esFilaResumen(empName)) return;
                    const cargoRaw = idx.puestoIdx !== -1 && rowB[idx.puestoIdx] ? rowB[idx.puestoIdx].toString().replace(/\s+/g, ' ').trim().toUpperCase() : '';
                    const numPuesto = idx.numeroPuestoIdx !== -1 ? leerTextoCeldaPreservandoCeros(sheet, rowBIdx, idx.numeroPuestoIdx, rowB[idx.numeroPuestoIdx]) : '';
                    const ingreso = idx.ingresoIdx !== -1 && rowA[idx.ingresoIdx] !== undefined && rowA[idx.ingresoIdx] !== '' ? parsearFechaIngreso(rowA[idx.ingresoIdx]) : '';
                    const periodo = idx.periodoIdx !== -1 && rowA[idx.periodoIdx] !== undefined && rowA[idx.periodoIdx] !== '' ? parsearFechaIngreso(rowA[idx.periodoIdx]) : '';

                    if (cargoRaw) global.empleadoCargoMap[empName] = cargoRaw;
                    if (numPuesto) global.empleadoNumeroPuestoMap[empName] = numPuesto;
                    if (ingreso) global.empleadoIngresoMap[empName] = ingreso;
                    if (periodo) global.empleadoPeriodoMap[empName] = periodo;
                };

                if (esDobleFila) {
                    let i = startRow;
                    while (i < rowsData.length) {
                        const rowA = rowsData[i];
                        if (rowA && encontrarColumnaNumeroEmpleado(rowA) !== -1) {
                            const hasRowB = Boolean(rowsData[i + 1]);
                            guardarMeta(rowA, hasRowB ? rowsData[i + 1] : rowA, hasRowB ? i + 1 : i);
                            i += 2;
                        } else {
                            i++;
                        }
                    }
                } else {
                    for (let i = startRow; i < rowsData.length; i++) {
                        if (rowsData[i]) guardarMeta(rowsData[i], rowsData[i], i);
                    }
                }
            } catch (e) {
                console.error('Error al indexar hoja Interinato:', sheetName, e);
            }
        });
    }

    function encontrarFilaCabecera(rowsData) {
        for (let i = 0; i < Math.min(rowsData.length, 15); i++) {
            const row = rowsData[i] || [];
            const normalizedRow = row.map(cell => normalize(cell));
            const tieneNombre = normalizedRow.some(cell =>
                cell.includes('nombre') || cell.includes('empleado') || cell.includes('colaborador')
            );
            const tieneMultiplesColumnas = row.filter(cell => cell !== undefined && cell.toString().trim() !== '').length >= 3;
            if (tieneNombre && tieneMultiplesColumnas) return i;
        }
        return -1;
    }

    function resolverCabeceras(rowsData, headerRowIndex) {
        let startRow = headerRowIndex + 1;
        let headers = rowsData[headerRowIndex] || [];
        const rowSiguiente = rowsData[headerRowIndex + 1] || [];
        const rowSiguienteNorm = rowSiguiente.map(h => normalize(h));
        const tieneSegundaCabecera = rowSiguienteNorm.some(h =>
            h === 'cargo' || h.includes('ihss') || h.includes('seguro') || h.includes('retiro') ||
            h.includes('sindicato') || h.includes('impuesto') || h.includes('cooperativa') || h.includes('banco')
        );

        if (tieneSegundaCabecera) {
            startRow = headerRowIndex + 2;
            const h1 = rowsData[headerRowIndex] || [];
            const h2 = rowSiguiente;
            headers = [];
            const maxCols = Math.max(h1.length, h2.length);
            for (let c = 0; c < maxCols; c++) {
                const v1 = h1[c] ? h1[c].toString().trim() : '';
                const v2 = h2[c] ? h2[c].toString().trim() : '';
                if (v1 && v2) headers.push(`${v1} - ${v2}`);
                else headers.push(v1 || v2 || '');
            }
        }
        return { headers, startRow };
    }

    function mapearIndicesCabecera(headers) {
        const idx = {
            nombreIdx: -1,
            puestoIdx: -1,
            numeroPuestoIdx: -1,
            generoIdx: -1,
            ingresoIdx: -1,
            periodoIdx: -1,
            mesIdx: -1,
            asignadoIdx: -1,
            devengadoIdx: -1,
            totalDeduccionesIdx: -1,
            diasTrabajadosIdx: -1
        };

        headers.forEach((header, index) => {
            const norm = normalize(header);
            if (norm.includes('nombre') && idx.nombreIdx === -1) idx.nombreIdx = index;
            if ((norm.includes('cargo') || (norm.includes('puesto') && !norm.includes('impuesto'))) && !norm.includes('numero')) {
                idx.puestoIdx = index;
            }
            if ((norm === 'genero' || norm === 'sexo') && idx.generoIdx === -1) {
                idx.generoIdx = index;
            }
            if ((norm.includes('mes') || norm === 'periodo') && !norm.includes('interinato') && !norm.includes('contrat') && !norm.includes('contraci')) {
                idx.mesIdx = index;
            }
            if ((norm.includes('diastrabaj') || norm.includes('diaslabor') || norm.includes('diaspag') || norm.includes('diastrab') || norm.includes('diaslab') || norm.includes('tiempotrabaj') || norm.includes('diasdetrabajo') || norm === 'dias' || norm === 'dt') && !norm.includes('deduc') && !norm.includes('descuento')) {
                idx.diasTrabajadosIdx = index;
            }
            if ((norm.includes('asignado') || norm.includes('sueldobase') || norm.includes('salariobase') || norm.includes('sueldomensual')) && !norm.includes('dia') && !norm.includes('hora') && !norm.includes('deduc')) {
                idx.asignadoIdx = index;
            }
            if ((norm.includes('devengado') || norm.includes('totaldevengado') || norm.includes('sueldodevengado') || norm.includes('salariodevengado')) && !norm.includes('dia') && !norm.includes('hora') && !norm.includes('deduc')) {
                idx.devengadoIdx = index;
            }
            if (norm.includes('numerodepuesto') || norm.includes('claveplaza') || norm.includes('clavepor') || (norm.includes('puesto') && norm.includes('num'))) {
                idx.numeroPuestoIdx = index;
            }
            if ((norm.includes('total') || norm.startsWith('tot')) && (norm.includes('deduc') || norm.includes('descuent') || norm.includes('retenc'))) {
                idx.totalDeduccionesIdx = index;
            }
            if (norm.includes('ingreso') && !norm.includes('reingreso')) {
                idx.ingresoIdx = index;
            }
            if ((norm.includes('interinato') || norm.includes('periodo') || norm.includes('contratacion') || norm.includes('contracion')) && !norm.includes('reingreso') && idx.periodoIdx === -1) {
                idx.periodoIdx = index;
            }
        });

        if (idx.nombreIdx === -1) idx.nombreIdx = 2;
        if (idx.puestoIdx === -1) idx.puestoIdx = 2;
        if (idx.numeroPuestoIdx === -1) idx.numeroPuestoIdx = 1;
        if (idx.asignadoIdx === -1) idx.asignadoIdx = 5;
        if (idx.devengadoIdx === -1) idx.devengadoIdx = idx.asignadoIdx;

        if (idx.totalDeduccionesIdx === -1) {
            headers.forEach((header, index) => {
                const norm = normalize(header);
                if (norm.includes('neto') || norm.includes('liquido') || norm.includes('totalapagar')) {
                    idx.totalDeduccionesIdx = index;
                }
            });
        }
        if (idx.totalDeduccionesIdx === -1) {
            idx.totalDeduccionesIdx = headers.length;
        }
        return idx;
    }

    function encontrarColumnaNumeroEmpleado(row) {
        if (!row) return -1;
        for (let c = 0; c < 3; c++) {
            if (esNumeroEmpleado(row[c])) return c;
        }
        return -1;
    }

    function detectarDobleFila(rowsData, startRow) {
        for (let k = startRow; k < Math.min(rowsData.length, startRow + 15); k++) {
            const rowVal = rowsData[k] || [];
            const nextRowVal = rowsData[k + 1] || [];
            const foundNumberCol = encontrarColumnaNumeroEmpleado(rowVal);
            if (foundNumberCol !== -1) {
                const nextColVal = nextRowVal[foundNumberCol] ? nextRowVal[foundNumberCol].toString().trim() : '';
                const hasNextData = nextRowVal.some((cell, idx) => idx !== foundNumberCol && cell !== undefined && cell.toString().trim() !== '');
                if (nextColVal === '' && hasNextData) return true;
            }
        }
        return false;
    }

    function esFilaResumen(empName) {
        const norm = normalize(empName);
        if (!norm) return true;
        return (
            norm === 'subtotal' ||
            norm.startsWith('total') ||
            norm.startsWith('grantotal') ||
            norm.includes('transferencia') ||
            norm.includes('vobo') ||
            norm.includes('elaboradopara') ||
            norm.includes('noempleados') ||
            norm.includes('jefaturaderecursoshumanos')
        );
    }

    /** Procesa una hoja completa de planilla de interinato y devuelve empleados + mes detectado. */
    function cargarHojaInterinato(workbook, sheetName, opciones = {}) {
        const sheet = workbook.Sheets[sheetName];
        const rowsData = global.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
        if (rowsData.length < 2) {
            throw new Error(`La hoja de Excel '${sheetName}' no tiene suficientes filas de datos.`);
        }

        const headerRowIndex = encontrarFilaCabecera(rowsData);
        if (headerRowIndex === -1) {
            throw new Error(`No se encontró una fila de encabezados válida en la hoja '${sheetName}'.`);
        }

        const mesDetectado = extraerMesDeBanner(rowsData, headerRowIndex);
        const { headers, startRow } = resolverCabeceras(rowsData, headerRowIndex);
        const idx = mapearIndicesCabecera(headers);
        const esDobleFila = detectarDobleFila(rowsData, startRow);

        const buildEmp = (rowA, rowB, rowIdx, rowBIdx) => {
            const empName = rowA[idx.nombreIdx] ? rowA[idx.nombreIdx].toString().replace(/\s+/g, ' ').trim().toUpperCase() : '';
            if (!empName || esFilaResumen(empName)) return null;

            const sueldoAsignado = round2(parseCleanFloat(rowA[idx.asignadoIdx]));
            const sueldoDevengado = round2(parseCleanFloat(rowA[idx.devengadoIdx]));
            if (sueldoAsignado === 0 && sueldoDevengado === 0) return null;

            const deducciones = [];
            headers.forEach((header, index) => {
                if (index > idx.devengadoIdx && index < idx.totalDeduccionesIdx && esColumnaDeduccion(header)) {
                    const val = round2(parseCleanFloat(rowA[index]));
                    if (val > 0) {
                        const cleanName = header.toString().replace(/\s+/g, ' ').trim()
                            .replace(/^(DEDUCCIONES|Deducciones|Deducción|Deduccion)\s*-\s*/i, '')
                            .replace(/\bI\s+H\s+S\s+S\b/gi, 'I.H.S.S.');
                        if (cleanName) deducciones.push({ nombre: cleanName, monto: val });
                    }
                }
            });

            const totalDeducciones = round2(deducciones.reduce((sum, d) => sum + d.monto, 0));
            const netoPagar = round2(sueldoDevengado - totalDeducciones);

            let empPuesto = idx.puestoIdx !== -1 && rowB && rowB[idx.puestoIdx]
                ? rowB[idx.puestoIdx].toString().replace(/\s+/g, ' ').trim()
                : '';
            if (!empPuesto && global.empleadoCargoMap && global.empleadoCargoMap[empName]) {
                empPuesto = global.empleadoCargoMap[empName];
            }
            if (empPuesto) {
                empPuesto = opciones.puestoModo === 'oracion' ? formatPuestoOracion(empPuesto) : empPuesto.toUpperCase();
            } else {
                empPuesto = 'N/D';
            }

            let empNumPuesto = idx.numeroPuestoIdx !== -1 && rowB
                ? leerTextoCeldaPreservandoCeros(sheet, rowBIdx, idx.numeroPuestoIdx, rowB[idx.numeroPuestoIdx])
                : '';
            if (!empNumPuesto && global.empleadoNumeroPuestoMap && global.empleadoNumeroPuestoMap[empName]) {
                empNumPuesto = global.empleadoNumeroPuestoMap[empName];
            }
            if (!empNumPuesto) empNumPuesto = 'N/D';

            let empIngreso = idx.ingresoIdx !== -1 && rowA[idx.ingresoIdx] !== undefined && rowA[idx.ingresoIdx] !== ''
                ? parsearFechaIngreso(rowA[idx.ingresoIdx])
                : '';
            if (!empIngreso && global.empleadoIngresoMap && global.empleadoIngresoMap[empName]) {
                empIngreso = global.empleadoIngresoMap[empName];
            }
            if (!empIngreso) empIngreso = 'N/D';

            let empPeriodo = idx.periodoIdx !== -1 && rowA[idx.periodoIdx] !== undefined && rowA[idx.periodoIdx] !== ''
                ? parsearFechaIngreso(rowA[idx.periodoIdx])
                : '';
            if (!empPeriodo && global.empleadoPeriodoMap && global.empleadoPeriodoMap[empName]) {
                empPeriodo = global.empleadoPeriodoMap[empName];
            }
            if (!empPeriodo) empPeriodo = 'N/D';

            let empGenero = 'F';
            if (idx.generoIdx !== -1 && rowA[idx.generoIdx] !== undefined && rowA[idx.generoIdx] !== '') {
                const g = rowA[idx.generoIdx].toString().trim().toUpperCase();
                if (g.startsWith('M')) empGenero = 'M';
                else if (g.startsWith('F')) empGenero = 'F';
            }

            const diasTrab = idx.diasTrabajadosIdx !== -1 && rowA[idx.diasTrabajadosIdx] !== undefined
                ? parseCleanFloat(rowA[idx.diasTrabajadosIdx])
                : null;

            return {
                id: rowIdx,
                nombre: empName,
                puesto: empPuesto,
                numeroPuesto: empNumPuesto,
                ingreso: empIngreso,
                periodoInterinato: empPeriodo,
                tipo: 'Interinato',
                genero: empGenero,
                diasTrabajados: diasTrab,
                mes: idx.mesIdx !== -1 && rowA[idx.mesIdx] ? rowA[idx.mesIdx].toString().trim() : (mesDetectado || 'noviembre 2026'),
                sueldoAsignado,
                sueldoDevengado,
                deducciones,
                totalDeducciones,
                netoPagar,
                selected: true
            };
        };

        const empleados = [];
        if (esDobleFila) {
            let i = startRow;
            while (i < rowsData.length) {
                const rowA = rowsData[i];
                if (rowA && encontrarColumnaNumeroEmpleado(rowA) !== -1) {
                    const rowB = rowsData[i + 1];
                    const emp = buildEmp(rowA, rowB || rowA, i, rowB ? i + 1 : i);
                    if (emp) empleados.push(emp);
                    i += 2;
                } else {
                    i++;
                }
            }
        } else {
            for (let i = startRow; i < rowsData.length; i++) {
                const row = rowsData[i];
                if (!row || !row[idx.nombreIdx] || row[idx.nombreIdx].toString().trim() === '') continue;
                const emp = buildEmp(row, row, i, i);
                if (emp) empleados.push(emp);
            }
        }

        return { empleados, mesDetectado };
    }

    function formatMoneda(valor, conEspacioNoRompible = false) {
        const sep = conEspacioNoRompible ? 'L.\u00A0' : 'L. ';
        return sep + Number(valor || 0).toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    function formatNombreOracion(str) {
        if (!str) return '';
        return str.replace(/\s+,/g, ',').replace(/\s+/g, ' ').trim().toLowerCase().split(' ').map(word => {
            if (!word) return '';
            const isRoman = /^(I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII|XIII|XIV|XV)$/i.test(word);
            return isRoman ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1);
        }).join(' ');
    }

    function formatPuestoOracion(str) {
        if (!str) return '';
        const excepciones = ['de', 'del', 'y', 'en', 'el', 'la', 'los', 'las', 'a', 'con', 'por', 'para'];
        return str.replace(/\s+/g, ' ').trim().toLowerCase().split(' ').map((word, i) => {
            if (!word) return '';
            if (i > 0 && excepciones.includes(word)) return word;
            const isRoman = /^(I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII|XIII|XIV|XV)$/i.test(word);
            return isRoman ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1);
        }).join(' ');
    }

    function numeroALetras(numero) {
        const unidades = ['', 'Un', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis', 'Siete', 'Ocho', 'Nueve',
            'Diez', 'Once', 'Doce', 'Trece', 'Catorce', 'Quince', 'Dieciséis',
            'Diecisiete', 'Dieciocho', 'Diecinueve', 'Veinte'];
        const decenas = ['', '', 'Veinti', 'Treinta', 'Cuarenta', 'Cincuenta', 'Sesenta', 'Setenta', 'Ochenta', 'Noventa'];
        const centenas = ['', 'Ciento', 'Doscientos', 'Trescientos', 'Cuatrocientos', 'Quinientos',
            'Seiscientos', 'Setecientos', 'Ochocientos', 'Novecientos'];

        function convertirMenos1000(n) {
            if (n === 0) return '';
            if (n <= 20) return unidades[n];
            if (n < 30) return 'Veinti' + unidades[n - 20].toLowerCase();
            if (n < 100) {
                const d = Math.floor(n / 10);
                const u = n % 10;
                return decenas[d] + (u ? ' y ' + unidades[u] : '');
            }
            if (n === 100) return 'Cien';
            const c = Math.floor(n / 100);
            const resto = n % 100;
            return centenas[c] + (resto ? ' ' + convertirMenos1000(resto) : '');
        }

        function convertir(n) {
            if (n === 0) return 'Cero';
            if (n < 0) return 'Menos ' + convertir(-n);
            let resultado = '';
            const millones = Math.floor(n / 1000000);
            const miles = Math.floor((n % 1000000) / 1000);
            const resto = n % 1000;
            if (millones > 0) resultado += (millones === 1 ? 'Un Millón' : convertirMenos1000(millones) + ' Millones') + ' ';
            if (miles > 0) resultado += (miles === 1 ? 'Mil' : convertirMenos1000(miles) + ' Mil') + ' ';
            if (resto > 0) resultado += convertirMenos1000(resto);
            return resultado.trim();
        }

        const entero = Math.floor(numero);
        const centavos = Math.round((numero - entero) * 100);
        let texto = convertir(entero) + ' Lempiras';
        if (centavos === 0) texto += ' Exactos';
        else texto += ' con ' + String(centavos).padStart(2, '0') + '/100 Centavos';
        return texto;
    }

    function diaEnLetras(dia) {
        const ordinal = ['', 'primero', 'segundo', 'tercero', 'cuarto', 'quinto', 'sexto', 'séptimo',
            'octavo', 'noveno', 'décimo', 'undécimo', 'duodécimo', 'decimotercer',
            'decimocuarto', 'decimoquinto', 'decimosexto', 'decimoséptimo',
            'decimoctavo', 'decimonoveno', 'vigésimo', 'vigésimo primer',
            'vigésimo segundo', 'vigésimo tercer', 'vigésimo cuarto', 'vigésimo quinto',
            'vigésimo sexto', 'vigésimo séptimo', 'vigésimo octavo', 'vigésimo noveno', 'trigésimo', 'trigésimo primer'];
        return ordinal[dia] || String(dia);
    }

    function fechaHoyTextoConstancia() {
        const now = new Date();
        const dia = now.getDate();
        const mes = MESES_ES[now.getMonth()];
        const anio = now.getFullYear();
        return `${diaEnLetras(dia)} (${String(dia).padStart(2, '0')}) días del mes de ${mes} de ${anio}`;
    }

    function obtenerMesDeducciones(selectVal, fechaText) {
        if (selectVal && selectVal !== 'auto') return selectVal;
        const txt = (fechaText || '').toLowerCase();
        for (let i = 0; i < MESES_ES.length; i++) {
            if (txt.includes(MESES_ES[i])) {
                return MESES_ES[(i - 1 + 12) % 12];
            }
        }
        return MESES_ES[(new Date().getMonth() - 1 + 12) % 12];
    }

    function getBase64FromUrl(url) {
        return new Promise(resolve => {
            const img = new global.Image();
            img.crossOrigin = 'Anonymous';
            img.onload = () => {
                const canvas = global.document.createElement('canvas');
                canvas.width = img.width;
                canvas.height = img.height;
                canvas.getContext('2d').drawImage(img, 0, 0);
                resolve(canvas.toDataURL('image/png'));
            };
            img.onerror = () => resolve(null);
            img.src = url;
        });
    }

    /** Dibuja texto enriquecido (**negritas**) justificado recortando espacios finales por línea. */
    function drawRichText(doc, text, x, startY, maxWidth, lineHeight, fontSize, align = 'justify') {
        const paragraphs = text.split('\n');
        let currentY = startY;

        paragraphs.forEach((para, index) => {
            if (index > 0) currentY += lineHeight;

            const parts = para.split('**');
            const tokens = [];
            parts.forEach((part, idx) => {
                const isBold = idx % 2 === 1;
                if (part) {
                    part.split(/([ \t\r\n]+)/).forEach(word => {
                        if (word) tokens.push({ text: word, bold: isBold });
                    });
                }
            });

            const getTokenWidth = (tok) => {
                doc.setFont('helvetica', tok.bold ? 'bold' : 'normal');
                doc.setFontSize(fontSize);
                return doc.getTextWidth(tok.text);
            };

            const lines = [];
            let currentLine = [];
            let currentLineWidth = 0;

            const pushCurrentLine = () => {
                while (currentLine.length > 0 && currentLine[currentLine.length - 1].token.text.trim() === '') {
                    currentLineWidth -= currentLine.pop().width;
                }
                if (currentLine.length > 0) {
                    lines.push({ tokens: currentLine, width: currentLineWidth });
                }
                currentLine = [];
                currentLineWidth = 0;
            };

            for (let i = 0; i < tokens.length; i++) {
                const token = tokens[i];
                if (currentLine.length === 0 && token.text.trim() === '') continue;

                const tokenWidth = getTokenWidth(token);
                if (currentLineWidth + tokenWidth <= maxWidth) {
                    currentLine.push({ token, width: tokenWidth });
                    currentLineWidth += tokenWidth;
                } else {
                    pushCurrentLine();
                    if (token.text.trim() !== '') {
                        currentLine.push({ token, width: tokenWidth });
                        currentLineWidth = tokenWidth;
                    }
                }
            }
            pushCurrentLine();

            for (let l = 0; l < lines.length; l++) {
                const line = lines[l];
                const isLastLine = (l === lines.length - 1);
                const spaceTokens = line.tokens.filter(lt => lt.token.text.trim() === '');
                const numSpaces = spaceTokens.length;

                let spaceExtra = 0;
                if (align === 'justify' && !isLastLine && numSpaces > 0) {
                    spaceExtra = (maxWidth - line.width) / numSpaces;
                }

                let xCursor = x;
                for (let t = 0; t < line.tokens.length; t++) {
                    const { token, width } = line.tokens[t];
                    doc.setFont('helvetica', token.bold ? 'bold' : 'normal');
                    doc.setFontSize(fontSize);
                    if (token.text.trim() !== '') {
                        doc.text(token.text, xCursor, currentY);
                        xCursor += width;
                    } else {
                        xCursor += width + spaceExtra;
                    }
                }
                currentY += lineHeight;
            }
        });

        return currentY;
    }

    /** Construye los textos de constancia laboral para modalidad Interinato (con o sin deducciones). */
    function buildTextoConstanciaInterinato(emp, cfg) {
        const art = emp.genero === 'M' ? ['El ciudadano', 'el cargo', 'labora'] : ['La ciudadana', 'el cargo', 'labora'];
        const tipoTexto = emp.genero === 'M' ? 'como empleado por interinato' : 'como empleada por interinato';
        const nominalInput = (cfg.nominalInput || '').trim();
        const funcionalInput = (cfg.funcionalInput || '').trim();

        let nominalText = '';
        if (nominalInput === '[Excel]') {
            if (emp.puesto && emp.puesto !== 'N/D') nominalText = emp.puesto;
        } else if (nominalInput !== '') {
            nominalText = nominalInput;
        }

        let puestoTexto = '';
        if (nominalText && funcionalInput) {
            puestoTexto = `, en ${art[1]} nominal de **${nominalText}** y desempeñando las funciones de **${funcionalInput}**`;
        } else if (nominalText) {
            puestoTexto = `, en ${art[1]} nominal de **${nominalText}**`;
        } else if (funcionalInput) {
            puestoTexto = `, desempeñando las funciones de **${funcionalInput}**`;
        }

        const sueldoEnLetras = numeroALetras(emp.sueldoDevengado);
        const sueldoFormato = formatMoneda(emp.sueldoDevengado, true);
        const artSuscritas = emp.genero === 'M' ? 'El Suscrito' : 'La Suscrita';

        let datesText = '';
        if (cfg.incluirFechaIngreso && emp.ingreso && emp.ingreso !== 'N/D') {
            datesText += ` a partir del **${emp.ingreso}**`;
        }
        if (cfg.incluirPeriodoInterinato && emp.periodoInterinato && emp.periodoInterinato !== 'N/D') {
            datesText += ` con un periodo de interinato **${emp.periodoInterinato}**`;
        }

        const sufijoDeducciones = cfg.conDeducciones
            ? `, practicándosele en el mes de **${cfg.mesDeducciones}** las siguientes deducciones:`
            : '.';

        const intro = `${artSuscritas} **Jefe Interina de Recursos Humanos** de la Empresa Nacional de Artes Gráficas (ENAG) hace Constar: Que ${art[0]}, **${formatNombreOracion(emp.nombre)}** ${art[2]} en esta institución ${tipoTexto}${puestoTexto}${datesText}` +
            `; devengando un sueldo mensual de ${sueldoEnLetras} (${sueldoFormato})${sufijoDeducciones}`;

        const solicitante = (cfg.solicitante || '').trim();
        const pie = solicitante
            ? `Esta constancia se extiende, para uso exclusivo de **${solicitante}**, en la ciudad de ${cfg.ciudad} al **${cfg.fecha}**.`
            : `Para todos los fines que estime conveniente se extiende la presente en la ciudad de ${cfg.ciudad} al **${cfg.fecha}**.`;

        return { intro, pie, firmante: (cfg.firmante || '').trim(), cargoF: (cfg.cargoF || '').trim() };
    }

    function agregarLeyendaGeneracionPDF(doc) {
        let userName = global.localStorage ? global.localStorage.getItem('enag_username') : '';
        if (!userName && typeof global.firebase !== 'undefined' && global.firebase.auth().currentUser) {
            userName = global.firebase.auth().currentUser.email;
        }
        if (!userName) userName = 'Usuario Desconocido';

        const totalPages = doc.internal.getNumberOfPages();
        for (let i = 1; i <= totalPages; i++) {
            doc.setPage(i);
            doc.setFontSize(8);
            doc.setTextColor(100);
            doc.text('Documento generado por: ' + userName, 14, doc.internal.pageSize.getHeight() - 40);
        }
    }

    function descargarPlantillaInterinato() {
        const headers = [
            'No.', 'Numero de Puesto', 'Nombre/Cargo Asignado', 'Genero', 'Fecha de Ingreso',
            'Sueldo Asignado', 'Sueldo Devengado', 'Periodo de Interinato',
            'Deducción I.H.S.S', 'Deduccion Subsidio IHSS', 'Impuesto sobre la Renta',
            'Otras Deducciones', 'Banco Cuscatlan', 'Cooperativa Elga',
            'Total Deducción', 'Total a Pagar'
        ];
        const rows = [
            ['EMPRESA NACIONAL DE ARTES GRAFICAS'],
            ['PLANILLA DE PAGO DE SUELDOS A LOS EMPLEADOS POR INTERINATO'],
            ['CORRESPONDIENTE AL MES DE NOVIEMBRE DEL 2026'],
            [],
            headers,
            [1, '', 'Flores Palma, Ronald Amael', 'M', '24 de septiembre del 2026', 17238.13, 17238.13, '24-09-2026 al 31-12-2026', 595.16, 0, 0, 0, 0, 0, 595.16, 16642.97],
            ['', '00043', 'Conserje II'],
            [],
            [2, '', 'Mejia Reyes, Claudia Jackeline', 'F', '24 de septiembre del 2026', 18000.00, 18000.00, '24-09-2026 al 31-12-2026', 595.16, 0, 0, 0, 0, 0, 595.16, 17404.84],
            ['', '00069', 'Transcriptor de Procesamiento de Datos']
        ];
        const ws = global.XLSX.utils.aoa_to_sheet(rows);
        const wb = global.XLSX.utils.book_new();
        global.XLSX.utils.book_append_sheet(wb, ws, 'Interinato');
        global.XLSX.writeFile(wb, 'Plantilla_Interinato_ENAG.xlsx');
    }

    global.InterinatoPlanilla = {
        MESES_ES,
        normalize,
        esNumeroEmpleado,
        parseCleanFloat,
        parsearFechaIngreso,
        esColumnaDeduccion,
        obtenerHojaPredeterminada,
        extraerMesDeBanner,
        construirMapaEmpleados,
        cargarHojaInterinato,
        formatMoneda,
        formatNombreOracion,
        formatPuestoOracion,
        numeroALetras,
        diaEnLetras,
        fechaHoyTextoConstancia,
        obtenerMesDeducciones,
        getBase64FromUrl,
        drawRichText,
        buildTextoConstanciaInterinato,
        agregarLeyendaGeneracionPDF,
        descargarPlantillaInterinato
    };
})(typeof window !== 'undefined' ? window : globalThis);
