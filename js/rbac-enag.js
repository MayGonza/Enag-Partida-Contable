/**
 * Motor centralizado de Roles, Departamentos y Privilegios (RBAC) — Sistema ENAG
 * Evita duplicar la lógica de acceso entre index.html, portal-header.js, login y módulos.
 */
(function (global) {
    'use strict';

    const SUPER_ADMIN_UID = 'GQKNVr7eh2R2AdoyKwgp8q7Mkhx2';
    const SUPER_ADMIN_EMAIL = 'maygonza.cs@gmail.com';
    const SUPER_ADMIN_USER = 'steven.gonzales';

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
        { id: 'bienes_nacionales', label: '🏛️ Bienes Nacionales', desc: 'Inventario estatal, fichas por usuario y etiquetas QR/Barra.' },
        { id: 'memorandums', label: '📑 Memorándums Oficiales', desc: 'Emisión de memorandos con correlativo por departamento.' },
        { id: 'reporte_tecnico', label: '🛠️ Reportes Técnicos', desc: 'Emisión oficial de dictámenes técnicos de Informática.' },
        { id: 'mesa_ayuda', label: '🎧 Mesa de Ayuda (Helpdesk)', desc: 'Gestión de tickets y tablero Kanban TI.' },
        { id: 'ti', label: '💻 Área Tecnología (TI)', desc: 'Submenú TI (Mesa de Ayuda, Reportes Técnicos, Memorándums).' },
        { id: 'bitacora', label: '📝 Bitácora Global', desc: 'Auditoría y registro de acciones del sistema.' },
        { id: 'parametros', label: '⚙️ Parámetros del Sistema', desc: 'Configuración global de sesiones, vigencia e ISV.' }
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

    function obtenerPermisosNormalizados(userData) {
        const p = (userData && userData.permisos && typeof userData.permisos === 'object') ? userData.permisos : {};
        const rolRaw = (userData && userData.rol ? userData.rol : 'estandar').toString().toLowerCase().trim();
        return {
            rol: rolRaw || 'estandar',
            areas: new Set(normalizarArray(p.areas)),
            bloqueados: new Set(normalizarArray(p.modulosBloqueados)),
            sinPinAreas: Boolean(p.sinPinAreas)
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

    global.ENAG_RBAC = {
        SUPER_ADMIN_UID,
        SUPER_ADMIN_EMAIL,
        SUPER_ADMIN_USER,
        DEPARTAMENTOS,
        DEPTOS_ORDEN_PRODUCCION,
        ROLES_CATALOGO,
        MODULOS_PERMISOS,
        normalizarDepartamento,
        obtenerEtiquetaDepartamento,
        esSuperAdminPrincipal,
        esSuperAdmin,
        estaCuentaActiva,
        obtenerPermisosNormalizados,
        tieneModuloBloqueado,
        puedeVerAreaPortal,
        tieneAccesoModuloRestringido,
        esAdminMesaAyuda,
        debeOmitirPinArea,
        debeMostrarTarjetasAreasPrincipales
    };
})(typeof window !== 'undefined' ? window : globalThis);
