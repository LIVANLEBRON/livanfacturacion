// src/utils/validation.js
// Validaciones frontend para formularios

// ============================================================
// VALIDADORES BÁSICOS
// ============================================================

export const validators = {
  required: (val) => (!val && val !== 0) ? 'Este campo es requerido' : null,

  minLength: (min) => (val) =>
    val && val.length < min ? `Mínimo ${min} caracteres` : null,

  maxLength: (max) => (val) =>
    val && val.length > max ? `Máximo ${max} caracteres` : null,

  email: (val) =>
    val && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val) ? 'Correo electrónico inválido' : null,

  phone: (val) =>
    val && !/^[0-9+\-\s()]{7,15}$/.test(val) ? 'Teléfono inválido' : null,

  positiveNumber: (val) => {
    const n = parseFloat(val)
    if (isNaN(n) || n < 0) return 'Debe ser un número positivo'
    return null
  },

  nonNegativeNumber: (val) => {
    const n = parseFloat(val)
    if (isNaN(n) || n < 0) return 'No puede ser negativo'
    return null
  },

  greaterThanZero: (val) => {
    const n = parseFloat(val)
    if (isNaN(n) || n <= 0) return 'Debe ser mayor que cero'
    return null
  },

  integer: (val) => {
    if (!Number.isInteger(Number(val))) return 'Debe ser un número entero'
    return null
  },

  percentage: (val) => {
    const n = parseFloat(val)
    if (isNaN(n) || n < 0 || n > 100) return 'Debe estar entre 0 y 100'
    return null
  },
}

// ============================================================
// VALIDAR UN CAMPO CON MÚLTIPLES REGLAS
// ============================================================

/**
 * Valida un valor con una lista de validadores
 * @param {any} value
 * @param {Function[]} rules - Array de funciones validadoras
 * @returns {string|null} - Primer error encontrado, o null si es válido
 */
export function validate(value, rules = []) {
  for (const rule of rules) {
    const error = rule(value)
    if (error) return error
  }
  return null
}

// ============================================================
// VALIDAR FORMULARIO COMPLETO
// ============================================================

/**
 * Valida un objeto de campos con sus reglas
 * @param {Object} data - { campo: valor }
 * @param {Object} schema - { campo: [reglas] }
 * @returns {{ valid: boolean, errors: Object }}
 */
export function validateForm(data, schema) {
  const errors = {}
  let valid = true

  for (const field in schema) {
    const error = validate(data[field], schema[field])
    if (error) {
      errors[field] = error
      valid = false
    }
  }

  return { valid, errors }
}

// ============================================================
// VALIDAR PRODUCTO
// ============================================================

export function validateProducto(data) {
  return validateForm(data, {
    nombre:        [validators.required, validators.minLength(2)],
    precio_venta:  [validators.required, validators.greaterThanZero],
    precio_compra: [validators.nonNegativeNumber],
    cantidad:      [validators.nonNegativeNumber],
    existencia_minima: [validators.nonNegativeNumber],
  })
}

// ============================================================
// VALIDAR CLIENTE
// ============================================================

export function validateCliente(data) {
  return validateForm(data, {
    nombre:  [validators.required, validators.minLength(2)],
    correo:  data.correo ? [validators.email] : [],
    telefono: data.telefono ? [validators.phone] : [],
  })
}

// ============================================================
// VALIDAR LÍNEA DE FACTURA/COTIZACIÓN
// ============================================================

export function validateLineaFactura(item) {
  const errors = {}
  if (!item.producto_nombre || item.producto_nombre.trim() === '') {
    errors.producto_nombre = 'El producto es requerido'
  }
  const qty = parseFloat(item.cantidad)
  if (isNaN(qty) || qty <= 0) {
    errors.cantidad = 'Cantidad debe ser mayor a 0'
  }
  const precio = parseFloat(item.precio_unitario)
  if (isNaN(precio) || precio < 0) {
    errors.precio_unitario = 'Precio inválido'
  }
  const disc = parseFloat(item.descuento_porcentaje || 0)
  if (isNaN(disc) || disc < 0 || disc > 100) {
    errors.descuento_porcentaje = 'Descuento debe estar entre 0 y 100'
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors
  }
}

// ============================================================
// MOSTRAR ERRORES EN FORMULARIO HTML
// ============================================================

/**
 * Aplica estilos de error a inputs del DOM
 * @param {Object} errors - { campo: mensaje }
 * @param {HTMLElement} form
 */
export function showFormErrors(errors, form) {
  // Limpiar errores previos
  form.querySelectorAll('.field-error').forEach(el => el.remove())
  form.querySelectorAll('.error').forEach(el => el.classList.remove('error'))

  for (const [field, message] of Object.entries(errors)) {
    const input = form.querySelector(`[name="${field}"], #${field}`)
    if (input) {
      input.classList.add('error')
      const errEl = document.createElement('span')
      errEl.className = 'field-error'
      errEl.textContent = message
      input.parentNode.appendChild(errEl)
    }
  }
}

/**
 * Limpia todos los errores de un formulario
 */
export function clearFormErrors(form) {
  form.querySelectorAll('.field-error').forEach(el => el.remove())
  form.querySelectorAll('.error').forEach(el => el.classList.remove('error'))
}
