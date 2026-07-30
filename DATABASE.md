# DATABASE — Comercializadora Bao

> **Responsable:** Codex
> **Estado:** Implementado por Codex en Supabase el 2026-07-18.

---

## Tablas Requeridas

### `profiles` (usuarios)
Extiende `auth.users` de Supabase.

| Columna | Tipo | Notas |
|---------|------|-------|
| id | uuid | PK, referencia auth.users.id |
| nombre | text | Nombre del usuario |
| rol | text | 'admin' \| 'cajero' \| 'bodeguero' |
| activo | boolean | default true |
| created_at | timestamptz | |

---

### `configuracion` (configuración del negocio)
Una sola fila por negocio.

| Columna | Tipo | Notas |
|---------|------|-------|
| id | int | PK |
| nombre_negocio | text | |
| rnc | text | Opcional |
| telefono | text | |
| direccion | text | |
| logo_url | text | URL en Supabase Storage |
| moneda | text | 'RD$', '$', etc. |
| simbolo_moneda | text | |
| impuesto_nombre | text | 'ITBIS', 'IVA', etc. |
| impuesto_habilitado | boolean | default false |
| impuesto_porcentaje | numeric | default 0 |
| prefijo_control_b02 | text | default `B02` |
| siguiente_control_b02 | int | default 1 |
| prefijo_facturas | text | 'BAO-' |
| prefijo_cotizaciones | text | 'COT-' |
| siguiente_num_factura | int | default 1 |
| siguiente_num_cotizacion | int | default 1 |
| mensaje_ticket | text | Mensaje al pie del ticket |
| papel_impresora | text | '58mm' \| '80mm' |
| permitir_inventario_negativo | boolean | default false |
| created_at | timestamptz | |
| updated_at | timestamptz | |

---

Los precios de productos se almacenan sin impuestos. Por defecto,
`impuesto_habilitado = false` e `impuesto_porcentaje = 0`. Cuando se habilite
para un documento, el impuesto se calcula después de aplicar descuentos. El
RNC permanece nullable porque actualmente el negocio no está formalizado.

La numeración B02 se utilizará únicamente como control interno del negocio. No
se conectará ni validará con la DGII. El servidor la incrementará de forma
atómica para evitar números repetidos.

---

### `clientes`

| Columna | Tipo | Notas |
|---------|------|-------|
| id | uuid | PK |
| nombre | text | NOT NULL |
| telefono | text | |
| direccion | text | |
| referencia | text | |
| correo | text | |
| documento | text | Cédula/RNC opcional |
| notas | text | |
| es_consumidor_final | boolean | default false |
| activo | boolean | default true |
| created_at | timestamptz | |
| updated_at | timestamptz | |

---

### `categorias`

| Columna | Tipo | Notas |
|---------|------|-------|
| id | uuid | PK |
| nombre | text | NOT NULL UNIQUE |
| descripcion | text | |
| activa | boolean | default true |
| created_at | timestamptz | |

---

### `productos`

| Columna | Tipo | Notas |
|---------|------|-------|
| id | uuid | PK |
| nombre | text | NOT NULL |
| codigo | text | Único, opcional |
| categoria_id | uuid | FK → categorias.id |
| descripcion | text | |
| precio_compra | numeric | NOT NULL default 0 |
| precio_venta | numeric | NOT NULL |
| cantidad_almacen | numeric | Cantidad actual disponible, default 0 |
| unidad_medida | text | 'unidad', 'kg', 'lt', etc. |
| activo | boolean | default true |
| created_at | timestamptz | |
| updated_at | timestamptz | |

**Índices requeridos:** nombre (text search), codigo

---

### `movimientos_inventario`

| Columna | Tipo | Notas |
|---------|------|-------|
| id | uuid | PK |
| producto_id | uuid | FK → productos.id |
| tipo | text | 'entrada' \| 'salida' \| 'ajuste' \| 'devolucion' |
| cantidad_anterior | numeric | |
| cantidad_nueva | numeric | |
| cantidad_movimiento | numeric | |
| motivo | text | |
| referencia_tipo | text | 'factura' \| 'cotizacion' \| 'manual' |
| referencia_id | uuid | ID de la factura o null |
| usuario_id | uuid | FK → profiles.id |
| created_at | timestamptz | |

---

### `facturas`

| Columna | Tipo | Notas |
|---------|------|-------|
| id | uuid | PK |
| numero | text | NOT NULL UNIQUE (ej: 'BAO-0001') |
| numero_seq | int | Para ordenar consecutivamente |
| numero_b02 | text | NOT NULL UNIQUE; control interno |
| secuencia_b02 | int | NOT NULL |
| cliente_id | uuid | FK → clientes.id, nullable |
| cliente_nombre | text | Copia del nombre al momento de facturar |
| subtotal | numeric | |
| descuento_total | numeric | |
| impuesto_monto | numeric | |
| total | numeric | |
| forma_pago | text | 'efectivo' \| 'transferencia' \| 'tarjeta' \| 'credito' \| 'combinado' |
| pagos_detalle | jsonb | Para pago combinado |
| monto_recibido | numeric | |
| cambio | numeric | |
| balance_pendiente | numeric | default 0 |
| notas | text | |
| estado | text | 'activa' \| 'anulada' |
| anulada_por | uuid | FK → profiles.id |
| motivo_anulacion | text | |
| anulada_at | timestamptz | |
| cotizacion_id | uuid | FK → cotizaciones.id (si fue convertida) |
| usuario_id | uuid | FK → profiles.id |
| created_at | timestamptz | |
| updated_at | timestamptz | |

---

### `factura_items`

| Columna | Tipo | Notas |
|---------|------|-------|
| id | uuid | PK |
| factura_id | uuid | FK → facturas.id |
| producto_id | uuid | FK → productos.id, nullable |
| producto_nombre | text | Copia del nombre |
| producto_codigo | text | Copia del código |
| cantidad | numeric | |
| precio_compra_unitario | numeric | Copia inmutable del precio de compra al vender |
| precio_unitario | numeric | |
| descuento_porcentaje | numeric | default 0 |
| descuento_monto | numeric | default 0 |
| importe | numeric | |
| orden | int | Para mantener el orden de líneas |

---

### `cotizaciones`

| Columna | Tipo | Notas |
|---------|------|-------|
| id | uuid | PK |
| numero | text | NOT NULL UNIQUE (ej: 'COT-0001') |
| numero_seq | int | |
| cliente_id | uuid | FK → clientes.id, nullable |
| cliente_nombre | text | Copia |
| subtotal | numeric | |
| descuento_total | numeric | |
| impuesto_monto | numeric | |
| total | numeric | |
| notas | text | |
| fecha_vencimiento | date | |
| estado | text | 'borrador' \| 'enviada' \| 'aprobada' \| 'rechazada' \| 'vencida' \| 'convertida' |
| convertida_a_factura_id | uuid | FK → facturas.id |
| usuario_id | uuid | FK → profiles.id |
| created_at | timestamptz | |
| updated_at | timestamptz | |

---

### `cotizacion_items`

| Columna | Tipo | Notas |
|---------|------|-------|
| id | uuid | PK |
| cotizacion_id | uuid | FK → cotizaciones.id |
| producto_id | uuid | FK → productos.id, nullable (puede ser personalizado) |
| producto_nombre | text | Copia o nombre personalizado |
| producto_codigo | text | |
| cantidad | numeric | |
| precio_unitario | numeric | |
| descuento_porcentaje | numeric | default 0 |
| descuento_monto | numeric | default 0 |
| importe | numeric | |
| es_personalizado | boolean | default false |
| orden | int | |

---

## Relaciones Clave

```
auth.users ←→ profiles
profiles → facturas (usuario_id)
profiles → cotizaciones (usuario_id)
profiles → movimientos_inventario (usuario_id)
clientes → facturas
clientes → cotizaciones
facturas → factura_items
facturas ← cotizaciones (convertida_a_factura_id)
cotizaciones → cotizacion_items
productos → factura_items
productos → cotizacion_items
productos → movimientos_inventario
categorias → productos
```

---

## Funciones / Triggers Requeridos (para Codex)

1. **`generar_numero_factura()`** — Genera el número consecutivo con prefijo configurado
2. **`generar_numero_b02()`** — Genera el siguiente número de control interno y bloquea la fila para evitar duplicados
3. **`generar_numero_cotizacion()`** — Igual pero para cotizaciones
4. **`descontar_inventario_factura(factura_id)`** — Al guardar factura, resta cantidad y crea movimientos de salida
5. **`anular_factura(factura_id, motivo, usuario_id)`** — Marca anulada, devuelve inventario, crea movimientos de devolución
6. **`convertir_cotizacion_a_factura(cotizacion_id)`** — Copia todo, verifica stock, crea factura, descuenta, marca cotización como convertida
7. **Trigger `productos_no_negativos`** — Si `permitir_inventario_negativo = false`, rechaza la operación si la cantidad resultante < 0

---

## Migraciones Realizadas

| # | Fecha | Descripción | Realizada por |
|---|-------|-------------|---------------|
| 1 | 2026-07-18 | `bao_core_schema`: tablas, índices, datos iniciales, Auth y RLS | Codex |
| 2 | 2026-07-18 | `bao_business_functions`: inventario, facturas, anulaciones, cotizaciones y métricas | Codex |
| 3 | 2026-07-18 | `bao_advisor_fixes`: índices y optimizaciones RLS | Codex |
