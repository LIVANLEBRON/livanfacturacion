// src/components/toast.js
// Sistema de notificaciones toast

const ICONS = {
  success: 'ph-check-circle',
  error:   'ph-warning-circle',
  warning: 'ph-warning',
  info:    'ph-info',
}

const TITLES = {
  success: 'Éxito',
  error:   'Error',
  warning: 'Advertencia',
  info:    'Información',
}

let container = null

function getContainer() {
  if (!container) container = document.getElementById('toast-container')
  return container
}

/**
 * Muestra una notificación toast
 * @param {string} message
 * @param {'success'|'error'|'warning'|'info'} type
 * @param {string} title - Título personalizado (opcional)
 * @param {number} duration - Duración en ms (default 3500)
 */
export function showToast(message, type = 'info', title = '', duration = 3500) {
  const c = getContainer()
  if (!c) return

  const toast = document.createElement('div')
  toast.className = `toast ${type}`
  toast.innerHTML = `
    <i class="ph ${ICONS[type]} toast-icon"></i>
    <div class="toast-body">
      <div class="toast-title">${title || TITLES[type]}</div>
      ${message ? `<div class="toast-message">${message}</div>` : ''}
    </div>
    <button class="toast-close" title="Cerrar">
      <i class="ph ph-x"></i>
    </button>
  `

  const closeBtn = toast.querySelector('.toast-close')
  closeBtn.addEventListener('click', () => removeToast(toast))

  c.appendChild(toast)

  // Auto remove
  const timer = setTimeout(() => removeToast(toast), duration)
  toast._timer = timer

  // Pause on hover
  toast.addEventListener('mouseenter', () => clearTimeout(toast._timer))
  toast.addEventListener('mouseleave', () => {
    toast._timer = setTimeout(() => removeToast(toast), 1500)
  })

  return toast
}

function removeToast(toast) {
  clearTimeout(toast._timer)
  toast.classList.add('toast-exit')
  setTimeout(() => {
    if (toast.parentNode) toast.parentNode.removeChild(toast)
  }, 300)
}

// Shortcuts
export const toast = {
  success: (msg, title) => showToast(msg, 'success', title),
  error:   (msg, title) => showToast(msg, 'error', title, 5000),
  warning: (msg, title) => showToast(msg, 'warning', title, 4500),
  info:    (msg, title) => showToast(msg, 'info', title),
}

export default toast
