// src/supabase.js
// Cliente Supabase — Comercializadora Bao
// Contrato API v1 — según API.md de Codex

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// ============================================================
// CREDENCIALES — Proyecto Supabase oficial
// ============================================================
const SUPABASE_URL     = 'https://pvfzpugxxovobgcehomy.supabase.co'
const SUPABASE_ANON_KEY = 'sb_publishable_P8Rb8oyMhLdsHh1fgFME5g_dGSS6S7N'

// ============================================================
// CLIENTE ÚNICO
// ============================================================
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

// DEMO_MODE siempre false — Supabase real
export const DEMO_MODE = false

// ============================================================
// DATOS DEMO — Solo para desarrollo local sin red
// (no se usan cuando DEMO_MODE = false)
// ============================================================
export const demoData = {
  user:    { id: 'demo-user-001', email: 'admin@bao.com', nombre: 'Administrador', rol: 'admin' },
  config:  {
    nombre_negocio: 'Comercializadora Bao',
    rnc: null,
    telefono: '',
    direccion: '',
    moneda: 'RD$',
    simbolo_moneda: 'RD$',
    impuesto_nombre: 'ITBIS',
    impuesto_habilitado: false,
    impuesto_porcentaje: 18,
    prefijo_facturas: 'BAO-',
    prefijo_cotizaciones: 'COT-',
    prefijo_control_b02: 'B02',
    siguiente_num_factura: 1,
    siguiente_num_cotizacion: 1,
    mensaje_ticket: '¡Gracias por su compra!',
    papel_impresora: '80mm',
    permitir_inventario_negativo: false,
  },
  categorias: [],
  productos:  [],
  clientes:   [],
  facturas:   [],
  cotizaciones: [],
}

// ============================================================
// HELPER — Extraer mensaje de error legible
// ============================================================
export function parseSupabaseError(error) {
  if (!error) return null
  const code = error.code || ''
  const map = {
    '23505': 'Ya existe un registro con ese código o código de barras.',
    '23514': 'No hay existencia suficiente para completar la operación.',
    '42501': 'No tienes permisos para realizar esta acción.',
    'PGRST116': 'Registro no encontrado.',
    'inventory_negative': 'Existencia insuficiente para completar la venta.',
  }
  return map[code] || error.message || 'Error desconocido.'
}
