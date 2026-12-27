Finanzas 2027 (COP) — Documentación Técnica
1. Resumen del proyecto
Aplicación web de finanzas personales en pesos colombianos (COP), alojada en GitHub Pages y conectada a Supabase (Auth + PostgreSQL con RLS).
* Entorno de desarrollo: MacBook Air M5 + VS Code.  
* Dispositivos objetivo: Web/PWA en MacBook Air M5, iPhone 16e y Apple Watch.  
* Stack: HTML5, CSS3, JavaScript (Vanilla, sin build step), @supabase/supabase-js@2 vía CDN.  
* Estructura del repositorio: 
    * index.html — Estructura, meta tags PWA/iOS y carga diferida (defer) de Supabase y app.js.  
    * styles.css — Tema oscuro, diseño responsive, pestañas, KPIs, alertas y barra de progreso.  
    * app.js — Lógica completa encapsulada en IIFE, delegación de eventos, manipulación segura del DOM (textContent/replaceChildren) y sincronización con Supabase.  
    * schema.sql — Esquema PostgreSQL limpio, restricciones, índices, RLS y permisos.  
*  
2. Backend y Autenticación (Supabase)
* URL del proyecto: [https://gzsggvrjwdfpraupcnvd.supabase.co](https://gzsggvrjwdfpraupcnvd.supabase.co)  
* Clave pública (cliente): sb_publishable_6I3CVSV0ewkFm43IZc4qEg_NZMPH5me (se verifica en Project Settings → API).  
* Acceso: Autenticación por correo y contraseña (signInWithPassword / signOut). El usuario se crea manualmente en Supabase → Authentication → Users con Auto Confirm User activado.  
* Nota: La URL base supabase.co es solo para la API; la app siempre se abre desde la URL de GitHub Pages.  
3. Esquema de base de datos (schema.sql)
Todas las tablas tienen user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, Row Level Security (RLS) habilitado con política owner_all((select auth.uid()) = user_id), índices en user_id (y tarjeta_id en compras_tarjeta), y GRANTs explícitos al rol authenticated.
Tabla	Columnas clave	Reglas / Constraints
pagos_fijos	id, user_id, nombre, monto_cop, dia_vencimiento, pagado, created_at	monto_cop >= 0, dia_vencimiento entre 1 y 31, pagado default false.
tarjetas	id, user_id, nombre, saldo_cop, dia_corte, dia_pago, created_at	saldo_cop >= 0, dia_cortey dia_pago entre 1 y 31.
deudas	id, user_id, acreedor, tipo, monto_total_cop, saldo_cop, dia_pago, es_cuotas, valor_cuota_cop, cuotas_totales, cuotas_pagadas, created_at	tipo en ('Institución', 'Persona'), monto_total_cop > 0, saldo_cop <= monto_total_cop, cuotas_totales nullable o >= 1.
compras_tarjeta	id, user_id, tarjeta_id, descripcion, monto_cop, cuotas, fecha, created_at	tarjeta_id FK a tarjetas(id) ON DELETE CASCADE, monto_cop > 0, cuotas >= 1.
historial_pagos	id, user_id, concepto, categoria, monto_cop, fecha_pago	categoria en ('Pago fijo', 'Tarjeta', 'Deuda'), monto_cop >= 0.
4. Arquitectura del frontend (app.js)
* Sin onclick inline ni innerHTML: se usa delegación de eventos(document.addEventListener("click", manejarAccionClick)) con atributos data-action, data-tabla, data-id, data-pagado y data-monto.  
* Formateo: Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }) y Intl.DateTimeFormat("es-CO").  
* Sesión reactiva: sb.auth.onAuthStateChange + sb.auth.getSession() alternan el atributo hidden entre #auth-view y #app-view.  
* Flujos implementados: 
    * Resumen: alertas automáticas para vencimientos/cortes en <= 3 días (urgentes en <= 1 día), 3 KPIs y top 5 de próximos vencimientos.  
    * Pagos fijos: crear, eliminar y marcar pagado/pendiente (al marcar pagado inserta registro en historial_pagos).  
    * Tarjetas: crear, editar saldo_cop base mediante prompt, calcular saldo total (base + compras_tarjeta), eliminar, y registrar/eliminar compras asociadas.  
    * Deudas: soporte para Institución / Persona, pago único o a cuotas (es_cuotas, valor_cuota_cop, cuotas_totales, cuotas_pagadas), botones Pagar cuota y Abonar, barra de progreso hacia $ 0 y registro automático en historial_pagos.  
    * Historial: últimos 50 registros con opción de eliminar.  
*  
5. IDs de referencia entre index.html y app.js
* Vistas / Auth: #auth-view, #app-view, #form-login, #login-email, #login-password, #auth-error, #btn-logout.  
* Navegación: .tab con data-tab (resumen, pagos, tarjetas, deudas, historial) y .panel.  
* KPIs / Listas: #alertas-container, #kpi-pagos, #kpi-pagos-hint, #kpi-corte, #kpi-corte-hint, #kpi-deudas, #lista-proximos, #lista-pagos, #lista-tarjetas, #compra-tarjeta, #lista-compras, #lista-deudas, #lista-historial.  
* Formularios: #form-pago, #form-tarjeta, #form-compra, #form-deuda, #deuda-es-cuotas, #campos-cuotas.  
6. Flujo de trabajo y despliegue
1. Validar sintaxis antes de subir:  node --check app.js
2.        
3. Subir cambios a GitHub Pages:  git add index.html styles.css app.js schema.sql
4. git commit -m "Actualización Finanzas 2027"
5. git push
6.        (Si el remoto diverge: git pull --rebase origin main && git push.)  
7. Solución rápida de problemas: 
    * Cambios no reflejados: revisar pestaña Actions en GitHub y hacer recarga forzada (Cmd + Shift + R) o limpiar datos del sitio en DevTools.  
    * Error de sintaxis en JS: correr node --check app.js localmente.  
    * Error de login: verificar estado del usuario en Supabase → Authentication → Users y revisar la pestaña Consola en el navegador sobre la URL de GitHub Pages.  
   
