# PROJECT STATUS — Comercializadora Bao

**Última actualización:** 2026-07-18
**Agente que actualizó:** Codex

---

## Estado General

| Módulo | Frontend (Antigravity) | Backend (Codex) |
|--------|----------------------|-----------------|
| Estructura del proyecto | ✅ Completo | — |
| Sistema de diseño | ✅ Completo | — |
| Layout / Navegación | ✅ Completo | — |
| Dashboard | ⚠️ Archivo de página ausente | ✅ RPC lista |
| Inventario | ⚠️ Archivo de página ausente | ✅ Tablas y RPC listas |
| Facturación | ⚠️ Archivo de página ausente | ✅ RPCs listas |
| Cotizaciones | ⚠️ Archivo de página ausente | ✅ RPCs listas |
| Clientes | ⚠️ Archivo de página ausente | ✅ Tabla y RLS listas |
| Configuración | ⚠️ Archivo de página ausente | ✅ Tabla y RLS listas |
| Auth / Login | ✅ UI lista | ✅ Auth, perfil y RLS listos |
| Impresión térmica | ✅ CSS listo | — |
| Integración Supabase | ✅ Credenciales públicas configuradas | ✅ Conectado |

---

## Notas Importantes

- El proyecto NO usa Node.js/bundler. Es HTML + CSS + JS ES Modules puro.
- Se puede abrir directamente en el navegador como archivo local.
- Para producción se recomienda un servidor HTTP simple (Python http.server, nginx, etc.)
- Las credenciales públicas de Supabase están en `src/supabase.js`
- Los logos del negocio están en la raíz del proyecto
- Backend verificado de extremo a extremo el 2026-07-18 mediante una transacción temporal revertida.

## Pendiente del Usuario

- [x] URL y publishable key de Supabase configuradas
- [ ] Confirmar moneda (RD$ u otra)
- [x] Impuestos opcionales: desactivados por ahora; los precios no los incluyen
- [x] Negocio no formalizado: RNC y datos fiscales opcionales
- [x] Numeración B02 usada solamente para control interno, sin verificación externa
- [ ] Confirmar roles de usuario necesarios
- [ ] Confirmar prefijo de numeración de facturas
