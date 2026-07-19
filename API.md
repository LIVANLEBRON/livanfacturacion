# API — Comercializadora Bao

> **Responsable principal:** Codex
> **Consumidor:** Antigravity (usa esta documentación para conectar el frontend)
> **Regla:** Antigravity NO debe inventar campos. Si algo no está documentado aquí, debe pedirlo en HANDOFF.md
> **Estado del contrato:** estable v1 para integración.

---

## Cliente Supabase

```js
// src/supabase.js
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SUPABASE_URL = 'https://pvfzpugxxovobgcehomy.supabase.co'
const SUPABASE_ANON_KEY = 'sb_publishable_P8Rb8oyMhLdsHh1fgFME5g_dGSS6S7N'

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
```

---

## AUTH

### Login
```js
const { data, error } = await supabase.auth.signInWithPassword({ email, password })
```

### Logout
```js
await supabase.auth.signOut()
```

### Usuario actual
```js
const { data: { user } } = await supabase.auth.getUser()
```

### Perfil del usuario
```js
const { data, error } = await supabase
  .from('profiles')
  .select('*')
  .eq('id', user.id)
  .single()
```

---

## PRODUCTOS

### Buscar productos (búsqueda parcial)
```js
// Búsqueda por nombre, código o código de barras
const { data, error } = await supabase
  .from('productos')
  .select('id, nombre, codigo, codigo_barras, precio_venta, cantidad, unidad_medida, activo')
  .eq('activo', true)
  .or(`nombre.ilike.%${query}%,codigo.ilike.%${query}%,codigo_barras.ilike.%${query}%`)
  .limit(10)
```

**Retorna:**
```json
[
  {
    "id": "uuid",
    "nombre": "Cubeta de pintura blanca",
    "codigo": "PINT-001",
    "codigo_barras": "7890001234567",
    "precio_venta": 1200.00,
    "cantidad": 25,
    "unidad_medida": "unidad",
    "activo": true
  }
]
```

### Crear producto
```js
const { data, error } = await supabase
  .from('productos')
  .insert({ nombre, codigo, codigo_barras, categoria_id, descripcion,
            precio_compra, precio_venta, cantidad, existencia_minima,
            unidad_medida, activo: true })
  .select()
  .single()
```

### Actualizar producto
```js
const { data, error } = await supabase
  .from('productos')
  .update({ ...campos })
  .eq('id', producto_id)
  .select()
  .single()
```

### Productos con poca existencia
```js
// Codex: crear una view o RPC para esto
const { data, error } = await supabase
  .from('productos')
  .select('*')
  .filter('cantidad', 'lte', supabase.raw('existencia_minima'))
  .eq('activo', true)
```

### Agregar mercancía / Corregir existencia
```js
// Codex debe crear esta RPC
const { data, error } = await supabase
  .rpc('registrar_movimiento_inventario', {
    p_producto_id: 'uuid',
    p_tipo: 'entrada', // 'entrada' | 'salida' | 'ajuste'
    p_cantidad: 10,
    p_motivo: 'Compra a proveedor',
    p_usuario_id: 'uuid'
  })
```

---

## CLIENTES

### Listar clientes
```js
const { data, error } = await supabase
  .from('clientes')
  .select('*')
  .eq('activo', true)
  .order('nombre')
```

### Buscar clientes
```js
const { data, error } = await supabase
  .from('clientes')
  .select('id, nombre, telefono, documento')
  .or(`nombre.ilike.%${query}%,telefono.ilike.%${query}%,documento.ilike.%${query}%`)
  .eq('activo', true)
  .limit(10)
```

### Crear / Actualizar cliente
```js
// Crear
const { data, error } = await supabase
  .from('clientes')
  .insert({ nombre, telefono, direccion, referencia, correo, documento, notas })
  .select().single()

// Actualizar
const { data, error } = await supabase
  .from('clientes')
  .update({ ...campos })
  .eq('id', cliente_id)
  .select().single()
```

---

## FACTURAS

### Crear factura completa
```js
// Codex debe crear esta RPC (incluye items + descuento inventario + movimientos)
const { data, error } = await supabase
  .rpc('crear_factura', {
    p_cliente_id: 'uuid_o_null',
    p_items: [
      {
        producto_id: 'uuid',
        producto_nombre: 'Cubeta pintura',
        cantidad: 2,
        precio_unitario: 1200.00,
        descuento_porcentaje: 0,
        orden: 1
      }
    ],
    p_forma_pago: 'efectivo',
    p_monto_recibido: 2500,
    p_notas: '',
    p_cotizacion_id: null,
    p_usuario_id: 'uuid'
  })
```

**Retorna:**
```json
{
  "factura_id": "uuid",
  "numero": "BAO-0001",
  "numero_b02": "B0200000001",
  "total": 2400.00,
  "cambio": 100.00
}
```

`numero_b02` es una numeración de control propio. No se verifica ni se conecta
con la DGII. Supabase la genera de forma atómica para impedir duplicados.

### Obtener factura con items
```js
const { data, error } = await supabase
  .from('facturas')
  .select(`*, factura_items(*), clientes(nombre, telefono)`)
  .eq('id', factura_id)
  .single()
```

### Listar facturas
```js
const { data, error } = await supabase
  .from('facturas')
  .select(`id, numero, total, estado, forma_pago, created_at, clientes(nombre)`)
  .order('created_at', { ascending: false })
  .limit(50)
```

### Anular factura
```js
const { data, error } = await supabase
  .rpc('anular_factura', {
    p_factura_id: 'uuid',
    p_motivo: 'Error en precio',
    p_usuario_id: 'uuid'
  })
```

---

## COTIZACIONES

### Crear cotización
```js
const { data, error } = await supabase
  .rpc('crear_cotizacion', {
    p_cliente_id: 'uuid_o_null',
    p_items: [...],
    p_fecha_vencimiento: '2026-08-18',
    p_notas: '',
    p_usuario_id: 'uuid'
  })
```

### Cambiar estado de cotización
```js
const { data, error } = await supabase
  .from('cotizaciones')
  .update({ estado: 'enviada' })
  .eq('id', cotizacion_id)
```

### Convertir cotización a factura
```js
const { data, error } = await supabase
  .rpc('convertir_cotizacion_a_factura', {
    p_cotizacion_id: 'uuid',
    p_forma_pago: 'efectivo',
    p_monto_recibido: 5000,
    p_usuario_id: 'uuid'
  })
```

---

## MOVIMIENTOS DE INVENTARIO

### Historial de movimientos de un producto
```js
const { data, error } = await supabase
  .from('movimientos_inventario')
  .select(`*, profiles(nombre)`)
  .eq('producto_id', producto_id)
  .order('created_at', { ascending: false })
```

---

## DASHBOARD (métricas)

```js
// Codex debe crear estas RPCs o views
const { data } = await supabase.rpc('dashboard_metricas')
// Retorna:
// {
//   ventas_hoy: 15000.00,
//   facturas_hoy: 12,
//   cotizaciones_pendientes: 3,
//   productos_agotados: 5,
//   productos_stock_bajo: 8
// }
```

---

## CONFIGURACIÓN

```js
// Leer
const { data } = await supabase
  .from('configuracion')
  .select('*')
  .single()

// Guardar
const { data } = await supabase
  .from('configuracion')
  .upsert({ id: 1, ...campos })
```

---

## ERRORES COMUNES

| Código | Causa | Acción frontend |
|--------|-------|-----------------|
| `23505` | Código o código de barras duplicado | Mostrar mensaje "Ya existe ese código" |
| `23514` | Violación de constraint (ej: stock negativo) | Mostrar "Existencia insuficiente" |
| `42501` | Sin permisos RLS | Verificar sesión activa |
| `PGRST116` | No encontrado (.single() sin resultado) | Mostrar "No encontrado" |
| `inventory_negative` | Inventario negativo no permitido | "Existencia insuficiente para completar la venta" |

---

## Notas para Codex

> **Por definir por Codex:**
> - Estructura exacta de `pagos_detalle` (jsonb para pago combinado)
> - Lógica exacta de la RPC `crear_factura` (atomicidad)
> - Lógica de la RPC `dashboard_metricas`
> - Políticas RLS para cada tabla
> - Cómo manejar el permiso de "cambio de precio" en facturación
