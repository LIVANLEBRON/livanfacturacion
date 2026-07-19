// src/pages/billing.js
// Módulo de Facturación — Conectado a Supabase
// RPC: crear_factura, anular_factura | numero_b02 lo genera Supabase

import { AppState } from '../main.js'
import { supabase, parseSupabaseError } from '../supabase.js?v=20260718-1'
import {
  formatCurrency, formatDate, calcImporte, calcFacturaTotals,
  round2, getPagoLabel, FORMAS_PAGO, getEstadoBadge, genId, todayISO
} from '../utils/formatting.js'
import toast from '../components/toast.js'
import modal from '../components/modal.js'
import { initProductSearch, productSearchHTML } from '../components/product-search.js'
import { printTicket, downloadTicketPDF } from '../utils/print.js'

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
<div class="grid gap-6" style="grid-template-columns:1fr 340px;align-items:start;">

  <div style="display:flex;flex-direction:column;gap:var(--space-4)">
    ${productSearchHTML('billing-product-search')}

    <div>
      <div class="section-header">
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
    </div>

    <div class="card">
      <div class="form-row">
        <div class="form-group" style="position:relative">
          <label for="billing-customer">Cliente</label>
          <div class="search-input-wrap">
            <i class="ph ph-user"></i>
            <input type="text" id="billing-customer" placeholder="Buscar cliente o Consumidor Final..." autocomplete="off" />
          </div>
          <div id="customer-dropdown" class="dropdown-list hidden"></div>
        </div>
        <div class="form-group">
          <label for="billing-notes">Notas</label>
          <textarea id="billing-notes" rows="2" placeholder="Notas adicionales..."></textarea>
        </div>
      </div>
    </div>
  </div>

  <div style="display:flex;flex-direction:column;gap:var(--space-4);position:sticky;top:calc(var(--topbar-height) + var(--space-4))">
    <div class="totals-panel">
      <div class="total-row">
        <span class="label">Subtotal:</span>
        <span class="value" id="total-subtotal">${symbol} 0.00</span>
      </div>
      <div class="total-row">
        <span class="label">Descuento:</span>
        <span class="value discount" id="total-discount">- ${symbol} 0.00</span>
      </div>
      ${impPct > 0 ? `
      <div class="total-row">
        <span class="label">${impNombre} (${impPct}%):</span>
        <span class="value tax" id="total-tax">${symbol} 0.00</span>
      </div>` : ''}
      <div class="total-row total-grand">
        <span>TOTAL</span>
        <span id="total-grand" style="color:var(--accent)">${symbol} 0.00</span>
      </div>
    </div>

    <div class="card" style="padding:var(--space-4)">
      <div class="section-title" style="margin-bottom:var(--space-3);font-size:var(--text-sm)">
        <i class="ph ph-credit-card"></i> Forma de pago
      </div>
      <div id="payment-methods">
        ${FORMAS_PAGO.map(f => `
        <div class="payment-option">
          <input type="radio" name="pago" id="pago-${f.value}" value="${f.value}" ${f.value === 'efectivo' ? 'checked' : ''} />
          <label for="pago-${f.value}"><i class="ph ${f.icon}"></i> ${f.label}</label>
        </div>`).join('')}
      </div>
    </div>

    <div class="card" id="cash-section" style="padding:var(--space-4)">
      <div class="form-group" style="margin-bottom:var(--space-3)">
        <label for="received-amount">Monto recibido (${symbol})</label>
        <input type="number" id="received-amount" min="0" step="0.01" placeholder="0.00"
          style="font-size:var(--text-xl);font-weight:700;text-align:right" />
      </div>
      <div class="change-display">
        <span class="label"><i class="ph ph-arrows-counter-clockwise"></i> Devuelta:</span>
        <span class="amount" id="change-amount">${symbol} 0.00</span>
      </div>
    </div>

    <div style="display:flex;flex-direction:column;gap:var(--space-2)">
      <button class="btn btn-accent btn-lg btn-full" id="btn-save-print">
        <i class="ph ph-printer"></i> Guardar e Imprimir
      </button>
      <button class="btn btn-primary btn-full" id="btn-save-only">
        <i class="ph ph-floppy-disk"></i> Solo Guardar
      </button>
      <button class="btn btn-secondary btn-full" id="btn-save-pdf">
        <i class="ph ph-file-pdf"></i> Descargar PDF
      </button>
    </div>
  </div>
</div>`

  initProductSearch({ containerId: 'billing-product-search', symbol, onSelect: addProductToInvoice })
  setupCustomerSearch()
  setupBillingEvents()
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
  <div class="invoice-lines">
    <div class="invoice-line invoice-line-header">
      <span>Producto</span>
      <span style="text-align:center">Cant.</span>
      <span style="text-align:right">Precio</span>
      <span style="text-align:right">Desc.%</span>
      <span style="text-align:right">Importe</span>
      <span></span>
    </div>
    ${currentItems.map(item => `
    <div class="invoice-line" data-item-id="${item._id}">
      <div>
        <div class="invoice-line-name">${item.producto_nombre}</div>
        ${item.producto_codigo ? `<div class="invoice-line-code">${item.producto_codigo}</div>` : ''}
      </div>
      <input class="invoice-line-input" type="number" value="${item.cantidad}" min="0.01" style="text-align:center"
        data-field="cantidad" data-item="${item._id}" />
      <input class="invoice-line-input" type="number" value="${item.precio_unitario}" min="0" step="0.01" style="text-align:right"
        data-field="precio_unitario" data-item="${item._id}" />
      <input class="invoice-line-input" type="number" value="${item.descuento_porcentaje}" min="0" max="100" style="text-align:right"
        data-field="descuento_porcentaje" data-item="${item._id}" />
      <div class="invoice-line-amount">${formatCurrency(item.importe, symbol)}</div>
      <button class="invoice-line-delete" data-delete-item="${item._id}" title="Quitar">
        <i class="ph ph-x-circle"></i>
      </button>
    </div>`).join('')}
  </div>`

  // Inputs
  container.querySelectorAll('.invoice-line-input').forEach(input => {
    input.addEventListener('change', () => {
      const item = currentItems.find(i => i._id === input.dataset.item)
      if (!item) return
      item[input.dataset.field] = parseFloat(input.value) || 0
      // Verificar stock
      if (input.dataset.field === 'cantidad' && !getConfig()?.permitir_inventario_negativo) {
        if (item.cantidad > item.stock_disponible) {
          toast.warning(`Solo hay ${item.stock_disponible} ${item.unidad_medida} en stock.`)
          item.cantidad = item.stock_disponible
          input.value = item.stock_disponible
        }
      }
      item.importe      = calcImporte(item.cantidad, item.precio_unitario, item.descuento_porcentaje)
      item.descuento_monto = item.cantidad * item.precio_unitario * item.descuento_porcentaje / 100
      const amountEl = container.querySelector(`[data-item-id="${item._id}"] .invoice-line-amount`)
      if (amountEl) amountEl.textContent = formatCurrency(item.importe, getSymbol())
      updateTotals()
    })
  })

  container.querySelectorAll('[data-delete-item]').forEach(btn => {
    btn.addEventListener('click', () => {
      currentItems = currentItems.filter(i => i._id !== btn.dataset.deleteItem)
      renderInvoiceLines()
      updateTotals()
    })
  })
}

// ============================================================
// TOTALES
// ============================================================
function updateTotals() {
  const symbol = getSymbol()
  const impPct = getTaxPct()
  const totals = calcFacturaTotals(currentItems, impPct)

  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v }
  set('total-subtotal', formatCurrency(totals.subtotal, symbol))
  set('total-discount', `- ${formatCurrency(totals.descuentoTotal, symbol)}`)
  set('total-tax', formatCurrency(totals.impuestoMonto, symbol))
  set('total-grand', formatCurrency(totals.total, symbol))
  updateChange(totals.total)
}

function updateChange(total) {
  const symbol   = getSymbol()
  const change   = receivedAmount - total
  const changeEl = document.getElementById('change-amount')
  if (changeEl) {
    changeEl.textContent = receivedAmount > 0 ? formatCurrency(Math.max(0, change), symbol) : `${symbol} 0.00`
    changeEl.style.color = (change < 0 && receivedAmount > 0) ? 'var(--danger)' : 'var(--success)'
  }
}

// ============================================================
// BUSCAR CLIENTE
// ============================================================
function setupCustomerSearch() {
  const input    = document.getElementById('billing-customer')
  const dropdown = document.getElementById('customer-dropdown')
  if (!input || !dropdown) return

  // Cargar consumidor final por defecto
  loadDefaultCustomer()

  let debounce
  input.addEventListener('input', () => {
    clearTimeout(debounce)
    debounce = setTimeout(() => searchCustomers(input.value.trim()), 250)
  })

  document.addEventListener('click', (e) => {
    if (!input.closest('[style*="relative"]')?.contains(e.target)) dropdown.classList.add('hidden')
  })
}

async function loadDefaultCustomer() {
  try {
    const { data } = await supabase
      .from('clientes')
      .select('id, nombre, telefono, documento')
      .eq('es_consumidor_final', true)
      .single()
    if (data) {
      selectedCustomer = data
      const input = document.getElementById('billing-customer')
      if (input) input.placeholder = `${data.nombre} (predeterminado)`
    }
  } catch {}
}

async function searchCustomers(query) {
  const dropdown = document.getElementById('customer-dropdown')
  if (!dropdown) return
  if (!query) { dropdown.classList.add('hidden'); return }

  const { data: customers } = await supabase
    .from('clientes')
    .select('id, nombre, telefono, documento, es_consumidor_final')
    .or(`nombre.ilike.%${query}%,telefono.ilike.%${query}%,documento.ilike.%${query}%`)
    .eq('activo', true)
    .limit(8)

  if (!customers?.length) { dropdown.classList.add('hidden'); return }

  dropdown.innerHTML = customers.map(c => `
  <div class="dropdown-item" data-cid="${c.id}">
    <div>
      <div class="dropdown-item-name">${c.nombre}</div>
      <div class="dropdown-item-detail">${c.telefono || ''} ${c.documento ? '· ' + c.documento : ''}</div>
    </div>
    ${c.es_consumidor_final ? '<span class="badge badge-gray">Predeterminado</span>' : ''}
  </div>`).join('')

  dropdown.classList.remove('hidden')
  dropdown.querySelectorAll('[data-cid]').forEach(el => {
    el.addEventListener('click', () => {
      const c = customers.find(x => x.id === el.dataset.cid)
      if (c) {
        selectedCustomer = c
        const input = document.getElementById('billing-customer')
        if (input) input.value = c.nombre
        dropdown.classList.add('hidden')
      }
    })
  })
}

// ============================================================
// EVENTOS DEL MÓDULO
// ============================================================
function setupBillingEvents() {
  document.getElementById('btn-clear-items')?.addEventListener('click', () => {
    if (currentItems.length === 0) return
    modal.confirm('¿Limpiar todos los productos?', () => {
      currentItems = []
      renderInvoiceLines()
      updateTotals()
    }, { confirmText: 'Limpiar', confirmClass: 'btn-danger' })
  })

  document.querySelectorAll('[name="pago"]').forEach(radio => {
    radio.addEventListener('change', () => {
      paymentMethod = radio.value
      const cashSection = document.getElementById('cash-section')
      if (cashSection) cashSection.style.display = ['efectivo','combinado'].includes(radio.value) ? '' : 'none'
    })
  })

  document.getElementById('received-amount')?.addEventListener('input', (e) => {
    receivedAmount = parseFloat(e.target.value) || 0
    updateChange(calcFacturaTotals(currentItems, getTaxPct()).total)
  })

  document.getElementById('btn-save-print')?.addEventListener('click', () => saveInvoice(true, false))
  document.getElementById('btn-save-only')?.addEventListener('click', () => saveInvoice(false, false))
  document.getElementById('btn-save-pdf')?.addEventListener('click', () => saveInvoice(false, true))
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
  const notes   = document.getElementById('billing-notes')?.value?.trim() || ''

  if (paymentMethod === 'efectivo' && receivedAmount > 0 && receivedAmount < totals.total) {
    toast.error('El monto recibido es menor al total.')
    return
  }

  // Bloquear botones
  const buttons = ['btn-save-print','btn-save-only','btn-save-pdf']
  buttons.forEach(id => {
    const btn = document.getElementById(id)
    if (btn) { btn.disabled = true }
  })
  const saveBtn = document.getElementById('btn-save-print')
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
      <td style="font-weight:var(--font-semibold);font-family:monospace">${f.numero}</td>
      <td style="font-family:monospace;font-size:var(--text-xs);color:var(--text-muted)">${f.numero_b02 || '—'}</td>
      <td>${clienteNombre}</td>
      <td>${getPagoLabel(f.forma_pago)}</td>
      <td class="text-right" style="font-weight:600;color:var(--accent)">${formatCurrency(f.total, symbol)}</td>
      <td><span class="badge ${estado.class}">${estado.label}</span></td>
      <td style="font-size:var(--text-xs);color:var(--text-muted)">${formatDate(f.created_at, true)}</td>
      <td>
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
