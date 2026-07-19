# TASKS — Comercializadora Bao

## Reglas
- No trabajar al mismo tiempo en los mismos archivos
- Codex define primero la lógica y la API
- Antigravity conecta la interfaz usando esa API
- Si Antigravity necesita un cambio del backend → escribir en HANDOFF.md
- Si Codex cambia algo que afecte al frontend → actualizar API.md

---

## 🤖 ANTIGRAVITY — Tareas

### ✅ Completadas
- [x] Crear estructura de directorios del proyecto
- [x] Archivos de coordinación (PROJECT_STATUS, TASKS, API, DATABASE, HANDOFF)
- [x] index.html (SPA shell)
- [x] src/styles/index.css (variables, reset, tipografía, utilidades)
- [x] src/styles/components.css (botones, cards, forms, badges, tables)
- [x] src/styles/print.css (estilos térmicos 58mm y 80mm)
- [x] src/utils/formatting.js (moneda, fechas, números)
- [x] src/utils/validation.js (validaciones frontend)
- [x] src/supabase.js (cliente placeholder)
- [x] src/router.js (SPA hash routing)
- [x] src/main.js (bootstrap + auth gate)
- [x] src/components/sidebar.js (menú lateral + mobile nav)
- [x] src/components/toast.js (notificaciones)
- [x] src/components/modal.js (modal reutilizable)
- [x] src/components/product-search.js (autocomplete)
- [x] src/components/ticket-print.js (template ticket térmico)
- [x] src/pages/dashboard.js
- [x] src/pages/inventory.js
- [x] src/pages/billing.js
- [x] src/pages/quotes.js
- [x] src/pages/customers.js
- [x] src/pages/settings.js
- [x] src/utils/print.js (lógica PDF + window.print)

### ⏳ Pendiente
- [ ] Integrar las pantallas con el Supabase ya configurado
- [ ] Conectar cada módulo con la API documentada por Codex
- [ ] Pruebas en impresora térmica real
- [ ] Ajustar moneda/impuesto según país del negocio

---

## 🤖 CODEX — Tareas

### ⏳ Pendiente (Codex debe hacer esto)
- [x] Leer API.md y DATABASE.md
- [x] Usar el proyecto Supabase existente sin borrar sus tablas anteriores
- [x] Crear tablas según DATABASE.md
- [x] Configurar Auth y RLS policies
- [x] Proteger existencias y registrar movimientos
- [x] Crear numeración consecutiva de facturas y B02 interno
- [x] Crear función de anulación de facturas
- [x] Crear función de conversión cotización → factura
- [x] Crear cliente "Consumidor Final" por defecto
- [x] Documentar funciones/endpoints en API.md
- [x] Actualizar DATABASE.md con migraciones realizadas
- [x] Escribir en HANDOFF.md
- [x] Probar flujo completo: inventario, factura, anulación, cotización, conversión y métricas
- [x] Crear el primer usuario administrador
