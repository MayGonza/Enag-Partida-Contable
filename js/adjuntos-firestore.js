/**
 * Motor Compartido de Adjuntos en Cloud Firestore — ENAG
 * Soporta hasta 12 imágenes/archivos por registro y PDFs de hasta 5 MB
 * mediante fragmentación automática (chunking) transparente en subcolecciones /adjuntos,
 * manteniendo 100% de compatibilidad con documentos previos sin fragmentar.
 */
(function (global) {
    'use strict';

    const MAX_PDF_BYTES = 5 * 1024 * 1024; // 5 MB (5,242,880 bytes)
    const MAX_IMG_BYTES = 680 * 1024; // 680 KB por imagen comprimida (cabe en 1 doc)
    const MAX_IMG_DATAURL_CHARS = 950000;
    const CHUNK_BASE64_CHARS = 640000; // < 1 MiB límite estricto de Firestore por doc
    const MAX_DIRECT_DATAURL_CHARS = 950000; // Imágenes comprimidas (<=950K) y PDFs <~700 KB van directo en 1 doc; >950K se fragmentan
    const MAX_CHUNKS_POR_ARCHIVO = 14; // Hasta ~8.96M chars base64 (~6.7 MB binario)
    const MAX_BATCH_PAYLOAD_CHARS = 2800000; // ~2.8 MB por commit (muy debajo de 10 MiB WriteBatch)
    const MAX_ARCHIVOS_SOLICITUD = 12;
    const MAX_ARCHIVOS_VB = 12;

    function formatearTamano(bytes) {
        const b = Number(bytes || 0);
        if (b < 1024) return b + ' B';
        if (b < 1024 * 1024) return (b / 1024).toFixed(0) + ' KB';
        return (b / (1024 * 1024)).toFixed(2).replace(/\.00$/, '') + ' MB';
    }

    function calcularBytesDataUrl(dataUrl) {
        if (typeof dataUrl !== 'string') return 0;
        const idx = dataUrl.indexOf(',');
        if (idx < 0) return 0;
        return Math.round((dataUrl.length - idx - 1) * 3 / 4);
    }

    function esDataUrlImagenSegura(val) {
        return typeof val === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(val);
    }

    function esDataUrlPdfSeguro(val) {
        return typeof val === 'string' && /^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/.test(val);
    }

    function esArchivoPdf(file) {
        if (!file) return false;
        const tipo = String(file.type || '').toLowerCase();
        const nombre = String(file.name || '').toLowerCase();
        return tipo === 'application/pdf' || nombre.endsWith('.pdf');
    }

    function generarUploadToken() {
        const bytes = new Uint8Array(16);
        if (typeof global.crypto !== 'undefined' && typeof global.crypto.getRandomValues === 'function') {
            global.crypto.getRandomValues(bytes);
        } else {
            for (let i = 0; i < bytes.length; i++) {
                bytes[i] = Math.floor(Math.random() * 256);
            }
        }
        return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    }

    function leerComoDataURL(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
            reader.readAsDataURL(file);
        });
    }

    function cargarImagenDOM(src) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('Formato de imagen no válido. Usa JPG, PNG o WebP.'));
            img.src = src;
        });
    }

    async function comprimirImagen(file, opts) {
        const cfg = opts || {};
        let maxDim = cfg.maxDim || 1600;
        let calidad = cfg.calidadInicial || 0.82;
        const rawUrl = await leerComoDataURL(file);
        const img = await cargarImagenDOM(rawUrl);

        for (let i = 0; i < 8; i++) {
            const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round((img.width || 1) * scale));
            canvas.height = Math.max(1, Math.round((img.height || 1) * scale));
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

            const data = canvas.toDataURL('image/jpeg', calidad);
            const tamano = calcularBytesDataUrl(data);
            if (tamano <= MAX_IMG_BYTES && data.length <= MAX_IMG_DATAURL_CHARS) {
                const rawName = String(file.name || 'imagen.jpg').slice(0, 175);
                const jpgName = /\.(png|webp|gif|bmp|heic|jpeg|jpg)$/i.test(rawName)
                    ? rawName.replace(/\.[^.]+$/, '.jpg')
                    : (rawName + '.jpg').slice(0, 175);
                return {
                    nombre: jpgName.slice(0, 175),
                    tipo: 'image/jpeg',
                    tamano,
                    data
                };
            }
            calidad = Math.max(0.45, calidad - 0.08);
            maxDim = Math.round(maxDim * 0.85);
        }
        throw new Error('La imagen es demasiado grande incluso después de optimizarla.');
    }

    async function procesarPdfHastaCuota(file, maxBytes) {
        const limite = Number(maxBytes || MAX_PDF_BYTES);
        if (!esArchivoPdf(file)) {
            throw new Error(`El archivo "${file && file.name ? file.name : 'seleccionado'}" no es un PDF válido.`);
        }
        if (file.size <= 0) {
            throw new Error(`El PDF "${file.name}" está vacío.`);
        }
        if (file.size > limite) {
            throw new Error(
                `El PDF "${file.name}" pesa ${formatearTamano(file.size)} y supera el máximo permitido de ${formatearTamano(limite)} por archivo.`
            );
        }
        const rawUrl = await leerComoDataURL(file);
        let data = String(rawUrl || '');
        if (data.startsWith('data:application/octet-stream;base64,')) {
            data = data.replace('data:application/octet-stream;base64,', 'data:application/pdf;base64,');
        }
        if (!esDataUrlPdfSeguro(data)) {
            throw new Error(`No se pudo validar el formato PDF de "${file.name || 'archivo'}".`);
        }
        const tamano = calcularBytesDataUrl(data) || file.size;
        if (tamano <= 0 || tamano > limite) {
            throw new Error(`El PDF "${file.name}" excede el límite permitido de ${formatearTamano(limite)}.`);
        }
        const totalChunks = Math.ceil(data.length / CHUNK_BASE64_CHARS);
        if (totalChunks > MAX_CHUNKS_POR_ARCHIVO) {
            throw new Error(`El PDF "${file.name}" excede el límite de fragmentación en almacenamiento.`);
        }
        const baseName = String(file.name || 'documento.pdf').slice(0, 175);
        return {
            nombre: baseName.toLowerCase().endsWith('.pdf') ? baseName : (baseName + '.pdf').slice(0, 175),
            tipo: 'application/pdf',
            tamano,
            data
        };
    }

    /**
     * Convierte una lista de adjuntos { docId, nombre, tipo, tamano, data, orden, extras }
     * en operaciones individuales para Firestore (fragmentando automáticamente archivos > 680 KB chars).
     */
    function serializarAdjuntosParaFirestore(items, opts) {
        const cfg = opts || {};
        const ops = [];

        (items || []).forEach((item, defaultIdx) => {
            if (!item || !item.data) return;
            const docId = String(item.docId || ((cfg.idPrefix || 'adj_') + defaultIdx));
            const orden = Number.isInteger(item.orden) ? item.orden : defaultIdx;
            const dataStr = String(item.data);
            const commonAuth = {};
            if (cfg.uploadToken) commonAuth.uploadToken = String(cfg.uploadToken);
            if (cfg.creadoPorUid) commonAuth.creadoPorUid = String(cfg.creadoPorUid);

            const debeFragmentar = (item.allowChunking !== false) && (dataStr.length > MAX_DIRECT_DATAURL_CHARS);

            if (!debeFragmentar) {
                const payload = Object.assign({
                    nombre: String(item.nombre || `archivo_${orden + 1}`).slice(0, 180),
                    tipo: item.tipo || 'image/jpeg',
                    tamano: Number(item.tamano || calcularBytesDataUrl(dataStr) || 1),
                    data: dataStr,
                    esFragmentado: false,
                    totalFragmentos: 1
                }, cfg.includeOrden !== false ? { orden } : {}, commonAuth, item.extras || {});
                ops.push({ docId, payload, approxChars: dataStr.length + 300 });
            } else {
                const totalFragmentos = Math.ceil(dataStr.length / CHUNK_BASE64_CHARS);
                if (totalFragmentos > MAX_CHUNKS_POR_ARCHIVO) {
                    throw new Error(`El archivo "${item.nombre}" excede el máximo de ${MAX_CHUNKS_POR_ARCHIVO} fragmentos.`);
                }
                const manifestPayload = Object.assign({
                    nombre: String(item.nombre || `documento_${orden + 1}.pdf`).slice(0, 180),
                    tipo: item.tipo || 'application/pdf',
                    tamano: Number(item.tamano || calcularBytesDataUrl(dataStr) || 1),
                    data: '',
                    esFragmentado: true,
                    totalFragmentos
                }, cfg.includeOrden !== false ? { orden } : {}, commonAuth, item.extras || {});
                ops.push({ docId, payload: manifestPayload, approxChars: 450 });

                for (let p = 0; p < totalFragmentos; p++) {
                    const chunkSlice = dataStr.slice(p * CHUNK_BASE64_CHARS, (p + 1) * CHUNK_BASE64_CHARS);
                    const chunkDocId = `${docId}_p${p}`;
                    const chunkPayload = Object.assign({
                        esChunk: true,
                        parentAdjuntoId: docId,
                        parteIndex: p,
                        totalFragmentos,
                        dataChunk: chunkSlice
                    }, commonAuth);
                    ops.push({ docId: chunkDocId, payload: chunkPayload, approxChars: chunkSlice.length + 250 });
                }
            }
        });

        return ops;
    }

    /**
     * Ejecuta el primer WriteBatch atómico (documentos raíz + primeros adjuntos que quepan < 2.8 MB)
     * y luego compromete lotes subsecuentes para los fragmentos restantes sin exceder nunca el límite 10 MiB.
     */
    async function confirmarLotesConAdjuntos(db, rootOps, subcollectionRef, adjuntoOps, onProgreso) {
        const totalOps = (rootOps ? rootOps.length : 0) + (adjuntoOps ? adjuntoOps.length : 0);
        let enviados = 0;
        let idx = 0;
        const maxChars = MAX_BATCH_PAYLOAD_CHARS;

        // Lote 1: obligatoriamente incluye todos los rootOps
        const batch1 = db.batch();
        let bytesLote1 = 0;
        (rootOps || []).forEach(r => {
            if (r.merge) {
                batch1.set(r.ref, r.data, { merge: true });
            } else {
                batch1.set(r.ref, r.data);
            }
            bytesLote1 += Number(r.approxChars || 4000);
        });

        let docsInBatch1 = (rootOps || []).length;
        while (idx < (adjuntoOps || []).length) {
            const op = adjuntoOps[idx];
            if (docsInBatch1 >= 250) break;
            if (idx > 0 && bytesLote1 + op.approxChars > maxChars) break;
            batch1.set(subcollectionRef.doc(op.docId), op.payload);
            bytesLote1 += op.approxChars;
            docsInBatch1++;
            idx++;
        }

        await batch1.commit();
        enviados = (rootOps || []).length + idx;
        if (typeof onProgreso === 'function') onProgreso(enviados, totalOps);

        // Lotes subsecuentes (solo si había adjuntos grandes/múltiples que excedían 2.8 MB)
        while (idx < adjuntoOps.length) {
            const batch = db.batch();
            let bytesLote = 0;
            let docsInBatch = 0;
            while (idx < adjuntoOps.length && docsInBatch < 250) {
                const op = adjuntoOps[idx];
                if (docsInBatch > 0 && bytesLote + op.approxChars > maxChars) break;
                batch.set(subcollectionRef.doc(op.docId), op.payload);
                bytesLote += op.approxChars;
                docsInBatch++;
                idx++;
            }
            await batch.commit();
            enviados += docsInBatch;
            if (typeof onProgreso === 'function') onProgreso(enviados, totalOps);
        }
    }

    /**
     * Reconstruye archivos completos desde los documentos de la subcolección /adjuntos,
     * uniendo fragmentos (_p0, _p1, ...) en el orden correcto y preservando compatibilidad legacy.
     */
    function reconstruirAdjuntos(docsSnapshotOLista) {
        const rawDocs = [];
        if (docsSnapshotOLista && typeof docsSnapshotOLista.forEach === 'function') {
            docsSnapshotOLista.forEach(d => {
                if (d && (typeof d.data === 'function' || d.id)) {
                    const data = typeof d.data === 'function' ? d.data() : d;
                    rawDocs.push(Object.assign({ _docId: d.id || '' }, data));
                }
            });
        } else if (Array.isArray(docsSnapshotOLista)) {
            docsSnapshotOLista.forEach(d => {
                if (d) {
                    const data = typeof d.data === 'function' ? d.data() : d;
                    rawDocs.push(Object.assign({ _docId: d.id || d._docId || '' }, data));
                }
            });
        }

        const chunksByParent = new Map();
        const bases = [];

        rawDocs.forEach(doc => {
            if (doc && doc.esChunk === true && doc.parentAdjuntoId) {
                const list = chunksByParent.get(doc.parentAdjuntoId) || [];
                list.push(doc);
                chunksByParent.set(doc.parentAdjuntoId, list);
            } else if (doc && doc._docId) {
                bases.push(doc);
            }
        });

        const resueltos = [];
        bases.forEach(base => {
            let fullData = String(base.data || '');
            if (base.esFragmentado === true && !fullData) {
                const parts = chunksByParent.get(base._docId) || [];
                parts.sort((a, b) => Number(a.parteIndex || 0) - Number(b.parteIndex || 0));
                if (parts.length > 0 && (!base.totalFragmentos || parts.length >= base.totalFragmentos)) {
                    fullData = parts.map(p => String(p.dataChunk || '')).join('');
                }
            }
            if (!fullData) return;
            resueltos.push(Object.assign({}, base, {
                id: base._docId,
                data: fullData
            }));
        });

        resueltos.sort((a, b) => {
            const oa = Number.isFinite(Number(a.orden)) ? Number(a.orden) : 9999;
            const ob = Number.isFinite(Number(b.orden)) ? Number(b.orden) : 9999;
            return oa - ob;
        });
        return resueltos;
    }

    global.ENAG_ADJUNTOS = {
        MAX_PDF_BYTES,
        MAX_IMG_BYTES,
        MAX_IMG_DATAURL_CHARS,
        CHUNK_BASE64_CHARS,
        MAX_DIRECT_DATAURL_CHARS,
        MAX_CHUNKS_POR_ARCHIVO,
        MAX_BATCH_PAYLOAD_CHARS,
        MAX_ARCHIVOS_SOLICITUD,
        MAX_ARCHIVOS_VB,
        formatearTamano,
        calcularBytesDataUrl,
        esDataUrlImagenSegura,
        esDataUrlPdfSeguro,
        esArchivoPdf,
        generarUploadToken,
        leerComoDataURL,
        cargarImagenDOM,
        comprimirImagen,
        procesarPdfHastaCuota,
        serializarAdjuntosParaFirestore,
        confirmarLotesConAdjuntos,
        reconstruirAdjuntos
    };
})(typeof window !== 'undefined' ? window : globalThis);
