// src/pages/billing.js
// Módulo de Facturación — Conectado a Supabase
// RPC: crear_factura, anular_factura | numero_b02 lo genera Supabase

import { AppState } from '../main.js'
import { supabase, parseSupabaseError } from '../supabase.js?v=20260718-2'
import {
  formatCurrency, formatDate, calcImporte, calcFacturaTotals,
  round2, getPagoLabel, FORMAS_PAGO, getEstadoBadge, genId, todayISO
} from '../utils/formatting.js'
import toast from '../components/toast.js'
import modal from '../components/modal.js'
import { initProductSearch, productSearchHTML } from '../components/product-search.js'
import { printTicket, downloadTicketPDF } from '../utils/print.js?v=20260718-3'

// ============================================================
// ESTADO LOCAL DEL MÓDULO
// ============================================================
let currentItems     = []
let selectedCustomer = null
let paymentMethod    = 'efectivo'
let receivedAmount   = 0

const getConfig = () => AppState.config
const getSymbol = () => getConfig()?.simbolo_moneda || 'RD$'
const getTaxPct = () => (getConfig()?.impuesto_habilitado ? getConfig()?.impuesto_porcentaje : 0) || 0

// ============================================================
// RENDER PRINCIPAL
// ============================================================
export async function renderBilling() {
  resetState()
  const content = document.getElementById('page-content')
  content.innerHTML = `
<div style="animation:fadeInUp 0.4s ease">
  <div class="page-header">
    <div class="page-header-left">
      <h1 class="page-title">Facturación</h1>
    </div>
    <div class="page-header-actions">
      <div class="tabs" style="border-bottom:none;margin-bottom:0">
        <button class="tab-btn active" id="tab-new"><i class="ph ph-plus-circle"></i> Nueva Factura</button>
        <button class="tab-btn" id="tab-list"><i class="ph ph-list-bullets"></i> Historial</button>
      </div>
    </div>
  </div>
  <div id="billing-content"></div>
</div>`

  document.getElementById('tab-new')?.addEventListener('click', () => showNewInvoice())
  document.getElementById('tab-list')?.addEventListener('click', () => showInvoiceList())
  showNewInvoice()
}

function resetState() {
  currentItems     = []
  selectedCustomer = null
  paymentMethod    = 'efectivo'
  receivedAmount   = 0
}

// ============================================================
// NUEVA FACTURA
// ============================================================
function showNewInvoice() {
  setActiveTab('tab-new')
  const symbol   = getSymbol()
  const impPct   = getTaxPct()
  const config   = getConfig()
  const impNombre = config?.impuesto_nombre || 'ITBIS'

  document.getElementById('billing-content').innerHTML = `
<div style="max-width: 600px; margin: 0 auto; padding-bottom: 90px; animation:fadeInUp 0.4s ease">
  <div style="position: sticky; top: var(--topbar-height); z-index: 10; background: var(--bg-base); padding: var(--space-3) 0;">
    ${productSearchHTML('billing-product-search')}
  </div>

  <div style="display:flex; justify-content:space-between; align-items:center; margin-top: var(--space-3); margin-bottom: var(--space-2);">
    <div class="section-title"><i class="ph ph-list-numbers"></i> Productos</div>
    <button class="btn btn-ghost btn-sm" id="btn-clear-items">
      <i class="ph ph-trash"></i> Limpiar
    </button>
  </div>

  <div id="invoice-lines-container">
    <div class="empty-state" style="padding:var(--space-8)">
      <div class="empty-state-icon"><i class="ph ph-shopping-cart"></i></div>
      <p>Busca un producto para comenzar</p>
    </div>
  </div>

  <div style="position: fixed; bottom: var(--mobile-nav-height); left: 0; right: 0; background: var(--bg-card); border-top: 1px solid var(--border); padding: var(--space-3); z-index: 20; box-shadow: 0 -4px 15px rgba(0,0,0,0.3);">
    <div style="max-width: 600px; margin: 0 auto; display: flex; justify-content: space-between; align-items: center; gap: var(--space-4);">
      <div style="display:flex; flex-direction:column;">
        <span style="font-size: var(--text-xs); color: var(--text-muted); text-transform:uppercase; font-weight:700">Total a cobrar</span>
        <span id="floating-total" style="font-size: var(--text-2xl); font-weight: 800; color: var(--accent); line-height: 1;">${symbol} 0.00</span>
      </div>
      <button class="btn btn-accent btn-xl" id="btn-checkout" style="flex: 1; justify-content: center;">
        <i class="ph ph-shopping-cart-simple"></i> Cobrar
      </button>
    </div>
  </div>
</div>`

  initProductSearch({ containerId: 'billing-product-search', symbol, onSelect: addProductToInvoice })
  document.getElementById('btn-clear-items')?.addEventListener('click', () => {
    if (currentItems.length === 0) return
    modal.confirm('¿Limpiar todos los productos?', () => {
      currentItems = []
      renderInvoiceLines()
      updateTotals()
    }, { confirmText: 'Limpiar', confirmClass: 'btn-danger' })
  })
  document.getElementById('btn-checkout')?.addEventListener('click', () => {
    if (currentItems.length === 0) {
      toast.error('Agrega al menos un producto.')
      return
    }
    showCheckoutModal()
  })
  renderInvoiceLines()
}

// ============================================================
// AGREGAR PRODUCTO
// ============================================================
function addProductToInvoice(product) {
  const config = getConfig()
  const existing = currentItems.find(i => i.producto_id === product.id)

  if (existing) {
    existing.cantidad += 1
    existing.importe = calcImporte(existing.cantidad, existing.precio_unitario, existing.descuento_porcentaje)
    toast.info(`"${product.nombre}" → cantidad: ${existing.cantidad}`)
  } else {
    if (!config?.permitir_inventario_negativo && product.cantidad <= 0) {
      toast.error(`"${product.nombre}" está agotado.`, 'Sin stock')
      return
    }
    currentItems.push({
      _id:                  genId(),
      producto_id:          product.id,
      producto_nombre:      product.nombre,
      producto_codigo:      product.codigo || '',
      cantidad:             1,
      precio_unitario:      product.precio_venta,
      descuento_porcentaje: 0,
      descuento_monto:      0,
      importe:              product.precio_venta,
      stock_disponible:     product.cantidad,
      unidad_medida:        product.unidad_medida || '',
    })
  }
  renderInvoiceLines()
  updateTotals()
}

// ============================================================
// RENDER LÍNEAS
// ============================================================
function renderInvoiceLines() {
  const container = document.getElementById('invoice-lines-container')
  if (!container) return
  const symbol = getSymbol()

  if (currentItems.length === 0) {
    container.innerHTML = `
    <div class="empty-state" style="padding:var(--space-8)">
      <div class="empty-state-icon"><i class="ph ph-shopping-cart"></i></div>
      <p>Busca un producto para comenzar</p>
    </div>`
    return
  }

  container.innerHTML = `
  <div style="display:flex; flex-direction:column; gap: var(--space-2);">
    ${currentItems.map(item => `
    <div class="card" data-item-id="${item._id}" style="padding: var(--space-3); display: flex; align-items: center; justify-content: space-between; gap: var(--space-2);">

      <div style="flex: 1; min-width: 0;">
        <div style="font-weight: 600; font-size: var(--text-sm); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${item.producto_nombre}</div>
        <div style="color: var(--text-muted); font-size: var(--text-xs);">
          ${formatCurrency(item.precio_unitario, symbol)}
          ${item.descuento_porcentaje > 0 ? `<span style="color:var(--danger)">(-${item.descuento_porcentaje}%)</span>` : ''}
        </div>
      </div>

      <div style="display: flex; align-items: center; gap: var(--space-1); background: var(--bg-dark); border-radius: var(--radius-full); padding: 4px;">
        <button class="btn btn-icon btn-ghost btn-sm btn-qty-minus" data-item="${item._id}" style="border-radius: var(--radius-full); width: 28px; height: 28px;"><i class="ph ph-minus"></i></button>
        <span style="font-weight: 700; width: 32px; text-align: center; font-size: var(--text-sm);">${item.cantidad}</span>
        <button class="btn btn-icon btn-ghost btn-sm btn-qty-plus" data-item="${item._id}" style="border-radius: var(--radius-full); width: 28px; height: 28px;"><i class="ph ph-plus"></i></button>
      </div>

      <div style="font-weight: 700; font-size: var(--text-base); color: var(--text-primary); text-align: right; min-width: 80px;">
        ${formatCurrency(item.importe, symbol)}
      </div>

      <button class="btn btn-icon btn-ghost btn-sm btn-remove-item" data-delete-item="${item._id}" style="color: var(--danger); margin-left: var(--space-1);">
        <i class="ph ph-trash"></i>
      </button>
    </div>`).join('')}
  </div>`

  container.querySelectorAll('.btn-qty-minus').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = currentItems.find(i => i._id === btn.dataset.item)
      if (item && item.cantidad > 1) {
        item.cantidad -= 1
        recalcItem(item)
      }
    })
  })

  container.querySelectorAll('.btn-qty-plus').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = currentItems.find(i => i._id === btn.dataset.item)
      if (item) {
        if (!getConfig()?.permitir_inventario_negativo && item.cantidad >= item.stock_disponible) {
          toast.warning(`Solo hay ${item.stock_disponible} en stock.`)
          return
        }
        item.cantidad += 1
        recalcItem(item)
      }
    })
  })

  container.querySelectorAll('.btn-remove-item').forEach(btn => {
    btn.addEventListener('click', () => {
      currentItems = currentItems.filter(i => i._id !== btn.dataset.deleteItem)
      renderInvoiceLines()
      updateTotals()
    })
  })
}

function recalcItem(item) {
  item.importe = calcImporte(item.cantidad, item.precio_unitario, item.descuento_porcentaje)
  item.descuento_monto = item.cantidad * item.precio_unitario * item.descuento_porcentaje / 100
  renderInvoiceLines()
  updateTotals()
}

// ============================================================
// TOTALES
// ============================================================
function updateTotals() {
  const symbol = getSymbol()
  const impPct = getTaxPct()
  const totals = calcFacturaTotals(currentItems, impPct)

  const floating = document.getElementById('floating-total')
  if (floating) floating.textContent = formatCurrency(totals.total, symbol)

  updateChange(totals.total)
}

function updateChange(total) {
  const symbol   = getSymbol()
  const change   = receivedAmount - total
  const changeEl = document.getElementById('modal-change-amount')
  if (changeEl) {
    changeEl.textContent = receivedAmount > 0 ? formatCurrency(Math.max(0, change), symbol) : `${symbol} 0.00`
    changeEl.style.color = (change < 0 && receivedAmount > 0) ? 'var(--danger)' : 'var(--success)'
  }
}

// ============================================================
// BUSCAR CLIENTE
// ============================================================
// ============================================================
// MODAL DE COBRO (CHECKOUT)
// ============================================================
function showCheckoutModal() {
  const symbol = getSymbol()
  const impPct = getTaxPct()
  const totals = calcFacturaTotals(currentItems, impPct)
  const config = getConfig()
  const impNombre = config?.impuesto_nombre || 'ITBIS'

  paymentMethod = 'efectivo'
  receivedAmount = 0
  selectedCustomer = null

  modal.open({
    title: 'Finalizar Cobro',
    size: 'sm',
    body: `
      <div style="display:flex; flex-direction:column; gap: var(--space-4);">
        <div style="background: var(--bg-surface); padding: var(--space-3); border-radius: var(--radius-md); text-align: center;">
          <div style="font-size: var(--text-xs); color: var(--text-muted); text-transform: uppercase;">Total a Pagar</div>
          <div style="font-size: var(--text-4xl); font-weight: 800; color: var(--accent);">${formatCurrency(totals.total, symbol)}</div>
          ${impPct > 0 ? `<div style="font-size: var(--text-xs); color: var(--text-muted); margin-top: 4px;">Incluye ${impNombre} de ${formatCurrency(totals.impuestoMonto, symbol)}</div>` : ''}
        </div>

        <div>
          <label style="margin-bottom: var(--space-2); display:block; font-size:var(--text-sm); color:var(--text-secondary)">Método de Pago</label>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(100px, 1fr)); gap: var(--space-2);">
            ${FORMAS_PAGO.map(f => `
            <div class="payment-option">
              <input type="radio" name="modal-pago" id="modal-pago-${f.value}" value="${f.value}" ${f.value === 'efectivo' ? 'checked' : ''} />
              <label for="modal-pago-${f.value}" style="padding: var(--space-2)"><i class="ph ${f.icon}"></i> ${f.label}</label>
            </div>`).join('')}
          </div>
        </div>

        <div id="modal-cash-section" style="background: var(--bg-dark); padding: var(--space-3); border-radius: var(--radius-md); border: 1px solid var(--border);">
          <div class="form-group" style="margin-bottom:var(--space-3)">
            <label for="modal-received">Monto recibido (${symbol})</label>
            <input type="number" id="modal-received" min="0" step="0.01" placeholder="0.00" style="font-size:var(--text-2xl);font-weight:700;text-align:right; color:white;" />
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; background:var(--success-light); padding:var(--space-2) var(--space-3); border-radius:var(--radius-sm); border:1px solid rgba(34,197,94,0.25);">
            <span style="color:var(--success); font-weight:500">Devuelta:</span>
            <span id="modal-change-amount" style="font-size:var(--text-xl); font-weight:700; color:var(--success)">${symbol} 0.00</span>
          </div>
        </div>

        <div class="form-group" style="position:relative">
          <label for="modal-customer" style="color:var(--text-secondary)">Cliente</label>
          <div class="search-input-wrap">
            <i class="ph ph-user"></i>
            <input type="text" id="modal-customer" placeholder="Buscar cliente o Consumidor Final..." autocomplete="off" />
          </div>
          <div id="modal-customer-dropdown" class="dropdown-list hidden"></div>
        </div>

        <div class="form-group">
          <label for="modal-notes" style="color:var(--text-secondary)">Notas / Observaciones</label>
          <textarea id="modal-notes" rows="2" placeholder="Opcional..."></textarea>
        </div>
      </div>
    `,
    buttons: [
      { label: 'Cancelar', class: 'btn-secondary', onClick: () => modal.close() },
      { label: 'Solo Guardar', class: 'btn-primary', id: 'modal-btn-save', onClick: () => saveInvoice(false, false) },
      { label: 'Cobrar e Imprimir', class: 'btn-accent', id: 'modal-btn-print', onClick: () => saveInvoice(true, false) }
    ]
  })

  const receivedInput = document.getElementById('modal-received')
  receivedInput?.addEventListener('input', (e) => {
    receivedAmount = parseFloat(e.target.value) || 0
    updateChange(totals.total)
  })

  document.querySelectorAll('[name="modal-pago"]').forEach(radio => {
    radio.addEventListener('change', () => {
      paymentMethod = radio.value
      const cashSection = document.getElementById('modal-cash-section')
      if (cashSection) cashSection.style.display = ['efectivo','combinado'].includes(radio.value) ? '' : 'none'
    })
  })

  const custInput = document.getElementById('modal-customer')
  const custDropdown = document.getElementById('modal-customer-dropdown')

  const loadDefCust = async () => {
    try {
      const { data } = await supabase.from('clientes').select('id, nombre').eq('es_consumidor_final', true).single()
      if (data) {
        selectedCustomer = data
        if (custInput) custInput.placeholder = `${data.nombre} (predeterminado)`
      }
    } catch {}
  }
  loadDefCust()

  let debounce
  custInput?.addEventListener('input', () => {
    clearTimeout(debounce)
    debounce = setTimeout(async () => {
      const query = custInput.value.trim()
      if (!query) { custDropdown.classList.add('hidden'); return }
      const { data: customers } = await supabase.from('clientes').select('id, nombre').ilike('nombre', `%${query}%`).eq('activo', true).limit(5)
      if (!customers?.length) { custDropdown.classList.add('hidden'); return }

      custDropdown.innerHTML = customers.map(c => `
        <div class="dropdown-item" data-cid="${c.id}">
          <div class="dropdown-item-name">${c.nombre}</div>
        </div>`).join('')
      custDropdown.classList.remove('hidden')

      custDropdown.querySelectorAll('[data-cid]').forEach(el => {
        el.addEventListener('click', () => {
          const c = customers.find(x => x.id === el.dataset.cid)
          if (c) {
            selectedCustomer = c
            custInput.value = c.nombre
            custDropdown.classList.add('hidden')
          }
        })
      })
    }, 250)
  })
}

// ============================================================
// GUARDAR FACTURA — RPC crear_factura
// ============================================================
async function saveInvoice(print = false, pdf = false) {
  if (currentItems.length === 0) {
    toast.error('Agrega al menos un producto.')
    return
  }

  const config  = getConfig()
  const impPct  = getTaxPct()
  const totals  = calcFacturaTotals(currentItems, impPct)
  const notes   = document.getElementById('modal-notes')?.value?.trim() || ''

  if (paymentMethod === 'efectivo' && receivedAmount > 0 && receivedAmount < totals.total) {
    toast.error('El monto recibido es menor al total.')
    return
  }

  // Bloquear botones
  const buttons = ['modal-btn-save','modal-btn-print']
  buttons.forEach(id => {
    const btn = document.getElementById(id)
    if (btn) { btn.disabled = true }
  })
  const saveBtn = document.getElementById('modal-btn-print') || document.getElementById('modal-btn-save')
  const origHTML = saveBtn?.innerHTML
  if (saveBtn) saveBtn.innerHTML = '<span class="spinner"></span> Guardando...'

  try {
    const p_items = currentItems.map((item, idx) => ({
      producto_id:          item.producto_id,
      producto_nombre:      item.producto_nombre,
      cantidad:             item.cantidad,
      precio_unitario:      item.precio_unitario,
      descuento_porcentaje: item.descuento_porcentaje,
      orden:                idx + 1,
    }))

    const { data: result, error } = await supabase.rpc('crear_factura', {
      p_cliente_id:      selectedCustomer?.id   || null,
      p_items,
      p_forma_pago:      paymentMethod,
      p_monto_recibido:  receivedAmount,
      p_notas:           notes,
      p_cotizacion_id:   null,
      p_usuario_id:      AppState.user.id,
    })

    if (error) throw error

    // result = { factura_id, numero, numero_b02, total, cambio }
    toast.success(`Factura ${result.numero} guardada correctamente`, '¡Listo!')
    modal.close()

    // Obtener datos completos para el ticket
    const facturaCompleta = await getFacturaCompleta(result.factura_id)

    if (print) {
      setTimeout(() => printTicket(facturaCompleta, config), 300)
    } else if (pdf) {
      downloadTicketPDF(facturaCompleta, config)
    } else {
      showPostSaveModal(facturaCompleta, config)
    }

    // Resetear
    resetState()
    showNewInvoice()
  } catch (err) {
    toast.error(parseSupabaseError(err), 'Error al guardar')
    buttons.forEach(id => { const btn = document.getElementById(id); if (btn) btn.disabled = false })
    if (saveBtn && origHTML) saveBtn.innerHTML = origHTML
  }
}

async function getFacturaCompleta(facturaId) {
  try {
    const { data } = await supabase
      .from('facturas')
      .select('*, factura_items(*), clientes(nombre, telefono)')
      .eq('id', facturaId)
      .single()
    return data
  } catch {
    return null
  }
}

// ============================================================
// MODAL POST-GUARDADO
// ============================================================
function showPostSaveModal(factura, config) {
  if (!factura) return
  const symbol = getSymbol()

  modal.open({
    title: `Factura ${factura.numero}`,
    size: 'sm',
    body: `
    <div style="text-align:center;padding:var(--space-4) 0">
      <div style="font-size:3rem;color:var(--success);margin-bottom:var(--space-3)">
        <i class="ph ph-check-circle"></i>
      </div>
      <div style="font-size:var(--text-2xl);font-weight:800;color:var(--accent);margin-bottom:var(--space-2)">
        ${formatCurrency(factura.total, symbol)}
      </div>
      <div style="color:var(--text-muted);font-size:var(--text-sm)">
        ${factura.cliente_nombre || 'Consumidor Final'} · ${getPagoLabel(factura.forma_pago)}
      </div>
      ${factura.cambio > 0 ? `
      <div style="margin-top:var(--space-3);font-size:var(--text-lg);color:var(--success);font-weight:600">
        Devuelta: ${formatCurrency(factura.cambio, symbol)}
      </div>` : ''}
      <div style="margin-top:var(--space-2);font-size:var(--text-xs);color:var(--text-muted);font-family:monospace">
        ${factura.numero_b02 || ''}
      </div>
    </div>`,
    buttons: [
      { label: 'Cerrar',          class: 'btn-secondary', onClick: () => modal.close() },
      { label: '🖨️ Imprimir',    class: 'btn btn-primary', onClick: () => { modal.close(); printTicket(factura, config) } },
      { label: '📄 PDF',          class: 'btn btn-accent',  onClick: () => { modal.close(); downloadTicketPDF(factura, config) } },
    ]
  })
}

// ============================================================
// HISTORIAL DE FACTURAS
// ============================================================
async function showInvoiceList() {
  setActiveTab('tab-list')
  const content = document.getElementById('billing-content')
  const config  = getConfig()
  const symbol  = config?.simbolo_moneda || 'RD$'

  content.innerHTML = `<div class="loading-screen" style="min-height:300px"><div class="spinner spinner-lg"></div></div>`

  const { data: facturas, error } = await supabase
    .from('facturas')
    .select('id, numero, numero_b02, total, estado, forma_pago, created_at, cliente_nombre, clientes(nombre)')
    .order('created_at', { ascending: false })
    .limit(100)

  if (error) { toast.error('Error al cargar facturas'); return }

  content.innerHTML = `
  <div class="filter-bar" style="margin-bottom:var(--space-4)">
    <div class="search-input-wrap" style="flex:1;max-width:350px">
      <i class="ph ph-magnifying-glass"></i>
      <input type="text" id="invoice-search" placeholder="Buscar número, cliente..." />
    </div>
    <select id="invoice-status-filter" style="width:160px">
      <option value="">Todos los estados</option>
      <option value="activa">Activas</option>
      <option value="anulada">Anuladas</option>
    </select>
  </div>

  <div class="table-container">
    <table>
      <thead>
        <tr>
          <th>Número</th>
          <th>Control B02</th>
          <th>Cliente</th>
          <th>Pago</th>
          <th class="text-right">Total</th>
          <th>Estado</th>
          <th>Fecha</th>
          <th class="text-right">Acciones</th>
        </tr>
      </thead>
      <tbody id="invoice-table-body">
        ${renderInvoiceRows(facturas || [], symbol, config)}
      </tbody>
    </table>
  </div>`

  attachInvoiceListEvents(facturas || [], config)

  // Búsqueda local
  let allRows = facturas || []
  let filterStatus = ''
  let filterSearch = ''

  const rebuildTable = () => {
    let filtered = allRows
    if (filterStatus) filtered = filtered.filter(f => f.estado === filterStatus)
    if (filterSearch) {
      const q = filterSearch.toLowerCase()
      filtered = filtered.filter(f =>
        (f.numero || '').toLowerCase().includes(q) ||
        (f.numero_b02 || '').toLowerCase().includes(q) ||
        (f.cliente_nombre || '').toLowerCase().includes(q)
      )
    }
    document.getElementById('invoice-table-body').innerHTML = renderInvoiceRows(filtered, symbol, config)
    attachInvoiceListEvents(filtered, config)
  }

  document.getElementById('invoice-search')?.addEventListener('input', (e) => {
    filterSearch = e.target.value.trim()
    rebuildTable()
  })
  document.getElementById('invoice-status-filter')?.addEventListener('change', (e) => {
    filterStatus = e.target.value
    rebuildTable()
  })
}

function renderInvoiceRows(facturas, symbol, config) {
  if (!facturas.length) return `<tr><td colspan="8" class="text-center" style="padding:2rem;color:var(--text-muted)">Sin facturas</td></tr>`
  return facturas.map(f => {
    const estado = getEstadoBadge(f.estado)
    const clienteNombre = f.clientes?.nombre || f.cliente_nombre || 'Consumidor Final'
    return `
    <tr>
      <td data-label="Número" style="font-weight:var(--font-semibold);font-family:monospace">${f.numero}</td>
      <td data-label="Control B02" style="font-family:monospace;font-size:var(--text-xs);color:var(--text-muted)">${f.numero_b02 || '—'}</td>
      <td data-label="Cliente">${clienteNombre}</td>
      <td data-label="Pago">${getPagoLabel(f.forma_pago)}</td>
      <td data-label="Total" class="text-right" style="font-weight:600;color:var(--accent)">${formatCurrency(f.total, symbol)}</td>
      <td data-label="Estado"><span class="badge ${estado.class}">${estado.label}</span></td>
      <td data-label="Fecha" style="font-size:var(--text-xs);color:var(--text-muted)">${formatDate(f.created_at, true)}</td>
      <td data-label="Acciones">
        <div class="td-actions">
          <button class="btn btn-icon btn-ghost btn-sm" data-reprint="${f.id}" title="Imprimir">
            <i class="ph ph-printer"></i>
          </button>
          <button class="btn btn-icon btn-ghost btn-sm" data-pdf="${f.id}" title="PDF">
            <i class="ph ph-file-pdf"></i>
          </button>
          ${f.estado === 'activa' ? `
          <button class="btn btn-icon btn-ghost btn-sm" data-cancel="${f.id}" title="Anular" style="color:var(--danger)">
            <i class="ph ph-x-circle"></i>
          </button>` : ''}
        </div>
      </td>
    </tr>`
  }).join('')
}

function attachInvoiceListEvents(facturas, config) {
  document.querySelectorAll('[data-reprint]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const f = await getFacturaCompleta(btn.dataset.reprint)
      if (f) printTicket(f, config)
    })
  })
  document.querySelectorAll('[data-pdf]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const f = await getFacturaCompleta(btn.dataset.pdf)
      if (f) downloadTicketPDF(f, config)
    })
  })
  document.querySelectorAll('[data-cancel]').forEach(btn => {
    btn.addEventListener('click', () => {
      const f = facturas.find(x => x.id === btn.dataset.cancel)
      if (f) confirmCancelInvoice(f)
    })
  })
}

// ============================================================
// ANULAR FACTURA — RPC anular_factura
// ============================================================
function confirmCancelInvoice(factura) {
  modal.prompt(
    'Motivo de anulación',
    async (motivo) => {
      try {
        const { error } = await supabase.rpc('anular_factura', {
          p_factura_id: factura.id,
          p_motivo:     motivo,
          p_usuario_id: AppState.user.id,
        })
        if (error) throw error
        toast.success(`Factura ${factura.numero} anulada`)
        showInvoiceList()
      } catch (err) {
        toast.error(parseSupabaseError(err), 'Error al anular')
      }
    },
    { title: `Anular Factura ${factura.numero}`, placeholder: 'Ej: Error en precio, producto incorrecto...' }
  )
}

// ============================================================
// HELPER
// ============================================================
function setActiveTab(tabId) {
  document.querySelectorAll('.tab-btn').forEach(t => t.classList.remove('active'))
  document.getElementById(tabId)?.classList.add('active')
}
