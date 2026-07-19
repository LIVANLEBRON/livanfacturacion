// src/components/modal.js
// Modal reutilizable para el sistema

let overlay, box, titleEl, bodyEl, footerEl, closeBtn
let isInit = false

function init() {
  if (isInit) return
  overlay  = document.getElementById('global-modal')
  box      = document.getElementById('modal-box')
  titleEl  = document.getElementById('modal-title')
  bodyEl   = document.getElementById('modal-body')
  footerEl = document.getElementById('modal-footer')
  closeBtn = document.getElementById('modal-close')

  closeBtn?.addEventListener('click', modal.close)
  overlay?.addEventListener('click', (e) => {
    if (e.target === overlay) modal.close()
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') modal.close()
  })
  isInit = true
}

const modal = {
  /**
   * Abre el modal
   * @param {Object} options
   * @param {string} options.title
   * @param {string|HTMLElement} options.body - HTML o elemento
   * @param {Array} options.buttons - [{ label, class, id, onClick }]
   * @param {string} options.size - 'sm'|''|'lg'|'xl'
   * @param {Function} options.onClose
   */
  open({ title = '', body = '', buttons = [], size = '', onClose = null } = {}) {
    init()
    if (!overlay) return

    titleEl.textContent = title

    if (typeof body === 'string') {
      bodyEl.innerHTML = body
    } else if (body instanceof HTMLElement) {
      bodyEl.innerHTML = ''
      bodyEl.appendChild(body)
    }

    // Footer buttons
    footerEl.innerHTML = ''
    if (buttons.length > 0) {
      buttons.forEach(btn => {
        const el = document.createElement('button')
        el.className = `btn ${btn.class || 'btn-secondary'}`
        el.textContent = btn.label
        if (btn.id) el.id = btn.id
        el.addEventListener('click', () => btn.onClick?.(el))
        footerEl.appendChild(el)
      })
    } else {
      footerEl.style.display = 'none'
    }

    // Size
    box.className = 'modal-box'
    if (size) box.classList.add(`modal-${size}`)

    this._onClose = onClose
    overlay.classList.remove('hidden')
    document.body.style.overflow = 'hidden'

    // Focus first input
    setTimeout(() => {
      const first = bodyEl.querySelector('input, select, textarea')
      if (first) first.focus()
    }, 100)
  },

  close() {
    if (!overlay) { init(); if (!overlay) return }
    overlay.classList.add('hidden')
    document.body.style.overflow = ''
    footerEl.style.display = ''
    if (modal._onClose) {
      modal._onClose()
      modal._onClose = null
    }
  },

  /**
   * Modal de confirmación simple
   * @param {string} message
   * @param {Function} onConfirm
   * @param {Object} options
   */
  confirm(message, onConfirm, { title = '¿Estás seguro?', confirmText = 'Confirmar', confirmClass = 'btn-danger', size = 'sm' } = {}) {
    modal.open({
      title,
      size,
      body: `<p style="color:var(--text-secondary);font-size:var(--text-sm);">${message}</p>`,
      buttons: [
        {
          label: 'Cancelar',
          class: 'btn-secondary',
          onClick: () => modal.close()
        },
        {
          label: confirmText,
          class: `btn ${confirmClass}`,
          onClick: () => {
            modal.close()
            onConfirm()
          }
        }
      ]
    })
  },

  /**
   * Modal con un campo de texto (prompt)
   * @param {string} label
   * @param {Function} onSubmit - Recibe el valor del campo
   * @param {Object} options
   */
  prompt(label, onSubmit, { title = 'Ingresar dato', placeholder = '', required = true } = {}) {
    const inputId = 'modal-prompt-input'
    modal.open({
      title,
      size: 'sm',
      body: `
        <div class="form-group">
          <label for="${inputId}">${label}${required ? ' <span style="color:var(--danger)">*</span>' : ''}</label>
          <textarea id="${inputId}" rows="3" placeholder="${placeholder}" style="resize:vertical"></textarea>
        </div>
      `,
      buttons: [
        {
          label: 'Cancelar',
          class: 'btn-secondary',
          onClick: () => modal.close()
        },
        {
          label: 'Aceptar',
          class: 'btn btn-primary',
          onClick: () => {
            const val = document.getElementById(inputId)?.value?.trim()
            if (required && !val) {
              document.getElementById(inputId)?.classList.add('error')
              return
            }
            modal.close()
            onSubmit(val)
          }
        }
      ]
    })
  }
}

export default modal
