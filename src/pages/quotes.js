// src/pages/quotes.js
// Módulo de Cotizaciones — Conectado a Supabase
// RPCs: crear_cotizacion, convertir_cotizacion_a_factura

import { AppState } from '../main.js'
import { supabase, parseSupabaseError } from '../supabase.js?v=20260718-2'
import {
  formatCurrency, formatDate, formatDateShort, calcImporte,
  calcFacturaTotals, genId, todayISO, futureDateISO,
  FORMAS_PAGO, getEstadoBadge, ESTADOS_COTIZACION
} from '../utils/formatting.js'
import toast from '../components/toast.js'
import modal from '../components/modal.js'
import { initProductSearch, productSearchHTML } from '../components/product-search.js'
import { printTicket, downloadTicketPDF } from '../utils/print.js?v=20260718-3'

let currentItems     = []
let selectedCustomer = null

const getConfig = () => AppState.config
const getSymbol = () => getConfig()?.simbolo_moneda || 'RD$'

// ============================================================
// RENDER PRINCIPAL
// ============================================================
export async function renderQuotes() {
  const content = document.getElementById('page-content')
  content.innerHTML = `
<div style="animation:fadeInUp 0.4s ease">
  <div class="page-header">
    <div class="page-header-left">
      <h1 class="page-title">Cotizaciones</h1>
    </div>
    <div class="page-header-actions">
      <div class="tabs" style="border-bottom:none;margin-bottom:0">
        <button class="tab-btn" id="tab-new-quote"><i class="ph ph-plus-circle"></i> Nueva Cotización</button>
        <button class="tab-btn active" id="tab-list-quotes"><i class="ph ph-list-bullets"></i> Historial</button>
      </div>
    </div>
  </div>
  <div id="quotes-content"></div>
</div>`

  document.getElementById('tab-new-quote')?.addEventListener('click', () => showNewQuote())
  document.getElementById('tab-list-quotes')?.addEventListener('click', () => showQuoteList())
  showQuoteList()
}

// ============================================================
// HISTORIAL
// ============================================================
async function showQuoteList() {
  setActiveTab('tab-list-quotes')
  const content = document.getElementById('quotes-content')
  const symbol  = getSymbol()

  content.innerHTML = `<div class="loading-screen" style="min-height:300px"><div class="spinner spinner-lg"></div></div>`

  const { data: cotizaciones, error } = await supabase
    .from('cotizaciones')
    .select('id, numero, total, estado, cliente_nombre, fecha_vencimiento, created_at, clientes(nombre)')
    .order('created_at', { ascending: false })
    .limit(100)

  if (error) { toast.error('Error al cargar cotizaciones'); return }

  if (!cotizaciones?.length) {
    content.innerHTML = `
    <div class="empty-state">
      <div class="empty-state-icon"><i class="ph ph-files"></i></div>
      <h3>Sin cotizaciones</h3>
      <p>Crea tu primera cotización para comenzar.</p>
      <button class="btn btn-accent" id="btn-first-quote">
        <i class="ph ph-plus"></i> Nueva Cotización
      </button>
    </div>`
    document.getElementById('btn-first-quote')?.addEventListener('click', () => showNewQuote())
    return
  }

  content.innerHTML = `
  <div class="filter-bar" style="margin-bottom:var(--space-4)">
    <div class="search-input-wrap" style="flex:1;max-width:350px">
      <i class="ph ph-magnifying-glass"></i>
      <input type="text" id="quote-search" placeholder="Buscar cotización, cliente..." />
    </div>
    <select id="quote-status-filter" style="width:180px">
      <option value="">Todos los estados</option>
      ${Object.entries(ESTADOS_COTIZACION).map(([k,v]) => `<option value="${k}">${v.label}</option>`).join('')}
    </select>
  </div>

  <div class="table-container">
    <table>
      <thead>
        <tr>
          <th>Número</th>
          <th>Cliente</th>
          <th class="text-right">Total</th>
          <th>Estado</th>
          <th>Vencimiento</th>
          <th>Fecha</th>
          <th class="text-right">Acciones</th>
        </tr>
      </thead>
      <tbody id="quote-table-body">
        ${renderQuoteRows(cotizaciones, symbol)}
      </tbody>
    </table>
  </div>`

  attachQuoteEvents(cotizaciones)

  // Filtro local
  let allRows = cotizaciones
  let fStatus = '', fSearch = ''
  const rebuildQuotes = () => {
    let filtered = allRows
    if (fStatus) filtered = filtered.filter(c => c.estado === fStatus)
    if (fSearch) {
      const q = fSearch.toLowerCase()
      filtered = filtered.filter(c =>
        (c.numero || '').toLowerCase().includes(q) ||
        (c.cliente_nombre || '').toLowerCase().includes(q)
      )
    }
    document.getElementById('quote-table-body').innerHTML = renderQuoteRows(filtered, symbol)
    attachQuoteEvents(filtered)
  }
  document.getElementById('quote-search')?.addEventListener('input', (e) => { fSearch = e.target.value.trim(); rebuildQuotes() })
  document.getElementById('quote-status-filter')?.addEventListener('change', (e) => { fStatus = e.target.value; rebuildQuotes() })
}

function renderQuoteRows(cotizaciones, symbol) {
  if (!cotizaciones.length) return `<tr><td colspan="7" class="text-center" style="padding:2rem;color:var(--text-muted)">Sin cotizaciones</td></tr>`
  return cotizaciones.map(c => {
    const estado     = getEstadoBadge(c.estado, 'cotizacion')
    const clienteNom = c.clientes?.nombre || c.cliente_nombre || '—'
    const isExpired  = c.fecha_vencimiento && new Date(c.fecha_vencimiento) < new Date() && !['convertida','rechazada'].includes(c.estado)
    return `
    <tr>
      <td data-label="No." style="font-weight:600;font-family:monospace">${c.numero}</td>
      <td data-label="Cliente">${clienteNom}</td>
      <td data-label="Total" class="text-right" style="font-weight:600;color:var(--accent)">${formatCurrency(c.total, symbol)}</td>
      <td data-label="Estado"><span class="badge ${estado.class}">${estado.label}</span></td>
      <td data-label="Vence" style="color:${isExpired ? 'var(--danger)' : 'var(--text-muted)'}">
        ${c.fecha_vencimiento ? formatDateShort(c.fecha_vencimiento) : '—'}
        ${isExpired ? '<span style="font-size:9px"> (Vencida)</span>' : ''}
      </td>
      <td data-label="Fecha" style="font-size:var(--text-xs);color:var(--text-muted)">${formatDate(c.created_at, false)}</td>
      <td data-label="Acciones">
        <div class="td-actions">
          ${!['convertida'].includes(c.estado) ? `
          <button class="btn btn-icon btn-ghost btn-sm" data-edit-q="${c.id}" title="Editar">
            <i class="ph ph-pencil-simple"></i>
          </button>` : ''}
          <button class="btn btn-icon btn-ghost btn-sm" data-print-q="${c.id}" title="Imprimir">
            <i class="ph ph-printer"></i>
          </button>
          ${!['convertida','rechazada'].includes(c.estado) ? `
          <button class="btn btn-sm btn-accent" data-convert-q="${c.id}">
            <i class="ph ph-arrow-right"></i> Facturar
          </button>` : ''}
          <button class="btn btn-icon btn-ghost btn-sm" data-status-q="${c.id}" title="Cambiar estado">
            <i class="ph ph-arrows-counter-clockwise"></i>
          </button>
        </div>
      </td>
    </tr>`
  }).join('')
}

function attachQuoteEvents(cotizaciones) {
  const config = getConfig()

  document.querySelectorAll('[data-edit-q]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const c = cotizaciones.find(x => x.id === btn.dataset.editQ)
      if (c) showNewQuote(await loadQuoteWithItems(c.id))
    })
  })
  document.querySelectorAll('[data-print-q]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const q = await loadQuoteWithItems(btn.dataset.printQ)
      if (q) printTicket(q, config, 'cotizacion')
    })
  })
  document.querySelectorAll('[data-convert-q]').forEach(btn => {
    btn.addEventListener('click', () => {
      const c = cotizaciones.find(x => x.id === btn.dataset.convertQ)
      if (c) confirmConvertToInvoice(c)
    })
  })
  document.querySelectorAll('[data-status-q]').forEach(btn => {
    btn.addEventListener('click', () => {
      const c = cotizaciones.find(x => x.id === btn.dataset.statusQ)
      if (c) showChangeStatusModal(c)
    })
  })
}

async function loadQuoteWithItems(quoteId) {
  try {
    const { data } = await supabase
      .from('cotizaciones')
      .select('*, cotizacion_items(*), clientes(nombre, telefono)')
      .eq('id', quoteId)
      .single()
    return data
  } catch { return null }
}

// ============================================================
// NUEVA / EDITAR COTIZACIÓN
// ============================================================
function showNewQuote(quote = null) {
  const isEdit = !!quote
  setActiveTab('tab-new-quote')

  currentItems = isEdit
    ? (quote.cotizacion_items || []).map(i => ({ ...i, _id: genId() }))
    : []
  selectedCustomer = null

  const symbol = getSymbol()

  document.getElementById('quotes-content').innerHTML = `
<div class="layout-with-sidebar">

  <div style="display:flex;flex-direction:column;gap:var(--space-4)">
    ${productSearchHTML('quote-product-search')}

    <div>
      <div class="section-header">
        <div class="section-title"><i class="ph ph-list-numbers"></i> Productos</div>
        <button class="btn btn-ghost btn-sm" id="btn-add-custom">
          <i class="ph ph-plus-circle"></i> Producto personalizado
        </button>
      </div>
      <div id="quote-lines-container">
        ${currentItems.length === 0 ? `
        <div class="empty-state" style="padding:var(--space-6)">
          <div class="empty-state-icon"><i class="ph ph-files"></i></div>
          <p>Agrega productos a la cotización</p>
        </div>` : ''}
      </div>
    </div>

    <div class="card">
      <div class="form-row">
        <div class="form-group" style="position:relative">
          <label for="quote-customer">Cliente</label>
          <input type="text" id="quote-customer" placeholder="Buscar cliente..."
            value="${quote?.clientes?.nombre || quote?.cliente_nombre || ''}" autocomplete="off" />
          <div id="quote-customer-dropdown" class="dropdown-list hidden"></div>
        </div>
        <div class="form-group">
          <label for="quote-expiry">Fecha de vencimiento</label>
          <input type="date" id="quote-expiry" value="${quote?.fecha_vencimiento || futureDateISO(30)}" min="${todayISO()}" />
        </div>
      </div>
      <div class="form-group" style="margin-top:var(--space-3)">
        <label for="quote-notes">Notas</label>
        <textarea id="quote-notes" rows="2" placeholder="Condiciones, observaciones...">${quote?.notas || ''}</textarea>
      </div>
    </div>
  </div>

  <div style="display:flex;flex-direction:column;gap:var(--space-4);position:sticky;top:calc(var(--topbar-height) + var(--space-4))">
    <div class="totals-panel">
      <div class="total-row">
        <span class="label">Subtotal:</span>
        <span class="value" id="qtotal-sub">${symbol} 0.00</span>
      </div>
      <div class="total-row">
        <span class="label">Descuento:</span>
        <span class="value discount" id="qtotal-disc">- ${symbol} 0.00</span>
      </div>
      <div class="total-row total-grand">
        <span>TOTAL</span>
        <span id="qtotal-grand" style="color:var(--accent)">${symbol} 0.00</span>
      </div>
    </div>

    <div style="display:flex;flex-direction:column;gap:var(--space-2)">
      <button class="btn btn-accent btn-full" id="btn-save-quote">
        <i class="ph ph-floppy-disk"></i> ${isEdit ? 'Actualizar Cotización' : 'Guardar Cotización'}
      </button>
      <button class="btn btn-primary btn-full" id="btn-save-print-quote">
        <i class="ph ph-printer"></i> Guardar e Imprimir
      </button>
      <button class="btn btn-secondary btn-full" id="btn-cancel-quote">
        <i class="ph ph-x"></i> Cancelar
      </button>
    </div>
  </div>
</div>`

  initProductSearch({ containerId: 'quote-product-search', symbol, onSelect: (p) => addToQuote(p) })
  if (currentItems.length > 0) { renderQuoteLines(); updateQuoteTotals() }
  setupQuoteEvents(quote)
  setupQuoteCustomerSearch()
}

function addToQuote(product, custom = false) {
  if (custom) {
    currentItems.push({
      _id: genId(), producto_id: null,
      producto_nombre: product.nombre, producto_codigo: product.codigo || '',
      cantidad: 1, precio_unitario: product.precio || 0,
      descuento_porcentaje: 0, descuento_monto: 0,
      importe: product.precio || 0, es_personalizado: true,
    })
  } else {
    const ex = currentItems.find(i => i.producto_id === product.id)
    if (ex) {
      ex.cantidad += 1
      ex.importe = calcImporte(ex.cantidad, ex.precio_unitario, ex.descuento_porcentaje)
    } else {
      currentItems.push({
        _id: genId(), producto_id: product.id,
        producto_nombre: product.nombre, producto_codigo: product.codigo || '',
        cantidad: 1, precio_unitario: product.precio_venta,
        descuento_porcentaje: 0, descuento_monto: 0,
        importe: product.precio_venta, es_personalizado: false,
      })
    }
  }
  renderQuoteLines()
  updateQuoteTotals()
}

function renderQuoteLines() {
  const container = document.getElementById('quote-lines-container')
  if (!container) return
  const symbol = getSymbol()

  if (currentItems.length === 0) {
    container.innerHTML = `<div class="empty-state" style="padding:var(--space-6)"><div class="empty-state-icon"><i class="ph ph-files"></i></div><p>Agrega productos</p></div>`
    return
  }

  container.innerHTML = `
  <div class="invoice-lines">
    <div class="invoice-line invoice-line-header">
      <span>Producto</span><span style="text-align:center">Cant.</span>
      <span style="text-align:right">Precio</span><span style="text-align:right">Desc.%</span>
      <span style="text-align:right">Importe</span><span></span>
    </div>
    ${currentItems.map(item => `
    <div class="invoice-line" data-item-id="${item._id}">
      <div>
        <div class="invoice-line-name">${item.producto_nombre}
          ${item.es_personalizado ? '<span class="badge badge-gray" style="font-size:9px;margin-left:4px">Custom</span>' : ''}
        </div>
        ${item.producto_codigo ? `<div class="invoice-line-code">${item.producto_codigo}</div>` : ''}
      </div>
      <input class="invoice-line-input" type="number" value="${item.cantidad}" min="0.01" style="text-align:center"
        data-field="cantidad" data-item="${item._id}" />
      <input class="invoice-line-input" type="number" value="${item.precio_unitario}" min="0" step="0.01" style="text-align:right"
        data-field="precio_unitario" data-item="${item._id}" />
      <input class="invoice-line-input" type="number" value="${item.descuento_porcentaje}" min="0" max="100" style="text-align:right"
        data-field="descuento_porcentaje" data-item="${item._id}" />
      <div class="invoice-line-amount">${formatCurrency(item.importe, symbol)}</div>
      <button class="invoice-line-delete" data-delete-item="${item._id}"><i class="ph ph-x-circle"></i></button>
    </div>`).join('')}
  </div>`

  container.querySelectorAll('.invoice-line-input').forEach(input => {
    input.addEventListener('change', () => {
      const item = currentItems.find(i => i._id === input.dataset.item)
      if (!item) return
      item[input.dataset.field] = parseFloat(input.value) || 0
      item.importe = calcImporte(item.cantidad, item.precio_unitario, item.descuento_porcentaje)
      const el = container.querySelector(`[data-item-id="${item._id}"] .invoice-line-amount`)
      if (el) el.textContent = formatCurrency(item.importe, getSymbol())
      updateQuoteTotals()
    })
  })
  container.querySelectorAll('[data-delete-item]').forEach(btn => {
    btn.addEventListener('click', () => {
      currentItems = currentItems.filter(i => i._id !== btn.dataset.deleteItem)
      renderQuoteLines()
      updateQuoteTotals()
    })
  })
}

function updateQuoteTotals() {
  const symbol = getSymbol()
  const totals = calcFacturaTotals(currentItems, 0)
  const s = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v }
  s('qtotal-sub',  formatCurrency(totals.subtotal, symbol))
  s('qtotal-disc', `- ${formatCurrency(totals.descuentoTotal, symbol)}`)
  s('qtotal-grand', formatCurrency(totals.total, symbol))
}

function setupQuoteCustomerSearch() {
  const input    = document.getElementById('quote-customer')
  const dropdown = document.getElementById('quote-customer-dropdown')
  if (!input || !dropdown) return

  let debounce
  input.addEventListener('input', () => {
    clearTimeout(debounce)
    debounce = setTimeout(async () => {
      const query = input.value.trim()
      if (!query) { dropdown.classList.add('hidden'); return }
      const { data } = await supabase
        .from('clientes')
        .select('id, nombre, telefono, documento')
        .or(`nombre.ilike.%${query}%,telefono.ilike.%${query}%`)
        .eq('activo', true).limit(6)
      if (!data?.length) { dropdown.classList.add('hidden'); return }
      dropdown.innerHTML = data.map(c => `
      <div class="dropdown-item" data-qcid="${c.id}">
        <div class="dropdown-item-name">${c.nombre}</div>
        <div class="dropdown-item-detail">${c.telefono || ''}</div>
      </div>`).join('')
      dropdown.classList.remove('hidden')
      dropdown.querySelectorAll('[data-qcid]').forEach(el => {
        el.addEventListener('click', () => {
          selectedCustomer = data.find(c => c.id === el.dataset.qcid)
          input.value = selectedCustomer?.nombre || ''
          dropdown.classList.add('hidden')
        })
      })
    }, 250)
  })
  document.addEventListener('click', (e) => { if (!input.contains(e.target)) dropdown.classList.add('hidden') })
}

function setupQuoteEvents(quote) {
  document.getElementById('btn-save-quote')?.addEventListener('click', () => saveQuote(quote?.id, false))
  document.getElementById('btn-save-print-quote')?.addEventListener('click', () => saveQuote(quote?.id, true))
  document.getElementById('btn-cancel-quote')?.addEventListener('click', () => showQuoteList())

  document.getElementById('btn-add-custom')?.addEventListener('click', () => {
    modal.open({
      title: 'Producto personalizado',
      size: 'sm',
      body: `
      <form id="custom-product-form">
        <div class="form-group" style="margin-bottom:var(--space-3)">
          <label class="required">Descripción</label>
          <input type="text" id="custom-nombre" placeholder="Ej: Servicio de instalación" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Código (opcional)</label>
            <input type="text" id="custom-codigo" placeholder="SRV-001" />
          </div>
          <div class="form-group">
            <label>Precio</label>
            <input type="number" id="custom-precio" min="0" step="0.01" placeholder="0.00" />
          </div>
        </div>
      </form>`,
      buttons: [
        { label: 'Cancelar', class: 'btn-secondary', onClick: () => modal.close() },
        { label: 'Agregar', class: 'btn btn-accent', onClick: () => {
          const nombre = document.getElementById('custom-nombre')?.value?.trim()
          if (!nombre) { document.getElementById('custom-nombre')?.classList.add('error'); return }
          addToQuote({
            nombre,
            codigo: document.getElementById('custom-codigo')?.value?.trim(),
            precio: parseFloat(document.getElementById('custom-precio')?.value) || 0,
          }, true)
          modal.close()
        }}
      ]
    })
  })
}

// ============================================================
// GUARDAR COTIZACIÓN — RPC crear_cotizacion
// ============================================================
async function saveQuote(quoteId = null, print = false) {
  if (currentItems.length === 0) { toast.error('Agrega al menos un producto.'); return }

  const expiry = document.getElementById('quote-expiry')?.value
  const notes  = document.getElementById('quote-notes')?.value?.trim()
  const config = getConfig()

  const p_items = currentItems.map((item, idx) => ({
    producto_id:          item.producto_id,
    producto_nombre:      item.producto_nombre,
    producto_codigo:      item.producto_codigo || '',
    cantidad:             item.cantidad,
    precio_unitario:      item.precio_unitario,
    descuento_porcentaje: item.descuento_porcentaje || 0,
    es_personalizado:     item.es_personalizado || false,
    orden:                idx + 1,
  }))

  const saveBtn = document.getElementById('btn-save-quote')
  if (saveBtn) { saveBtn.disabled = true; saveBtn.innerHTML = '<span class="spinner"></span> Guardando...' }

  try {
    let result

    if (quoteId) {
      // Actualizar cotización existente (directo, no RPC)
      const totals = calcFacturaTotals(currentItems, 0)
      const { error } = await supabase
        .from('cotizaciones')
        .update({
          cliente_id:       selectedCustomer?.id || null,
          cliente_nombre:   selectedCustomer?.nombre || document.getElementById('quote-customer')?.value?.trim() || null,
          subtotal:         totals.subtotal,
          descuento_total:  totals.descuentoTotal,
          impuesto_monto:   0,
          total:            totals.total,
          fecha_vencimiento: expiry,
          notas:            notes,
        })
        .eq('id', quoteId)
      if (error) throw error
      toast.success('Cotización actualizada')
    } else {
      const sessionUser = await supabase.auth.getUser()
      const userId = AppState.user?.id || sessionUser?.data?.user?.id

      if (!userId) {
        throw new Error('No se pudo identificar tu usuario. Por favor recarga la página.')
      }

      const { data, error } = await supabase.rpc('crear_cotizacion', {
        p_cliente_id:       selectedCustomer?.id || null,
        p_items,
        p_fecha_vencimiento: expiry,
        p_notas:            notes || '',
        p_usuario_id:       userId,
      })
      if (error) throw error
      result = data
      toast.success(`Cotización ${result?.numero || ''} guardada`)
    }

    if (print && result) {
      const q = await loadQuoteWithItems(result.cotizacion_id || quoteId)
      if (q) printTicket(q, config, 'cotizacion')
    }

    showQuoteList()
  } catch (err) {
    toast.error(parseSupabaseError(err), 'Error al guardar')
    if (saveBtn) { saveBtn.disabled = false; saveBtn.innerHTML = quoteId ? 'Actualizar' : 'Guardar Cotización' }
  }
}

// ============================================================
// CONVERTIR A FACTURA — RPC convertir_cotizacion_a_factura
// ============================================================
function confirmConvertToInvoice(cotizacion) {
  const symbol = getSymbol()
  modal.open({
    title: `Convertir ${cotizacion.numero} a Factura`,
    size: 'sm',
    body: `
    <div class="alert alert-info" style="margin-bottom:var(--space-4)">
      <i class="ph ph-info"></i>
      <div>Se verificará el inventario y se descontará el stock automáticamente.</div>
    </div>
    <div class="form-group" style="margin-bottom:var(--space-3)">
      <label>Forma de pago</label>
      <select id="convert-payment">
        ${FORMAS_PAGO.map(f => `<option value="${f.value}">${f.label}</option>`).join('')}
      </select>
    </div>
    <div style="padding:var(--space-3);background:var(--bg-dark);border-radius:var(--radius-md)">
      <div style="font-size:var(--text-sm)">Total: <strong style="color:var(--accent)">${formatCurrency(cotizacion.total, symbol)}</strong></div>
      <div style="font-size:var(--text-sm)">Cliente: ${cotizacion.cliente_nombre || '—'}</div>
    </div>`,
    buttons: [
      { label: 'Cancelar', class: 'btn-secondary', onClick: () => modal.close() },
      {
        label: '✓ Convertir y Facturar',
        class: 'btn btn-accent',
        onClick: async () => {
          const formaPago      = document.getElementById('convert-payment')?.value
          const montoRecibido  = cotizacion.total
          const btn = document.querySelector('#modal-footer .btn-accent')
          if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Procesando...' }

          try {
            const sessionUser = await supabase.auth.getUser()
            const userId = AppState.user?.id || sessionUser?.data?.user?.id
            if (!userId) throw new Error('No se pudo identificar tu usuario.')

            const { data: result, error } = await supabase.rpc('convertir_cotizacion_a_factura', {
              p_cotizacion_id: cotizacion.id,
              p_forma_pago:    formaPago,
              p_monto_recibido: montoRecibido,
              p_usuario_id:    userId,
            })
            if (error) throw error
            modal.close()
            toast.success(`Cotización convertida. Factura ${result?.numero || ''} creada.`, '¡Listo!')
            showQuoteList()
          } catch (err) {
            toast.error(parseSupabaseError(err), 'Error al convertir')
            if (btn) { btn.disabled = false; btn.textContent = '✓ Convertir y Facturar' }
          }
        }
      }
    ]
  })
}

// ============================================================
// CAMBIAR ESTADO
// ============================================================
function showChangeStatusModal(cotizacion) {
  const available = Object.entries(ESTADOS_COTIZACION)
    .filter(([k]) => k !== cotizacion.estado && k !== 'convertida')

  modal.open({
    title: `Cambiar estado: ${cotizacion.numero}`,
    size: 'sm',
    body: `
    <div class="form-group">
      <label>Nuevo estado</label>
      <select id="new-status">
        ${available.map(([k,v]) => `<option value="${k}">${v.label}</option>`).join('')}
      </select>
    </div>`,
    buttons: [
      { label: 'Cancelar', class: 'btn-secondary', onClick: () => modal.close() },
      {
        label: 'Cambiar estado',
        class: 'btn btn-primary',
        onClick: async () => {
          const newStatus = document.getElementById('new-status')?.value
          try {
            const { error } = await supabase
              .from('cotizaciones')
              .update({ estado: newStatus })
              .eq('id', cotizacion.id)
            if (error) throw error
            modal.close()
            toast.success(`Estado: ${ESTADOS_COTIZACION[newStatus]?.label}`)
            showQuoteList()
          } catch (err) {
            toast.error(parseSupabaseError(err))
          }
        }
      }
    ]
  })
}

function setActiveTab(id) {
  document.querySelectorAll('.tab-btn').forEach(t => t.classList.remove('active'))
  document.getElementById(id)?.classList.add('active')
}
