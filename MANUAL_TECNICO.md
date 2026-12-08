# MANUAL TÉCNICO DEL SISTEMA
## Empresa Nacional de Artes Gráficas (ENAG)
### Sistema Integral de Gestión Administrativa, Contable y de Producción
**Versión de Software:** 6.0.0  
**Fecha de Emisión:** Diciembre 2026  
**Entorno de Producción:** [https://sistemagestionenag.web.app](https://sistemagestionenag.web.app)  
**Clasificación:** Documento Técnico Oficial — Departamento de Tecnologías de la Información (TI)

---

## 1. INTRODUCCIÓN Y ALCANCE

### 1.1. Propósito
El presente Manual Técnico documenta formalmente la arquitectura de software, infraestructura, esquemas de bases de datos, control de acceso basado en roles (RBAC), flujos de integración, directivas de seguridad (`firestore.rules`) y procesos de despliegue continuo del **Sistema Integral de Gestión de la ENAG**. Sirve como guía de referencia para ingenieros de desarrollo, administradores de sistemas, personal de soporte de TI y auditores gubernamentales.

### 1.2. Alcance del Sistema
La plataforma digital integra y automatiza las operaciones de los siguientes departamentos e instrumentos institucionales:
1. **Control de Acceso, RBAC y Gestión de Usuarios (`usuarios_admin.html`, `rbac-enag.js`):** Autenticación con verificación de correo, inicio por usuario o correo, control de sesión única (`session_id`), suspensión inmediata de cuentas, matriz centralizada de 14 departamentos/talleres y 4 roles (`estandar`, `multiarea`, `admin_ti`, `super_admin`) con permisos granulares por área, bloqueo explícito de módulos y omisión de PIN.
2. **Contabilidad y Finanzas:** Retenciones de impuestos conforme al SAR (1% y 12.5%), libro diario de partidas contables con cuadre estricto de partida doble, facturación/partidas al crédito con el Banco Central de Honduras (BCH), **Conciliación Bancaria (`conciliacion_bancaria.html`)**, **Disponibilidad Presupuestaria (`disponibilidad_presupuestaria.html`)** en tiempo real con el catálogo completo SIAFI 2026 (`presupuesto_catalogo` modificable) y movimientos diarios (`presupuesto_movimientos`), además de **Autorización de Gastos de Viáticos (`autorizacion_viaticos.html`)** y **Liquidación de Gastos de Viaje (`liquidacion_viaticos.html`)**.
3. **Comercialización:** Cotizaciones oficiales de publicaciones para el Diario Oficial *La Gaceta* y servicios gráficos industriales según el Acuerdo Ejecutivo N° 249-2010, con cálculo automatizado de ISV y descuentos legislados.
4. **Detector de Espacio y Tarifas de La Gaceta (`detector_espacio.html`):** Paginación multi-página en formato tabloide (llenado completo de página antes de pasar a la siguiente), diagramación configurable a columnas, selector de membrete (Sección A, Sección B o sin franja), fecha dinámica y traslado directo a Cotizaciones (incluyendo ítems multi-página).
5. **Recursos Humanos (RRHH):** Procesamiento masivo de nóminas para personal bajo régimen de **Acuerdo**, **Contrato** e **Interinato** (`js/interinato-planilla.js`), generación de recibos de pago (`vouchers*.html`), reporte resumen de planilla (`reporte_planilla.html`), emisión de seis variantes de constancias laborales con firma y código QR (Con/Sin deducciones para Acuerdo, Contrato e Interinato), cálculo de reintegros de incapacidades del IHSS, vacaciones, permisos laborales y solicitud pública de personal con consulta de estado por QR (`solicitud_personal.html`, `estado_solicitud.html`).
6. **Talleres de Producción Gráfica:** Registro de especificaciones de tiraje, sustratos y tintas; tablero Kanban/Grid de control de fases industriales (Pre-prensa, Prensa, Post-prensa, Listo y Entregado) con acceso directo para los 8 talleres operativos.
7. **Bienes Nacionales:** Inventario patrimonial de activos fijos del Estado, actas de resguardo y descargo, y generación masiva de etiquetas adhesivas con Códigos QR y Códigos de Barras (Code 128) con escaneo público in situ (`consulta_bien.html`).
8. **Emisión de Memorándums Oficiales (`memorandums.html`):** Redacción formal normada con numeración correlativa departamental automática (base `INFO` en `67`), anulación con trazabilidad y liberación de correlativos (`>= basePrefijo`), prevención de saltos al editar/eliminar, cuerpo justificado al imprimir/PDF, selector de tipografía (10–13 pt), carga desde `.json`/`.pdf`/Firestore y exportación PDF oficial.
9. **Reportes Técnicos del Departamento de Informática (`reporte_tecnico.html`):** Dictámenes periciales oficiales de soporte y descargo de bienes, correlativo anual (`RT YYYY-NN`, ej. `RT 2026-11`), búsqueda y autocompletado desde Bienes Nacionales, cuadrante de 4 firmas de responsabilidad y copias de distribución.
10. **Mesa de Ayuda TI — Helpdesk GLPI (`mesa_ayuda.html`, `solicitud_soporte.html`, `soporte.js`):** Portal público de incidencias con rutas cortas (`/soporte`, `/solicitud`), botón flotante en todo el sistema, asignación dinámica a técnicos de TI, tablero Kanban con ciclo ITIL que incluye el estado **`Por Validar`** para confirmación directa del solicitante antes de pasar a `Resuelto`, emisión de boletas PDF y derivación a Reporte Técnico.
11. **Auditoría, Bitácora y Parámetros:** Registro histórico en `/bitacora_global`, configuración dinámica en `/parametros/sistema` (ISV, inactividad, concurrencia) y compatibilidad con firewalls corporativos mediante `experimentalAutoDetectLongPolling`.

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
| **Alojamiento** | Firebase Hosting | CDN SSL/TLS, redirecciones `/soporte` y `/solicitud`, cabeceras `no-cache` en HTML/JS y CORS en `assets/` y `js/` |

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
│   ├── firebase-config.js                    # Inicialización Firebase, Long-Polling, sesión única, bitácora y alertas
│   ├── rbac-enag.js                          # Motor centralizado de roles, 14 deptos/talleres y permisos
│   ├── portal-header.js                      # Barra superior compartida y ocultación dinámica de enlaces por RBAC
│   ├── interinato-planilla.js                # Utilidades compartidas de planilla, vouchers y constancias por interinato
│   ├── soporte.js                            # Botón flotante de Soporte Técnico, Mis Tickets y validación solicitante
│   ├── jspdf.umd.min.js / jspdf-autotable.min.js
│   ├── xlsx.full.min.js
│   ├── qrcode.js / JsBarcode.all.min.js / html5-qrcode.min.js
│   └── flatpickr.min.js / honduras-datepicker.js
├── views/                                    # Vistas modulares del sistema (HTML)
│   ├── usuarios_admin.html                   # Consola Super Admin: creación, roles, permisos, bloqueo y suspensión
│   ├── autorizacion_viaticos.html            # Autorización de Gastos de Viáticos y monto en letras
│   ├── bienes_nacionales.html                # Inventario patrimonial, fichas por usuario y etiquetas QR/Barras
│   ├── conciliacion_bancaria.html            # Conciliación Bancaria BCH vs Disponibilidad ENAG (Excel/CSV/PDF/Firestore)
│   ├── disponibilidad_presupuestaria.html    # Disponibilidad Presupuestaria SIAFI modificable y Libro Diario (PDF/Excel/Firestore)
│   ├── consulta_bien.html                    # Consulta pública responsiva de activo vía QR
│   ├── bitacora.html                         # Auditoría histórica global (/bitacora_global)
│   ├── comercializacion.html                 # Menú de enlace al módulo de cotizaciones
│   ├── comprobante_retencion.html            # Comprobantes de retención SAR (1% y 12.5%)
│   ├── constancias.html                      # Constancias con deducciones (Acuerdo)
│   ├── constancias_contrato.html             # Constancias con deducciones (Contrato)
│   ├── constancias_interinato.html           # Constancias con deducciones (Interinato)
│   ├── constancias_sin_deducciones.html      # Constancias sin deducciones (Acuerdo, 12 pt)
│   ├── constancias_sin_deducciones_contrato.html
│   ├── constancias_sin_deducciones_interinato.html
│   ├── cotizaciones.html                     # Módulo oficial de cotizaciones y publicaciones
│   ├── detector_espacio.html                 # Detector multi-página de espacio tabloide y tarifas La Gaceta
│   ├── estado_solicitud.html                 # Consulta pública QR de estado de solicitud de personal
│   ├── incapacidades.html                    # Cálculo y reintegro de subsidios IHSS
│   ├── liquidacion_viaticos.html             # Liquidación de Gastos de Viaje (reembolso / reintegro ENAG)
│   ├── login.html                            # Autenticación (usuario/correo), verificación de estado activo y sesión
│   ├── manual.html                           # Manual de usuario interactivo y exportador PDF (18 págs.)
│   ├── manual_tecnico.html                   # Manual técnico interactivo del sistema
│   ├── memorandums.html                      # Emisión de memorándums (base INFO 67, anulación y correlativos)
│   ├── menu.html                             # Vista de menú auxiliar
│   ├── mesa_ayuda.html                       # Mesa de Ayuda TI (Kanban, Por Validar, técnicos dinámicos y boleta PDF)
│   ├── orden_produccion.html                 # Órdenes de producción y flujo de fases de taller
│   ├── parametros.html                       # Parámetros dinámicos (/parametros/sistema)
│   ├── partidas.html / partidas_credito.html # Partidas contables de diario y crédito BCH
│   ├── registro.html                         # Auto-registro de usuarios (rol estandar)
│   ├── reporte_planilla.html                 # Reporte resumen de planilla (Acuerdo, Contrato e Interinato)
│   ├── reporte_tecnico.html                  # Reportes técnicos del Departamento de Informática
│   ├── rrhh_permisos.html                    # Control y gestión de permisos laborales
│   ├── solicitud_personal.html               # Solicitud pública de personal con adjuntos y QR
│   ├── solicitud_soporte.html                # Portal público de tickets TI (/soporte, /solicitud) y confirmación
│   ├── vacaciones.html                       # Control y constancia de vacaciones acumuladas
│   ├── vouchers.html                         # Recibos de pago masivos (Acuerdo)
│   ├── vouchers_contrato.html                # Recibos de pago masivos (Contrato)
│   └── vouchers_interinato.html              # Recibos de pago masivos (Interinato)
├── firebase.json                             # Hosting, redirects (/soporte, /solicitud), headers no-cache/CORS
├── firestore.rules                           # Directivas de seguridad Firestore Rules v2
├── index.html                                # Portal principal con RBAC en tiempo real (onSnapshot)
├── main.js                                   # Entry-point de Electron para escritorio
├── package.json                              # Dependencias y scripts de desarrollo
└── MANUAL_TECNICO.md                         # Este Manual Técnico oficial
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
| `usuario` | string | Sí | Nombre de usuario institucional en minúsculas (1–100 caracteres) |
| `correo` | string | Sí | Correo electrónico institucional (1–150 caracteres) |
| `departamento` | string | Sí | ID normalizado (1–60 chars): `contabilidad`, `rrhh`, `produccion`, `comercializacion`, `ti`, `direccion`, o talleres (`correccion`, `diseno_grafico`, `control_calidad`, `sub_gerencia_produccion`, `ctp`, `almacen`, `offset_guillotina`, `digital`) |
| `rol` | string | No (default `estandar`) | Rol RBAC: `'estandar'`, `'multiarea'`, `'admin_ti'` o `'super_admin'` |
| `activo` | boolean | No (default `true`) | Estado de habilitación; `false` suspende acceso y expulsa sesión activa |
| `permisos` | map | No (solo Admin) | `{ areas: string[] (<=30), modulosBloqueados: string[] (<=30), sinPinAreas: boolean }` |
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
| `prefijo` | string | Sí | Prefijo emisor (`INFO`, `ADMON`, `PROD`, `CONT`, etc.) |
| `numero` | number | Sí | Secuencia consecutiva (base `67` para `INFO`, `1` para otros prefijos) |
| `sufijo` | string | Sí | `"ENAG"` |
| `para`, `de` | map | Sí | `{ nombre, cargo }` de destinatario y remitente |
| `fecha`, `asunto`, `saludo`, `cuerpo`, `despedida` | string | Sí | Contenido oficial del memorándum |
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
- **`/solicitudes_personal/{solicitudId}/adjuntos/{adjuntoId}`:** Respaldos base64 restringidos en creación simultánea (batch) únicamente a `application/pdf` o `image/jpeg` menores a `1,000,000` bytes.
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
6. **Wildcard General Protegido:** El bloque final usa `match /{collection}/{document=**}` con `request.auth != null && collection != 'usuarios'` para que el wildcard para colecciones generales (`cotizaciones`, `bitacora_global`, `parametros`, etc.) no anule vía OR las reglas de `/usuarios/{userId}`.
7. **Otras Colecciones Protegidas:**
   - `solicitudes_personal` (+ `/adjuntos` con batch check, MIME `application/pdf`|`image/jpeg` y `< 1 MB`).
   - `consulta_solicitudes` (`get` público por ID exacto, `list`/`update`/`delete` autenticados).
   - `bienes_nacionales` (`get` público para QR, `list`/`create`/`update`/`delete` autenticados).
   - `tickets_soporte` (`create` con validación de longitud y `estado == 'Nuevo'`; `update`/`delete` autenticados).

### 6.2. Control de Sesión Única, Suspensión y Compatibilidad FortiGate
Para evitar uso compartido de credenciales y garantizar revocación instantánea (`js/firebase-config.js` + `views/login.html`):
1. En cada inicio de sesión verificado en `views/login.html`, se consulta `/usuarios/{uid}`; si `activo === false`, se cierra sesión de inmediato (`auth/account-suspended`).
2. Si la cuenta está activa, se genera `sessionId = 'sess_' + timestamp + '_' + random` y se guarda en `localStorage` (`enag_session_id`) y en Firestore (`session_id` + `ultimoAcceso`).
3. `firebase-config.js` mantiene un listener `onSnapshot` sobre `/usuarios/{uid}`:
   - Si `activo === false`, expulsa de inmediato a `login.html?bloqueado=1`.
   - Si `session_id` inicia con `revoked_` o `suspended_` (acción remota del Super Admin), cierra sesión y redirige con `?revocado=1` o `?bloqueado=1`.
   - Si `session_id` difiere del local y `ENAG_PARAMETROS.permitirSesionMultiple` es falso, pregunta al usuario si desea mantener su sesión en este dispositivo o cederla.
4. La inicialización de Firestore activa `experimentalAutoDetectLongPolling: true` para operar sin bloqueos bajo firewalls corporativos (FortiGate).

### 6.3. Motor RBAC y Panel de Administración (`js/rbac-enag.js` y `views/usuarios_admin.html`)
- **Departamentos y Talleres:** 6 áreas administrativas (`contabilidad`, `rrhh`, `produccion`, `comercializacion`, `ti`, `direccion`) y 8 talleres gráficos (`correccion`, `diseno_grafico`, `control_calidad`, `sub_gerencia_produccion`, `ctp`, `almacen`, `offset_guillotina`, `digital`). `normalizarDepartamento()` unifica alias y tildes automáticamente.
- **Evaluación en Tiempo Real (`index.html`):** El portal principal escucha `/usuarios/{uid}` vía `onSnapshot`, recalculando tarjetas visibles, omisión de PIN (`debeOmitirPinArea`) y redirección de talleres sin requerir cierre de sesión.
- **Protección de Super Admin Principal (`esSuperAdminPrincipal`):** Solo la cuenta maestra no puede ser suspendida, revocada ni degradada de rol en `usuarios_admin.html`; otros usuarios con rol `super_admin` sí pueden ser reasignados posteriormente a `admin_ti`, `multiarea` o `estandar`.
- **Sincronización UX en Modal de Edición:** Seleccionar `estandar` limpia automáticamente áreas extra y `sinPinAreas`; marcar cualquier área adicional o `sinPinAreas` estando en `estandar` promueve el selector en vivo a `multiarea`.

### 6.4. Configuración de Hosting y Caché (`firebase.json`)
- **Rutas cortas (302):** `/soporte` y `/solicitud` redirigen a `/views/solicitud_soporte.html`.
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

### 7.4. Detector Multi-Página de Espacio y Diagramación (`views/detector_espacio.html`)
1. **Calibración Tabloide Oficial (`11" × 17"`):** 580 palabras por página completa, 46 caracteres por línea, 2 columnas balanceadas (ajustable), sangría inicial de 4 espacios, interlineado `1.00x` y tamaño base `14`.
2. **Paginación Llenado Completo (`paginarTextoEditorialGaceta`):** Llena cada página útil hasta su capacidad real (descontando membrete en página 1 o usando maqueta completa) antes de crear la página siguiente, generando píldoras de navegación (`paginasCalculadas`) con porcentaje individual por página.
3. **Transferencia a Cotizaciones (`sessionStorage` `enag_item_transferido`):** Para avisos `multi` (2+ páginas), traslada `cantidadPaginas` con tarifa unitaria de página completa (`L. 3,200.00`), sección (`Sección A`/`Sección B`), formato de papel, columnas y métricas editoriales hacia `views/cotizaciones.html?origen=detector`.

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

### 9.2. Despliegue a Firebase (`sistemagestionenag`)
```bash
firebase login
firebase deploy --only firestore:rules,hosting
```

---

## 10. GUÍA DE RESOLUCIÓN DE INCIDENCIAS (TROUBLESHOOTING)

| Síntoma / Error | Causa Raíz Probable | Solución Técnica |
| :--- | :--- | :--- |
| `Missing or insufficient permissions` al editar usuarios/roles | Sesión no corresponde al Super Admin verificado (`GQKNVr7eh2R2AdoyKwgp8q7Mkhx2` / `maygonza.cs@gmail.com`) o correo sin verificar | Iniciar sesión con la cuenta verificada del Super Admin principal; verificar enlace de correo si es usuario nuevo |
| Un cambio de rol o script no se refleja tras desplegar | Caché local del navegador o pestaña abierta previa al deploy | Realizar recarga forzada (`Ctrl+F5`); `firebase.json` incluye `no-cache` en HTML y `js/**` |
| Bloqueo de conexión a Firestore en red institucional | Firewall corporativo (FortiGate) interceptando WebSockets/gRPC | Verificar que `js/firebase-config.js` mantenga `experimentalAutoDetectLongPolling: true` |
| Expulsión inmediata con `?bloqueado=1` o `?revocado=1` | Cuenta suspendida (`activo: false`) o sesión revocada desde `usuarios_admin.html` | Reactivar cuenta desde Gestión de Usuarios o volver a iniciar sesión |
| `SyntaxError: await is only valid in async functions` | Uso de `await` dentro de función síncrona | Declarar la función con `async function` |
| Descuadre en vouchers/interinato al cargar Excel | Encabezados alterados, celdas combinadas o ceros perdidos | Usar formato oficial con columnas `NOMBRE`, `SUELDO`, `IHSS` y validar tipos numéricos |

---

**Departamento de Tecnologías de la Información (TI)**  
*Empresa Nacional de Artes Gráficas (ENAG) — Tegucigalpa, M.D.C., Honduras.*
