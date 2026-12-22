# MANUAL TÉCNICO DEL SISTEMA
## Empresa Nacional de Artes Gráficas (ENAG)
### Sistema Integral de Gestión Administrativa, Contable y de Producción
**Versión de Software:** 7.0.0  
**Fecha de Emisión:** Diciembre 2026  
**Entorno de Producción:** [https://sistema.enag.gob.hn](https://sistema.enag.gob.hn) (y [https://sistemagestionenag.web.app](https://sistemagestionenag.web.app))  
**Clasificación:** Documento Técnico Oficial — Departamento de Tecnologías de la Información (TI)

---

## 1. INTRODUCCIÓN Y ALCANCE

### 1.1. Propósito
El presente Manual Técnico documenta formalmente la arquitectura de software, infraestructura, esquemas de bases de datos, control de acceso basado en roles (RBAC), flujos de integración, directivas de seguridad (`firestore.rules`) y procesos de despliegue continuo del **Sistema Integral de Gestión de la ENAG**. Sirve como guía de referencia para ingenieros de desarrollo, administradores de sistemas, personal de soporte de TI y auditores gubernamentales.

### 1.2. Alcance del Sistema
La plataforma digital integra y automatiza las operaciones de los siguientes departamentos e instrumentos institucionales:
1. **Control de Acceso, RBAC y Gestión de Usuarios (`usuarios_admin.html`, `rbac-enag.js`):** Autenticación con verificación de correo, inicio por usuario (autogenerado vía `generarUsuarioDesdeNombre()` con 1ra letra del nombre + 1er apellido) o correo, control de sesión única (`session_id`), suspensión inmediata de cuentas, 14 departamentos/talleres, 4 roles generales (`estandar`, `multiarea`, `admin_ti`, `super_admin`), 4 roles especializados de Ventas y permisos granulares (`PERMISOS_VENTAS_CATALOGO`), además de independencia de `bienes_nacionales`, `registro_gaceta` y bloqueo explícito de `control_ventas`.
2. **Contabilidad y Finanzas:** Retenciones SAR (1% y 12.5%), partidas de diario con cuadre estricto de partida doble, crédito BCH, **Conciliación Bancaria (`conciliacion_bancaria.html`)**, **Disponibilidad Presupuestaria (`disponibilidad_presupuestaria.html`)** SIAFI 2026 modificable en tiempo real (`presupuesto_catalogo`, `presupuesto_movimientos`), **Autorización de Viáticos (`autorizacion_viaticos.html`)** y **Liquidación de Viaje (`liquidacion_viaticos.html`)**. *(Bienes Nacionales y Expedientes de Ventas operan como módulos independientes fuera de Contabilidad).*
3. **Comercialización, Control de Ventas Multi-Ítem y Visto Bueno Móvil:** Cotizaciones oficiales (Acuerdo N° 249-2010); **Control de Ventas (`control_ventas.html`, `control-ventas-engine.js`)** con 8 tableros, expedientes multi-ítem (`numeroItem`, `codigoItem`, `__I2`), alertas automáticas `+3 días` (`fechaProximaGestion`), Subtab 5 de **Entregas Parciales y Totales** con **Comprobante PDF en 1 hoja** (`generarComprobanteEntregaPDF`), exportación Excel de 9 hojas y roles (`jefe_ventas`, `jefe_cotizaciones`, `ejecutivo_ventas`, `asistente_ventas`, creación universal por defecto); y **Visto Bueno Móvil PWA (`vb_orden_produccion.html`, `/vb`)** para Orden de Compra / F01 / Cotización con muestras adjuntas, firma táctil o imagen de firma/sello, comprobante PDF con QR y bandeja de revisión exclusiva para `nortiz` / `jefe_ventas` + supervisión Super Admin.
4. **Detector de Espacio y Tarifas de La Gaceta (`detector_espacio.html`):** Implementa la fórmula oficial `Promedio = (N.° de Líneas × Espacios por Fila) ÷ 50` (`DIVISOR_PROMEDIO_GACETA = 50`) mapeada a la tabla oficial (`0-36`, `37-50`, `51-75`, `76-90`, `91+`), paginación tabloide multi-página y traslado directo a Cotizaciones.
5. **Consulta Pública y Registro La Gaceta (`consulta_gaceta.html`, `registro_gaceta.html`):** Módulos independientes para *Sección A (Decretos y Leyes)* bajo arquitectura híbrida Firestore (`gaceta_registro_*`) + Cloudflare Worker CORS (`gaceta-enag-proxy.maygonza-cs.workers.dev`), filtros por año específico y rango `Desde`/`Hasta` por búsqueda binaria, CRUD de 5 catálogos y precarga en Firestore.
6. **Recursos Humanos (RRHH):** Procesamiento masivo de nóminas para **Acuerdo**, **Contrato** e **Interinato** (`js/interinato-planilla.js`), recibos (`vouchers*.html`), reporte resumen de planilla (`reporte_planilla.html`), 6 variantes de constancias con QR, subsidios IHSS, vacaciones, permisos laborales y solicitud pública de personal con consulta QR.
7. **Talleres de Producción Gráfica:** Especificaciones técnicas y control de fases en talleres (`orden_produccion.html`).
8. **Bienes Nacionales:** Módulo independiente fuera de Contabilidad (`bienes_nacionales` en RBAC) con inventario patrimonial, actas y etiquetas QR/Code 128 (`consulta_bien.html`).
9. **Emisión de Memorándums Oficiales (`memorandums.html`):** Base `INFO` en `67`, Departamento **`LEGAL`** añadido, detección automática multi-hoja (`planificarPaginasMemorando`), 4 tamaños de papel (`Carta`, `Oficio`, `Legal`, `A4`) sin deformar membrete, sanitización WinAnsi (`limpiarTextoWinAnsiPDF`), anulación y liberación controlada.
10. **Reportes Técnicos TI (`reporte_tecnico.html`):** Dictámenes periciales `RT YYYY-NN` vinculados a Bienes Nacionales.
11. **Mesa de Ayuda TI (`mesa_ayuda.html`, `solicitud_soporte.html`, `soporte.js`):** Rutas cortas `/soporte` y `/solicitud` en `sistema.enag.gob.hn`, flujo ITIL con estado **`Por Validar`**, boleta PDF y derivación a RT.
12. **Auditoría, Parámetros y Trazabilidad Global PDF/Impresión:** `/bitacora_global`, `/parametros/sistema`, `LongPolling` FortiGate y estampa universal `"Documento generado por: <usuario>"` (`enagEstamparUsuarioPDF`, `enagAgregarPieImpresion`).

---

## 2. ARQUITECTURA GENERAL DEL SISTEMA

### 2.1. Patrón Arquitectónico
El sistema adopta un modelo arquitectónico **Serverless & Jamstack** desacoplado, combinando una aplicación web estática optimizada (HTML5 + Vanilla CSS + JavaScript Moderno ES6+) con un Backend-as-a-Service (BaaS) provisto por **Google Firebase**.

```
┌────────────────────────────────────────────────────────────────────────┐
│                          CLIENTE (FRONTEND)                            │
│                                                                        │
│  ┌──────────────────────┐  ┌─────────────────────┐  ┌───────────────┐ │
│  │   Vistas Modulares   │  │   Motor RBAC / UI   │  │ Librerías C-S │ │
│  │  (HTML5 Semántico)   │  │ rbac-enag/header.js │  │ (jsPDF, SheetJS│ │
│  └──────────┬───────────┘  └──────────┬──────────┘  └───────┬───────┘ │
│             │                         │                     │         │
│             └─────────────────────────┼─────────────────────┘         │
│                                       │                                │
│                     ┌─────────────────┴────────────────┐               │
│                     │       Capa Lógica (JS ES6+)      │               │
│                     │ firebase-config / soporte / inter.│               │
│                     └─────────────────┬────────────────┘               │
└───────────────────────────────────────┼────────────────────────────────┘
                                        │ HTTPS / Long-Polling / WSS
                                        ▼
┌────────────────────────────────────────────────────────────────────────┐
│                       GOOGLE FIREBASE INFRASTRUCTURE                   │
│                                                                        │
│  ┌───────────────────────────┐      ┌───────────────────────────────┐  │
│  │    Firebase Auth v10      │      │     Cloud Firestore (NoSQL)   │  │
│  │  - Email / Password       │      │  - /usuarios (RBAC & Sesión)  │  │
│  │  - Email Verification     │      │  - /tickets_soporte           │  │
│  │  - Secondary Provisioning │      │  - /memorandums & /reportes_t.│  │
│  └───────────────────────────┘      │  - /solicitudes_personal      │  │
│                                     │  - /cotizaciones & /bitacora  │  │
│  ┌───────────────────────────┐      │  - /parametros & /bienes_nac. │  │
│  │  Firebase Hosting (CDN)   │      └───────────────────────────────┘  │
│  │  - Redirects /soporte     │                                         │
│  │  - No-cache HTML & JS     │      ┌───────────────────────────────┐  │
│  │  - SSL/TLS + CORS assets  │      │   firestore.rules (Rules v2)  │  │
│  └───────────────────────────┘      └───────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────┘
```

### 2.2. Ventajas del Enfoque Arquitectónico
- **Cero latencia de renderizado en servidor:** Los clientes cargan assets desde la red CDN global de Firebase Hosting, con cabeceras `no-cache, no-store, must-revalidate` en `**/*.html` y `js/**` para reflejar cambios críticos de seguridad y RBAC de inmediato.
- **Compatibilidad con Redes Corporativas y Firewalls:** `dbFirestore.settings({ experimentalAutoDetectLongPolling: true, merge: true })` asegura conectividad estable detrás de inspección SSL/TLS (FortiGate) donde WebSockets/gRPC-Web suelen ser restringidos.
- **Sincronización Reactiva en Tiempo Real:** Listeners `onSnapshot` en portal (`index.html`), sesión única (`firebase-config.js`), gestión de usuarios (`usuarios_admin.html`) y Mesa de Ayuda (`mesa_ayuda.html`).
- **Portabilidad a Escritorio:** Compatible con empaquetado nativo mediante **Electron** (`main.js`, `package.json`).

---

## 3. STACK TECNOLÓGICO Y DEPENDENCIAS

### 3.1. Frontend y Núcleo de Aplicación
| Componente | Tecnología / Versión | Propósito Técnico |
| :--- | :--- | :--- |
| **Estructura** | HTML5 Semántico | Documentos modulares sin frameworks SPA pesados |
| **Estilos** | Vanilla CSS3 + Variables CSS | Design tokens institucionales (`#002147`, `#10b981`, etc.) |
| **Lógica** | JavaScript Vanilla ES6+ (Async/Await) | RBAC (`rbac-enag.js`), interinato (`interinato-planilla.js`), DOM reactivo |
| **Alertas UI** | SweetAlert2 (`cdn.jsdelivr.net`) | Redefinición global de `window.alert` y `window.enagConfirm` |
| **Generación PDF** | jsPDF v2.5.1 + AutoTable v3.5.25 | Documentos oficiales, constancias, memorandos, boletas TI y reportes |
| **Lectura PDF** | PDF.js | Extracción de texto y análisis píxel a píxel (`detector_espacio.html`, `memorandums.html`, `reporte_tecnico.html`) |
| **Lectura Planillas** | SheetJS (`xlsx.full.min.js`) | Parseo client-side de `.xls` y `.xlsx` (Acuerdo, Contrato e Interinato) |
| **Generación QR / Barras** | `qrcode.js` + `JsBarcode.all.min.js` | Validación QR en constancias/solicitudes y etiquetas Code 128 en Bienes |
| **Escáner Cámara** | `html5-qrcode.min.js` | Lectura en vivo de QR y códigos de barra |
| **Selector Fechas** | `flatpickr.min.js` + `honduras-datepicker.js` | Calendario localizado con feriados de Honduras |

### 3.2. Backend y Servicios en la Nube
| Servicio | Proveedor / SDK | Función en el Sistema |
| :--- | :--- | :--- |
| **Autenticación** | Firebase Auth Compat v10.8.0 | Credenciales, verificación de correo, provisión secundaria (`AdminUserProvision`) y reset de clave |
| **Base de Datos** | Cloud Firestore Compat v10.8.0 | Almacén NoSQL distribuido con `experimentalAutoDetectLongPolling` y listeners `onSnapshot` |
| **Seguridad** | Cloud Firestore Rules v2 | Validación estricta por esquema, diffs de campos y autoridad verificada de Super Admin |
| **Alojamiento** | Firebase Hosting | CDN SSL/TLS en `sistema.enag.gob.hn`, redirecciones `/soporte`, `/solicitud`, `/vb`, `/gaceta`, `/registro-gaceta`, cabeceras `no-cache` en HTML/JS y CORS |
| **Proxy CORS** | Cloudflare Workers | Proxy reverso read-only (`gaceta-enag-proxy.maygonza-cs.workers.dev`) para historial JSON-RPC de La Gaceta |

### 3.3. Entorno de Desarrollo y Módulos Auxiliares (Node.js)
- `electron` (`^30.0.0`): Shell de escritorio para empaquetado opcional en Windows.
- `express` (`^4.19.2`) & `cors`: Servidor HTTP local para utilidades y desarrollo.
- `nodemailer` (`^9.0.4`): Despacho opcional SMTP institucional.
- `mysql2` (`^3.9.7`): Driver de apoyo para migración/integración relacional histórica.
- `jsdom` (`^30.1.1`): Entorno DOM virtualizado para pruebas y validación local.

---

## 4. ESTRUCTURA DEL PROYECTO

```
Enag-Partida-Contable/
├── .firebase/                                # Caché de despliegue de Firebase Hosting
├── assets/                                   # Logotipos, membretes La Gaceta, Logo odoo.png y capturas
├── css/                                      # Hojas de estilo complementarias
├── js/                                       # Módulos y librerías locales del frontend
│   ├── firebase-config.js                    # Firebase, Long-Polling, sesión única, bitácora y estampado PDF/Print
│   ├── rbac-enag.js                          # Motor RBAC: 14 deptos/talleres, 4 roles, roles Ventas y permisos granulares
│   ├── control-ventas-engine.js              # Motor lógico Control de Ventas: multi-ítem, WORKDAY, entregas y Excel
│   ├── portal-header.js                      # Barra superior compartida y ocultación dinámica de enlaces por RBAC
│   ├── interinato-planilla.js                # Utilidades compartidas de planilla, vouchers y constancias por interinato
│   ├── adjuntos-firestore.js                 # Motor compartido de fragmentación base64 multi-lote (PDFs 5 MB / 12 archivos)
│   ├── soporte.js                            # Botón flotante de Soporte Técnico, Mis Tickets y validación solicitante
│   ├── jspdf.umd.min.js / jspdf-autotable.min.js
│   ├── xlsx.full.min.js
│   ├── qrcode.js / JsBarcode.all.min.js / html5-qrcode.min.js
│   └── flatpickr.min.js / honduras-datepicker.js
├── views/                                    # Vistas modulares del sistema (HTML)
│   ├── usuarios_admin.html                   # Consola Super Admin: usuario auto, roles, permisos Ventas y suspensión
│   ├── autorizacion_viaticos.html            # Autorización de Gastos de Viáticos y monto en letras
│   ├── bienes_nacionales.html                # Inventario patrimonial independiente, fichas y etiquetas QR/Barras
│   ├── conciliacion_bancaria.html            # Conciliación Bancaria BCH vs Disponibilidad ENAG (Excel/CSV/PDF/Firestore)
│   ├── disponibilidad_presupuestaria.html    # Disponibilidad Presupuestaria SIAFI modificable y Libro Diario (PDF/Excel/Firestore)
│   ├── consulta_bien.html                    # Consulta pública responsiva de activo vía QR
│   ├── consulta_gaceta.html                  # Consulta pública La Gaceta (/gaceta) híbrida Firestore + Worker CORS
│   ├── control_ventas.html                   # Control de Ventas Multi-Ítem, 8 tabs, Entregas y Matriz 9 hojas Excel
│   ├── bitacora.html                         # Auditoría histórica global (/bitacora_global)
│   ├── comercializacion.html                 # Menú de Comercialización y Ventas
│   ├── comprobante_retencion.html            # Comprobantes de retención SAR (1% y 12.5%)
│   ├── constancias.html                      # Constancias con deducciones (Acuerdo)
│   ├── constancias_contrato.html             # Constancias con deducciones (Contrato)
│   ├── constancias_interinato.html           # Constancias con deducciones (Interinato)
│   ├── constancias_sin_deducciones.html      # Constancias sin deducciones (Acuerdo, 12 pt)
│   ├── constancias_sin_deducciones_contrato.html
│   ├── constancias_sin_deducciones_interinato.html
│   ├── cotizaciones.html                     # Módulo oficial de cotizaciones y publicaciones
│   ├── detector_espacio.html                 # Fórmula (Líneas×Espacios)/50, tabla PROMEDIO y paginación tabloide
│   ├── estado_solicitud.html                 # Consulta pública QR de estado de solicitud de personal
│   ├── incapacidades.html                    # Cálculo y reintegro de subsidios IHSS
│   ├── liquidacion_viaticos.html             # Liquidación de Gastos de Viaje (reembolso / reintegro ENAG)
│   ├── login.html                            # Autenticación (usuario/correo), verificación de estado activo y sesión
│   ├── manual.html                           # Manual de usuario interactivo v7.0 y exportador PDF dinámico
│   ├── manual_tecnico.html                   # Manual técnico interactivo del sistema (v7.0)
│   ├── memorandums.html                      # Memorándums (INFO 67, LEGAL, multi-hoja, Carta/Oficio/Legal/A4, WinAnsi)
│   ├── menu.html                             # Vista de menú auxiliar
│   ├── mesa_ayuda.html                       # Mesa de Ayuda TI (Kanban, Por Validar, técnicos dinámicos y boleta PDF)
│   ├── orden_produccion.html                 # Órdenes de producción y flujo de fases de taller
│   ├── parametros.html                       # Parámetros dinámicos (/parametros/sistema)
│   ├── partidas.html / partidas_credito.html # Partidas contables de diario y crédito BCH
│   ├── registro.html                         # Auto-registro de usuarios (rol estandar)
│   ├── registro_gaceta.html                  # Administración La Gaceta (/registro-gaceta) y precarga de catálogos
│   ├── reporte_planilla.html                 # Reporte resumen de planilla (Acuerdo, Contrato e Interinato)
│   ├── reporte_tecnico.html                  # Reportes técnicos del Departamento de Informática
│   ├── rrhh_permisos.html                    # Control y gestión de permisos laborales
│   ├── solicitud_personal.html               # Solicitud pública de personal con adjuntos y QR
│   ├── solicitud_soporte.html                # Portal público de tickets TI (/soporte, /solicitud) y confirmación
│   ├── vacaciones.html                       # Control y constancia de vacaciones acumuladas
│   ├── vb_orden_produccion.html              # Visto Bueno Móvil PWA (/vb) para O.C./F01/Cotización con firma y sello
│   ├── vouchers.html                         # Recibos de pago masivos (Acuerdo)
│   ├── vouchers_contrato.html                # Recibos de pago masivos (Contrato)
│   └── vouchers_interinato.html              # Recibos de pago masivos (Interinato)
├── firebase.json                             # Hosting, redirects (/soporte, /solicitud, /vb, /gaceta, /registro-gaceta), headers
├── firestore.rules                           # Directivas de seguridad Firestore Rules v2
├── index.html                                # Portal principal con RBAC en tiempo real (onSnapshot) y módulos independientes
├── main.js                                   # Entry-point de Electron para escritorio
├── package.json                              # Dependencias y scripts de desarrollo
└── MANUAL_TECNICO.md                         # Este Manual Técnico oficial (v7.0)
```

---

## 5. ESQUEMA DE BASE DE DATOS (CLOUD FIRESTORE)

Firestore opera como una base de datos documental NoSQL. A continuación se detalla el esquema canónico vigente en producción:

### 5.1. Colección `usuarios`
Almacena perfil, departamento, rol RBAC, permisos granulares y control de sesión única.
- **Ruta:** `/usuarios/{uid}`
- **Identificador de Documento:** `user.uid` provisto por Firebase Auth.

| Campo | Tipo | Requerido | Descripción |
| :--- | :--- | :--- | :--- |
| `uid` | string | Sí (self-create) | Identificador único de usuario en Firebase Auth (debe coincidir con `{userId}`) |
| `nombre` | string | Sí | Nombre completo del colaborador (1–150 caracteres) |
| `cargo` | string | No | Puesto funcional (0–150 caracteres; gestionado por Super Admin) |
| `usuario` | string | Sí | Nombre de usuario en minúsculas (1–100 chars; autogenerado vía `generarUsuarioDesdeNombre()`) |
| `correo` | string | Sí | Correo electrónico institucional (1–150 chars) |
| `departamento` | string | Sí | ID normalizado (1–60 chars): `contabilidad`, `rrhh`, `produccion`, `comercializacion`, `ti`, `direccion`, o talleres (`correccion`, `diseno_grafico`, `control_calidad`, `sub_gerencia_produccion`, `ctp`, `almacen`, `offset_guillotina`, `digital`) |
| `rol` | string | No (default `estandar`) | Rol RBAC: `'estandar'`, `'multiarea'`, `'admin_ti'` o `'super_admin'` |
| `rolVentas` | string | No | Sub-rol comercial: `'jefe_ventas'`, `'jefe_cotizaciones'`, `'ejecutivo_ventas'`, `'asistente_ventas'` |
| `activo` | boolean | No (default `true`) | Estado de habilitación; `false` suspende acceso y expulsa sesión activa |
| `permisos` | map | No (solo Admin) | `{ areas: string[] (<=30), modulosBloqueados: string[] (<=30), ventas: map (9 flags), sinPinAreas: boolean }` |
| `session_id` | string | No | Token de sesión activa (`sess_<ts>_<rand>`, `revoked_<ts>` o `suspended_<ts>`; 1–128 chars) |
| `ultimoAcceso` | timestamp | No | Marca de tiempo de servidor (`serverTimestamp()`) del último heartbeat/login |
| `creadoPorAdmin` | string | No (solo Admin) | UID del Super Admin que provisionó la cuenta |
| `modificadoPorAdmin` | string | No (solo Admin) | UID del Super Admin que aplicó la última modificación de privilegios/estado |
| `fechaRegistro` | timestamp | No | Fecha de creación en servidor (`serverTimestamp()`) |
| `fechaActualizacion` | timestamp | No | Marca de tiempo de la última actualización administrativa |

### 5.2. Colección `cotizaciones`
Almacena las cotizaciones generadas para publicaciones del Diario Oficial *La Gaceta* y artes gráficas.
- **Ruta:** `/cotizaciones/{numeroCotizacion}`

| Campo | Tipo | Requerido | Descripción |
| :--- | :--- | :--- | :--- |
| `numero` | number / string | Sí | Número de folio de la cotización |
| `fecha` | string | Sí | Fecha y hora en formato ISO (`YYYY-MM-DDTHH:mm`) |
| `comercial` | string | Sí | Oficial comercial que genera la cotización |
| `terminos` | string | No | Términos comerciales de pago |
| `cliente` | map | Sí | `{ nombre, rtn, contacto, telefono, direccion, correo }` |
| `items` | array de maps | Sí | `[{ producto, descripcion, cantidad, precioUnitario, impuesto, precioTotal }]` |
| `tipoDescuento` | string | Sí | Código de descuento (`0`, `25`, `40`, `mun_60`, `pat_60`, `aso_40`, `fun_30`, `ong_30`, `custom`) |
| `porcentajeDescuento` | number | Sí | Porcentaje numérico efectivo (0 a 100) |
| `totalBase`, `valorDescuento`, `totalNeto`, `totalImpuesto`, `totalGeneral` | number | Sí | Totales financieros calculados en Lempiras |
| `estado` | string | Sí | `'Pendiente'`, `'Aprobada'`, `'Rechazada'` |
| `timestamp` | timestamp | Sí | Timestamp de servidor (`serverTimestamp()`) |

### 5.3. Colección `ordenes_produccion`
Almacena las órdenes técnicas que circulan en los talleres de la imprenta.
- **Ruta:** `/ordenes_produccion/{id}`

| Campo | Tipo | Requerido | Descripción |
| :--- | :--- | :--- | :--- |
| `numero` | number / string | Sí | Folio correlativo de la orden |
| `cliente` | map | Sí | Nombre, contacto y teléfono del cliente |
| `fecha`, `fechaEntrega` | string | Sí / No | Fechas de recepción y entrega pactada |
| `descripcion` | string | Sí | Especificación técnica del trabajo |
| `tiraje` | number | Sí | Cantidad total de ejemplares a imprimir |
| `tipoPapel` | string | Sí | Sustrato seleccionado |
| `faseProduccion` | string | Sí | `'Pre-prensa'`, `'Prensa'`, `'Post-prensa'`, `'Listo'`, `'Entregado'` |
| `operador`, `observaciones` | string | No | Maquinista asignado e indicaciones de acabado |
| `timestamp` | timestamp | Sí | Fecha de registro |

### 5.4. Colección `bitacora_global`
Registro histórico cronológico de auditoría institucional escrito mediante `window.registrarBitacora(modulo, accion, detalles)`.
- **Ruta:** `/bitacora_global/{id}`

| Campo | Tipo | Requerido | Descripción |
| :--- | :--- | :--- | :--- |
| `modulo` | string | Sí | Módulo emisor (`Autenticación`, `Administración de Usuarios`, `Contabilidad`, `TI`, etc.) |
| `accion` | string | Sí | Operación ejecutada (`Inicio de sesión`, `Crear Usuario`, `Actualizar Privilegios`, `Suspender Cuenta`, etc.) |
| `detalles` | string | Sí | Descripción legible del evento |
| `usuario` | string | Sí | `usuario` de Firestore o correo del operador autenticado |
| `timestamp` | timestamp | Sí | Marca de tiempo estricta de servidor (`serverTimestamp()`) |

### 5.5. Colección `parametros`
Parámetros globales dinámicos del sistema administrados desde `views/parametros.html` y escuchados en tiempo real por `js/firebase-config.js`.
- **Ruta:** `/parametros/sistema`

| Campo | Tipo | Valor Predeterminado | Descripción |
| :--- | :--- | :--- | :--- |
| `tiempoInactividad` | number | `5` | Minutos de inactividad antes de cerrar sesión automáticamente |
| `permitirSesionMultiple` | boolean | `false` | Si es `true`, permite sesiones simultáneas sin expulsión por `session_id` |
| `isvPorcentaje` | number | `15` | Porcentaje de Impuesto sobre Ventas vigente |
| `techoIhss` | number | `11903.13` | Techo de cotización vigente del IHSS |

### 5.6. Colección `bienes_nacionales`
Catálogo maestro de activos fijos del Estado.
- **Ruta:** `/bienes_nacionales/{codigoInventario}`

| Campo | Tipo | Requerido | Descripción |
| :--- | :--- | :--- | :--- |
| `codigo` | string | Sí | Número de inventario único del bien |
| `categoria`, `denominacion` | string | Sí | Clasificación presupuestaria y nombre del activo |
| `marca`, `modelo`, `serie`, `color` | string | No | Especificaciones físicas de fábrica |
| `valor` | number | Sí | Costo en Lempiras |
| `custodio`, `custodioCargo`, `departamento`, `ubicacion` | string | Sí | Responsable patrimonial y ubicación física |
| `estado` | string | Sí | `Excelente`, `Bueno`, `Regular`, `Malo`, `Para Descargo` |
| `fecha` | string | Sí | Fecha de alta institucional (`YYYY-MM-DD`) |

### 5.7. Colección `memorandums`
Comunicaciones formales internas emitidas por los departamentos.
- **Ruta:** `/memorandums/{docId}`

| Campo | Tipo | Requerido | Descripción |
| :--- | :--- | :--- | :--- |
| `codigo` | string | Sí | Código formal (ej. `"MEMORANDO INFO-67-ENAG"`) |
| `prefijo` | string | Sí | Prefijo emisor (`INFO`, `LEGAL`, `ADMON`, `PROD`, `CONT`, `OTRO`) |
| `numero` | number | Sí | Secuencia consecutiva (base `67` para `INFO`, `1` para otros prefijos) |
| `sufijo` | string | Sí | `"ENAG"` |
| `para`, `de` | map | Sí | `{ nombre, cargo }` de destinatario y remitente |
| `fecha`, `asunto`, `saludo`, `cuerpo`, `despedida` | string | Sí | Contenido oficial del memorándum |
| `tamanoPapel`, `tamanoLetra` | string | No | Formato de papel (`carta`, `oficio`, `legal`, `a4`) y fuente (`10`–`13` pt) |
| `copias` | map | No | `{ original, copia1, copia2 }` |
| `estado` | string | No | `'Activo'` o `'Anulado'` (libera el correlativo si `numero >= basePrefijo`) |
| `motivoAnulacion`, `anuladoPor`, `fechaAnulacion` | string | No | Auditoría de anulación |
| `elaboradoPor` | string | Sí | Usuario emisor |
| `timestamp` | timestamp | Sí | Marca temporal del servidor |

### 5.8. Colección `reportes_tecnicos`
Dictámenes periciales emitidos por el Departamento de Informática (`/reportes_tecnicos/{docId}`).
- **Campos principales:** `numero` (`"RT 2026-11"` o `"2026-11"`), `fecha`, `elaboradoPor`, `responsable`, `departamento`, `descripcion`, `serie`, `inventario`, `problema`, `diagnostico`, `ultimaLinea`, `firmas` (`{ f1, f2, f3, f4 }`), `copias` (`{ c1, c2, c3 }`), `timestamp`.

### 5.9. Colección `tickets_soporte` (Mesa de Ayuda / Helpdesk GLPI)
Gestión de tickets de soporte técnico (`/tickets_soporte/{docId}`).

| Campo | Tipo | Descripción |
| :--- | :--- | :--- |
| `codigo` | string | Correlativo único (`TICK-YYYY-NNN`, max 50 chars) |
| `solicitante`, `departamento`, `ubicacion` | string | Datos del empleado solicitante (max 150 chars en solicitante/depto) |
| `categoria`, `prioridad`, `equipoReferencia` | string | Clasificación ITIL, prioridad (`Baja`/`Media`/`Alta`/`Urgente`) y equipo |
| `asunto`, `descripcion` | string | Asunto (1–250 chars) y detalle (1–5000 chars) |
| `estado` | string | `'Nuevo'` (obligatorio en create), `'Asignado'`, `'En Proceso'`, `'En Espera'`, **`'Por Validar'`**, `'Resuelto'`, `'Cerrado'` |
| `tecnicoAsignado`, `diagnostico`, `solucion` | string | Técnico asignado y dictamen/procedimiento aplicado |
| `bitacora` | array | Historial cronológico `{ fecha, autor, accion, nota }` |
| `fechaCreacion` | string | Fecha ISO de registro |

### 5.10. Colecciones de Solicitudes de Personal (`solicitudes_personal` y `consulta_solicitudes`)
- **`/solicitudes_personal/{solicitudId}`:** Registro completo de la solicitud laboral enviada desde `solicitud_personal.html`.
- **`/solicitudes_personal/{solicitudId}/adjuntos/{adjuntoId}`:** Respaldos base64 (hasta 12 archivos; imágenes JPEG/PNG/WebP y PDFs de hasta 5 MB con fragmentación automática multi-lote controlada por `uploadToken`).
- **`/consulta_solicitudes/{solicitudId}`:** Espejo público sin datos sensibles para seguimiento por código QR en `estado_solicitud.html`, permitiendo `get` individual (nunca `list`), con creación pública restringida en batch al estado inicial `'Pendiente'` y `observacionesRRHH == ''`.

### 5.11. Colecciones de Viáticos (`autorizaciones_viaticos` y `liquidaciones_viaticos`)
- **`/autorizaciones_viaticos/{docId}`:** Almacena `numero` (`AUT-YYYY-NNN`), `fecha`, `lugar`, `nombre`, `cargo`, `destino`, `motivo`, `fechaViaje`, `categoria`, `medioTransporte`, `voBoJefe`, `autorizoNombre`, `moneda` (`L` | `US$`), detalle/montos de `viaticos`, `transportes`, `combustible`, `impuestos`, `otros`, `total` y `montoLetras`.
- **`/liquidaciones_viaticos/{docId}`:** Almacena `numero` (`LIQ-YYYY-NNN`), `autorizacionIdRef`, `nombre`, `cargo`, `unidad`, `viajeA`, `salidaDia`/`salidaHora`, `regresoDia`/`regresoHora`, `comprobantes` adjuntos, `fondoDia`/`fondoMes`/`fondoAnio`/`fondoMonto`, rubros (`hotel`, `alimento`, `combustible1`, `combustible2`, `reparaciones`, `impuestos`, `taxis`, `otros`, `seminarios`), `reembolsoFavor`, `reintegroEnag`, `totalGastos` y `observaciones`.

### 5.12. Colección de Conciliaciones Bancarias (`conciliaciones_bancarias`)
- **`/conciliaciones_bancarias/{docId}`:** Guarda cada conciliación mensual (`codigo`, `banco`, `cuentaBancaria`, `periodo`, `moneda`, `fechaInicio`, `fechaFin`, `elaboradoPor`, `revisadoPor`, `notaArrastre`), resumen contable de cuadre (`sIniBanco`, `sFinBanco`, `sIniLibro`, `sFinLibro`, `depTransito`, `chqCirc`, `credSinReg`, `debSinReg`, `chqMesAntPagado`, `ingMesAntEnBanco`, `sumAdjErroresLibro`, `sumAdjErroresBanco`, `saldoConciliadoBanco`, `saldoConciliadoLibros`, `diferenciaCuadre`), clasificaciones/vínculos manuales (`manualLinks`, `manualUnlinks`, `diffAttrs`, `unmatchedLibroClass`, `unmatchedBancoClass`) y los movimientos importados (`libroMovs`, `bancoMovs`).

### 5.13. Colecciones de Disponibilidad Presupuestaria (`presupuesto_catalogo`, `presupuesto_movimientos`, `presupuesto_config`)
- **`/presupuesto_catalogo/{fuente}_{codigo}`:** Almacena en tiempo real los **85 Objetos del Gasto** extraídos del reporte SIAFI 2026 (`R_EGA_02_INSFTEOBJ`, Fuente `11 Tesoro Nacional` y Fuente `12 Recursos Propios`), con `aprobado`, `vigente`, `saldoInicial` (modificable en línea), `totalDisminuciones`, `totalAumentos` y `disponibleActual`.
- **`/presupuesto_movimientos/{movId}`:** Registro en tiempo real del Libro Diario (`fecha`, `fuente`, `objetoCodigo`, `objetoKey`, `concepto`, `referencia`, `disminucion`, `aumento`), sincronizando automáticamente `presupuesto_catalogo` vía `onSnapshot` y lotes atómicos.
- **`/presupuesto_config/gestion_2026`:** Control de inicialización automática de la base SIAFI en Firestore.

### 5.14. Colecciones de Control de Ventas (`control_ventas_expedientes`, `control_ventas_incidencias`, `control_ventas_delegaciones`)
- **`/control_ventas_expedientes/{expId}`:** Documentos por ítem (`idExpediente`, `numeroItem`, `codigoItem`, sufijos `__I2`..), cliente, `tipoCliente`, `asesor`, `cotizador`, montos cotizado/facturado, `estadoComercial`, `etapaOperativa`, `fechaProximaGestion`, y objetos `documental`, `diseno`, `op`, `contacto` y `entregas` (entregas parciales/totales e historial).
- **`/control_ventas_incidencias/{incId}`:** Control de incidencias comerciales/operativas con impacto, acción correctiva y estatus.
- **`/control_ventas_delegaciones/{targetUid}`:** Delegación de tareas de vendedor para Asistente de Ventas (`permitirTareasVendedor`).

### 5.15. Colecciones de Visto Bueno Móvil (`vb_ordenes_solicitudes`, `vb_ordenes_produccion`, `vb_ordenes_consulta`)
- **`/vb_ordenes_solicitudes/{solId}` (+ `/adjuntos/img_0..img_11` y chunks `_p*`):** Enlaces tokenizados de Visto Bueno (O.C. / F01 / Cotización) con hasta 12 archivos de muestra (PDFs de hasta 5 MB); `get` público por ID exacto.
- **`/vb_ordenes_produccion/{vbId}` (+ `/adjuntos/imagen_cliente`, `cli_img_1..11`, chunks `_p*`, `firma_cliente`, `sello_cliente`):** Respuesta y evidencia múltiple (hasta 12 archivos/PDFs 5 MB)/firma/sello del cliente multi-lote vía `uploadToken`; revisión exclusiva para `nortiz` / `jefe_ventas` y lectura para Super Admin.
- **`/vb_ordenes_consulta/{vbId}`:** Espejo público consultable vía QR de verificación.

### 5.16. Colecciones de La Gaceta (`gaceta_registro_*`)
- **`/gaceta_registro_ediciones/{gacetaId}`** y **`/gaceta_registro_publicaciones/{pubId}`**: Ediciones oficiales y publicaciones de la Sección A con lectura pública para `consulta_gaceta.html`.
- **`/gaceta_registro_tipos_institucion/{id}`**, **`/gaceta_registro_instituciones/{id}`** y **`/gaceta_registro_tipos_publicacion/{id}`**: Catálogos administrables desde `registro_gaceta.html` bajo `canAccessRegistroGaceta()`.

---

## 6. POLÍTICAS DE SEGURIDAD, RBAC Y REGLAS DE FIRESTORE

### 6.1. Reglas de Seguridad (`firestore.rules` — Rules v2)
Las reglas vigentes en producción endurecen `/usuarios/{userId}` con validadores estrictos tanto en `create` como en `update`, derivando la autoridad administrativa únicamente de Firebase Auth (`request.auth.uid` y `request.auth.token.email` con `email_verified == true`), nunca de campos del documento:

1. **Helper `isSuperAdmin()`:** Requiere sesión autenticada, `request.auth.token.email_verified == true`, y coincidencia con el UID maestro (`GQKNVr7eh2R2AdoyKwgp8q7Mkhx2`) o el correo autorizado (`maygonza.cs@gmail.com`).
2. **Lectura de `usuarios` (`allow read: if true`):** Requerida para que `views/login.html` resuelva el correo a partir del `usuario` antes de autenticar, y para listar técnicos de TI en `mesa_ayuda.html` y custodios en `bienes_nacionales.html`.
3. **Creación en `usuarios` (`allow create`):**
   - Super Admin verificado mediante `isValidAdminUsuarioCreate(userId)`, o
   - Auto-registro desde `views/registro.html` (`isValidSelfRegistration(userId)`, sin exigir `email_verified` porque se ejecuta inmediatamente tras `createUserWithEmailAndPassword`), validando `uid == userId`, conjunto cerrado de 8 claves (`uid`, `nombre`, `usuario`, `correo`, `departamento`, `fechaRegistro`, `rol`, `activo`), ausencia de `permisos`, `rol == 'estandar'` si se incluye, `activo == true` si se incluye, y límites de longitud (`departamento` <= 60, `usuario` <= 100, `nombre` <= 150, `correo` <= 150).
4. **Actualización en `usuarios` (`allow update`):**
   - Super Admin verificado mediante `isValidAdminUsuarioUpdate(userId)` (valida tipos, longitudes, `rol in ['estandar', 'multiarea', 'admin_ti', 'super_admin']` y estructura de `permisos`), o
   - Heartbeat de sesión propia (`isValidSelfSessionUpdate(userId)`): solo para `request.auth.uid == userId`, bloqueado si la cuenta está suspendida (`resource.data.activo == false`), y limitado estrictamente con `diff(resource.data).affectedKeys().hasOnly(['session_id', 'ultimoAcceso'])`, impidiendo auto-modificar `departamento`, `rol`, `permisos`, `activo` o `uid`.
5. **Eliminación en `usuarios` (`allow delete`):** Permitida exclusivamente a `isSuperAdmin()`.
6. **Wildcard General Protegido:** El bloque final usa `match /{collection}/{document=**}` con `request.auth != null && !(collection in ['usuarios', 'control_ventas_expedientes', 'control_ventas_incidencias', 'control_ventas_delegaciones', 'vb_ordenes_solicitudes', 'vb_ordenes_produccion', 'vb_ordenes_consulta', 'gaceta_registro_ediciones', 'gaceta_registro_publicaciones', 'gaceta_registro_tipos_institucion', 'gaceta_registro_instituciones', 'gaceta_registro_tipos_publicacion'])` para que no anule vía OR ninguna regla específica endurecida.
7. **Otras Colecciones Protegidas y Optimización de Expresiones:**
   - `control_ventas_*`: Valida esquema por cada bloque y evalúa permisos/sub-roles en 1 sola lectura `getUserDoc(uid)` (`canCreateExpedienteWithUserData`, `canUpdateExpedienteWithUserData`) para mantenerse holgado dentro del límite de expresiones de Firestore Rules.
   - `vb_ordenes_*`: Batch atómico en creación pública; revisión y actualización exclusivas de `nortiz` / `jefe_ventas`; supervisión de solo lectura para Super Admin.
   - `gaceta_registro_*`: Lectura pública para ediciones/publicaciones/catálogos de consulta; escrituras exclusivas bajo `canAccessRegistroGaceta()`.
   - `solicitudes_personal` (+ `/adjuntos`), `consulta_solicitudes`, `bienes_nacionales`, `tickets_soporte`.

### 6.2. Control de Sesión Única, Suspensión y Compatibilidad FortiGate
Para evitar uso compartido de credenciales y garantizar revocación instantánea (`js/firebase-config.js` + `views/login.html`):
1. En cada inicio de sesión verificado en `views/login.html`, se consulta `/usuarios/{uid}`; si `activo === false`, se cierra sesión de inmediato (`auth/account-suspended`).
2. Si la cuenta está activa, se genera `sessionId = 'sess_' + timestamp + '_' + random` y se guarda en `localStorage` (`enag_session_id`) y en Firestore (`session_id` + `ultimoAcceso`).
3. `firebase-config.js` mantiene un listener `onSnapshot` sobre `/usuarios/{uid}`:
   - Si `activo === false`, expulsa de inmediato a `login.html?bloqueado=1`.
   - Si `session_id` inicia con `revoked_` o `suspended_` (acción remota del Super Admin), cierra sesión y redirige con `?revocado=1` o `?bloqueado=1`.
   - Si `session_id` difiere del local y `ENAG_PARAMETROS.permitirSesionMultiple` es falso, pregunta al usuario si desea mantener su sesión en este dispositivo o cederla.
4. La inicialización de Firestore activa `experimentalAutoDetectLongPolling: true` para operar sin bloqueos bajo firewalls corporativos (FortiGate).

### 6.3. Motor RBAC, Ventas e Independencia de Módulos (`js/rbac-enag.js` y `views/usuarios_admin.html`)
- **Departamentos, Talleres e Independencia:** 6 áreas administrativas (`contabilidad`, `rrhh`, `produccion`, `comercializacion`, `ti`, `direccion`) y 8 talleres gráficos. **Bienes Nacionales (`bienes_nacionales`)** y **Control de Ventas (`control_ventas`)** operan fuera de Contabilidad, y **Consulta / Registro La Gaceta** fuera de Comercialización.
- **Generación Automática de Usuario (`generarUsuarioDesdeNombre`):** Al registrar nuevas cuentas en `usuarios_admin.html`, toma la primera letra del primer nombre + primer apellido en minúsculas sin acentos y evita colisiones.
- **Roles Especializados y Permisos de Ventas (`PERMISOS_VENTAS_CATALOGO`):** Soporta `jefe_ventas`, `jefe_cotizaciones`, `ejecutivo_ventas`, `asistente_ventas` y 9 permisos granulares (`crearExpedientes` habilitado por defecto para todo usuario activo salvo bloqueo del módulo `control_ventas`).
- **Trazabilidad Global PDF/Impresión (`js/firebase-config.js`):** `enagEstamparUsuarioPDF()` y `enagAgregarPieImpresion()` estampan `"Documento generado por: <usuario>"` en todas las vistas.

### 6.4. Configuración de Hosting y Caché (`firebase.json`)
- **Rutas cortas (302):** `/soporte`, `/solicitud` → `solicitud_soporte.html`; `/vb` → `vb_orden_produccion.html`; `/gaceta` → `consulta_gaceta.html`; `/registro-gaceta` → `registro_gaceta.html`.
- **Anti-caché estricto:** `**/*.html` y `js/**` sirven `Cache-Control: no-cache, no-store, must-revalidate` para asegurar que los cambios en RBAC y seguridad se descarguen inmediatamente.
- **CORS:** `Access-Control-Allow-Origin: *` habilitado en `assets/**` y `js/**` para renderizado de membretes en canvas (`jsPDF`).

---

## 7. FLUJOS LÓGICOS Y ALGORITMOS CLAVE

### 7.1. Cálculo de Cotizaciones (`views/cotizaciones.html`)
$$\text{Subtotal Bruto} = \sum_{i=1}^{n} (\text{Cantidad}_i \times \text{PrecioUnitario}_i)$$
$$\text{Total Neto Fila}_i = (\text{Cantidad}_i \times \text{PrecioUnitario}_i) \times \left(1 - \frac{\% \text{Descuento}}{100}\right)$$
$$\text{Impuesto Fila}_i = \begin{cases} \text{Total Neto Fila}_i \times 0.15 & \text{si Impuesto}_i = \text{"ISV 15\%"} \\ 0 & \text{si Impuesto}_i = \text{"Exento"} \end{cases}$$

### 7.2. Algoritmo de Balanceo Contable (`views/partidas.html`)
$$\left|\sum \text{Debe} - \sum \text{Haber}\right| < 0.001$$
Si existe descuadre, la UI bloquea el guardado y la generación de PDF indicando la diferencia exacta.

### 7.3. Metodología de Subsidios e Incapacidades IHSS (`views/incapacidades.html`)
1. **Días Calendario:** Suma real de días de los 3 meses previos al inicio de la incapacidad ($D_{\text{3m}} \in \{89, 90, 91, 92\}$).
2. **Sueldo Diario de Referencia:** $\frac{\text{Techo IHSS} \times 3}{D_{\text{3m}}} = \frac{11,903.13 \times 3}{D_{\text{3m}}}$.
3. **Distribución:** 66% subsidio IHSS a reintegrar a la ENAG; 34% aporte complementario patronal. En enfermedad común los primeros 3 días son cubiertos 100% por el patrono.

### 7.4. Detector de Espacio y Fórmula Promedio (`views/detector_espacio.html`)
1. **Fórmula Oficial del Promedio (`calcularPromedioGaceta`):** `Promedio = (N.° de Líneas × Espacios de una Fila incluyendo espacios) ÷ 50` (`DIVISOR_PROMEDIO_GACETA = 50`, `ESPACIOS_FILA_DEFAULT = 80`). Mapea directamente a la tabla oficial con ISV 15%: `0-36` (¼ Pág. `L. 1,380.00`), `37-50` (1/3 Pág. `L. 1,610.00`), `51-75` (½ Pág. `L. 2,070.00`), `76-90` (2/3 Pág. `L. 3,220.00`) y `91+` (1 Pág. `L. 3,680.00`).
2. **Paginación Llenado Completo (`paginarTextoEditorialGaceta`):** Llena cada página útil tabloide (580 palabras/plana, 2 columnas) antes de crear la página siguiente.
3. **Transferencia a Cotizaciones (`sessionStorage` `enag_item_transferido`):** Exporta fracción, páginas y tarifa hacia `views/cotizaciones.html?origen=detector`.

### 7.5. Trazabilidad PDF Global, Memorándums Multi-Hoja y WinAnsi
- **Estampado Global:** `window.enagEstamparUsuarioPDF(doc)` y `window.enagAgregarPieImpresion()` firman todo documento con `"Documento generado por: <usuario>"`.
- **Memorándums (`views/memorandums.html`):** Agrega `LEGAL` (Departamento Legal), paginación automática (`planificarPaginasMemorando`), formatos de papel `FORMATOS_PAPEL_MEMO` (`carta`, `oficio`, `legal`, `a4`) con recorte proporcional del membrete, y sanitización WinAnsi (`limpiarTextoWinAnsiPDF`) para evitar glifos corruptos en `jsPDF`.

### 7.6. Control de Ventas Multi-Ítem, Entregas PDF y Consulta La Gaceta
- **Motor Control de Ventas (`js/control-ventas-engine.js`):** Agrupa ítems por expediente (`numeroItem`, `codigoItem`, `__I2`), calcula `fechaProximaGestion` (+3 días), gestiona entregas parciales/totales con `generarComprobanteEntregaPDF` compacto en 1 hoja (saltando de página solo por desborde real) y genera Excel de 9 hojas.
- **Consulta Híbrida La Gaceta (`views/consulta_gaceta.html`):** Combina registros nuevos en Firestore (`gaceta_registro_*`) con proxy Cloudflare Worker (`https://gaceta-enag-proxy.maygonza-cs.workers.dev/`) usando búsqueda binaria por fechas (`Desde`/`Hasta`) y año específico (`txtFiltroAnio`).

### 7.5. Generación Vectorial de Cajas en jsPDF (`views/reporte_tecnico.html`)
```javascript
doc.setDrawColor(70, 70, 70);
doc.setLineWidth(0.3);
doc.setFillColor(255, 255, 255);
doc.roundedRect(x, y, w, h, rx, ry, 'FD');
```

### 7.6. Conversión Robusta de Imágenes Base64 y Anti-CORS
Carga membretes (`Logo odoo.png`, `membrete_gaceta_*.png`) con `img.crossOrigin = "Anonymous"` apoyado en los encabezados CORS de `firebase.json` para prevenir *tainted canvas*.

### 7.7. Algoritmo de Correlativos en Memorándums (`views/memorandums.html`)
- **Base por Prefijo:** `obtenerBasePrefijo(prefijo)` retorna **`67`** para `INFO` y `1` para otros prefijos.
- **Ocultamiento de Históricos Anulados:** Los memorándums anulados con número `< basePrefijo` se muestran como históricos y no aparecen como reutilizables en los chips ni en el historial.
- **Anti-Saltos y Recuperación de Huecos:** `obtenerResumenCorrelativos()` calcula `numerosActivos`, `liberadosMap` (anulados `>= basePrefijo`) y `huecosEliminados` (incluyendo `numerosEliminadosSesion`) para sugerir el menor hueco disponible o `maxActivo + 1` sin generar saltos al editar o eliminar.

### 7.8. Flujo de Validación de Tickets (`Por Validar`) en Mesa de Ayuda
1. Los tickets nacen en estado `'Nuevo'` (`firestore.rules` exige `estado == 'Nuevo'` en creación pública).
2. El técnico atiende el ticket (`Asignado` → `En Proceso` / `En Espera`). Al concluir la visita técnica, documenta diagnóstico/solución y marca **`Por Validar`** (los técnicos regulares no pueden marcar `Resuelto` o `Cerrado` directamente sin validación previa).
3. El usuario solicitante recibe la opción de validar desde el buscador público (`views/solicitud_soporte.html`) —sin requerir sesión iniciada— o desde el botón flotante (`js/soporte.js` → `Mis Tickets`):
   - **Confirmar que se resolvió:** Pasa a `'Resuelto'` y registra el evento en la bitácora del ticket.
   - **Indicar que persiste:** Reabre el ticket para nueva intervención técnica.

### 7.9. Motor Compartido de Interinato (`js/interinato-planilla.js`)
Estandariza la lectura de planillas de interinato (`vouchers_interinato.html`, `constancias_interinato.html`, `constancias_sin_deducciones_interinato.html` y `reporte_planilla.html`), preservando ceros a la izquierda (`leerTextoCeldaPreservandoCeros`), convirtiendo seriales de fecha de Excel (`parsearFechaIngreso`) y discriminando columnas de devengado vs deducciones reales (`esColumnaDeduccion`).

---

## 8. GUÍA DE INSTALACIÓN Y CONFIGURACIÓN LOCAL

### 8.1. Prerrequisitos
- **Node.js** 18.x o superior, **npm** 9.x o superior, **Git** y **Firebase CLI** (`npm install -g firebase-tools`).

### 8.2. Clonación e Instalación
```bash
git clone https://github.com/MayGonza/Enag-Partida-Contable.git
cd Enag-Partida-Contable
npm install
```

### 8.3. Variables de Entorno y Ejecución Local
Configurar `.env` a partir de `.env.example` y ejecutar:
```bash
# Emulador local de Firebase Hosting
npx firebase emulators:start --only hosting

# Modo escritorio Electron
npm start
```

---

## 9. PROCEDIMIENTO DE DESPLIEGUE A PRODUCCIÓN

### 9.1. Verificación de Reglas y Sintaxis Antes de Desplegar
```bash
# Validar compilación de Firestore Rules sin desplegar
firebase deploy --only firestore:rules --dry-run

# Verificar sintaxis JS en scripts y vistas HTML
node -e "const fs = require('fs'); const path = require('path'); const vm = require('vm'); fs.readdirSync('views').filter(f => f.endsWith('.html')).forEach(file => { const content = fs.readFileSync(path.join('views', file), 'utf8'); [...content.matchAll(/<script(?![^>]*\\bsrc=)[^>]*>([\\s\\S]*?)<\\/script>/gi)].forEach((s, idx) => { new vm.Script(s[1], { filename: file + '_' + idx }); }); }); console.log('Sintaxis verificada exitosamente.');"
```

- `https://sistema.enag.gob.hn` (Dominio institucional principal)
- `https://sistemagestionenag.web.app` (Dominio Firebase Hosting)
- Endpoints públicos: `/soporte`, `/solicitud`, `/vb`, `/gaceta`, `/registro-gaceta`
```bash
firebase login
firebase deploy --only firestore:rules,hosting
```

---

## 10. GUÍA DE RESOLUCIÓN DE INCIDENCIAS (TROUBLESHOOTING)

| Síntoma / Error | Causa Raíz Probable | Solución Técnica |
| :--- | :--- | :--- |
| `Missing or insufficient permissions` al editar usuarios/roles | Sesión no corresponde al Super Admin verificado (`GQKNVr7eh2R2AdoyKwgp8q7Mkhx2` / `maygonza.cs@gmail.com`) o correo sin verificar | Iniciar sesión con la cuenta verificada del Super Admin principal; verificar enlace de correo si es usuario nuevo |
| `Cambios recientes en roles o scripts` no reflejados | Caché local del navegador en pestañas abiertas | `Ctrl+F5`; `firebase.json` fuerza `no-cache` en HTML y `js/**` |
| `Failed to fetch` o catálogo vacío en `/gaceta` | Proxy CORS o precarga de catálogos faltante | Verificar proxy `https://gaceta-enag-proxy.maygonza-cs.workers.dev/` y ejecutar precarga en `registro_gaceta.html` |
| Texto corrupto (`&P&á&g...`) al generar PDF | Caracteres UTF-16 fuera de WinAnsi en `jsPDF` | Sanitizar texto con `limpiarTextoWinAnsiPDF()` antes de `doc.text()` |
| Bloqueo de conexión a Firestore en red institucional | Firewall corporativo (FortiGate) interceptando WebSockets/gRPC | Verificar que `js/firebase-config.js` mantenga `experimentalAutoDetectLongPolling: true` |
| Expulsión inmediata con `?bloqueado=1` o `?revocado=1` | Cuenta suspendida (`activo: false`) o sesión revocada desde `usuarios_admin.html` | Reactivar cuenta desde Gestión de Usuarios o volver a iniciar sesión |
| `SyntaxError: await is only valid in async functions` | Uso de `await` dentro de función síncrona | Declarar la función con `async function` |
| Descuadre en vouchers/interinato al cargar Excel | Encabezados alterados, celdas combinadas o ceros perdidos | Usar formato oficial con columnas `NOMBRE`, `SUELDO`, `IHSS` y validar tipos numéricos |

---

**Departamento de Tecnologías de la Información (TI)**  
*Empresa Nacional de Artes Gráficas (ENAG) — Tegucigalpa, M.D.C., Honduras.*
