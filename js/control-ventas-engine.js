/**
 * Motor Automático de Control de Ventas y Cotizaciones — ENAG
 * Replica y automatiza las reglas, fórmulas cruzadas, alertas, indicadores y ranking
 * de la Matriz de Control de Ventas sin requerir fórmulas manuales en Excel.
 */
(function (global) {
    'use strict';

    const ESTADOS_COMERCIALES = [
        'Pendiente cotizar',
        'Cotizada / seguimiento',
        'Aceptada',
        'Rechazada',
        'Cancelada',
        'Sin respuesta'
    ];

    const TIPOS_CLIENTE = [
        'INSTITUCIONAL',
        'SALUD',
        'INTERNO',
        'PRIVADO'
    ];

    const ETAPAS_OPERATIVAS = [
        'Sin iniciar',
        'Cotización entregada a Ventas',
        'Documentación pendiente',
        'En Diseño',
        'Esperando VB',
        'OP emitida',
        'Recibida Producción',
        'Entrega parcial',
        'Ejecutada',
        'Devuelta',
        'Por verificar'
    ];

    const ESTADOS_ENTREGA = [
        'Pendiente',
        'Entrega Parcial',
        'Entrega Total'
    ];

    const PRIORIDADES = ['Alta', 'Media', 'Baja'];

    const COMPLEJIDAD_DISENO = [
        'D1 - Básico',
        'D2 - Estándar',
        'D3 - Complejo'
    ];

    const ESTADOS_VB = [
        'Sin enviar',
        'Sin enviar EN PROCESO',
        'En revisión cliente',
        'Parcial',
        'Aprobado completo',
        'Aprobado completo EN PRODUCCIÓN'
    ];

    const OPCIONES_CHECKLIST = [
        'Pendiente',
        'Sí',
        'No aplica autorizado'
    ];

    const ESTADOS_INCIDENCIA = ['Abierta', 'En proceso', 'Resuelta'];
    const IMPACTOS_INCIDENCIA = ['Alto', 'Medio', 'Bajo'];

    function normalizarTexto(str) {
        return (str || '')
            .toString()
            .trim()
            .replace(/\s+/g, ' ')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
    }

    function canonDeLista(val, lista, fallback) {
        const norm = normalizarTexto(val);
        if (!norm) return fallback !== undefined ? fallback : '';
        const found = lista.find(item => normalizarTexto(item) === norm);
        if (found) return found;
        return String(val).trim().replace(/\s+/g, ' ');
    }

    function isDateObj(val) {
        return Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime());
    }

    function parseMonto(val) {
        if (typeof val === 'number') return Number.isFinite(val) ? Math.round((val + Number.EPSILON) * 100) / 100 : 0;
        if (isDateObj(val)) {
            // Si SheetJS convirtió erróneamente un número grande con formato fecha (como 2803340.66 -> año 9575)
            // SheetJS cellDates convierte Excel serial a UTC/local respecto a 1899-12-30
            const serial = (val.getTime() - Date.UTC(1899, 11, 30) - val.getTimezoneOffset() * 60000) / 86400000;
            return Number.isFinite(serial) ? Math.round((serial + Number.EPSILON) * 100) / 100 : 0;
        }
        if (val === undefined || val === null || val === '') return 0;
        const s = String(val).trim();
        if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
            const d = new Date(s);
            if (!isNaN(d.getTime())) {
                const serial = (d.getTime() / 86400000) + 25569;
                return Math.round((serial + Number.EPSILON) * 100) / 100;
            }
        }
        const cleaned = s
            .replace(/L\.?/gi, '')
            .replace(/,/g, '')
            .replace(/[^0-9.-]/g, '');
        const num = parseFloat(cleaned);
        return Number.isFinite(num) ? Math.round((num + Number.EPSILON) * 100) / 100 : 0;
    }

    function formatLempiras(val) {
        const num = parseMonto(val);
        return 'L. ' + num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function parseFechaISO(val) {
        if (!val) return '';
        if (isDateObj(val)) {
            const y = val.getFullYear();
            const m = String(val.getMonth() + 1).padStart(2, '0');
            const d = String(val.getDate()).padStart(2, '0');
            return `${y}-${m}-${d}`;
        }
        if (typeof val === 'number' && val > 20000 && val < 70000) {
            const dt = new Date(Math.round((val - 25569) * 86400 * 1000));
            if (!isNaN(dt.getTime())) {
                return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
            }
        }
        const s = String(val).trim();
        if (!s || /^(n\/a|na|-|pendiente)$/i.test(s)) return '';
        if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);

        // dd/mm/yyyy or dd-mm-yy(yy)
        const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
        if (m) {
            const dd = String(parseInt(m[1], 10)).padStart(2, '0');
            const mm = String(parseInt(m[2], 10)).padStart(2, '0');
            let yyyy = parseInt(m[3], 10);
            if (yyyy < 100) yyyy += 2000;
            const dObj = new Date(yyyy, parseInt(mm, 10) - 1, parseInt(dd, 10));
            if (!isNaN(dObj.getTime()) && dObj.getFullYear() === yyyy && dObj.getMonth() === parseInt(mm, 10) - 1 && dObj.getDate() === parseInt(dd, 10)) {
                return `${yyyy}-${mm}-${dd}`;
            }
        }
        return '';
    }

    function formatearFechaCorta(iso) {
        const clean = parseFechaISO(iso);
        if (!clean) return '-';
        const [y, m, d] = clean.split('-');
        return `${d}/${m}/${y}`;
    }

    /** Suma días calendario exactos sin desfase de zona horaria. */
    function sumarDiasCalendario(fechaIso, dias) {
        const clean = parseFechaISO(fechaIso);
        const n = parseInt(dias, 10);
        if (!clean || !Number.isInteger(n)) return '';
        const [y, m, d] = clean.split('-').map(Number);
        const cursor = new Date(y, m - 1, d);
        cursor.setDate(cursor.getDate() + n);
        return `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
    }

    /** Equivalente exacto a la fórmula WORKDAY(start, days) de Excel (lunes a viernes). */
    function sumarDiasHabiles(fechaIso, dias) {
        const clean = parseFechaISO(fechaIso);
        const n = parseInt(dias, 10);
        if (!clean || !Number.isInteger(n) || n <= 0) return '';
        const [y, m, d] = clean.split('-').map(Number);
        const cursor = new Date(y, m - 1, d);
        let restantes = n;
        while (restantes > 0) {
            cursor.setDate(cursor.getDate() + 1);
            const day = cursor.getDay();
            if (day !== 0 && day !== 6) {
                restantes--;
            }
        }
        return `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
    }

    /** Extrae N.º de OP desde texto de observaciones, equivalente a REGEXEXTRACT del Excel. */
    function extraerOPDesdeTexto(texto) {
        if (!texto) return '';
        const s = String(texto);
        if (/(sin\s+op|no\s+informad|no\s+indicad)/i.test(s) && !/(?:OP|0P)\s*[:#\-]?\s*[0-9]{3,}/i.test(s)) {
            return '';
        }
        const m = s.match(/(?:OP|0P)\s*[:#\-]?\s*([0-9]+(?:\s*[–\-]\s*[0-9]+)?)/i);
        return m ? m[1].replace(/\s+/g, '') : '';
    }

    function limpiarTextoOP(raw) {
        const s = String(raw || '').trim();
        if (!s || s === '0') return '';
        if (/(sin\s+op|no\s+informad|no\s+indicad|pendiente)/i.test(s)) return '';
        return s;
    }

    /** Calcula situación OP replicando exactamente la fórmula de 'CONTROL OP'!F2. */
    function calcularSituacionOP(opRaw, etapaOperativa) {
        const op = String(opRaw || '').trim();
        const opNorm = normalizarTexto(op);
        const etapaNorm = normalizarTexto(etapaOperativa);

        if (!opNorm || opNorm === '0') {
            return etapaNorm === 'op emitida' ? 'OP emitida, número pendiente' : 'Sin OP informada';
        }
        if (opNorm.includes('contradict') || opNorm.includes('matriz') || opNorm.includes('relacion')) {
            return 'OP contradictoria';
        }
        if (opNorm.includes('verificar') || opNorm.includes('validar')) {
            return 'Rango por verificar';
        }
        if (opNorm.includes('no indicad') || opNorm.includes('pendiente')) {
            return 'OP emitida, número pendiente';
        }
        if (opNorm.includes('no informad') || opNorm.includes('sin op')) {
            return 'Sin OP informada';
        }
        return 'OP identificada';
    }

    function checklistAprobadoOpcional(val) {
        const n = normalizarTexto(val);
        return n === 'si' || n === 'no aplica autorizado';
    }

    function checklistAprobadoEstricto(val) {
        return normalizarTexto(val) === 'si';
    }

    /** Evalúa las reglas automáticas derivadas para un expediente (Documental, OP, Subsanar, Vencimiento). */
    function evaluarExpediente(exp, fechaHoyIso) {
        const hoyIso = parseFechaISO(fechaHoyIso) || parseFechaISO(new Date());
        const doc = exp.checklistDocumental || {};
        const dis = exp.disenoVB || {};
        const opObj = exp.controlOP || {};
        const cont = exp.contacto || {};

        const estadoComercial = canonDeLista(exp.estadoComercial, ESTADOS_COMERCIALES, 'Cotizada / seguimiento');
        const etapaOperativa = canonDeLista(exp.etapaOperativa, ETAPAS_OPERATIVAS, 'Sin iniciar');
        const tipoCliente = canonDeLista(exp.tipoCliente, TIPOS_CLIENTE, 'INSTITUCIONAL');
        const prioridad = canonDeLista(exp.prioridad, PRIORIDADES, 'Media');
        const montoCotizado = parseMonto(exp.montoCotizado);
        const montoFacturado = parseMonto(exp.montoFacturado);
        const tieneMontoFacturadoTotalExp = (
            exp.montoFacturadoTotalExp !== undefined &&
            exp.montoFacturadoTotalExp !== null &&
            exp.montoFacturadoTotalExp !== '' &&
            Number.isFinite(Number(exp.montoFacturadoTotalExp))
        );
        const montoFacturadoTotalExp = tieneMontoFacturadoTotalExp ? parseMonto(exp.montoFacturadoTotalExp) : null;

        const estadoNorm = normalizarTexto(estadoComercial);
        const etapaNorm = normalizarTexto(etapaOperativa);

        // Regla automática de inclusión en Control Documental
        const aplicaControlDocumental = (
            estadoNorm === 'aceptada' ||
            etapaNorm === 'documentacion pendiente' ||
            Boolean(doc.responsableVerificacion || doc.observacionesDoc ||
                checklistAprobadoOpcional(doc.ocOficio) || checklistAprobadoOpcional(doc.f01) ||
                checklistAprobadoEstricto(doc.arteDigital) || checklistAprobadoEstricto(doc.vbFirmado))
        );

        const expedienteCompleto = (
            checklistAprobadoOpcional(doc.ocOficio) &&
            checklistAprobadoOpcional(doc.f01) &&
            checklistAprobadoEstricto(doc.arteDigital) &&
            checklistAprobadoEstricto(doc.vbFirmado) &&
            (checklistAprobadoEstricto(doc.cotizacionAceptada) || estadoNorm === 'aceptada') &&
            checklistAprobadoOpcional(doc.cambiosPrecioRevisados)
        );
        const estadoDocumental = aplicaControlDocumental
            ? (expedienteCompleto ? 'COMPLETO' : 'PENDIENTE')
            : 'N/A';

        // Vinculación de OP automática (campo explícito o extraído de observaciones)
        const opRawExplicito = String(opObj.numeroOP || '').trim();
        const opExtraidaObs = extraerOPDesdeTexto(exp.observaciones);
        const opNumero = limpiarTextoOP(opRawExplicito) || opExtraidaObs || '';
        const situacionOP = calcularSituacionOP(opRawExplicito || opNumero, etapaOperativa);

        const fechaIngresoOP = parseFechaISO(opObj.fechaIngresoOP);
        const avanceOP = (opObj.avanceProduccion && String(opObj.avanceProduccion).trim())
            ? String(opObj.avanceProduccion).trim()
            : etapaOperativa;

        // Regla automática de Procesos a Subsanar
        const sitNorm = normalizarTexto(situacionOP);
        const esSubsanar = (
            etapaNorm === 'devuelta' ||
            etapaNorm === 'por verificar' ||
            sitNorm === 'op contradictoria' ||
            sitNorm === 'rango por verificar'
        );

        // Diseño y VB
        const estadoVBNorm = normalizarTexto(dis.estadoVB);
        const requiereDiseno = Boolean(
            etapaNorm === 'en diseno' ||
            etapaNorm === 'esperando vb' ||
            dis.itemsArtes || dis.complejidad || dis.artesEntregados ||
            (estadoVBNorm && estadoVBNorm !== 'no aplica')
        );

        // Vencimiento en días hábiles (WORKDAY)
        const fechaEntregaBase = parseFechaISO(cont.fechaEntrega) || parseFechaISO(exp.fechaEntregaCotizacion) || parseFechaISO(exp.fechaCotizacion);
        const diasHabiles = parseInt(cont.diasHabiles, 10) || 0;
        const fechaVencimiento = sumarDiasHabiles(fechaEntregaBase, diasHabiles);

        // Entregas parciales y totales por ítem
        const entObj = exp.entrega || {};
        const historialEntregas = Array.isArray(entObj.historial)
            ? entObj.historial.map(h => ({
                fecha: parseFechaISO(h && h.fecha),
                tipo: normalizarTexto(h && h.tipo) === 'total' ? 'Total' : 'Parcial',
                cantidad: parseMonto(h && h.cantidad),
                remision: String((h && h.remision) || '').trim().slice(0, 80),
                recibidoPor: String((h && h.recibidoPor) || '').trim().slice(0, 150),
                observacion: String((h && h.observacion) || '').trim().slice(0, 400)
            }))
            : [];
        const cantidadTotal = parseMonto(entObj.cantidadTotal);
        const sumaHistorialEntregas = historialEntregas.reduce((s, h) => s + h.cantidad, 0);
        const cantidadEntregada = historialEntregas.length > 0 && entObj.cantidadEntregada === undefined
            ? Math.round((sumaHistorialEntregas + Number.EPSILON) * 100) / 100
            : parseMonto(entObj.cantidadEntregada !== undefined ? entObj.cantidadEntregada : sumaHistorialEntregas);
        const estadoEntRawNorm = normalizarTexto(entObj.estadoEntrega);
        let estadoEntrega = 'Pendiente';
        if (estadoEntRawNorm === 'entrega total' || estadoEntRawNorm === 'total') {
            estadoEntrega = 'Entrega Total';
        } else if (estadoEntRawNorm === 'entrega parcial' || estadoEntRawNorm === 'parcial') {
            estadoEntrega = 'Entrega Parcial';
        } else if (estadoEntRawNorm === 'pendiente') {
            estadoEntrega = 'Pendiente';
        } else if (historialEntregas.some(h => h.tipo === 'Total') || (cantidadTotal > 0 && cantidadEntregada >= cantidadTotal)) {
            estadoEntrega = 'Entrega Total';
        } else if (historialEntregas.length > 0 || cantidadEntregada > 0 || etapaNorm === 'entrega parcial') {
            estadoEntrega = 'Entrega Parcial';
        } else if (etapaNorm === 'ejecutada') {
            estadoEntrega = 'Entrega Total';
        }

        const saldoPendienteEntrega = cantidadTotal > 0
            ? Math.max(0, Math.round(((cantidadTotal - cantidadEntregada) + Number.EPSILON) * 100) / 100)
            : 0;
        const porcentajeEntrega = cantidadTotal > 0
            ? Math.min(100, Math.round((cantidadEntregada / cantidadTotal) * 1000) / 10)
            : (estadoEntrega === 'Entrega Total' ? 100 : (estadoEntrega === 'Entrega Parcial' ? 50 : 0));
        const ultimaFechaEntrega = (historialEntregas.length > 0 ? historialEntregas[historialEntregas.length - 1].fecha : '')
            || parseFechaISO(opObj.entregaEfectiva);

        let estadoVencimiento = 'Sin fecha';
        if (fechaVencimiento && hoyIso) {
            if (estadoNorm === 'aceptada' || estadoNorm === 'cancelada' || estadoNorm === 'rechazada' || etapaNorm === 'ejecutada' || estadoEntrega === 'Entrega Total') {
                estadoVencimiento = 'Cerrado';
            } else if (fechaVencimiento < hoyIso) {
                estadoVencimiento = 'Vencido';
            } else {
                const diffDays = Math.round((new Date(fechaVencimiento) - new Date(hoyIso)) / 86400000);
                estadoVencimiento = diffDays <= 2 ? 'Por vencer' : 'En tiempo';
            }
        }

        // Próxima gestión automática: 3 días después de la fecha de registro (fechaSolicitud) si no se indicó otra
        const fechaSolicitudIso = parseFechaISO(exp.fechaSolicitud);
        const fechaProximaGestion = parseFechaISO(exp.fechaProximaGestion)
            || (fechaSolicitudIso ? sumarDiasCalendario(fechaSolicitudIso, 3) : '');

        const expedienteCerradoGestion = (
            estadoNorm === 'cancelada' ||
            estadoNorm === 'rechazada' ||
            etapaNorm === 'ejecutada' ||
            estadoEntrega === 'Entrega Total'
        );

        let estadoProximaGestion = 'SIN_FECHA';
        if (fechaProximaGestion && hoyIso) {
            if (expedienteCerradoGestion) {
                estadoProximaGestion = 'CERRADO';
            } else if (fechaProximaGestion === hoyIso) {
                estadoProximaGestion = 'HOY';
            } else if (fechaProximaGestion < hoyIso) {
                estadoProximaGestion = 'VENCIDA';
            } else {
                estadoProximaGestion = 'PROXIMA';
            }
        }

        const numeroItemRaw = parseInt(exp.numeroItem, 10);
        const numeroItem = Number.isInteger(numeroItemRaw) && numeroItemRaw >= 1 ? numeroItemRaw : 1;
        const nombreItem = String(exp.nombreItem || '').trim();
        const codigoItem = String(exp.codigoItem || '').trim();
        const claveExpediente = normalizarTexto(exp.idExpediente || exp.docId || '');

        return {
            ...exp,
            numeroItem,
            nombreItem,
            codigoItem,
            fechaSolicitud: fechaSolicitudIso || exp.fechaSolicitud || '',
            fechaProximaGestion,
            estadoComercial,
            etapaOperativa,
            tipoCliente,
            prioridad,
            montoCotizado,
            montoFacturado,
            montoFacturadoTotalExp,
            tieneMontoFacturadoTotalExp,
            checklistDocumental: {
                ocOficio: doc.ocOficio || 'Pendiente',
                numeroOC: String(doc.numeroOC || '').trim(),
                f01: doc.f01 || 'Pendiente',
                numeroF01: String(doc.numeroF01 || '').trim(),
                arteDigital: doc.arteDigital || 'Pendiente',
                vbFirmado: doc.vbFirmado || 'Pendiente',
                cotizacionAceptada: doc.cotizacionAceptada || (estadoNorm === 'aceptada' ? 'Sí' : 'Pendiente'),
                cambiosPrecioRevisados: doc.cambiosPrecioRevisados || 'Pendiente',
                responsableVerificacion: doc.responsableVerificacion || '',
                fechaVerificacion: parseFechaISO(doc.fechaVerificacion),
                observacionesDoc: doc.observacionesDoc || ''
            },
            disenoVB: {
                itemsArtes: dis.itemsArtes || '',
                complejidad: dis.complejidad || '',
                fechaSolicitudDiseno: parseFechaISO(dis.fechaSolicitudDiseno),
                fechaCompromiso: parseFechaISO(dis.fechaCompromiso),
                artesEntregados: dis.artesEntregados || '',
                fechaEntregaCompleta: parseFechaISO(dis.fechaEntregaCompleta),
                versionActual: dis.versionActual || '',
                vbAprobadosTotal: dis.vbAprobadosTotal || '',
                estadoVB: dis.estadoVB || '',
                fechaUltimoEnvio: parseFechaISO(dis.fechaUltimoEnvio),
                fechaAprobacion: parseFechaISO(dis.fechaAprobacion),
                responsableDiseno: dis.responsableDiseno || '',
                incidenciaDiseno: dis.incidenciaDiseno || ''
            },
            controlOP: {
                numeroOP: opNumero,
                numeroOPTexto: opRawExplicito || opNumero,
                situacionOP,
                fechaIngresoOP,
                fechaPrevistaEntrega: parseFechaISO(opObj.fechaPrevistaEntrega),
                avanceProduccion: avanceOP,
                entregaEfectiva: parseFechaISO(opObj.entregaEfectiva) || ultimaFechaEntrega,
                observacionOP: opObj.observacionOP || '',
                fuenteInfo: opObj.fuenteInfo || 'Sistema ENAG'
            },
            entrega: {
                estadoEntrega,
                cantidadTotal,
                cantidadEntregada,
                unidad: String(entObj.unidad || '').trim(),
                observacionEntrega: String(entObj.observacionEntrega || '').trim(),
                historial: historialEntregas
            },
            contacto: {
                telefonoCorreo: cont.telefonoCorreo || '',
                fechaEntrega: fechaEntregaBase,
                diasHabiles: diasHabiles > 0 ? diasHabiles : '',
                fechaVencimiento,
                estadoVencimiento
            },
            _calc: {
                aplicaControlDocumental,
                expedienteCompleto,
                estadoDocumental,
                opNumero,
                situacionOP,
                fechaIngresoOP,
                avanceOP,
                esSubsanar,
                requiereDiseno,
                fechaVencimiento,
                estadoVencimiento,
                fechaProximaGestion,
                estadoProximaGestion,
                estadoEntrega,
                cantidadTotal,
                cantidadEntregada,
                saldoPendienteEntrega,
                porcentajeEntrega,
                totalEntregasRegistradas: historialEntregas.length,
                ultimaFechaEntrega,
                claveExpediente,
                numeroItem,
                tieneNumeroItemExplicito: Number.isInteger(numeroItemRaw) && numeroItemRaw >= 1
            }
        };
    }

    function obtenerNumeroItemSeguro(exp, fallbackIdx) {
        const raw = parseInt(exp && exp.numeroItem, 10);
        if (Number.isInteger(raw) && raw >= 1) return raw;
        return Number.isInteger(fallbackIdx) && fallbackIdx >= 1 ? fallbackIdx : 1;
    }

    function siguienteNumeroItem(expedientesRaw, idExpediente) {
        const targetKey = normalizarTexto(idExpediente);
        if (!targetKey) return 1;
        let maxNum = 0;
        let count = 0;
        (expedientesRaw || []).forEach(e => {
            if (normalizarTexto(e.idExpediente) === targetKey) {
                count++;
                const n = parseInt(e.numeroItem, 10);
                if (Number.isInteger(n) && n > maxNum) maxNum = n;
            }
        });
        return Math.max(maxNum, count) + 1;
    }

    function generarDocIdItem(expedientesRaw, idExpediente, numeroItem) {
        const base = String(idExpediente || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_') || ('EXP_' + Date.now());
        const num = parseInt(numeroItem, 10) || 1;
        const usados = new Set((expedientesRaw || []).map(e => String(e.docId || e.id || '').trim()).filter(Boolean));
        if (num === 1 && !usados.has(base)) return base;
        let candidate = `${base}__I${num}`;
        let extra = 2;
        while (usados.has(candidate)) {
            candidate = `${base}__I${num}_${extra++}`;
        }
        return candidate;
    }

    /** Agrupa registros por Expediente padre manteniendo cada ítem ordenado y calculando subtotales de expediente. */
    function ordenarYEnriquecerItemsExpedientes(visiblesEval, todosEvalOpcional) {
        const visibles = Array.isArray(visiblesEval) ? visiblesEval : [];
        const universo = Array.isArray(todosEvalOpcional) && todosEvalOpcional.length ? todosEvalOpcional : visibles;

        const gruposAll = new Map();
        universo.forEach(item => {
            const key = normalizarTexto(item.idExpediente || item.docId || '') || '__SIN_EXP__';
            if (!gruposAll.has(key)) gruposAll.set(key, []);
            gruposAll.get(key).push(item);
        });

        const posPorDoc = new Map();
        const statsAll = new Map();
        gruposAll.forEach((arr, key) => {
            arr.sort((a, b) => {
                const na = parseInt(a.numeroItem, 10) || 9999;
                const nb = parseInt(b.numeroItem, 10) || 9999;
                if (na !== nb) return na - nb;
                return String(a.codigoItem || a.docId || '').localeCompare(String(b.codigoItem || b.docId || ''), 'es');
            });
            let sumCot = 0;
            let sumFac = 0;
            let maxFac = 0;
            let totalFactExplicito = null;
            let entTotExp = 0;
            let entParcExp = 0;
            let entPendExp = 0;
            const opsSet = new Set();
            const clientesSet = new Set();
            const usadosNumSet = new Set();
            let hayNumerosDuplicados = false;
            arr.forEach((it) => {
                if (usadosNumSet.has(it.numeroItem)) hayNumerosDuplicados = true;
                usadosNumSet.add(it.numeroItem);
                const rawTotFac = it.montoFacturadoTotalExp;
                if (totalFactExplicito === null && rawTotFac !== undefined && rawTotFac !== null && rawTotFac !== '' && Number.isFinite(Number(rawTotFac))) {
                    totalFactExplicito = parseMonto(rawTotFac);
                }
            });
            arr.forEach((it, idx) => {
                const docKey = String(it.docId || `${key}_${idx}`);
                const numEfectivo = (!hayNumerosDuplicados && it._calc && it._calc.tieneNumeroItemExplicito)
                    ? it.numeroItem
                    : (idx + 1);
                posPorDoc.set(docKey, { pos: idx + 1, numEfectivo });
                sumCot += parseMonto(it.montoCotizado);
                const itemFac = parseMonto(it.montoFacturado);
                sumFac += itemFac;
                if (itemFac > maxFac) maxFac = itemFac;
                const estEnt = it._calc ? it._calc.estadoEntrega : 'Pendiente';
                if (estEnt === 'Entrega Total') entTotExp++;
                else if (estEnt === 'Entrega Parcial') entParcExp++;
                else entPendExp++;
                const opNum = (it._calc && it._calc.opNumero) ? it._calc.opNumero : '';
                if (opNum) opsSet.add(opNum);
                if (it.cliente && String(it.cliente).trim()) clientesSet.add(String(it.cliente).trim());
            });
            const subtotalCotizadoExp = Math.round((sumCot + Number.EPSILON) * 100) / 100;
            const sumaItemsFacturadoExp = Math.round((sumFac + Number.EPSILON) * 100) / 100;
            // El total facturado del expediente NO se suma automáticamente al agregar ítems:
            // se respeta montoFacturadoTotalExp cuando está definido, o en legados multi-ítem el mayor valor
            // de ítem (evitando duplicar facturas al agregar o valorar ítems individuales).
            const subtotalFacturadoExp = totalFactExplicito !== null
                ? totalFactExplicito
                : (arr.length === 1 ? sumaItemsFacturadoExp : Math.round((maxFac + Number.EPSILON) * 100) / 100);
            const diferenciaFacturadoExp = Math.round(((sumaItemsFacturadoExp - subtotalFacturadoExp) + Number.EPSILON) * 100) / 100;
            statsAll.set(key, {
                idExpediente: arr[0].idExpediente || '',
                totalItemsExp: arr.length,
                subtotalCotizadoExp,
                subtotalFacturadoExp,
                sumaItemsFacturadoExp,
                tieneMontoFacturadoTotalExp: totalFactExplicito !== null,
                diferenciaFacturadoExp,
                entregasTotalesExp: entTotExp,
                entregasParcialesExp: entParcExp,
                entregasPendientesExp: entPendExp,
                opsResumen: Array.from(opsSet),
                clientePrincipal: Array.from(clientesSet)[0] || ''
            });
        });

        const gruposVis = new Map();
        visibles.forEach(item => {
            const key = normalizarTexto(item.idExpediente || item.docId || '') || '__SIN_EXP__';
            if (!gruposVis.has(key)) gruposVis.set(key, []);
            gruposVis.get(key).push(item);
        });

        const llavesOrdenadas = Array.from(gruposVis.keys()).sort((ka, kb) => {
            const a = gruposVis.get(ka)[0];
            const b = gruposVis.get(kb)[0];
            return String(b.idExpediente || b.docId || '').localeCompare(String(a.idExpediente || a.docId || ''), 'es');
        });

        const resultado = [];
        llavesOrdenadas.forEach(key => {
            const arrVis = gruposVis.get(key);
            arrVis.sort((a, b) => {
                const na = parseInt(a.numeroItem, 10) || 9999;
                const nb = parseInt(b.numeroItem, 10) || 9999;
                if (na !== nb) return na - nb;
                return String(a.codigoItem || a.docId || '').localeCompare(String(b.codigoItem || b.docId || ''), 'es');
            });
            const metaAll = statsAll.get(key) || {
                idExpediente: arrVis[0].idExpediente || '',
                totalItemsExp: arrVis.length,
                subtotalCotizadoExp: arrVis.reduce((s, it) => s + parseMonto(it.montoCotizado), 0),
                subtotalFacturadoExp: arrVis.reduce((s, it) => s + parseMonto(it.montoFacturado), 0),
                opsResumen: [],
                clientePrincipal: arrVis[0].cliente || ''
            };
            let sumCotVis = 0;
            let sumFacVis = 0;
            arrVis.forEach(it => {
                sumCotVis += parseMonto(it.montoCotizado);
                sumFacVis += parseMonto(it.montoFacturado);
            });
            arrVis.forEach((it, idxVis) => {
                const docKey = String(it.docId || `${key}_${idxVis}`);
                const infoPos = posPorDoc.get(docKey) || { pos: idxVis + 1, numEfectivo: it.numeroItem || (idxVis + 1) };
                resultado.push({
                    ...it,
                    _grupo: {
                        clave: key,
                        idExpediente: it.idExpediente || metaAll.idExpediente || '',
                        indiceEnExpediente: infoPos.pos,
                        numeroItemEfectivo: infoPos.numEfectivo,
                        totalItemsExp: metaAll.totalItemsExp,
                        totalItemsVisibles: arrVis.length,
                        esPrimeroVisible: idxVis === 0,
                        esMultiItem: metaAll.totalItemsExp > 1 || infoPos.numEfectivo > 1 || Boolean(it.nombreItem),
                        subtotalCotizadoExp: metaAll.subtotalCotizadoExp,
                        subtotalFacturadoExp: metaAll.subtotalFacturadoExp,
                        sumaItemsFacturadoExp: metaAll.sumaItemsFacturadoExp !== undefined ? metaAll.sumaItemsFacturadoExp : Math.round((sumFacVis + Number.EPSILON) * 100) / 100,
                        tieneMontoFacturadoTotalExp: Boolean(metaAll.tieneMontoFacturadoTotalExp),
                        diferenciaFacturadoExp: metaAll.diferenciaFacturadoExp || 0,
                        subtotalCotizadoVis: Math.round((sumCotVis + Number.EPSILON) * 100) / 100,
                        subtotalFacturadoVis: Math.round((sumFacVis + Number.EPSILON) * 100) / 100,
                        entregasTotalesExp: metaAll.entregasTotalesExp || 0,
                        entregasParcialesExp: metaAll.entregasParcialesExp || 0,
                        entregasPendientesExp: metaAll.entregasPendientesExp || 0,
                        opsResumen: metaAll.opsResumen,
                        clientePrincipal: metaAll.clientePrincipal || it.cliente || ''
                    }
                });
            });
        });

        return resultado;
    }

    function normalizarPersonaKey(nombre) {
        const clean = String(nombre || '').trim().replace(/\s+/g, ' ');
        if (!clean) return 'SIN ASIGNAR';
        return normalizarTexto(clean).toUpperCase();
    }

    function tituloPersona(nombre) {
        const clean = String(nombre || '').trim().replace(/\s+/g, ' ');
        return clean ? clean.toUpperCase() : 'SIN ASIGNAR';
    }

    /** Calcula todos los tableros consolidados: INDICADORES, RESUMEN CORPORATIVO y TOP 10 CLIENTES. */
    function calcularTablero(expedientesRaw, incidenciasRaw, fechaHoyIso) {
        const expedientes = ordenarYEnriquecerItemsExpedientes(
            (expedientesRaw || []).map(e => evaluarExpediente(e, fechaHoyIso))
        );
        const incidencias = incidenciasRaw || [];

        const totalExpedientes = expedientes.length;
        const expUnicosMap = new Map();
        expedientes.forEach(e => {
            const k = normalizarTexto(e.idExpediente || e.docId || '');
            if (!k) return;
            expUnicosMap.set(k, (expUnicosMap.get(k) || 0) + 1);
        });
        const totalExpedientesUnicos = expUnicosMap.size;
        const totalItems = expedientes.length;
        const expedientesMultiItem = Array.from(expUnicosMap.values()).filter(cnt => cnt > 1).length;
        let montoTotalCotizado = 0;
        let montoTotalFacturado = 0;
        let cotAceptadas = 0;
        let cotRechazadas = 0;
        let cotCanceladas = 0;
        let cotSeguimiento = 0;
        let cotPendientes = 0;
        let cotSinRespuesta = 0;
        let docsTotal = 0;
        let docsCompletos = 0;
        let docsPendientes = 0;
        let opEjecutadas = 0;
        let montoEjecutadoConfirmado = 0;
        let subsanarCount = 0;
        let disenoAprobados = 0;
        let disenoEnRevision = 0;
        let disenoSinEnviar = 0;
        let entregasTotales = 0;
        let entregasParciales = 0;
        let entregasPendientes = 0;

        const mapEstado = new Map();
        const mapTipoCliente = new Map();
        const mapAsesor = new Map();
        const mapCotizador = new Map();
        const mapEtapa = new Map();
        const mapPrioridad = new Map(['Alta', 'Media', 'Baja', 'Sin Asignar'].map(p => [p, 0]));
        const mapClienteFact = new Map();

        const initAgg = (label) => ({ label, count: 0, montoCotizado: 0, montoFacturado: 0 });
        ESTADOS_COMERCIALES.forEach(e => mapEstado.set(e, initAgg(e)));
        TIPOS_CLIENTE.forEach(t => mapTipoCliente.set(t, initAgg(t)));
        ETAPAS_OPERATIVAS.forEach(et => mapEtapa.set(et, { label: et, count: 0 }));

        const expFactContabilizados = new Set();
        const expEjecContabilizados = new Set();

        expedientes.forEach(e => {
            const gKey = (e._grupo && e._grupo.clave) || normalizarTexto(e.idExpediente || e.docId || '');
            const esPrincipalExp = !expFactContabilizados.has(gKey);
            if (esPrincipalExp) expFactContabilizados.add(gKey);
            // Cada ítem conserva su propio montoFacturado editable sin alterar el total facturado del expediente
            const factExpContable = esPrincipalExp
                ? ((e._grupo && typeof e._grupo.subtotalFacturadoExp === 'number') ? e._grupo.subtotalFacturadoExp : e.montoFacturado)
                : 0;

            montoTotalCotizado += e.montoCotizado;
            montoTotalFacturado += factExpContable;

            const estNorm = normalizarTexto(e.estadoComercial);
            if (estNorm === 'aceptada') cotAceptadas++;
            else if (estNorm === 'rechazada') cotRechazadas++;
            else if (estNorm === 'cancelada') cotCanceladas++;
            else if (estNorm.includes('seguimiento')) cotSeguimiento++;
            else if (estNorm.includes('pendiente')) cotPendientes++;
            else if (estNorm.includes('sin respuesta')) cotSinRespuesta++;

            if (!mapEstado.has(e.estadoComercial)) mapEstado.set(e.estadoComercial, initAgg(e.estadoComercial));
            const stRow = mapEstado.get(e.estadoComercial);
            stRow.count++;
            stRow.montoCotizado += e.montoCotizado;
            stRow.montoFacturado += factExpContable;

            const tc = e.tipoCliente || 'OTROS';
            if (!mapTipoCliente.has(tc)) mapTipoCliente.set(tc, initAgg(tc));
            const tcRow = mapTipoCliente.get(tc);
            tcRow.count++;
            tcRow.montoCotizado += e.montoCotizado;
            tcRow.montoFacturado += factExpContable;

            const aKey = normalizarPersonaKey(e.asesor);
            if (!mapAsesor.has(aKey)) mapAsesor.set(aKey, initAgg(tituloPersona(e.asesor)));
            const aRow = mapAsesor.get(aKey);
            aRow.count++;
            aRow.montoCotizado += e.montoCotizado;
            aRow.montoFacturado += factExpContable;

            const cKey = normalizarPersonaKey(e.cotizador);
            if (!mapCotizador.has(cKey)) mapCotizador.set(cKey, initAgg(tituloPersona(e.cotizador)));
            const cRow = mapCotizador.get(cKey);
            cRow.count++;
            cRow.montoCotizado += e.montoCotizado;
            cRow.montoFacturado += factExpContable;

            if (!mapEtapa.has(e.etapaOperativa)) mapEtapa.set(e.etapaOperativa, { label: e.etapaOperativa, count: 0 });
            mapEtapa.get(e.etapaOperativa).count++;

            const prio = PRIORIDADES.includes(e.prioridad) ? e.prioridad : 'Sin Asignar';
            mapPrioridad.set(prio, (mapPrioridad.get(prio) || 0) + 1);

            if (e._calc.aplicaControlDocumental) {
                docsTotal++;
                if (e._calc.expedienteCompleto) docsCompletos++;
                else docsPendientes++;
            }

            if (normalizarTexto(e.etapaOperativa) === 'ejecutada') {
                opEjecutadas++;
                if (!expEjecContabilizados.has(gKey)) {
                    expEjecContabilizados.add(gKey);
                    montoEjecutadoConfirmado += ((e._grupo && typeof e._grupo.subtotalFacturadoExp === 'number') ? e._grupo.subtotalFacturadoExp : e.montoFacturado);
                }
            }
            if (e._calc.esSubsanar) subsanarCount++;

            if (e._calc.estadoEntrega === 'Entrega Total') entregasTotales++;
            else if (e._calc.estadoEntrega === 'Entrega Parcial') entregasParciales++;
            else entregasPendientes++;

            if (e._calc.requiereDiseno) {
                const vbNorm = normalizarTexto(e.disenoVB.estadoVB);
                if (vbNorm.includes('aprobado completo')) disenoAprobados++;
                else if (vbNorm.includes('revision') || vbNorm.includes('parcial')) disenoEnRevision++;
                else disenoSinEnviar++;
            }

            // Ranking de facturación por cliente (1 vez por expediente usando el total facturado autoritativo)
            const cotExpParaRanking = esPrincipalExp
                ? ((e._grupo && typeof e._grupo.subtotalCotizadoExp === 'number') ? e._grupo.subtotalCotizadoExp : e.montoCotizado)
                : 0;
            if (factExpContable > 0 && e.cliente) {
                const cliKey = normalizarTexto(e.cliente).toUpperCase();
                if (!mapClienteFact.has(cliKey)) {
                    mapClienteFact.set(cliKey, {
                        cliente: String(e.cliente).trim(),
                        tipoCliente: tc,
                        ordenesFacturadas: 0,
                        montoFacturado: 0,
                        montoCotizadoEnFacturadas: 0
                    });
                }
                const cr = mapClienteFact.get(cliKey);
                cr.ordenesFacturadas++;
                cr.montoFacturado += factExpContable;
                cr.montoCotizadoEnFacturadas += cotExpParaRanking;
            }
        });

        const tasaConversionDecisiones = (cotAceptadas + cotRechazadas) > 0
            ? (cotAceptadas / (cotAceptadas + cotRechazadas)) * 100
            : 0;
        const tasaConversionFacturada = montoTotalCotizado > 0
            ? (montoTotalFacturado / montoTotalCotizado) * 100
            : 0;

        // Top 10 Clientes Facturados
        const clientesFacturadosOrdenados = Array.from(mapClienteFact.values())
            .sort((a, b) => b.montoFacturado - a.montoFacturado)
            .map((c, idx) => ({
                posicion: idx + 1,
                ...c,
                porcentajeTotal: montoTotalFacturado > 0 ? (c.montoFacturado / montoTotalFacturado) * 100 : 0
            }));
        const top10Clientes = clientesFacturadosOrdenados.slice(0, 10);
        const subtotalTop10Facturado = top10Clientes.reduce((s, c) => s + c.montoFacturado, 0);
        const subtotalTop10Cotizado = top10Clientes.reduce((s, c) => s + c.montoCotizadoEnFacturadas, 0);
        const subtotalTop10Ordenes = top10Clientes.reduce((s, c) => s + c.ordenesFacturadas, 0);
        const otrosClientes = clientesFacturadosOrdenados.slice(10);
        const otrosClientesFacturado = Math.max(0, montoTotalFacturado - subtotalTop10Facturado);
        const totalOrdenesFacturadas = clientesFacturadosOrdenados.reduce((s, c) => s + c.ordenesFacturadas, 0);
        const totalCotizadoEnFacturadas = clientesFacturadosOrdenados.reduce((s, c) => s + c.montoCotizadoEnFacturadas, 0);

        const expConsolMap = new Map();
        expedientes.forEach(e => {
            const k = normalizarTexto(e.idExpediente || e.docId || '');
            if (!expConsolMap.has(k)) {
                expConsolMap.set(k, {
                    idExpediente: e.idExpediente,
                    cliente: e.cliente,
                    tipoCliente: e.tipoCliente,
                    asesor: e.asesor,
                    estadoComercial: e.estadoComercial,
                    etapaOperativa: e.etapaOperativa,
                    montoCotizado: 0,
                    montoFacturado: 0,
                    itemsCount: 0
                });
            }
            const g = expConsolMap.get(k);
            g.itemsCount++;
            g.montoCotizado += e.montoCotizado;
            g.montoFacturado += e.montoFacturado;
            if (!g.asesor && e.asesor) g.asesor = e.asesor;
            if (g.estadoComercial !== e.estadoComercial) g.estadoComercial = 'Mixto / por ítem';
            if (g.etapaOperativa !== e.etapaOperativa) g.etapaOperativa = 'Mixto / por ítem';
        });
        const top10Expedientes = Array.from(expConsolMap.values())
            .sort((a, b) => b.montoCotizado - a.montoCotizado)
            .slice(0, 10);

        const incidenciasAbiertas = incidencias.filter(i => normalizarTexto(i.estado) !== 'resuelta').length;

        const porEstadoComercial = Array.from(mapEstado.values()).map(r => ({
            ...r,
            pctCotizado: montoTotalCotizado > 0 ? (r.montoCotizado / montoTotalCotizado) * 100 : 0
        }));

        const porTipoCliente = Array.from(mapTipoCliente.values()).map(r => ({
            ...r,
            pctCotizado: montoTotalCotizado > 0 ? (r.montoCotizado / montoTotalCotizado) * 100 : 0
        }));

        const porAsesor = Array.from(mapAsesor.values())
            .sort((a, b) => b.montoCotizado - a.montoCotizado)
            .map(r => ({
                ...r,
                pctEfectividad: r.montoCotizado > 0 ? (r.montoFacturado / r.montoCotizado) * 100 : 0
            }));

        const porCotizador = Array.from(mapCotizador.values())
            .sort((a, b) => b.montoCotizado - a.montoCotizado)
            .map(r => ({
                ...r,
                pctCotizado: montoTotalCotizado > 0 ? (r.montoCotizado / montoTotalCotizado) * 100 : 0
            }));

        const porEtapaOperativa = Array.from(mapEtapa.values()).map(r => ({
            ...r,
            pct: totalExpedientes > 0 ? (r.count / totalExpedientes) * 100 : 0
        }));

        const porPrioridad = Array.from(mapPrioridad.entries()).map(([label, count]) => ({ label, count }));

        return {
            expedientes,
            indicadores: {
                totalExpedientes,
                totalExpedientesUnicos,
                totalItems,
                expedientesMultiItem,
                montoTotalCotizado,
                montoTotalFacturado,
                tasaConversionFacturada,
                tasaConversionDecisiones,
                cotAceptadas,
                cotSeguimiento,
                cotCanceladas,
                cotRechazadas,
                cotCanceladasRechazadas: cotCanceladas + cotRechazadas,
                cotPendientes,
                cotSinRespuesta,
                docsTotal,
                docsCompletos,
                docsPendientes,
                opEjecutadas,
                montoEjecutadoConfirmado,
                subsanarCount,
                disenoAprobados,
                disenoEnRevision,
                disenoSinEnviar,
                entregasTotales,
                entregasParciales,
                entregasPendientes,
                incidenciasTotal: incidencias.length,
                incidenciasAbiertas
            },
            porEstadoComercial,
            porTipoCliente,
            porAsesor,
            porCotizador,
            porEtapaOperativa,
            porPrioridad,
            rankingClientes: {
                top10Clientes,
                subtotalTop10Facturado,
                subtotalTop10Cotizado,
                subtotalTop10Ordenes,
                concentracionTop10Pct: montoTotalFacturado > 0 ? (subtotalTop10Facturado / montoTotalFacturado) * 100 : 0,
                otrosClientesCount: otrosClientes.length,
                otrosClientesNombres: otrosClientes.map(o => o.cliente),
                otrosClientesFacturado,
                otrosClientesOrdenes: Math.max(0, totalOrdenesFacturadas - subtotalTop10Ordenes),
                otrosClientesCotizado: Math.max(0, totalCotizadoEnFacturadas - subtotalTop10Cotizado),
                totalClientesFacturados: clientesFacturadosOrdenados.length,
                totalOrdenesFacturadas,
                totalCotizadoEnFacturadas,
                clienteLider: top10Clientes[0] || null
            },
            top10Expedientes
        };
    }

    function generarSiguienteIdExpediente(expedientes, fechaIso) {
        const ref = parseFechaISO(fechaIso) || parseFechaISO(new Date());
        const [yyyy, mm] = ref.split('-');
        const pref = `ENAG-${yyyy}-${mm}-`;
        let maxSeq = 0;
        (expedientes || []).forEach(e => {
            const id = String(e.idExpediente || '');
            const m = id.match(/^ENAG-(\d{4})-(\d{2})-(\d+)$/);
            if (m && m[1] === yyyy && m[2] === mm) {
                const n = parseInt(m[3], 10);
                if (n > maxSeq) maxSeq = n;
            } else {
                const mAny = id.match(/^ENAG-(\d{4})-\d{2}-(\d+)$/);
                if (mAny && mAny[1] === yyyy) {
                    const n = parseInt(mAny[2], 10);
                    if (n > maxSeq) maxSeq = n;
                }
            }
        });
        return `${pref}${String(maxSeq + 1).padStart(3, '0')}`;
    }

    /** Lee un libro Excel formato 'MATRIZ DE CONTROL DE VENTAS...' y consolida expedientes e incidencias. */
    function importarDesdeWorkbook(wb, XLSX) {
        const findSheet = (pattern) => {
            const name = wb.SheetNames.find(n => normalizarTexto(n).includes(pattern));
            return name ? wb.Sheets[name] : null;
        };
        const getRowsAoa = (ws) => ws ? XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true }) : [];

        // Índices auxiliares por idExpediente o cotización Odoo
        const disenoByKey = new Map();
        const opByKey = new Map();
        const contactoByKey = new Map();
        const docByKey = new Map();

        const regKey = (map, idExp, cot, val) => {
            const kId = normalizarTexto(idExp);
            const kCot = normalizarTexto(cot);
            if (kId && kId !== '#ref!' && !map.has('ID:' + kId)) map.set('ID:' + kId, val);
            if (kCot && kCot !== 'n/a' && !map.has('COT:' + kCot)) map.set('COT:' + kCot, val);
        };
        const getKey = (map, idExp, cot, idDuplicated) => {
            const kId = normalizarTexto(idExp);
            const kCot = normalizarTexto(cot);
            if (kCot && kCot !== 'n/a' && map.has('COT:' + kCot)) return map.get('COT:' + kCot);
            if (!idDuplicated && kId && map.has('ID:' + kId)) return map.get('ID:' + kId);
            return null;
        };

        // 1. DISEÑO Y VB
        const wsDis = findSheet('diseno');
        getRowsAoa(wsDis).slice(3).forEach(r => {
            if (!r[0] && !r[1] && !r[2]) return;
            regKey(disenoByKey, r[0], r[1], {
                itemsArtes: String(r[3] || '').trim(),
                complejidad: String(r[4] || '').trim(),
                fechaSolicitudDiseno: parseFechaISO(r[5]),
                fechaCompromiso: parseFechaISO(r[6]),
                artesEntregados: String(r[7] || '').trim(),
                fechaEntregaCompleta: parseFechaISO(r[8]),
                versionActual: String(r[9] || '').trim(),
                vbAprobadosTotal: String(r[10] || '').trim(),
                estadoVB: String(r[11] || '').trim(),
                fechaUltimoEnvio: parseFechaISO(r[12]),
                fechaAprobacion: parseFechaISO(r[13]),
                responsableDiseno: String(r[14] || '').trim(),
                incidenciaDiseno: String(r[15] || '').trim()
            });
        });

        // 2. CONTROL OP
        const wsOp = findSheet('control op');
        getRowsAoa(wsOp).slice(1).forEach(r => {
            if (!r[0] && !r[1] && !r[2]) return;
            regKey(opByKey, r[0], r[1], {
                numeroOP: String(r[4] || '').trim(),
                fechaIngresoOP: parseFechaISO(r[6]),
                fechaPrevistaEntrega: parseFechaISO(r[7]),
                avanceProduccion: String(r[8] || '').trim(),
                entregaEfectiva: parseFechaISO(r[9]),
                observacionOP: String(r[10] || '').trim(),
                facturaOP: String(r[11] || '').trim(),
                fuenteInfo: String(r[13] || '').trim()
            });
        });

        // 3. CONTACTOS
        const wsCont = findSheet('contactos');
        getRowsAoa(wsCont).slice(1).forEach(r => {
            if (!r[0] && !r[1] && !r[2]) return;
            regKey(contactoByKey, r[0], r[1], {
                telefonoCorreo: String(r[3] || '').trim(),
                fechaEntrega: parseFechaISO(r[4]),
                diasHabiles: parseInt(r[5], 10) || ''
            });
        });

        // 4. DOCUMENTACION DE CLIENTES
        const wsDoc = findSheet('documentacion');
        getRowsAoa(wsDoc).slice(3).forEach(r => {
            const idVal = String(r[0] || '').trim();
            if ((!idVal || idVal === '#REF!') && !r[1] && !r[2]) return;
            const rawOcCell = String(r[3] || '').trim();
            const rawF01Cell = String(r[4] || '').trim();
            const obsDocVal = String(r[12] || '').trim();
            const ocNumFromDoc = extraerNumeroOCDesdeTexto([rawOcCell, obsDocVal]);
            const f01NumFromDoc = extraerNumeroF01DesdeTexto([rawF01Cell, obsDocVal]);
            regKey(docByKey, idVal, r[1], {
                ocOficio: rawOcCell || 'Pendiente',
                numeroOC: ocNumFromDoc,
                f01: rawF01Cell || 'Pendiente',
                numeroF01: f01NumFromDoc,
                arteDigital: String(r[5] || 'Pendiente').trim() || 'Pendiente',
                vbFirmado: String(r[6] || 'Pendiente').trim() || 'Pendiente',
                cotizacionAceptada: String(r[7] || 'Pendiente').trim() || 'Pendiente',
                cambiosPrecioRevisados: String(r[8] || 'Pendiente').trim() || 'Pendiente',
                responsableVerificacion: String(r[10] || '').trim(),
                fechaVerificacion: parseFechaISO(r[11]),
                observacionesDoc: obsDocVal
            });
        });

        // 5. MATRIZ GENERAL DE COTIZACIONES
        const wsMat = findSheet('matriz general');
        const matDataRows = getRowsAoa(wsMat).slice(3).filter(r => {
            const cliente = String(r[4] || '').trim();
            const cotOdoo = String(r[1] || '').trim();
            const desc = String(r[6] || '').trim();
            return Boolean(cliente || cotOdoo || desc || parseMonto(r[11]) !== 0 || parseMonto(r[12]) !== 0);
        });
        const idCounts = new Map();
        matDataRows.forEach(r => {
            const kId = normalizarTexto(r[0]);
            if (kId) idCounts.set(kId, (idCounts.get(kId) || 0) + 1);
        });

        const expedientes = [];
        let autoCounter = 1;
        const itemSeqPorExp = new Map();
        matDataRows.forEach(r => {
            const cliente = String(r[4] || '').trim();
            const idExpRaw = String(r[0] || '').trim();
            const cotOdoo = String(r[1] || '').trim();
            const desc = String(r[6] || '').trim();

            const idExpediente = idExpRaw || `ENAG-IMP-${String(autoCounter++).padStart(3, '0')}`;
            const kExpNorm = normalizarTexto(idExpediente);
            const idDuplicated = (idCounts.get(normalizarTexto(idExpRaw)) || 0) > 1;
            const explicitNumItem = parseInt(r[23], 10);
            const nextSeq = (itemSeqPorExp.get(kExpNorm) || 0) + 1;
            const numeroItem = Number.isInteger(explicitNumItem) && explicitNumItem >= 1 ? explicitNumItem : nextSeq;
            itemSeqPorExp.set(kExpNorm, Math.max(nextSeq, numeroItem));
            const nombreItem = String(r[24] || '').trim();
            const dis = getKey(disenoByKey, idExpRaw, cotOdoo, idDuplicated) || {};
            const op = getKey(opByKey, idExpRaw, cotOdoo, idDuplicated) || {};
            const cont = getKey(contactoByKey, idExpRaw, cotOdoo, idDuplicated) || {};
            const doc = getKey(docByKey, idExpRaw, cotOdoo, idDuplicated) || {};

            const base = {
                idExpediente,
                numeroItem,
                codigoItem: `${idExpediente}-I${numeroItem}`,
                nombreItem,
                cotizacionOdoo: cotOdoo,
                fechaSolicitud: parseFechaISO(r[2]) || parseFechaISO(r[3]),
                cliente,
                tipoCliente: String(r[5] || 'INSTITUCIONAL').trim(),
                descripcion: desc,
                fechaEntregaCotizacion: parseFechaISO(r[7]),
                asesor: String(r[8] || '').trim(),
                cotizador: String(r[9] || '').trim(),
                fechaCotizacion: parseFechaISO(r[10]),
                montoCotizado: parseMonto(r[11]),
                montoFacturado: parseMonto(r[12]),
                estadoComercial: String(r[13] || 'Cotizada / seguimiento').trim(),
                numeroFactura: String(r[14] || op.facturaOP || '').trim(),
                proximaGestion: String(r[15] || '').trim(),
                fechaProximaGestion: parseFechaISO(r[16]),
                prioridad: String(r[17] || 'Media').trim(),
                etapaOperativa: String(r[18] || 'Sin iniciar').trim(),
                observaciones: String(r[19] || '').trim(),
                rutaExpedienteDigital: String(r[20] || '').trim(),
                checklistDocumental: doc,
                disenoVB: dis,
                controlOP: {
                    numeroOP: op.numeroOP || String(r[21] || '').trim(),
                    fechaIngresoOP: op.fechaIngresoOP || parseFechaISO(r[22]),
                    fechaPrevistaEntrega: op.fechaPrevistaEntrega || '',
                    avanceProduccion: op.avanceProduccion || String(r[23] || '').trim(),
                    entregaEfectiva: op.entregaEfectiva || '',
                    observacionOP: op.observacionOP || '',
                    fuenteInfo: op.fuenteInfo || 'Importación Excel'
                },
                contacto: cont
            };
            expedientes.push(evaluarExpediente(base));
        });

        // 6. INCIDENCIAS
        const wsInc = findSheet('incidencias');
        const incidencias = [];
        getRowsAoa(wsInc).slice(3).forEach((r, idx) => {
            if (!r[1] && !r[3] && !r[4]) return;
            incidencias.push({
                id: `INC-IMP-${String(idx + 1).padStart(3, '0')}`,
                fecha: parseFechaISO(r[0]),
                cliente: String(r[1] || '').trim(),
                areaResponsable: String(r[2] || 'VENTAS').trim(),
                tipoIncidencia: String(r[3] || '').trim(),
                descripcion: String(r[4] || '').trim(),
                impacto: canonDeLista(r[5], IMPACTOS_INCIDENCIA, 'Medio'),
                accionCorrectiva: String(r[6] || '').trim(),
                responsable: String(r[7] || '').trim(),
                fechaCompromiso: parseFechaISO(r[8]),
                estado: canonDeLista(r[9], ESTADOS_INCIDENCIA, 'Abierta'),
                fechaSolucion: parseFechaISO(r[10]),
                escaladoA: String(r[11] || '').trim(),
                observaciones: String(r[12] || '').trim()
            });
        });

        return { expedientes, incidencias };
    }

    /** Construye el libro Excel completo multi-hoja con fórmulas dinámicas para descarga. */
    function construirWorkbookExport(expedientesRaw, incidenciasRaw, XLSX, tituloPeriodo) {
        const tab = calcularTablero(expedientesRaw, incidenciasRaw);
        const exps = tab.expedientes;
        const incs = incidenciasRaw || [];
        const wb = XLSX.utils.book_new();
        const maxRowMat = Math.max(4, 3 + exps.length);

        // 1. MATRIZ GENERAL DE COTIZACIONES
        const matRows = [
            [`ENAG | MATRIZ DE CONTROL DE VENTAS Y COTIZACIONES (${tituloPeriodo || 'SISTEMA ENAG'})`],
            [],
            ['ID expediente', 'N.º cotización Odoo', 'Fecha solicitud', 'Cliente / institución', 'TIPO DE CLIENTE', 'Descripción del trabajo', 'Fecha entrega cotización', 'Asesor comercial', 'Cotizador', 'Fecha cotización', 'Monto cotizado L', 'MONTO FACTURADO ÍTEM', 'Estado comercial', '# FACTURA', 'Próxima gestión', 'Fecha próxima gestión', 'Prioridad', 'Etapa operativa', 'Observaciones', 'Ruta expediente digital', 'N.º OP vinculada', 'Fecha ingreso OP', 'Avance OP', 'N.º Ítem', 'Nombre / Código Ítem', 'Estado Entrega', 'Cant. Solicitada', 'Cant. Entregada', 'Avance Entrega (%)', 'Detalle Entregas', 'Total Facturado Exp. (Contable)']
        ];
        const expVistosExcel = new Set();
        exps.forEach(e => {
            const numItem = e._grupo ? e._grupo.numeroItemEfectivo : (e.numeroItem || 1);
            const etiquetaItem = [e.nombreItem, e.codigoItem].filter(Boolean).join(' • ');
            const ent = e.entrega || {};
            const histTxt = (ent.historial || []).map(h => `${formatearFechaCorta(h.fecha)} [${h.tipo}: ${h.cantidad}${h.remision ? ' • ' + h.remision : ''}]`).join(' | ');
            const gKeyEx = (e._grupo && e._grupo.clave) || normalizarTexto(e.idExpediente || e.docId || '');
            const esPrimEx = !expVistosExcel.has(gKeyEx);
            if (esPrimEx) expVistosExcel.add(gKeyEx);
            const factContableEx = esPrimEx ? (e._grupo ? e._grupo.subtotalFacturadoExp : e.montoFacturado) : 0;
            matRows.push([
                e.idExpediente, e.cotizacionOdoo || '', formatearFechaCorta(e.fechaSolicitud),
                e.cliente || '', e.tipoCliente || '', e.descripcion || '',
                formatearFechaCorta(e.fechaEntregaCotizacion), e.asesor || '', e.cotizador || '',
                formatearFechaCorta(e.fechaCotizacion), e.montoCotizado, e.montoFacturado,
                e.estadoComercial, e.numeroFactura || '', e.proximaGestion || '',
                formatearFechaCorta(e.fechaProximaGestion), e.prioridad, e.etapaOperativa,
                e.observaciones || '', e.rutaExpedienteDigital || '',
                e._calc.opNumero || '', formatearFechaCorta(e._calc.fechaIngresoOP), e._calc.avanceOP || '',
                numItem, etiquetaItem, e._calc.estadoEntrega || 'Pendiente',
                ent.cantidadTotal || 0, ent.cantidadEntregada || 0, `${e._calc.porcentajeEntrega || 0}%`, histTxt,
                factContableEx
            ]);
        });
        const wsMat = XLSX.utils.aoa_to_sheet(matRows);
        wsMat['!cols'] = [
            { wch: 18 }, { wch: 14 }, { wch: 13 }, { wch: 36 }, { wch: 15 }, { wch: 34 },
            { wch: 15 }, { wch: 18 }, { wch: 18 }, { wch: 13 }, { wch: 15 }, { wch: 15 },
            { wch: 22 }, { wch: 20 }, { wch: 24 }, { wch: 15 }, { wch: 10 }, { wch: 22 },
            { wch: 30 }, { wch: 24 }, { wch: 14 }, { wch: 13 }, { wch: 20 }, { wch: 10 }, { wch: 26 },
            { wch: 16 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 34 }
        ];
        XLSX.utils.book_append_sheet(wb, wsMat, 'MATRIZ GENERAL DE COTIZACIONES');

        // 2. DOCUMENTACION DE CLIENTES
        const docExps = exps.filter(e => e._calc.aplicaControlDocumental);
        const docRows = [
            ['CONTROL DOCUMENTAL | ANTES DE EMITIR OP'],
            [],
            ['ID expediente', 'N.º cotización', 'Cliente', 'OC u oficio', 'F-01', 'Arte digital recibido', 'VB firmado/sellado', 'Cotización aceptada', 'Cambios precio revisados', 'Expediente completo', 'Responsable verificación', 'Fecha verificación', 'Observaciones']
        ];
        docExps.forEach((e, idx) => {
            const rNum = 4 + idx;
            const d = e.checklistDocumental;
            docRows.push([
                e.idExpediente, e.cotizacionOdoo || '', e.cliente || '',
                d.ocOficio, d.f01, d.arteDigital, d.vbFirmado, d.cotizacionAceptada, d.cambiosPrecioRevisados,
                { f: `IF(AND(OR(D${rNum}="Sí",D${rNum}="No aplica autorizado"),OR(E${rNum}="Sí",E${rNum}="No aplica autorizado"),F${rNum}="Sí",G${rNum}="Sí",H${rNum}="Sí",OR(I${rNum}="Sí",I${rNum}="No aplica autorizado")),"COMPLETO","PENDIENTE")` },
                d.responsableVerificacion || '', formatearFechaCorta(d.fechaVerificacion), d.observacionesDoc || ''
            ]);
        });
        const wsDoc = XLSX.utils.aoa_to_sheet(docRows);
        XLSX.utils.book_append_sheet(wb, wsDoc, 'DOCUMENTACION DE CLIENTES');

        // 3. DISEÑO Y VB
        const disExps = exps.filter(e => e._calc.requiereDiseno);
        const disRows = [
            ['DISEÑO Y VISTOS BUENOS | CONTROL POR LOTE'],
            [],
            ['ID expediente', 'N.º cotización', 'Cliente', 'Ítems / artes solicitados', 'Complejidad', 'Fecha solicitud Diseño', 'Fecha compromiso', 'Artes entregados', 'Fecha entrega completa', 'Versión', 'VB aprobados / total', 'Estado VB', 'Último envío cliente', 'Fecha aprobación', 'Responsable', 'Incidencia / corrección']
        ];
        disExps.forEach(e => {
            const g = e.disenoVB;
            disRows.push([
                e.idExpediente, e.cotizacionOdoo || '', e.cliente || '', g.itemsArtes, g.complejidad,
                formatearFechaCorta(g.fechaSolicitudDiseno), formatearFechaCorta(g.fechaCompromiso),
                g.artesEntregados, formatearFechaCorta(g.fechaEntregaCompleta), g.versionActual,
                g.vbAprobadosTotal, g.estadoVB, formatearFechaCorta(g.fechaUltimoEnvio),
                formatearFechaCorta(g.fechaAprobacion), g.responsableDiseno, g.incidenciaDiseno
            ]);
        });
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(disRows), 'DISEÑO Y VB');

        // 4. CONTROL OP
        const opRows = [
            ['ID expediente', 'Cotización Odoo', 'Cliente / institución', 'Área / sector', 'OP vinculada', 'Situación OP', 'Fecha ingreso OP', 'Fecha prevista entrega', 'Avance producción', 'Entrega efectiva', 'Observación OP', 'Factura vinculada', 'Próxima gestión', 'Estado Entrega Ítem', 'Cant. Total / Entregada']
        ];
        exps.filter(e => e._calc.opNumero || normalizarTexto(e.estadoComercial) === 'aceptada' || normalizarTexto(e.etapaOperativa) === 'op emitida' || normalizarTexto(e.etapaOperativa) === 'recibida produccion' || normalizarTexto(e.etapaOperativa) === 'entrega parcial' || normalizarTexto(e.etapaOperativa) === 'ejecutada' || e._calc.estadoEntrega !== 'Pendiente')
            .forEach(e => {
                const o = e.controlOP;
                const ent = e.entrega || {};
                const cantTxt = ent.cantidadTotal > 0 ? `${ent.cantidadEntregada || 0} / ${ent.cantidadTotal} (${e._calc.porcentajeEntrega}%)` : `${ent.cantidadEntregada || 0} entreg.`;
                opRows.push([
                    e.idExpediente, e.cotizacionOdoo || '', e.cliente || '', e.tipoCliente || '',
                    e._calc.opNumero, e._calc.situacionOP, formatearFechaCorta(o.fechaIngresoOP),
                    formatearFechaCorta(o.fechaPrevistaEntrega), e._calc.avanceOP, formatearFechaCorta(o.entregaEfectiva),
                    o.observacionOP || '', e.numeroFactura || '', e.proximaGestion || '',
                    e._calc.estadoEntrega, cantTxt
                ]);
            });
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(opRows), 'CONTROL OP');

        // 5. PROCESOS A SUBSANAR
        const subRows = [
            ['ID expediente', 'N.º cotización Odoo', 'N.º OP', 'Fecha ingreso OP', 'Cliente', 'Descripción del trabajo', 'Etapa operativa', 'Situación OP', 'Asesor responsable', 'Observaciones']
        ];
        exps.filter(e => e._calc.esSubsanar).forEach(e => {
            subRows.push([
                e.idExpediente, e.cotizacionOdoo || '', e._calc.opNumero || '', formatearFechaCorta(e._calc.fechaIngresoOP),
                e.cliente || '', e.descripcion || '', e.etapaOperativa, e._calc.situacionOP, e.asesor || '', e.observaciones || ''
            ]);
        });
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(subRows), 'PROCESOS A SUBSANAR');

        // 6. CONTACTOS
        const contRows = [
            ['ID expediente', 'N.º cotización', 'Cliente', 'Contacto teléfono / correo', 'Fecha de entrega', 'Días hábiles informados', 'Vencimiento', 'Estatus plazo', 'Estado comercial']
        ];
        exps.forEach(e => {
            contRows.push([
                e.idExpediente, e.cotizacionOdoo || '', e.cliente || '', e.contacto.telefonoCorreo || '',
                formatearFechaCorta(e.contacto.fechaEntrega), e.contacto.diasHabiles || '',
                formatearFechaCorta(e.contacto.fechaVencimiento), e._calc.estadoVencimiento, e.estadoComercial
            ]);
        });
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(contRows), 'CONTACTOS');

        // 7. INCIDENCIAS
        const incRows = [
            ['INCIDENCIAS Y ALERTAS | RESPONSABLE Y SOLUCIÓN'],
            [],
            ['Fecha', 'Cliente', 'Área responsable', 'Tipo de incidencia', 'Descripción', 'Impacto', 'Acción correctiva', 'Responsable', 'Fecha compromiso', 'Estado', 'Fecha solución', 'Escalado a', 'Observación']
        ];
        incs.forEach(i => {
            incRows.push([
                formatearFechaCorta(i.fecha), i.cliente || '', i.areaResponsable || '', i.tipoIncidencia || '',
                i.descripcion || '', i.impacto || '', i.accionCorrectiva || '', i.responsable || '',
                formatearFechaCorta(i.fechaCompromiso), i.estado || '', formatearFechaCorta(i.fechaSolucion),
                i.escaladoA || '', i.observaciones || ''
            ]);
        });
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(incRows), 'INCIDENCIAS');

        // 8. INDICADORES Y RESUMEN CORPORATIVO (con fórmulas vivas hacia MATRIZ GENERAL)
        const docMax = Math.max(4, 3 + docExps.length);
        const corpRows = [
            ['EMPRESA NACIONAL DE ARTES GRÁFICAS (ENAG) | RESUMEN CORPORATIVO EJECUTIVO'],
            [`MATRIZ DE CONTROL DE VENTAS Y COTIZACIONES (${tituloPeriodo || 'SISTEMA ENAG'})`],
            [],
            ['INDICADOR', 'RESULTADO'],
            ['Expedientes registrados', { f: `COUNTIF('MATRIZ GENERAL DE COTIZACIONES'!D4:D${maxRowMat},"<>")` }],
            ['Monto total cotizado (L)', { f: `SUM('MATRIZ GENERAL DE COTIZACIONES'!K4:K${maxRowMat})` }],
            ['Monto total facturado (L)', { f: `SUM('MATRIZ GENERAL DE COTIZACIONES'!AE4:AE${maxRowMat})` }],
            ['Tasa conversión facturada', { f: 'IFERROR(B7/B6,0)' }],
            ['Cotizaciones aceptadas', { f: `COUNTIF('MATRIZ GENERAL DE COTIZACIONES'!M4:M${maxRowMat},"Aceptada")` }],
            ['Conversión sobre decisiones (%)', { f: `IFERROR(B9/(B9+COUNTIF('MATRIZ GENERAL DE COTIZACIONES'!M4:M${maxRowMat},"Rechazada")),0)` }],
            ['Expedientes listos para OP', { f: `COUNTIF('DOCUMENTACION DE CLIENTES'!J4:J${docMax},"COMPLETO")` }],
            ['OP ejecutadas', { f: `COUNTIF('MATRIZ GENERAL DE COTIZACIONES'!R4:R${maxRowMat},"Ejecutada")` }],
            ['Monto ejecutado confirmado (L)', { f: `SUMIF('MATRIZ GENERAL DE COTIZACIONES'!R4:R${maxRowMat},"Ejecutada",'MATRIZ GENERAL DE COTIZACIONES'!AE4:AE${maxRowMat})` }],
            [],
            ['ESTADO COMERCIAL', 'Expedientes', 'Monto Cotizado (L)', 'Monto Facturado (L)']
        ];
        tab.porEstadoComercial.forEach((row, i) => {
            const rr = 16 + i;
            corpRows.push([
                row.label,
                { f: `COUNTIF('MATRIZ GENERAL DE COTIZACIONES'!$M$4:$M$${maxRowMat},A${rr})` },
                { f: `SUMIF('MATRIZ GENERAL DE COTIZACIONES'!$M$4:$M$${maxRowMat},A${rr},'MATRIZ GENERAL DE COTIZACIONES'!$K$4:$K$${maxRowMat})` },
                { f: `SUMIF('MATRIZ GENERAL DE COTIZACIONES'!$M$4:$M$${maxRowMat},A${rr},'MATRIZ GENERAL DE COTIZACIONES'!$AE$4:$AE$${maxRowMat})` }
            ]);
        });
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(corpRows), 'INDICADORES Y RESUMEN');

        // 9. TOP 10 CLIENTES
        const rk = tab.rankingClientes;
        const topRows = [
            ['EMPRESA NACIONAL DE ARTES GRÁFICAS (ENAG) | TOP 10 CLIENTES'],
            [`Período: ${tituloPeriodo || 'Actual'}`],
            [],
            ['Posición', 'Cliente / Institución', 'Tipo de Cliente', 'Órdenes Facturadas', 'Monto Facturado (L)', '% del Total Facturado', 'Monto Cotizado (L)']
        ];
        rk.top10Clientes.forEach((c, idx) => {
            const rr = 5 + idx;
            topRows.push([
                c.posicion, c.cliente, c.tipoCliente,
                { f: `COUNTIFS('MATRIZ GENERAL DE COTIZACIONES'!$D$4:$D$${maxRowMat},B${rr},'MATRIZ GENERAL DE COTIZACIONES'!$AE$4:$AE$${maxRowMat},">0")` },
                { f: `SUMIFS('MATRIZ GENERAL DE COTIZACIONES'!$AE$4:$AE$${maxRowMat},'MATRIZ GENERAL DE COTIZACIONES'!$D$4:$D$${maxRowMat},B${rr})` },
                c.porcentajeTotal / 100,
                { f: `SUMIFS('MATRIZ GENERAL DE COTIZACIONES'!$K$4:$K$${maxRowMat},'MATRIZ GENERAL DE COTIZACIONES'!$D$4:$D$${maxRowMat},B${rr},'MATRIZ GENERAL DE COTIZACIONES'!$AE$4:$AE$${maxRowMat},">0")` }
            ]);
        });
        topRows.push(['', 'TOTAL GENERAL FACTURADO', `${rk.totalClientesFacturados} clientes`, rk.totalOrdenesFacturadas, { f: `SUM('MATRIZ GENERAL DE COTIZACIONES'!$AE$4:$AE$${maxRowMat})` }, 1, rk.totalCotizadoEnFacturadas]);
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(topRows), 'TOP 10 CLIENTES');

        return wb;
    }

    const VALORES_SOLO_ESTADO_DOC = new Set(['pendiente', 'si', 'no', 'n/a', 'na', 'no aplica', 'no aplica autorizado', '-', '--', 'completo']);

    function limpiarCodigoReferenciaDoc(val) {
        let s = String(val || '').trim();
        s = s.replace(/^[,;:\-\s]+/, '').replace(/[.,;:\s]+$/, '').trim();
        if (!s || VALORES_SOLO_ESTADO_DOC.has(normalizarTexto(s))) return '';
        return s.slice(0, 60);
    }

    function extraerNumeroF01DesdeTexto(fuentes) {
        const lista = Array.isArray(fuentes) ? fuentes : [fuentes];
        const regexes = [
            /\b(?:formulario\s+)?f[\s\-]?0?1(?:\b|(?=[-:#=\s°º]))\s*(?:n[°ºo]\.?|num(?:ero)?\.?|#|:|-|=|\s)*\s*([A-Z0-9][A-Z0-9\-\/\.]{1,40})/gi,
            /\b(F[\s\-]?01[\-\/][A-Z0-9][A-Z0-9\-\/\.]{1,40})\b/gi
        ];
        for (const src of lista) {
            const txt = String(src || '').trim();
            if (!txt) continue;
            const norm = normalizarTexto(txt);
            if (!VALORES_SOLO_ESTADO_DOC.has(norm) && /\d/.test(txt) && /^[A-Z0-9][A-Z0-9\-\/\.]{1,40}$/i.test(txt)) {
                return txt.slice(0, 60);
            }
            for (const re of regexes) {
                re.lastIndex = 0;
                let m;
                while ((m = re.exec(txt)) !== null) {
                    const cand = limpiarCodigoReferenciaDoc(m[1]);
                    if (cand && /\d/.test(cand) && !/^(no|num|numero|si|aplica|recibido|entregado|pendiente)$/i.test(normalizarTexto(cand))) {
                        return cand;
                    }
                }
            }
        }
        return '';
    }

    function extraerNumeroOCDesdeTexto(fuentes) {
        const lista = Array.isArray(fuentes) ? fuentes : [fuentes];
        const regexes = [
            /\b(?:o\.?\s*c\.?|o\/c|oc|orden\s+de\s+compra|oficio)(?:\b|(?=[-:#=\s°º]))\s*(?:n[°ºo]\.?|num(?:ero)?\.?|#|:|-|=|\s)*\s*([A-Z0-9][A-Z0-9\-\/\.]{1,40})/gi
        ];
        for (const src of lista) {
            const txt = String(src || '').trim();
            if (!txt) continue;
            const norm = normalizarTexto(txt);
            if (!VALORES_SOLO_ESTADO_DOC.has(norm) && /\d/.test(txt) && /^[A-Z0-9][A-Z0-9\-\/\.]{1,40}$/i.test(txt)) {
                return txt.slice(0, 60);
            }
            for (const re of regexes) {
                re.lastIndex = 0;
                let m;
                while ((m = re.exec(txt)) !== null) {
                    const cand = limpiarCodigoReferenciaDoc(m[1]);
                    if (cand && /\d/.test(cand) && !/^(no|num|numero|compra|oficio|si|aplica|recibido|entregado|pendiente)$/i.test(normalizarTexto(cand))) {
                        return cand;
                    }
                }
            }
        }
        return '';
    }

    /**
     * Construye de forma estricta los identificadores separados para Visto Bueno Móvil:
     * - exp: ID de Expediente (nunca mezclado en Orden de Compra)
     * - oc: N.º de Orden de Compra / Oficio (explicitamente guardado o extraído; nunca ID Expediente ni N.º OP)
     * - f01: N.º de F-01 (explicitamente guardado o extraído)
     * - cot: N.º de Cotización Odoo
     */
    function extraerReferenciasVBExpediente(expEvaluado) {
        const e = expEvaluado || {};
        const doc = e.checklistDocumental || {};
        const op = e.controlOP || {};
        const textosRef = [
            doc.observacionesDoc,
            e.observaciones,
            op.observacionOP,
            e.descripcion
        ];

        const ocExplicita = limpiarCodigoReferenciaDoc(doc.numeroOC);
        const f01Explicito = limpiarCodigoReferenciaDoc(doc.numeroF01);

        const ocFinal = ocExplicita || extraerNumeroOCDesdeTexto([doc.ocOficio, ...textosRef]);
        const f01Final = f01Explicito || extraerNumeroF01DesdeTexto([doc.f01, ...textosRef]);

        const cotRaw = String(e.cotizacionOdoo || '').trim();
        const cotFinal = /^(n\/a|na|-|pendiente)$/i.test(cotRaw) ? '' : cotRaw.slice(0, 60);

        return {
            exp: String(e.idExpediente || '').trim().slice(0, 80),
            oc: ocFinal,
            f01: f01Final,
            cot: cotFinal
        };
    }

    /**
     * Consolida los datos compartidos a nivel de expediente desde todos sus ítems existentes
     * (evita tener que re-digitar campos y evita perder referencias si se agrega un ítem desde un ítem secundario).
     */
    function obtenerDatosBaseExpediente(expedientesRaw, idExpediente) {
        const targetKey = normalizarTexto(idExpediente);
        if (!targetKey) return null;
        const hermanos = (expedientesRaw || [])
            .filter(e => normalizarTexto(e.idExpediente) === targetKey)
            .map(e => evaluarExpediente(e))
            .sort((a, b) => (parseInt(a.numeroItem, 10) || 9999) - (parseInt(b.numeroItem, 10) || 9999));
        if (!hermanos.length) return null;

        const pick = (fn) => {
            for (const h of hermanos) {
                const v = fn(h);
                if (v !== undefined && v !== null && String(v).trim() !== '') return v;
            }
            return '';
        };
        const enriquecidos = ordenarYEnriquecerItemsExpedientes(hermanos);
        const g = enriquecidos[0] && enriquecidos[0]._grupo ? enriquecidos[0]._grupo : null;

        return {
            idExpediente: hermanos[0].idExpediente || idExpediente,
            totalItemsActuales: hermanos.length,
            siguienteNumeroItem: siguienteNumeroItem(expedientesRaw, idExpediente),
            cliente: pick(h => h.cliente),
            tipoCliente: pick(h => h.tipoCliente) || 'INSTITUCIONAL',
            cotizacionOdoo: pick(h => h.cotizacionOdoo),
            fechaSolicitud: pick(h => h.fechaSolicitud),
            fechaEntregaCotizacion: pick(h => h.fechaEntregaCotizacion),
            fechaCotizacion: pick(h => h.fechaCotizacion),
            asesor: pick(h => h.asesor),
            cotizador: pick(h => h.cotizador),
            estadoComercial: pick(h => h.estadoComercial) || 'Cotizada / seguimiento',
            etapaOperativa: pick(h => h.etapaOperativa) || 'Sin iniciar',
            prioridad: pick(h => h.prioridad) || 'Media',
            rutaExpedienteDigital: pick(h => h.rutaExpedienteDigital),
            numeroFactura: pick(h => h.numeroFactura),
            montoFacturadoTotalExp: g ? g.subtotalFacturadoExp : 0,
            subtotalCotizadoExp: g ? g.subtotalCotizadoExp : 0,
            contacto: {
                telefonoCorreo: pick(h => h.contacto && h.contacto.telefonoCorreo),
                fechaEntrega: pick(h => h.contacto && h.contacto.fechaEntrega),
                diasHabiles: pick(h => h.contacto && h.contacto.diasHabiles)
            },
            controlOP: {
                numeroOP: pick(h => h.controlOP && (h.controlOP.numeroOPTexto || h.controlOP.numeroOP)),
                fechaIngresoOP: pick(h => h.controlOP && h.controlOP.fechaIngresoOP),
                fechaPrevistaEntrega: pick(h => h.controlOP && h.controlOP.fechaPrevistaEntrega),
                fuenteInfo: pick(h => h.controlOP && h.controlOP.fuenteInfo) || 'Sistema ENAG'
            },
            checklistDocumental: {
                ocOficio: pick(h => h.checklistDocumental && h.checklistDocumental.ocOficio !== 'Pendiente' ? h.checklistDocumental.ocOficio : '') || 'Pendiente',
                numeroOC: pick(h => h.checklistDocumental && h.checklistDocumental.numeroOC),
                f01: pick(h => h.checklistDocumental && h.checklistDocumental.f01 !== 'Pendiente' ? h.checklistDocumental.f01 : '') || 'Pendiente',
                numeroF01: pick(h => h.checklistDocumental && h.checklistDocumental.numeroF01),
                cotizacionAceptada: pick(h => h.checklistDocumental && h.checklistDocumental.cotizacionAceptada !== 'Pendiente' ? h.checklistDocumental.cotizacionAceptada : '') || 'Pendiente',
                cambiosPrecioRevisados: pick(h => h.checklistDocumental && h.checklistDocumental.cambiosPrecioRevisados !== 'Pendiente' ? h.checklistDocumental.cambiosPrecioRevisados : '') || 'Pendiente',
                responsableVerificacion: pick(h => h.checklistDocumental && h.checklistDocumental.responsableVerificacion),
                fechaVerificacion: pick(h => h.checklistDocumental && h.checklistDocumental.fechaVerificacion)
            }
        };
    }

    /** Detecta si ya existe un ítem idéntico (mismo nombre/descripción) dentro del mismo expediente. */
    function buscarItemDuplicadoEnExpediente(expedientesRaw, idExpediente, nombreItem, descripcion, excludeDocId) {
        const targetKey = normalizarTexto(idExpediente);
        const nomNorm = normalizarTexto(nombreItem);
        const descNorm = normalizarTexto(descripcion);
        if (!targetKey || (!nomNorm && !descNorm)) return null;
        return (expedientesRaw || []).find(e => {
            if (normalizarTexto(e.idExpediente) !== targetKey) return false;
            if (excludeDocId && e.docId === excludeDocId) return false;
            const eNom = normalizarTexto(e.nombreItem);
            const eDesc = normalizarTexto(e.descripcion);
            return (descNorm && eDesc === descNorm && (!nomNorm || eNom === nomNorm))
                || (nomNorm && eNom === nomNorm && (!descNorm || eDesc === descNorm));
        }) || null;
    }

    global.ENAG_CONTROL_VENTAS = {
        ESTADOS_COMERCIALES,
        TIPOS_CLIENTE,
        ETAPAS_OPERATIVAS,
        ESTADOS_ENTREGA,
        PRIORIDADES,
        COMPLEJIDAD_DISENO,
        ESTADOS_VB,
        OPCIONES_CHECKLIST,
        ESTADOS_INCIDENCIA,
        IMPACTOS_INCIDENCIA,
        normalizarTexto,
        canonDeLista,
        parseMonto,
        formatLempiras,
        parseFechaISO,
        formatearFechaCorta,
        sumarDiasCalendario,
        sumarDiasHabiles,
        extraerOPDesdeTexto,
        extraerNumeroF01DesdeTexto,
        extraerNumeroOCDesdeTexto,
        extraerReferenciasVBExpediente,
        calcularSituacionOP,
        evaluarExpediente,
        ordenarYEnriquecerItemsExpedientes,
        siguienteNumeroItem,
        generarDocIdItem,
        obtenerNumeroItemSeguro,
        obtenerDatosBaseExpediente,
        buscarItemDuplicadoEnExpediente,
        calcularTablero,
        generarSiguienteIdExpediente,
        importarDesdeWorkbook,
        construirWorkbookExport
    };
})(typeof window !== 'undefined' ? window : globalThis);
