// src/utils/formatting.js
// Utilitarios de formato: moneda, fechas, números

// ============================================================
// MONEDA
// ============================================================

/**
 * Formatea un número como moneda
 * @param {number} amount
 * @param {string} symbol - Símbolo de moneda (default RD$)
 * @param {number} decimals
 */
export function formatCurrency(amount, symbol = 'RD$', decimals = 2) {
  if (amount === null || amount === undefined || isNaN(amount)) return `${symbol} 0.00`
  return `${symbol} ${Number(amount).toLocaleString('es-DO', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  })}`
}

/**
 * Formatea solo el número sin símbolo
 */
export function formatNumber(amount, decimals = 2) {
  if (amount === null || amount === undefined || isNaN(amount)) return '0.00'
  return Number(amount).toLocaleString('es-DO', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  })
}

/**
 * Parsea un string de moneda a número
 */
export function parseCurrency(str) {
  if (!str) return 0
  return parseFloat(String(str).replace(/[^0-9.-]/g, '')) || 0
}

// ============================================================
// FECHAS
// ============================================================

/**
 * Formatea una fecha a formato legible
 * @param {string|Date} date
 * @param {boolean} includeTime
 */
export function formatDate(date, includeTime = false) {
  if (!date) return ''
  const d = new Date(date)
  if (isNaN(d.getTime())) return ''

  const options = {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }

  if (includeTime) {
    options.hour = '2-digit'
    options.minute = '2-digit'
    options.hour12 = true
  }

  return d.toLocaleString('es-DO', options)
}

/**
 * Formatea fecha corta: "18 jul. 2026"
 */
export function formatDateShort(date) {
  if (!date) return ''
  const d = new Date(date)
  if (isNaN(d.getTime())) return ''
  return d.toLocaleDateString('es-DO', { day: '2-digit', month: 'short', year: 'numeric' })
}

/**
 * Formatea solo hora: "03:45 PM"
 */
export function formatTime(date) {
  if (!date) return ''
  const d = new Date(date)
  if (isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('es-DO', { hour: '2-digit', minute: '2-digit', hour12: true })
}

/**
 * Tiempo relativo: "hace 5 minutos"
 */
export function formatRelativeTime(date) {
  if (!date) return ''
  const d = new Date(date)
  const now = new Date()
  const diff = Math.floor((now - d) / 1000)

  if (diff < 60) return 'hace un momento'
  if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`
  if (diff < 604800) return `hace ${Math.floor(diff / 86400)} días`
  return formatDateShort(d)
}

/**
 * Fecha de hoy en formato YYYY-MM-DD para inputs de tipo date
 */
export function todayISO() {
  return new Date().toISOString().split('T')[0]
}

/**
 * Fecha futura en días
 */
export function futureDateISO(days) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().split('T')[0]
}

// ============================================================
// NÚMEROS
// ============================================================

/**
 * Calcula el importe de una línea de factura/cotización
 */
export function calcImporte(cantidad, precio, descuentoPct = 0) {
  const subtotal = cantidad * precio
  const descuento = subtotal * (descuentoPct / 100)
  return subtotal - descuento
}

/**
 * Calcula resumen de factura/cotización
 */
export function calcFacturaTotals(items, impuestoPct = 0) {
  const subtotal = items.reduce((acc, item) => acc + (item.importe || 0), 0)
  const descuentoTotal = items.reduce((acc, item) => {
    const sub = item.cantidad * item.precio_unitario
    return acc + (sub - item.importe)
  }, 0)
  const base = subtotal  // importe ya tiene descuento aplicado
  const impuestoMonto = base * (impuestoPct / 100)
  const total = base + impuestoMonto

  return {
    subtotal: round2(base + descuentoTotal),
    descuentoTotal: round2(descuentoTotal),
    impuestoMonto: round2(impuestoMonto),
    total: round2(total)
  }
}

export function round2(n) {
  return Math.round(n * 100) / 100
}

// ============================================================
// STRINGS
// ============================================================

/**
 * Capitaliza la primera letra
 */
export function capitalize(str) {
  if (!str) return ''
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase()
}

/**
 * Trunca un texto
 */
export function truncate(str, maxLength = 30) {
  if (!str) return ''
  return str.length > maxLength ? str.slice(0, maxLength) + '…' : str
}

/**
 * Genera un ID simple para items del frontend (no para DB)
 */
export function genId() {
  return 'id_' + Math.random().toString(36).slice(2, 10)
}

// ============================================================
// STOCK STATUS
// ============================================================

/**
 * Retorna el estado del stock de un producto
 */
export function getStockStatus(cantidad, minima) {
  if (cantidad <= 0) return 'out'
  if (cantidad <= minima) return 'low'
  return 'ok'
}

export function getStockLabel(status) {
  const labels = { out: 'Agotado', low: 'Poco stock', ok: 'En stock' }
  return labels[status] || 'Desconocido'
}

export function getStockBadgeClass(status) {
  const classes = { out: 'badge-danger', low: 'badge-warning', ok: 'badge-success' }
  return classes[status] || 'badge-gray'
}

// ============================================================
// FORMAS DE PAGO
// ============================================================

export const FORMAS_PAGO = [
  { value: 'efectivo',      label: 'Efectivo',      icon: 'ph-money' },
  { value: 'tarjeta',       label: 'Tarjeta',       icon: 'ph-credit-card' },
  { value: 'transferencia', label: 'Transferencia', icon: 'ph-bank' },
  { value: 'credito',       label: 'Crédito',       icon: 'ph-calendar-check' },
  { value: 'combinado',     label: 'Combinado',     icon: 'ph-swap' },
]

export function getPagoLabel(value) {
  return FORMAS_PAGO.find(f => f.value === value)?.label || value
}

// ============================================================
// ESTADOS DE COTIZACIONES Y FACTURAS
// ============================================================

export const ESTADOS_COTIZACION = {
  borrador:   { label: 'Borrador',   class: 'badge-gray' },
  enviada:    { label: 'Enviada',    class: 'badge-info' },
  aprobada:   { label: 'Aprobada',  class: 'badge-success' },
  rechazada:  { label: 'Rechazada', class: 'badge-danger' },
  vencida:    { label: 'Vencida',   class: 'badge-warning' },
  convertida: { label: 'Convertida', class: 'badge-purple' },
}

export const ESTADOS_FACTURA = {
  activa:  { label: 'Activa',   class: 'badge-success' },
  anulada: { label: 'Anulada',  class: 'badge-danger' },
}

export function getEstadoBadge(estado, tipo = 'factura') {
  const mapa = tipo === 'cotizacion' ? ESTADOS_COTIZACION : ESTADOS_FACTURA
  return mapa[estado] || { label: estado, class: 'badge-gray' }
}
