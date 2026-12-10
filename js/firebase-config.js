/**
 * Configuración central de Firebase — Sistema de Gestión ENAG
 */
const firebaseConfig = {
  apiKey: "AIzaSyCzDQbGHBoykkfSDmKqNCtpoirE4rQQ5t8",
  authDomain: "sistemagestionenag.firebaseapp.com",
  projectId: "sistemagestionenag",
  storageBucket: "sistemagestionenag.firebasestorage.app",
  messagingSenderId: "804075465369",
  appId: "1:804075465369:web:17bee170c2550e363ce608",
  measurementId: "G-QM1XTBPWHP"
};

// Inicializar Firebase
let firebaseApp = null;
let dbFirestore = null;

if (typeof firebase !== 'undefined') {
  try {
    if (!firebase.apps || !firebase.apps.length) {
      firebaseApp = firebase.initializeApp(firebaseConfig);
    } else {
      firebaseApp = firebase.app();
    }
    dbFirestore = firebase.firestore();
    try {
      dbFirestore.settings({
        experimentalAutoDetectLongPolling: true,
        merge: true
      });
    } catch (errSettings) {
      console.warn("Aviso aplicando settings de compatibilidad de red Firestore:", errSettings);
    }
    console.log("🔥 Firebase Firestore conectado a:", firebaseConfig.projectId);
  } catch (e) {
    console.warn("⚠️ No se pudo inicializar Firebase:", e);
  }
}


// Función global para la Bitácora de Auditoría
window.registrarBitacora = async function(modulo, accion, detalles) {
    if (typeof firebase === 'undefined' || !dbFirestore) return;
    try {
        const currentUser = firebase.auth().currentUser;
        let usuarioSino = "Sistema / Desconocido";
        if (currentUser) {
            try {
                const uDoc = await dbFirestore.collection('usuarios').doc(currentUser.uid).get();
                if(uDoc.exists) { usuarioSino = uDoc.data().usuario || currentUser.email; } else { usuarioSino = currentUser.email || 'Desconocido'; }
            } catch(e) { usuarioSino = currentUser.email; }
        }
        await dbFirestore.collection('bitacora_global').add({
            modulo: modulo,
            accion: accion,
            detalles: detalles,
            usuario: usuarioSino,
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });
    } catch(e) { console.error("Error al registrar en bitácora", e); }
};


// Variables para control de sesión única
let sessionUnsubscribe = null;

// =========================================================
// Inyección de SweetAlert2 y Redefinición de Alertas
// =========================================================
(function() {
    if (typeof window !== 'undefined' && !document.getElementById('sweetalert-script')) {
        const swalScript = document.createElement('script');
        swalScript.id = 'sweetalert-script';
        swalScript.src = 'https://cdn.jsdelivr.net/npm/sweetalert2@11';
        
        // Estilos globales para que Swal combine con ENAG
        const swalStyle = document.createElement('style');
        swalStyle.innerHTML = `
            .swal2-confirm { background-color: #002147 !important; }
            .swal2-cancel { background-color: #d33 !important; }
        `;
        document.head.appendChild(swalStyle);

        swalScript.onload = () => {
            const originalAlert = window.alert;
            window.alert = function(msg) {
                if (typeof Swal !== 'undefined') {
                    let iconType = 'info';
                    const lowerMsg = (msg || '').toString().toLowerCase();
                    if (lowerMsg.includes('éxito') || lowerMsg.includes('exitosamente') || lowerMsg.includes('✅')) {
                        iconType = 'success';
                    } else if (lowerMsg.includes('error') || lowerMsg.includes('denegado') || lowerMsg.includes('falló') || lowerMsg.includes('descuadrada') || lowerMsg.includes('falta')) {
                        iconType = 'error';
                    } else if (lowerMsg.includes('aviso') || lowerMsg.includes('por favor') || lowerMsg.includes('⚠️')) {
                        iconType = 'warning';
                    }
                    Swal.fire({
                        title: 'Sistema ENAG',
                        text: msg,
                        icon: iconType,
                        confirmButtonText: 'Aceptar'
                    });
                } else {
                    originalAlert(msg);
                }
            };
            
            window.enagConfirm = function(msg, allowOutsideClick = true) {
                return Swal.fire({
                    title: 'Confirmación',
                    text: msg,
                    icon: 'warning',
                    showCancelButton: true,
                    confirmButtonText: 'Sí, continuar',
                    cancelButtonText: 'Cancelar',
                    allowOutsideClick: allowOutsideClick,
                    allowEscapeKey: allowOutsideClick
                }).then(r => r.isConfirmed);
            };
        };
        document.head.appendChild(swalScript);
    }
})();

function cerrarYRedirigirLogin(query) {
    const suffix = query ? '?' + query : '';
    firebase.auth().signOut().then(() => {
        window.enag_session_prompt_active = false;
        localStorage.removeItem('enag_session_id');
        const path = window.location.pathname;
        window.location.href = (path.includes('/views/') ? 'login.html' : 'views/login.html') + suffix;
    });
}

// Sincronizar nombre de usuario globalmente y controlar sesión única
if (typeof firebase !== 'undefined' && firebase.auth) {
    window.ENAG_PARAMETROS = window.ENAG_PARAMETROS || {};
    firebase.auth().onAuthStateChanged(async (user) => {
        if (user && dbFirestore) {
            // Control de Sesión Única y Estado Activo
            if (sessionUnsubscribe) sessionUnsubscribe();

            sessionUnsubscribe = dbFirestore.collection('usuarios').doc(user.uid)
                .onSnapshot((doc) => {
                    if (!doc.exists) return;
                    const userData = doc.data();

                    // Si el administrador suspendió la cuenta en tiempo real, expulsar de inmediato
                    if (userData.activo === false) {
                        if (!window.location.pathname.includes('login.html')) {
                            cerrarYRedirigirLogin('bloqueado=1');
                        }
                        return;
                    }

                    const dbSessionId = userData.session_id;
                    const currentLocalSessionId = localStorage.getItem('enag_session_id');
                    const esRevocadaPorAdmin = dbSessionId && (String(dbSessionId).startsWith('revoked_') || String(dbSessionId).startsWith('suspended_'));

                    if (dbSessionId && currentLocalSessionId && dbSessionId !== currentLocalSessionId) {
                        if (esRevocadaPorAdmin) {
                            if (!window.location.pathname.includes('login.html')) {
                                cerrarYRedirigirLogin(String(dbSessionId).startsWith('suspended_') ? 'bloqueado=1' : 'revocado=1');
                            }
                            return;
                        }
                        if (window.ENAG_PARAMETROS.permitirSesionMultiple) return; // Permitir múltiple
                        if (window.enag_session_prompt_active) return;
                        window.enag_session_prompt_active = true;

                        const textoPrompt = "Se ha iniciado sesión con tu cuenta en otro lugar.\n\n¿Deseas mantener tu sesión iniciada en ESTE dispositivo?\n\n- [Aceptar]: Mantener sesión aquí (cerrará la del otro lado).\n- [Cancelar]: Cerrar sesión en este dispositivo.";
                        const manejarEleccion = (mantener) => {
                            if (mantener) {
                                dbFirestore.collection('usuarios').doc(user.uid).set({
                                    session_id: currentLocalSessionId,
                                    ultimoAcceso: firebase.firestore.FieldValue.serverTimestamp()
                                }, { merge: true }).finally(() => {
                                    window.enag_session_prompt_active = false;
                                });
                            } else {
                                cerrarYRedirigirLogin('');
                            }
                        };

                        if (window.enagConfirm) {
                            window.enagConfirm(textoPrompt, false).then(manejarEleccion);
                        } else {
                            manejarEleccion(confirm("Se ha iniciado sesión con tu cuenta en otro lugar.\n\n¿Deseas mantener tu sesión iniciada en ESTE dispositivo?"));
                        }
                    }
                });

            // Guardar perfil local
            try {
                const uDoc = await dbFirestore.collection('usuarios').doc(user.uid).get();
                if (uDoc.exists) {
                    const uData = uDoc.data();
                    localStorage.setItem('enag_username', uData.usuario || user.email);
                    if (uData.nombre) localStorage.setItem('enag_user_nombre', uData.nombre);
                    if (uData.departamento) localStorage.setItem('enag_user_depto', uData.departamento);
                    if (uData.rol) localStorage.setItem('enag_user_rol', uData.rol);
                } else {
                    localStorage.setItem('enag_username', user.email);
                }
            } catch(e) {
                localStorage.setItem('enag_username', user.email);
            }
        } else if (!user) {
            localStorage.removeItem('enag_username');
            localStorage.removeItem('enag_user_nombre');
            localStorage.removeItem('enag_user_depto');
            localStorage.removeItem('enag_user_rol');
            localStorage.removeItem('enag_session_id');
            if (sessionUnsubscribe) {
                sessionUnsubscribe();
                sessionUnsubscribe = null;
            }
        }
    });
}

// =========================================================
// Control de Inactividad (Dinámico desde DB)
// =========================================================
let inactividadTimer;
let TIEMPO_INACTIVIDAD = 5 * 60 * 1000; // Valor por defecto 5 minutos

// Suscribirse a los parámetros de Firestore
if (typeof firebase !== 'undefined') {
    const paramInterval = setInterval(() => {
        if (typeof dbFirestore !== 'undefined' && dbFirestore) {
            clearInterval(paramInterval);
            dbFirestore.collection('parametros').doc('sistema').onSnapshot((doc) => {
                if (doc.exists) {
                    const data = doc.data();
                    window.ENAG_PARAMETROS = data;
                    if (data.tiempoInactividad) {
                        TIEMPO_INACTIVIDAD = data.tiempoInactividad * 60 * 1000;
                        resetInactividad();
                    }
                }
            });
        }
    }, 1000);
}

function resetInactividad() {
    clearTimeout(inactividadTimer);
    inactividadTimer = setTimeout(() => {
        if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
            const minutos = Math.round(TIEMPO_INACTIVIDAD / (60 * 1000));
            const msg = `Tu sesión ha expirado por inactividad prolongada (${minutos} minutos). Por favor, vuelve a iniciar sesión.`;
            
            const doLogout = () => {
                firebase.auth().signOut().then(() => {
                    localStorage.removeItem('enag_session_id');
                    const path = window.location.pathname;
                    if (path.includes('/views/')) {
                        window.location.href = 'login.html';
                    } else {
                        window.location.href = 'views/login.html';
                    }
                });
            };

            if (typeof Swal !== 'undefined') {
                Swal.fire({
                    title: 'Sesión Expirada',
                    text: msg,
                    icon: 'warning',
                    allowOutsideClick: false,
                    confirmButtonText: 'Entendido'
                }).then(() => {
                    doLogout();
                });
            } else {
                alert(msg);
                doLogout();
            }
        }
    }, TIEMPO_INACTIVIDAD);
}

// Escuchar eventos para resetear el temporizador si el usuario interactúa con la pantalla
window.addEventListener('mousemove', resetInactividad);
window.addEventListener('keydown', resetInactividad);
window.addEventListener('click', resetInactividad);
window.addEventListener('scroll', resetInactividad);

// Iniciar temporizador al cargar la página
resetInactividad();

/**
 * Obtiene el identificador legible del usuario que genera o imprime un documento.
 * Prioriza enag_username y correo autenticado para mantener trazabilidad uniforme.
 * @param {string} [fallback] Valor alternativo cuando no existe sesión activa.
 * @returns {string}
 */
window.enagObtenerUsuarioGenerador = function (fallback) {
    let userName = '';
    try {
        if (typeof localStorage !== 'undefined' && localStorage) {
            userName = (localStorage.getItem('enag_username') || localStorage.getItem('enag_user_nombre') || '').trim();
        }
    } catch (e) {}
    if (!userName && typeof firebase !== 'undefined' && firebase.auth) {
        try {
            const cu = firebase.auth().currentUser;
            if (cu) userName = (cu.email || cu.displayName || '').trim();
        } catch (e) {}
    }
    if (!userName && fallback) userName = String(fallback).trim();
    return userName || 'Usuario Desconocido';
};

/**
 * Estampa la leyenda "Documento generado por: <usuario>" en todas las páginas de un jsPDF.
 * @param {object} doc Instancia jsPDF activa.
 * @param {object} [opts] Opciones de posición, fuente, color y alineación.
 * @returns {string} Texto estampado.
 */
window.enagEstamparUsuarioPDF = function (doc, opts) {
    if (!doc || !doc.internal) return '';
    const o = opts || {};
    const rawUser = window.enagObtenerUsuarioGenerador(o.fallbackUser);
    const safeText = String(`${o.prefix || 'Documento generado por: '}${rawUser}`)
        .replace(/[\u{10000}-\u{10FFFF}]/gu, '')
        .replace(/\s+/g, ' ')
        .trim();
    const totalPages = typeof doc.internal.getNumberOfPages === 'function' ? doc.internal.getNumberOfPages() : 1;
    const ph = doc.internal.pageSize.getHeight();
    const pw = doc.internal.pageSize.getWidth();
    const x = typeof o.x === 'number' ? o.x : (o.align === 'center' ? pw / 2 : o.align === 'right' ? pw - 14 : 14);
    const y = typeof o.y === 'number' ? o.y : (ph - (typeof o.yFromBottom === 'number' ? o.yFromBottom : 12));
    const color = Array.isArray(o.color) ? o.color : [100, 100, 100];
    for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setFont(o.font || 'helvetica', o.fontStyle || 'normal');
        doc.setFontSize(typeof o.fontSize === 'number' ? o.fontSize : 8);
        doc.setTextColor(color[0], color[1], color[2]);
        if (o.align) {
            doc.text(safeText, x, y, { align: o.align });
        } else {
            doc.text(safeText, x, y);
        }
    }
    return safeText;
};

/**
 * Inserta o reemplaza el pie de usuario generador dentro de un contenedor de impresión DOM.
 * @param {HTMLElement|null} containerEl Contenedor destino de impresión.
 */
window.enagAgregarPieImpresion = function (containerEl) {
    if (!containerEl || typeof document === 'undefined') return;
    const prev = containerEl.querySelector(':scope > .enag-print-footer');
    if (prev) prev.remove();
    const el = document.createElement('div');
    el.className = 'enag-print-footer';
    el.style.cssText = 'margin-top:16px;padding-top:8px;border-top:1px solid #cbd5e1;font-size:8.5pt;color:#475569;text-align:left;';
    el.textContent = 'Documento generado por: ' + window.enagObtenerUsuarioGenerador();
    containerEl.appendChild(el);
};

// Mantiene actualizados los pies de página visibles solo al imprimir vía window.print()
window.addEventListener('beforeprint', () => {
    try {
        const texto = 'Documento generado por: ' + window.enagObtenerUsuarioGenerador();
        document.querySelectorAll('.enag-print-footer').forEach(el => {
            el.textContent = texto;
        });
    } catch (e) {}
});


