/**
 * Motor centralizado de Roles, Departamentos y Privilegios (RBAC) — Sistema ENAG
 * Evita duplicar la lógica de acceso entre index.html, portal-header.js, login y módulos.
 */
(function (global) {
    'use strict';

    const SUPER_ADMIN_UID = 'GQKNVr7eh2R2AdoyKwgp8q7Mkhx2';
    const SUPER_ADMIN_EMAIL = 'maygonza.cs@gmail.com';
    const SUPER_ADMIN_USER = 'steven.gonzales';
    const VB_REVISOR_USER = 'nortiz';

    const DEPARTAMENTOS = [
        { id: 'contabilidad', label: 'Contabilidad', group: 'Áreas Administrativas' },
        { id: 'rrhh', label: 'Recursos Humanos', group: 'Áreas Administrativas' },
        { id: 'produccion', label: 'Producción / Talleres Gráficos', group: 'Áreas Administrativas' },
        { id: 'comercializacion', label: 'Comercialización / Ventas', group: 'Áreas Administrativas' },
        { id: 'ti', label: 'Tecnología de la Información (TI)', group: 'Áreas Administrativas' },
        { id: 'direccion', label: 'Dirección / Administración', group: 'Áreas Administrativas' },
        { id: 'correccion', label: 'Taller: Corrección', group: 'Talleres de Producción' },
        { id: 'diseno_grafico', label: 'Taller: Diseño Gráfico', group: 'Talleres de Producción' },
        { id: 'control_calidad', label: 'Taller: Control de Calidad', group: 'Talleres de Producción' },
        { id: 'sub_gerencia_produccion', label: 'Taller: Sub Gerencia de Producción', group: 'Talleres de Producción' },
        { id: 'ctp', label: 'Taller: CTP', group: 'Talleres de Producción' },
        { id: 'almacen', label: 'Taller: Almacén', group: 'Talleres de Producción' },
        { id: 'offset_guillotina', label: 'Taller: Offset / Guillotina', group: 'Talleres de Producción' },
        { id: 'digital', label: 'Taller: Digital', group: 'Talleres de Producción' }
    ];

    const DEPTOS_ORDEN_PRODUCCION = [
        'correccion',
        'diseno_grafico',
        'control_calidad',
        'sub_gerencia_produccion',
        'ctp',
        'almacen',
        'offset_guillotina',
        'digital'
    ];

    const ROLES_CATALOGO = [
        { id: 'estandar', label: 'Estándar (Solo su departamento)', desc: 'Acceso limitado a las herramientas de su departamento asignado.' },
        { id: 'multiarea', label: 'Multi-área (Permisos personalizados)', desc: 'Su departamento más las áreas y módulos adicionales habilitados.' },
        { id: 'admin_ti', label: 'Administrador TI (Delegado)', desc: 'Acceso completo a Mesa de Ayuda, Reportes Técnicos, Bitácora y Parámetros.' },
        { id: 'super_admin', label: 'Super Administrador', desc: 'Control total del sistema y gestión de usuarios.' }
    ];

    const MODULOS_PERMISOS = [
        { id: 'contabilidad', label: '💼 Contabilidad', desc: 'Retenciones, Partidas, Crédito, Viáticos, Conciliación, Disponibilidad y Bienes.' },
        { id: 'rrhh', label: '👥 Recursos Humanos', desc: 'Permisos, Reporte Planilla, Vouchers y Constancias (Acuerdo/Contrato/Interinato), Incapacidades.' },
        { id: 'produccion', label: '🏭 Producción', desc: 'Órdenes de producción y talleres gráficos.' },
        { id: 'comercializacion', label: '🎯 Comercialización', desc: 'Cotizaciones, Control de Ventas y Detector de Espacio.' },
        { id: 'control_ventas', label: '📊 Control de Ventas (Expedientes)', desc: 'Bloquea por completo el acceso al módulo de Control de Ventas y creación de expedientes.', soloBloqueo: true },
        { id: 'bienes_nacionales', label: '🏛️ Bienes Nacionales', desc: 'Inventario estatal, fichas por usuario y etiquetas QR/Barra.' },
        { id: 'memorandums', label: '📑 Memorándums Oficiales', desc: 'Emisión de memorandos con correlativo por departamento.' },
        { id: 'registro_gaceta', label: '🖋️ Registro La Gaceta', desc: 'Administración de Gacetas, Publicaciones Sección A y Mantenimientos de Catálogos.' },
        { id: 'reporte_tecnico', label: '🛠️ Reportes Técnicos', desc: 'Emisión oficial de dictámenes técnicos de Informática.' },
        { id: 'mesa_ayuda', label: '🎧 Mesa de Ayuda (Helpdesk)', desc: 'Gestión de tickets y tablero Kanban TI.' },
        { id: 'ti', label: '💻 Área Tecnología (TI)', desc: 'Submenú TI (Mesa de Ayuda, Reportes Técnicos, Memorándums).' },
        { id: 'bitacora', label: '📝 Bitácora Global', desc: 'Auditoría y registro de acciones del sistema.' },
        { id: 'parametros', label: '⚙️ Parámetros del Sistema', desc: 'Configuración global de sesiones, vigencia e ISV.' }
    ];

    const ROLES_VENTAS = [
        { id: 'jefe_ventas', label: '👑 Jefe de Ventas', desc: 'Control total en Ventas y Comercialización, precios, documentación y delegación de tareas.' },
        { id: 'jefe_cotizaciones', label: '🧾 Jefe de Cotizaciones', desc: 'Emite cotizaciones oficiales y gestiona asesor, cotizador y monto cotizado (sin documental/V.B. ni facturación).' },
        { id: 'ejecutivo_ventas', label: '💼 Ejecutivo de Ventas', desc: 'Crea y gestiona expedientes, seguimiento, O.P. y contactos sin asignar asesor, cotizador ni monto cotizado.' },
        { id: 'asistente_ventas', label: '📑 Asistente de Ventas', desc: 'Crea expedientes nuevos y verifica Control Documental Pre-OP y Diseño/V.B.; solo edita gestión comercial de vendedores si el Jefe lo autoriza.' }
    ];

    const PERMISOS_VENTAS_CATALOGO = [
        { id: 'crearExpedientes', label: '➕ Crear expedientes de ventas', desc: 'Habilitado por defecto para todos los usuarios activos; desmarque para restringir.' },
        { id: 'editarGestionComercial', label: '✏️ Editar expedientes y gestión comercial', desc: 'Modificar cliente, estados, etapa operativa, O.P., plazos y contactos en expedientes existentes.' },
        { id: 'editarCotizadorYMontos', label: '💵 Asesor, Cotizador y Montos', desc: 'Asignar asesor comercial, cotizador, monto cotizado e importar del Cotizador.' },
        { id: 'verificarDocumental', label: '📑 Verificar Control Documental Pre-OP', desc: 'Validar O.C./Oficio, F01, arte, V.B. firmado, cotización aceptada y revisión de precios.' },
        { id: 'editarDisenoVB', label: '🎨 Gestión de Diseño y V.B.', desc: 'Editar tablero de diseño gráfico, versiones y aprobación de Visto Bueno.' },
        { id: 'editarFacturacion', label: '🧾 Facturación', desc: 'Registrar monto facturado y número de factura.' },
        { id: 'registrarIncidencias', label: '🚨 Registrar incidencias', desc: 'Crear y actualizar incidencias comerciales u operativas.' },
        { id: 'importarExcel', label: '📥 Importar Excel', desc: 'Carga masiva de matrices de expedientes e incidencias desde Excel.' },
        { id: 'eliminarRegistros', label: '🗑️ Eliminar registros', desc: 'Eliminar expedientes e incidencias de Control de Ventas.' }
    ];

    const MODULOS_TI = ['ti', 'mesa_ayuda', 'reporte_tecnico', 'bitacora', 'parametros'];

    function normalizarDepartamento(dep) {
        const raw = (dep || '')
            .toString()
            .toLowerCase()
            .trim()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
        if (raw === 'rh' || raw === 'recursos_humanos' || raw === 'recursos humanos') {
            return 'rrhh';
        }
        if (raw === 'informatica' || raw === 'informatica / ti' || raw === 'tecnologia de la informacion (ti)') {
            return 'ti';
        }
        if (raw === 'produccion / talleres graficos') {
            return 'produccion';
        }
        if (raw === 'comercializacion / ventas') {
            return 'comercializacion';
        }
        if (raw === 'direccion / administracion' || raw === 'administracion') {
            return 'direccion';
        }
        if (raw === 'diseno grafico' || raw === 'diseno_grafico') {
            return 'diseno_grafico';
        }
        if (raw === 'control calidad' || raw === 'control de calidad') {
            return 'control_calidad';
        }
        if (raw === 'sub gerencia de produccion' || raw === 'sub_gerencia_produccion') {
            return 'sub_gerencia_produccion';
        }
        if (raw === 'offset / guillotina' || raw === 'offset_guillotina') {
            return 'offset_guillotina';
        }
        return raw;
    }

    function obtenerEtiquetaDepartamento(dep) {
        const norm = normalizarDepartamento(dep);
        const found = DEPARTAMENTOS.find(d => d.id === norm);
        return found ? found.label : (dep || 'Sin asignar');
    }

    function esSuperAdminPrincipal(user, userData) {
        const uid = user && user.uid ? String(user.uid) : '';
        const emailLower = ((user && user.email) || (userData && userData.correo) || '').toString().toLowerCase().trim();
        const userLower = (userData && userData.usuario ? userData.usuario : '').toString().toLowerCase().trim();

        return (
            uid === SUPER_ADMIN_UID ||
            emailLower === SUPER_ADMIN_EMAIL ||
            userLower === SUPER_ADMIN_USER
        );
    }

    function esSuperAdmin(user, userData) {
        const rol = (userData && userData.rol ? userData.rol : '').toString().toLowerCase().trim();

        return esSuperAdminPrincipal(user, userData) || rol === 'super_admin';
    }

    function estaCuentaActiva(userData) {
        if (!userData) return true;
        return userData.activo !== false;
    }

    function normalizarArray(arr) {
        if (!Array.isArray(arr)) return [];
        return arr.map(v => String(v || '').toLowerCase().trim()).filter(Boolean);
    }

    function normalizarPermisosVentasMap(ventasRaw) {
        const res = {};
        if (!ventasRaw || typeof ventasRaw !== 'object') return res;
        PERMISOS_VENTAS_CATALOGO.forEach(item => {
            if (typeof ventasRaw[item.id] === 'boolean') {
                res[item.id] = ventasRaw[item.id];
            }
        });
        return res;
    }

    function obtenerPermisosNormalizados(userData) {
        const p = (userData && userData.permisos && typeof userData.permisos === 'object') ? userData.permisos : {};
        const rolRaw = (userData && userData.rol ? userData.rol : 'estandar').toString().toLowerCase().trim();
        return {
            rol: rolRaw || 'estandar',
            areas: new Set(normalizarArray(p.areas)),
            bloqueados: new Set(normalizarArray(p.modulosBloqueados)),
            sinPinAreas: Boolean(p.sinPinAreas),
            ventas: normalizarPermisosVentasMap(p.ventas)
        };
    }

    function tieneModuloBloqueado(user, userData, clave) {
        if (esSuperAdmin(user, userData)) return false;
        const perm = obtenerPermisosNormalizados(userData);
        return perm.bloqueados.has(String(clave || '').toLowerCase().trim());
    }

    function puedeVerAreaPortal(user, userData, claveArea) {
        if (esSuperAdmin(user, userData)) return true;
        if (!userData || !estaCuentaActiva(userData)) return false;

        const area = String(claveArea || '').toLowerCase().trim();
        const perm = obtenerPermisosNormalizados(userData);
        if (perm.bloqueados.has(area)) return false;

        const dep = normalizarDepartamento(userData.departamento);

        if (perm.areas.has(area)) return true;
        if (perm.rol === 'admin_ti' && MODULOS_TI.includes(area)) return true;

        if (dep === 'direccion') {
            return ['contabilidad', 'rrhh', 'produccion', 'comercializacion', 'bienes_nacionales', 'memorandums', 'reporte_tecnico'].includes(area);
        }
        if (dep === 'ti') {
            return ['ti', 'mesa_ayuda', 'reporte_tecnico', 'memorandums'].includes(area);
        }
        if (DEPTOS_ORDEN_PRODUCCION.includes(dep)) {
            return area === 'produccion';
        }
        if (dep === 'contabilidad' && area === 'bienes_nacionales') {
            return true;
        }
        return dep === area;
    }

    function tieneAccesoModuloRestringido(user, userData, modulo) {
        const mod = String(modulo || '').toLowerCase().trim();
        if (esSuperAdmin(user, userData)) return true;
        if (!userData || !estaCuentaActiva(userData)) return false;
        if (mod === 'usuarios_admin') return false;

        const perm = obtenerPermisosNormalizados(userData);
        if (perm.bloqueados.has(mod)) return false;

        const dep = normalizarDepartamento(userData.departamento);

        if (mod === 'bitacora' || mod === 'parametros') {
            return perm.rol === 'admin_ti' || perm.areas.has(mod);
        }
        if (mod === 'mesa_ayuda') {
            return dep === 'ti' || perm.rol === 'admin_ti' || perm.areas.has('mesa_ayuda') || perm.areas.has('ti');
        }
        if (mod === 'reporte_tecnico') {
            return dep === 'ti' || dep === 'direccion' || perm.rol === 'admin_ti' || perm.areas.has('reporte_tecnico') || perm.areas.has('ti');
        }
        return puedeVerAreaPortal(user, userData, mod);
    }

    function esAdminMesaAyuda(user, userData) {
        if (esSuperAdmin(user, userData)) return true;
        if (!userData || !estaCuentaActiva(userData)) return false;
        const perm = obtenerPermisosNormalizados(userData);
        return perm.rol === 'admin_ti' && !perm.bloqueados.has('mesa_ayuda');
    }

    function debeOmitirPinArea(user, userData) {
        if (esSuperAdmin(user, userData)) return true;
        if (!userData || !estaCuentaActiva(userData)) return false;
        return Boolean(userData.permisos && userData.permisos.sinPinAreas);
    }

    function debeMostrarTarjetasAreasPrincipales(user, userData) {
        if (esSuperAdmin(user, userData)) return true;
        if (!userData || !estaCuentaActiva(userData)) return false;
        const dep = normalizarDepartamento(userData.departamento);
        if (dep === 'direccion') return true;
        const perm = obtenerPermisosNormalizados(userData);
        if (perm.rol === 'multiarea' || perm.rol === 'admin_ti') return true;
        return perm.areas.size > 0;
    }

    /**
     * Exclusividad de revisión del Visto Bueno móvil de Órdenes de Compra / F01 / Cotización.
     * Habilitado para la cuenta nortiz y para el rol activo de Jefa de Ventas (jefe_ventas),
     * manteniendo a Super Admin en modo supervisión (solo lectura) salvo que sea el usuario nortiz.
     */
    function esRevisorVBProduccion(user, userData) {
        if (!user || !userData || !estaCuentaActiva(userData)) return false;
        const userLower = (userData.usuario || '').toString().toLowerCase().trim();
        if (userLower === VB_REVISOR_USER) return true;
        const rolVentas = obtenerRolVentas(userData);
        const bloqueadoVentas = tieneModuloBloqueado(user, userData, 'comercializacion') || tieneModuloBloqueado(user, userData, 'control_ventas');
        return !esSuperAdmin(user, userData) && !bloqueadoVentas && rolVentas === 'jefe_ventas';
    }

    /**
     * Acceso de lectura a la bandeja e imágenes del Visto Bueno móvil:
     * habilitado para nortiz / Jefa de Ventas (revisión) y Super Admin (supervisión).
     */
    function puedeVerVBProduccion(user, userData) {
        if (!user || !estaCuentaActiva(userData)) return false;
        return esRevisorVBProduccion(user, userData) || esSuperAdmin(user, userData);
    }

    function obtenerRolVentas(userData) {
        const raw = (userData && userData.rolVentas ? userData.rolVentas : '').toString().toLowerCase().trim();
        const valid = ROLES_VENTAS.some(r => r.id === raw);
        return valid ? raw : '';
    }

    function obtenerEtiquetaRolVentas(rolVentas) {
        const norm = String(rolVentas || '').toLowerCase().trim();
        const found = ROLES_VENTAS.find(r => r.id === norm);
        return found ? found.label : 'Sin rol específico en Ventas';
    }

    function obtenerPresetPermisosVentasPorRol(rolVentas, delegacionData) {
        const rv = obtenerRolVentas({ rolVentas });
        const delegado = rv === 'asistente_ventas' && Boolean(delegacionData && delegacionData.permitirTareasVendedor === true);

        if (rv === 'jefe_ventas') {
            return {
                crearExpedientes: true,
                editarGestionComercial: true,
                editarCotizadorYMontos: true,
                verificarDocumental: true,
                editarDisenoVB: true,
                editarFacturacion: true,
                registrarIncidencias: true,
                importarExcel: true,
                eliminarRegistros: true
            };
        }
        if (rv === 'jefe_cotizaciones') {
            return {
                crearExpedientes: true,
                editarGestionComercial: true,
                editarCotizadorYMontos: true,
                verificarDocumental: false,
                editarDisenoVB: false,
                editarFacturacion: false,
                registrarIncidencias: true,
                importarExcel: false,
                eliminarRegistros: false
            };
        }
        if (rv === 'ejecutivo_ventas') {
            return {
                crearExpedientes: true,
                editarGestionComercial: true,
                editarCotizadorYMontos: false,
                verificarDocumental: false,
                editarDisenoVB: false,
                editarFacturacion: false,
                registrarIncidencias: true,
                importarExcel: false,
                eliminarRegistros: false
            };
        }
        if (rv === 'asistente_ventas') {
            return {
                crearExpedientes: true,
                editarGestionComercial: delegado,
                editarCotizadorYMontos: false,
                verificarDocumental: true,
                editarDisenoVB: true,
                editarFacturacion: false,
                registrarIncidencias: true,
                importarExcel: false,
                eliminarRegistros: false
            };
        }

        // Todos los usuarios activos del sistema pueden crear expedientes de ventas por defecto
        return {
            crearExpedientes: true,
            editarGestionComercial: false,
            editarCotizadorYMontos: false,
            verificarDocumental: false,
            editarDisenoVB: false,
            editarFacturacion: false,
            registrarIncidencias: false,
            importarExcel: false,
            eliminarRegistros: false
        };
    }

    function construirOverridesPermisosVentas(rolVentas, seleccionMap) {
        const preset = obtenerPresetPermisosVentasPorRol(rolVentas, null);
        const overrides = {};
        if (!seleccionMap || typeof seleccionMap !== 'object') return overrides;
        PERMISOS_VENTAS_CATALOGO.forEach(item => {
            if (typeof seleccionMap[item.id] === 'boolean' && seleccionMap[item.id] !== preset[item.id]) {
                overrides[item.id] = seleccionMap[item.id];
            }
        });
        return overrides;
    }

    function obtenerPermisosVentas(user, userData, delegacionData) {
        const tieneContexto = Boolean(user || userData);
        const activo = Boolean(userData) && estaCuentaActiva(userData);
        const esSuper = Boolean(tieneContexto && (!userData || activo) && esSuperAdmin(user, userData));
        const bloqueadoVentas = tieneModuloBloqueado(user, userData, 'comercializacion') || tieneModuloBloqueado(user, userData, 'control_ventas');
        const rolVentas = obtenerRolVentas(userData);

        if (!tieneContexto || (!esSuper && (!activo || bloqueadoVentas))) {
            return {
                rolVentas: '',
                etiqueta: tieneContexto ? 'Acceso restringido' : 'Verificando acceso...',
                esSuper: false,
                esJefeVentas: false,
                tienePermisoTotal: false,
                tieneRolAsignado: false,
                tienePersonalizacionVentas: false,
                esDelegadoVendedor: false,
                puedeDelegarAsistente: false,
                puedeCrearExpediente: false,
                puedeEditarGestionComercial: false,
                puedeEditarCotizadorYMontos: false,
                puedeEditarFacturacion: false,
                puedeVerificarDocumental: false,
                puedeEditarDisenoVB: false,
                puedeEliminarRegistros: false,
                puedeImportarExcel: false,
                puedeImportarDesdeCotizador: false,
                puedeUsarCotizadorPDF: false,
                puedeCambiarEstadoCotizacion: false,
                puedeRegistrarIncidencias: false,
                puedeExportarReportes: false,
                overridesVentas: {},
                permisosEfectivos: {}
            };
        }

        if (esSuper) {
            const effSuper = obtenerPresetPermisosVentasPorRol('jefe_ventas', delegacionData);
            return {
                rolVentas: rolVentas || 'jefe_ventas',
                etiqueta: '👑 Super Administrador (Acceso Total Ventas)',
                esSuper: true,
                esJefeVentas: true,
                tienePermisoTotal: true,
                tieneRolAsignado: true,
                tienePersonalizacionVentas: false,
                esDelegadoVendedor: true,
                puedeDelegarAsistente: true,
                puedeCrearExpediente: true,
                puedeEditarGestionComercial: true,
                puedeEditarCotizadorYMontos: true,
                puedeEditarFacturacion: true,
                puedeVerificarDocumental: true,
                puedeEditarDisenoVB: true,
                puedeEliminarRegistros: true,
                puedeImportarExcel: true,
                puedeImportarDesdeCotizador: true,
                puedeUsarCotizadorPDF: true,
                puedeCambiarEstadoCotizacion: true,
                puedeRegistrarIncidencias: true,
                puedeExportarReportes: true,
                overridesVentas: {},
                permisosEfectivos: effSuper
            };
        }

        const perm = obtenerPermisosNormalizados(userData);
        const overrides = perm.ventas || {};
        const preset = obtenerPresetPermisosVentasPorRol(rolVentas, delegacionData);
        const eff = {};
        PERMISOS_VENTAS_CATALOGO.forEach(item => {
            eff[item.id] = (typeof overrides[item.id] === 'boolean') ? overrides[item.id] : Boolean(preset[item.id]);
        });

        const overridesKeys = Object.keys(overrides);
        const tienePersonalizacionVentas = overridesKeys.length > 0;
        const esJefeVentasRol = rolVentas === 'jefe_ventas';
        const delegado = rolVentas === 'asistente_ventas' && (
            Boolean(delegacionData && delegacionData.permitirTareasVendedor === true)
            || overrides.editarGestionComercial === true
        );
        const tienePermisoTotal = (esJefeVentasRol || !rolVentas) && PERMISOS_VENTAS_CATALOGO.every(item => eff[item.id] === true);
        const puedeVerComerc = puedeVerAreaPortal(user, userData, 'comercializacion');
        const tieneAlgunPermisoEscritura = PERMISOS_VENTAS_CATALOGO.some(item => eff[item.id] === true);

        let etiqueta = '';
        if (esJefeVentasRol) {
            etiqueta = tienePermisoTotal
                ? '👑 Jefe de Ventas (Acceso Total)'
                : '👑 Jefe de Ventas (Permisos personalizados)';
        } else if (rolVentas === 'jefe_cotizaciones') {
            etiqueta = '🧾 Jefe de Cotizaciones' + (tienePersonalizacionVentas ? ' • Personalizado' : '');
        } else if (rolVentas === 'ejecutivo_ventas') {
            etiqueta = '💼 Ejecutivo de Ventas' + (tienePersonalizacionVentas ? ' • Personalizado' : '');
        } else if (rolVentas === 'asistente_ventas') {
            etiqueta = delegado
                ? '📑 Asistente de Ventas (Con permiso de Vendedor)'
                : '📑 Asistente de Ventas';
            if (tienePersonalizacionVentas) etiqueta += ' • Personalizado';
        } else if (tienePersonalizacionVentas) {
            etiqueta = eff.crearExpedientes || tieneAlgunPermisoEscritura
                ? '⚙️ Permisos Personalizados en Ventas / Expedientes'
                : '🔒 Solo lectura en Control de Ventas (Restringido por Admin)';
        } else {
            etiqueta = '🆕 Usuario Habilitado (Creación de Expedientes)';
        }

        return {
            rolVentas,
            etiqueta,
            esSuper: false,
            esJefeVentas: esJefeVentasRol,
            tienePermisoTotal,
            tieneRolAsignado: Boolean(rolVentas),
            tienePersonalizacionVentas,
            esDelegadoVendedor: delegado,
            puedeDelegarAsistente: esJefeVentasRol,
            puedeCrearExpediente: eff.crearExpedientes,
            puedeEditarGestionComercial: eff.editarGestionComercial,
            puedeEditarCotizadorYMontos: eff.editarCotizadorYMontos,
            puedeEditarFacturacion: eff.editarFacturacion,
            puedeVerificarDocumental: eff.verificarDocumental,
            puedeEditarDisenoVB: eff.editarDisenoVB,
            puedeEliminarRegistros: eff.eliminarRegistros,
            puedeImportarExcel: eff.importarExcel,
            puedeImportarDesdeCotizador: eff.crearExpedientes && eff.editarCotizadorYMontos,
            puedeUsarCotizadorPDF: puedeVerComerc,
            puedeCambiarEstadoCotizacion: puedeVerComerc,
            puedeRegistrarIncidencias: eff.registrarIncidencias,
            puedeExportarReportes: puedeVerComerc || tieneAlgunPermisoEscritura,
            overridesVentas: { ...overrides },
            permisosEfectivos: { ...eff }
        };
    }

    function puedeAccederControlVentas(user, userData) {
        if (esSuperAdmin(user, userData)) return true;
        if (!user || !userData || !estaCuentaActiva(userData)) return false;
        if (tieneModuloBloqueado(user, userData, 'comercializacion') || tieneModuloBloqueado(user, userData, 'control_ventas')) {
            return false;
        }
        if (puedeVerAreaPortal(user, userData, 'comercializacion')) return true;
        const p = obtenerPermisosVentas(user, userData, null);
        return Boolean(
            p.puedeCrearExpediente
            || p.puedeEditarGestionComercial
            || p.puedeEditarCotizadorYMontos
            || p.puedeVerificarDocumental
            || p.puedeEditarDisenoVB
            || p.puedeEditarFacturacion
            || p.puedeRegistrarIncidencias
            || p.puedeImportarExcel
            || p.puedeEliminarRegistros
        );
    }

    /**
     * Genera un nombre de usuario automático: primera letra del primer nombre + primer apellido.
     * Omite conectores españoles (de, del, la, las, los, y, e) y evita colisiones si se pasa un listado existente.
     */
    function generarUsuarioDesdeNombre(nombreCompleto, usuariosExistentes) {
        const clean = (nombreCompleto || '')
            .toString()
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9\s]/g, ' ')
            .trim();
        if (!clean) return '';

        const conectores = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e']);
        const tokens = clean.split(/\s+/).filter(t => t && !conectores.has(t));
        if (!tokens.length) return '';

        let base = tokens[0];
        if (tokens.length === 2) {
            base = tokens[0].charAt(0) + tokens[1];
        } else if (tokens.length >= 3) {
            base = tokens[0].charAt(0) + tokens[2];
        }

        if (!usuariosExistentes) return base;
        const usados = new Set(
            Array.from(usuariosExistentes)
                .map(u => String(u || '').toLowerCase().trim())
                .filter(Boolean)
        );
        if (!usados.has(base)) return base;

        let seq = 2;
        while (usados.has(`${base}${seq}`)) {
            seq++;
        }
        return `${base}${seq}`;
    }

    global.ENAG_RBAC = {
        SUPER_ADMIN_UID,
        SUPER_ADMIN_EMAIL,
        SUPER_ADMIN_USER,
        VB_REVISOR_USER,
        DEPARTAMENTOS,
        DEPTOS_ORDEN_PRODUCCION,
        ROLES_CATALOGO,
        ROLES_VENTAS,
        PERMISOS_VENTAS_CATALOGO,
        MODULOS_PERMISOS,
        normalizarDepartamento,
        obtenerEtiquetaDepartamento,
        obtenerRolVentas,
        obtenerEtiquetaRolVentas,
        obtenerPresetPermisosVentasPorRol,
        construirOverridesPermisosVentas,
        obtenerPermisosVentas,
        puedeAccederControlVentas,
        generarUsuarioDesdeNombre,
        esSuperAdminPrincipal,
        esSuperAdmin,
        estaCuentaActiva,
        obtenerPermisosNormalizados,
        tieneModuloBloqueado,
        puedeVerAreaPortal,
        tieneAccesoModuloRestringido,
        esAdminMesaAyuda,
        debeOmitirPinArea,
        debeMostrarTarjetasAreasPrincipales,
        esRevisorVBProduccion,
        puedeVerVBProduccion
    };
})(typeof window !== 'undefined' ? window : globalThis);
