/**
 * Envío automático de recordatorios diarios de Control de Ventas — ENAG
 * Lee los expedientes desde Cloud Firestore, evalúa las fechas de próxima gestión
 * usando el motor oficial (js/control-ventas-engine.js) y envía un correo HTML
 * con las gestiones VENCIDAS y PARA HOY mediante Nodemailer/SMTP.
 *
 * Uso:
 *   node scripts/enviar_recordatorios_ventas.js
 *   node scripts/enviar_recordatorios_ventas.js --dry-run
 *   node scripts/enviar_recordatorios_ventas.js --dry-run --input datos.json --hoy 2026-12-29 --out preview.html
 *
 * Variables de entorno (GitHub Actions Secrets):
 *   FIREBASE_SERVICE_ACCOUNT     JSON completo de la cuenta de servicio de Firebase (requerido en modo real)
 *   SMTP_HOST                    Servidor SMTP (por defecto: smtp.gmail.com)
 *   SMTP_PORT                    Puerto SMTP (por defecto: 587)
 *   SMTP_USER                    Correo remitente SMTP
 *   SMTP_PASS                    Contraseña de aplicación SMTP
 *   RECORDATORIOS_DESTINATARIOS  (Opcional) Correos extra separados por coma.
 *                                Por defecto se envía a nortiz@enag.gob.hn y a TODOS los correos
 *                                activos registrados en Ventas / Comercialización (colección usuarios).
 *   VENTAS_URL                   (Opcional) Enlace al módulo (por defecto: https://sistema.enag.gob.hn/views/control_ventas.html)
 */

'use strict';

const fs = require('fs');
const path = require('path');

require('../js/control-ventas-engine.js');
const ENGINE = globalThis.ENAG_CONTROL_VENTAS;

if (!ENGINE) {
    console.error('No se pudo cargar js/control-ventas-engine.js');
    process.exit(1);
}

const DEFAULT_VENTAS_URL = 'https://sistema.enag.gob.hn/views/control_ventas.html';
const DEFAULT_DESTINATARIOS = 'nortiz@enag.gob.hn';

function parseArgs(argv) {
    const args = {
        dryRun: process.env.DRY_RUN === 'true',
        input: '',
        out: '',
        hoy: ''
    };
    for (let i = 2; i < argv.length; i++) {
        const a = argv[i];
        if (a === '--dry-run') args.dryRun = true;
        else if (a === '--input' && argv[i + 1]) args.input = argv[++i];
        else if (a === '--out' && argv[i + 1]) args.out = argv[++i];
        else if (a === '--hoy' && argv[i + 1]) args.hoy = argv[++i];
    }
    return args;
}

/** Devuelve la fecha actual en Honduras (America/Tegucigalpa, UTC-6) como YYYY-MM-DD. */
function getFechaHoyHondurasISO(overrideIso) {
    const parsedOverride = ENGINE.parseFechaISO(overrideIso);
    if (parsedOverride) return parsedOverride;

    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Tegucigalpa',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });
    return formatter.format(new Date());
}

function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function parseDestinatarios(raw) {
    if (!raw) return [];
    const seen = new Set();
    return String(raw)
        .split(/[,;\n]+/)
        .map(s => s.trim())
        .filter(s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))
        .filter(s => {
            const key = s.toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
}

function calcularDiasAtraso(fechaIso, hoyIso) {
    if (!fechaIso || !hoyIso) return 0;
    const [y1, m1, d1] = fechaIso.split('-').map(Number);
    const [y2, m2, d2] = hoyIso.split('-').map(Number);
    const t1 = Date.UTC(y1, m1 - 1, d1);
    const t2 = Date.UTC(y2, m2 - 1, d2);
    return Math.max(0, Math.round((t2 - t1) / 86400000));
}

function clasificarRecordatorios(rawDocs, fechaHoyIso) {
    const evaluados = (rawDocs || []).map(doc => ENGINE.evaluarExpediente(doc, fechaHoyIso));
    const enriquecidos = typeof ENGINE.ordenarYEnriquecerItemsExpedientes === 'function'
        ? ENGINE.ordenarYEnriquecerItemsExpedientes(evaluados, evaluados)
        : evaluados;

    const vencidas = [];
    const hoy = [];

    enriquecidos.forEach(item => {
        const estado = item && item._calc ? item._calc.estadoProximaGestion : '';
        if (estado === 'VENCIDA') vencidas.push(item);
        else if (estado === 'HOY') hoy.push(item);
    });

    const sortFn = (a, b) => {
        const fa = (a._calc && a._calc.fechaProximaGestion) || '';
        const fb = (b._calc && b._calc.fechaProximaGestion) || '';
        if (fa !== fb) return fa.localeCompare(fb);
        const ea = String(a.idExpediente || a.docId || '');
        const eb = String(b.idExpediente || b.docId || '');
        if (ea !== eb) return ea.localeCompare(eb, 'es');
        return (a.numeroItem || 1) - (b.numeroItem || 1);
    };

    vencidas.sort(sortFn);
    hoy.sort(sortFn);

    return { vencidas, hoy, totalEvaluados: evaluados.length };
}

function obtenerDescripcionCorta(item) {
    const nombre = String(item.nombreItem || '').trim();
    const desc = String(item.descripcion || '').trim();
    const texto = nombre && desc && ENGINE.normalizarTexto(nombre) !== ENGINE.normalizarTexto(desc)
        ? `${nombre} — ${desc}`
        : (nombre || desc || 'Sin descripción');
    return texto.length > 120 ? texto.slice(0, 117) + '...' : texto;
}

function renderFilaTabla(item, hoyIso, esVencida) {
    const expId = item.idExpediente || item.docId || '-';
    const numItem = item.numeroItem || 1;
    const totalItems = (item._exp && item._exp.totalItems) || 1;
    const etiquetaItem = totalItems > 1 ? `Ítem ${numItem}/${totalItems}` : `Ítem ${numItem}`;
    const cliente = item.cliente || 'Sin cliente';
    const descripcion = obtenerDescripcionCorta(item);
    const asesor = item.asesorComercial || item.ejecutivoVentas || 'Sin asignar';
    const proxGestion = item.proximaGestion || 'Seguimiento programado';
    const fechaIso = (item._calc && item._calc.fechaProximaGestion) || '';
    const fechaStr = ENGINE.formatearFechaCorta(fechaIso);
    const diasAtraso = esVencida ? calcularDiasAtraso(fechaIso, hoyIso) : 0;
    const badgeColor = esVencida ? '#991b1b' : '#92400e';
    const badgeBg = esVencida ? '#fee2e2' : '#fef3c7';
    const badgeTexto = esVencida
        ? `${diasAtraso} ${diasAtraso === 1 ? 'día' : 'días'} atraso`
        : 'Hoy';

    return `
        <tr>
            <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;vertical-align:top;white-space:nowrap;">
                <strong style="color:#002147;">${escapeHtml(expId)}</strong><br>
                <span style="font-size:11px;color:#64748b;">${escapeHtml(etiquetaItem)}</span>
            </td>
            <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;vertical-align:top;">
                <strong style="color:#1e293b;">${escapeHtml(cliente)}</strong><br>
                <span style="font-size:12px;color:#475569;">${escapeHtml(descripcion)}</span>
            </td>
            <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#334155;vertical-align:top;">
                ${escapeHtml(asesor)}
            </td>
            <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#1e293b;vertical-align:top;">
                ${escapeHtml(proxGestion)}
            </td>
            <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-size:12px;vertical-align:top;white-space:nowrap;text-align:center;">
                <div style="font-weight:700;color:#0f172a;">${escapeHtml(fechaStr)}</div>
                <span style="display:inline-block;margin-top:3px;padding:2px 8px;border-radius:10px;background:${badgeBg};color:${badgeColor};font-size:11px;font-weight:700;">${escapeHtml(badgeTexto)}</span>
            </td>
        </tr>`;
}

function renderSeccionTabla(titulo, colorHeader, items, hoyIso, esVencida) {
    if (!items.length) return '';
    const filas = items.map(it => renderFilaTabla(it, hoyIso, esVencida)).join('\n');
    return `
        <div style="margin-top:22px;">
            <h2 style="margin:0 0 10px 0;font-size:15px;color:${colorHeader};border-left:4px solid ${colorHeader};padding-left:10px;">
                ${escapeHtml(titulo)} (${items.length})
            </h2>
            <table border="0" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;">
                <thead>
                    <tr style="background:#f1f5f9;color:#002147;font-size:11px;text-transform:uppercase;letter-spacing:0.5px;">
                        <th align="left" style="padding:9px 12px;border-bottom:2px solid #cbd5e1;">Expediente</th>
                        <th align="left" style="padding:9px 12px;border-bottom:2px solid #cbd5e1;">Cliente / Ítem</th>
                        <th align="left" style="padding:9px 12px;border-bottom:2px solid #cbd5e1;">Asesor</th>
                        <th align="left" style="padding:9px 12px;border-bottom:2px solid #cbd5e1;">Próxima Gestión</th>
                        <th align="center" style="padding:9px 12px;border-bottom:2px solid #cbd5e1;">Fecha</th>
                    </tr>
                </thead>
                <tbody>
                    ${filas}
                </tbody>
            </table>
        </div>`;
}

function buildEmailContent(vencidas, hoy, hoyIso, ventasUrl) {
    const total = vencidas.length + hoy.length;
    const fechaLegible = ENGINE.formatearFechaCorta(hoyIso);
    const subject = vencidas.length > 0
        ? `[ENAG Ventas] ${total} recordatorio(s) — ${vencidas.length} vencida(s), ${hoy.length} para hoy (${fechaLegible})`
        : `[ENAG Ventas] ${hoy.length} recordatorio(s) para hoy (${fechaLegible})`;

    const seccionVencidas = renderSeccionTabla('Gestiones Vencidas', '#b91c1c', vencidas, hoyIso, true);
    const seccionHoy = renderSeccionTabla('Gestiones Programadas para Hoy', '#b45309', hoy, hoyIso, false);

    const html = `
<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:'Segoe UI',Tahoma,Arial,sans-serif;color:#1e293b;">
    <table align="center" border="0" cellpadding="0" cellspacing="0" style="max-width:760px;width:100%;margin:20px auto;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #cbd5e1;">
        <tr>
            <td style="background-color:#002147;color:#ffffff;padding:22px 26px;border-bottom:4px solid #d97706;">
                <h1 style="margin:0;font-size:18px;letter-spacing:0.6px;text-transform:uppercase;color:#ffffff;">Empresa Nacional de Artes Gráficas</h1>
                <p style="margin:5px 0 0 0;font-size:13px;color:#cbd5e1;">Control de Ventas y Cotizaciones &bull; Recordatorios Diarios (${escapeHtml(fechaLegible)})</p>
            </td>
        </tr>
        <tr>
            <td style="padding:22px 26px;">
                <p style="margin:0 0 16px 0;font-size:14px;color:#334155;line-height:1.5;">
                    Resumen automático de las próximas gestiones programadas pendientes de seguimiento al <strong>${escapeHtml(fechaLegible)}</strong> (hora de Honduras).
                </p>
                <table border="0" cellpadding="0" cellspacing="0" style="width:100%;margin-bottom:6px;">
                    <tr>
                        <td style="width:50%;padding-right:8px;">
                            <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:12px 16px;text-align:center;">
                                <div style="font-size:26px;font-weight:800;color:#b91c1c;line-height:1;">${vencidas.length}</div>
                                <div style="font-size:12px;color:#991b1b;font-weight:600;margin-top:4px;">Vencidas</div>
                            </div>
                        </td>
                        <td style="width:50%;padding-left:8px;">
                            <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:12px 16px;text-align:center;">
                                <div style="font-size:26px;font-weight:800;color:#b45309;line-height:1;">${hoy.length}</div>
                                <div style="font-size:12px;color:#92400e;font-weight:600;margin-top:4px;">Para Hoy</div>
                            </div>
                        </td>
                    </tr>
                </table>

                ${seccionVencidas}
                ${seccionHoy}

                <div style="margin-top:26px;text-align:center;">
                    <a href="${escapeHtml(ventasUrl)}" style="display:inline-block;background-color:#002147;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;font-size:14px;font-weight:700;">
                        Abrir Control de Ventas
                    </a>
                </div>
            </td>
        </tr>
        <tr>
            <td style="background-color:#f8fafc;padding:14px 26px;text-align:center;font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;">
                Correo automático enviado por <strong>Sistema ENAG</strong> &bull; ${escapeHtml(ventasUrl)}
            </td>
        </tr>
    </table>
</body>
</html>`.trim();

    const formatTextItem = (it, esVencida) => {
        const expId = it.idExpediente || it.docId || '-';
        const fecha = ENGINE.formatearFechaCorta((it._calc && it._calc.fechaProximaGestion) || '');
        const extra = esVencida ? ` [${calcularDiasAtraso(it._calc.fechaProximaGestion, hoyIso)}d atraso]` : ' [HOY]';
        const asesor = it.asesorComercial || it.ejecutivoVentas || 'Sin asignar';
        return `- ${expId} (Ítem ${it.numeroItem || 1}) | ${it.cliente || '-'} | ${obtenerDescripcionCorta(it)} | Asesor: ${asesor} | ${it.proximaGestion || 'Seguimiento'} | ${fecha}${extra}`;
    };

    const lines = [
        `ENAG — Recordatorios Diarios de Control de Ventas (${fechaLegible})`,
        `Vencidas: ${vencidas.length} | Para hoy: ${hoy.length}`,
        ''
    ];
    if (vencidas.length) {
        lines.push('=== GESTIONES VENCIDAS ===');
        vencidas.forEach(it => lines.push(formatTextItem(it, true)));
        lines.push('');
    }
    if (hoy.length) {
        lines.push('=== GESTIONES PARA HOY ===');
        hoy.forEach(it => lines.push(formatTextItem(it, false)));
        lines.push('');
    }
    lines.push(`Abrir módulo: ${ventasUrl}`);

    return { subject, html, text: lines.join('\n') };
}

function initFirebaseAdmin() {
    const rawCreds = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!rawCreds || !rawCreds.trim()) {
        throw new Error('Falta la variable de entorno FIREBASE_SERVICE_ACCOUNT (JSON de cuenta de servicio de Firebase).');
    }
    let serviceAccount;
    try {
        serviceAccount = JSON.parse(rawCreds);
    } catch (e) {
        throw new Error('FIREBASE_SERVICE_ACCOUNT no contiene un JSON válido.');
    }

    const admin = require('firebase-admin');
    if (!admin.apps.length) {
        admin.initializeApp({
            credential: admin.credential.cert(serviceAccount)
        });
    }
    return admin.firestore();
}

async function cargarDatosDesdeFirestore(db) {
    const snap = await db.collection('control_ventas_expedientes').get();
    const docs = [];
    snap.forEach(doc => {
        docs.push({ docId: doc.id, ...doc.data() });
    });

    const uSnap = await db.collection('usuarios').get();
    const usuarios = [];
    uSnap.forEach(doc => usuarios.push({ id: doc.id, ...doc.data() }));
    return { docs, usuarios };
}

function esCuentaActivaUsuario(u) {
    if (!u || typeof u !== 'object') return false;
    if (u.activo === false) return false;
    const estado = ENGINE.normalizarTexto(u.estado || '');
    if (estado === 'inactivo' || estado === 'suspendido' || estado === 'bloqueado') return false;
    return true;
}

function esUsuarioDeVentas(u) {
    if (!esCuentaActivaUsuario(u)) return false;

    const bloqueados = Array.isArray(u.modulosBloqueados)
        ? u.modulosBloqueados.map(m => ENGINE.normalizarTexto(m))
        : [];
    if (bloqueados.includes('comercializacion') || bloqueados.includes('control_ventas')) {
        return false;
    }

    const depNorm = ENGINE.normalizarTexto(u.departamento || '');
    if (depNorm === 'comercializacion' || depNorm.includes('comercial') || depNorm.includes('ventas')) {
        return true;
    }

    if (String(u.rolVentas || '').trim()) {
        return true;
    }

    const areasArr = Array.isArray(u.areasPermitidas)
        ? u.areasPermitidas
        : (Array.isArray(u.areas) ? u.areas : []);
    if (areasArr.some(a => {
        const an = ENGINE.normalizarTexto(a);
        return an === 'comercializacion' || an === 'ventas' || an === 'control_ventas';
    })) {
        return true;
    }

    return false;
}

function obtenerCorreosUsuariosVentas(usuarios) {
    if (!Array.isArray(usuarios) || !usuarios.length) return [];
    const emails = [];
    usuarios.forEach(u => {
        if (!esUsuarioDeVentas(u)) return;
        const correo = String(u.correo || u.email || '').trim();
        if (correo) emails.push(correo);
    });
    return parseDestinatarios(emails.join(','));
}

function resolverCorreosAsesores(items, usuarios) {
    if (!usuarios || !usuarios.length) return [];
    const encontrados = new Set();
    const index = usuarios
        .filter(u => esCuentaActivaUsuario(u) && (u.correo || u.email))
        .map(u => ({
            email: String(u.correo || u.email || '').trim(),
            normNombre: ENGINE.normalizarTexto(u.nombre || u.nombreCompleto || ''),
            normUsuario: ENGINE.normalizarTexto(u.usuario || u.id || '')
        }))
        .filter(u => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u.email));

    items.forEach(it => {
        [it.asesorComercial, it.ejecutivoVentas].forEach(ref => {
            const norm = ENGINE.normalizarTexto(ref);
            if (!norm) return;
            const match = index.find(u =>
                (u.normUsuario && u.normUsuario === norm) ||
                (u.normNombre && (u.normNombre === norm || u.normNombre.includes(norm) || norm.includes(u.normNombre)))
            );
            if (match) encontrados.add(match.email);
        });
    });
    return Array.from(encontrados);
}

async function main() {
    const args = parseArgs(process.argv);
    const hoyIso = getFechaHoyHondurasISO(args.hoy);
    const ventasUrl = process.env.VENTAS_URL || DEFAULT_VENTAS_URL;

    let docs = [];
    let usuarios = [];

    if (args.input) {
        const raw = JSON.parse(fs.readFileSync(path.resolve(args.input), 'utf8'));
        docs = Array.isArray(raw) ? raw : (raw.expedientes || []);
        usuarios = Array.isArray(raw.usuarios) ? raw.usuarios : [];
    } else {
        const db = initFirebaseAdmin();
        const cargados = await cargarDatosDesdeFirestore(db);
        docs = cargados.docs;
        usuarios = cargados.usuarios;
    }

    const { vencidas, hoy, totalEvaluados } = clasificarRecordatorios(docs, hoyIso);
    console.log(`[Recordatorios Ventas] Fecha Honduras: ${hoyIso} | Evaluados: ${totalEvaluados} | Vencidas: ${vencidas.length} | Para hoy: ${hoy.length}`);

    if (vencidas.length === 0 && hoy.length === 0) {
        console.log('[Recordatorios Ventas] No hay recordatorios pendientes para hoy ni vencidos. No se envía correo.');
        return;
    }

    const { subject, html, text } = buildEmailContent(vencidas, hoy, hoyIso, ventasUrl);

    if (args.out) {
        fs.writeFileSync(path.resolve(args.out), html, 'utf8');
        console.log(`[Recordatorios Ventas] Vista previa HTML guardada en: ${args.out}`);
    }

    if (args.dryRun) {
        console.log(`[Recordatorios Ventas] Modo DRY-RUN activo. Asunto: ${subject}`);
        console.log(text);
        return;
    }

    const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
    const smtpPort = parseInt(process.env.SMTP_PORT || '587', 10);
    const smtpUser = process.env.SMTP_USER || '';
    const smtpPass = process.env.SMTP_PASS || '';

    if (!smtpUser || !smtpPass) {
        throw new Error('Faltan credenciales SMTP (SMTP_USER y/o SMTP_PASS) para enviar el correo.');
    }

    const destinatariosBase = parseDestinatarios(process.env.RECORDATORIOS_DESTINATARIOS || DEFAULT_DESTINATARIOS);
    const destinatariosVentas = obtenerCorreosUsuariosVentas(usuarios);
    const destinatariosAsesores = resolverCorreosAsesores([...vencidas, ...hoy], usuarios);
    const destinatarios = parseDestinatarios([
        ...destinatariosBase,
        ...destinatariosVentas,
        ...destinatariosAsesores
    ].join(','));

    if (!destinatarios.length) {
        throw new Error('No hay destinatarios válidos para enviar el recordatorio.');
    }

    const nodemailer = require('nodemailer');
    const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
            user: smtpUser,
            pass: smtpPass
        }
    });

    await transporter.sendMail({
        from: `"Sistema ENAG - Ventas" <${smtpUser}>`,
        to: destinatarios.join(', '),
        subject,
        text,
        html
    });

    console.log(`[Recordatorios Ventas] Correo enviado exitosamente a ${destinatarios.length} destinatario(s): ${destinatarios.join(', ')}`);
}

if (require.main === module) {
    main().catch(err => {
        console.error('[Recordatorios Ventas] Error:', err && err.message ? err.message : err);
        process.exit(1);
    });
}

module.exports = {
    getFechaHoyHondurasISO,
    clasificarRecordatorios,
    buildEmailContent,
    parseDestinatarios,
    obtenerCorreosUsuariosVentas,
    resolverCorreosAsesores,
    calcularDiasAtraso
};
