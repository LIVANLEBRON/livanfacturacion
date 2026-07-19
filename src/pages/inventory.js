// src/pages/inventory.js
// Módulo de Inventario — Conectado a Supabase

import { AppState } from '../main.js'
import { supabase, parseSupabaseError } from '../supabase.js?v=20260718-2'
import { formatCurrency, formatDate, getStockStatus, getStockLabel, getStockBadgeClass } from '../utils/formatting.js'
import { validateProducto, showFormErrors, clearFormErrors } from '../utils/validation.js'
import toast from '../components/toast.js'
import modal from '../components/modal.js'

let allProducts    = []
let allCategories  = []
let filteredProducts = []
let viewMode       = 'table'
let currentFilter  = 'all'
let searchQuery    = ''

const getConfig = () => AppState.config
const getSymbol = () => getConfig()?.simbolo_moneda || 'RD$'

// ============================================================
// RENDER PRINCIPAL
// ============================================================
export async function renderInventory() {
  const content = document.getElementById('page-content')
  content.innerHTML = `<div class="loading-screen"><div class="spinner spinner-lg"></div></div>`

  // Cargar datos en paralelo
  const [prods, cats] = await Promise.all([loadProducts(), loadCategories()])
  allProducts   = prods
  allCategories = cats
  filteredProducts = [...allProducts]

  content.innerHTML = `
<div style="animation:fadeInUp 0.4s ease">
  <div class="page-header">
    <div class="page-header-left">
      <h1 class="page-title">Inventario</h1>
      <p class="page-subtitle" id="prod-count">${allProducts.length} producto(s)</p>
    </div>
    <div class="page-header-actions">
      <button class="btn btn-secondary btn-icon" id="toggle-view" title="Cambiar vista">
        <i class="ph ph-squares-four"></i>
      </button>
      <button class="btn btn-accent" id="btn-new-product" data-action="new-product">
        <i class="ph ph-plus"></i>
        <span class="d-mobile-hidden">Nuevo Producto</span>
      </button>
    </div>
  </div>

  <div class="filter-bar">
    <div class="search-input-wrap" style="flex:1;min-width:200px;max-width:400px">
      <i class="ph ph-magnifying-glass"></i>
      <input type="text" id="product-search-filter" placeholder="Buscar nombre, código, código de barras..." value="${searchQuery}" />
    </div>
    <div class="filter-group">
      <span class="filter-label">Filtrar:</span>
      <button class="btn btn-sm ${currentFilter==='all'    ? 'btn-primary'   : 'btn-secondary'}" data-filter="all">Todos</button>
      <button class="btn btn-sm ${currentFilter==='active' ? 'btn-primary'   : 'btn-secondary'}" data-filter="active">Activos</button>
      <button class="btn btn-sm ${currentFilter==='low'    ? 'btn-primary'   : 'btn-secondary'}" data-filter="low">Poco stock</button>
      <button class="btn btn-sm ${currentFilter==='out'    ? 'btn-danger'    : 'btn-secondary'}" data-filter="out">Agotados</button>
    </div>
  </div>

  <div id="products-container"></div>
</div>`

  renderProducts()
  setupInventoryEvents()
}

// ============================================================
// RENDER LISTA
// ============================================================
function renderProducts() {
  const container = document.getElementById('products-container')
  if (!container) return

  applyFilters()

  // Actualizar conteo
  const countEl = document.getElementById('prod-count')
  if (countEl) countEl.textContent = `${filteredProducts.length} de ${allProducts.length} producto(s)`

  if (filteredProducts.length === 0) {
    container.innerHTML = `
    <div class="empty-state">
      <div class="empty-state-icon"><i class="ph ph-package"></i></div>
      <h3>Sin productos</h3>
      <p>No hay productos con ese filtro. Agrega uno para comenzar.</p>
      <button class="btn btn-accent" id="btn-empty-new"><i class="ph ph-plus"></i> Agregar Producto</button>
    </div>`
    document.getElementById('btn-empty-new')?.addEventListener('click', () => openProductForm())
    return
  }

  if (viewMode === 'cards') {
    container.innerHTML = `<div class="grid grid-auto gap-4">${filteredProducts.map(productCardHTML).join('')}</div>`
  } else {
    container.innerHTML = `
    <div class="table-container">
      <table>
        <thead>
          <tr>
            <th>Producto</th>
            <th>Código</th>
            <th>Categoría</th>
            <th class="text-right">Costo</th>
            <th class="text-right">Precio</th>
            <th class="text-center">Stock</th>
            <th class="text-center">Estado</th>
            <th class="text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>${filteredProducts.map(productRowHTML).join('')}</tbody>
      </table>
    </div>`
  }

  attachProductEvents(container)
}

function productRowHTML(p) {
  const symbol = getSymbol()
  const status = getStockStatus(p.cantidad, p.existencia_minima)
  const cat    = allCategories.find(c => c.id === p.categoria_id)
  return `
  <tr style="${!p.activo ? 'opacity:0.55' : ''}">
    <td data-label="Producto">
      <div style="font-weight:var(--font-medium)">${p.nombre}</div>
      ${p.codigo_barras ? `<div style="font-size:var(--text-xs);color:var(--text-muted);font-family:monospace">${p.codigo_barras}</div>` : ''}
    </td>
    <td data-label="Código" style="font-family:monospace;font-size:var(--text-xs);color:var(--text-muted)">${p.codigo || '—'}</td>
    <td data-label="Categoría"><span class="badge badge-gray">${cat?.nombre || 'General'}</span></td>
    <td data-label="Costo" class="text-right text-muted">${formatCurrency(p.precio_compra, symbol)}</td>
    <td data-label="Precio" class="text-right" style="font-weight:var(--font-semibold);color:var(--accent)">${formatCurrency(p.precio_venta, symbol)}</td>
    <td data-label="Stock" class="text-center">
      <span class="badge ${getStockBadgeClass(status)}">${p.cantidad} ${p.unidad_medida || ''}</span>
    </td>
    <td data-label="Estado" class="text-center">
      <span class="badge ${p.activo ? 'badge-success' : 'badge-gray'}">${p.activo ? 'Activo' : 'Inactivo'}</span>
    </td>
    <td data-label="Acciones">
      <div class="td-actions">
        <button class="btn btn-icon btn-ghost btn-sm" data-prod-stock="${p.id}" title="Ajustar stock">
          <i class="ph ph-arrow-up-down"></i>
        </button>
        <button class="btn btn-icon btn-ghost btn-sm" data-prod-history="${p.id}" title="Historial">
          <i class="ph ph-clock-countdown"></i>
        </button>
        <button class="btn btn-icon btn-ghost btn-sm" data-prod-edit="${p.id}" title="Editar">
          <i class="ph ph-pencil-simple"></i>
        </button>
        <button class="btn btn-icon btn-ghost btn-sm" data-prod-toggle="${p.id}" title="${p.activo ? 'Desactivar' : 'Activar'}">
          <i class="ph ph-${p.activo ? 'eye-slash' : 'eye'}"></i>
        </button>
      </div>
    </td>
  </tr>`
}

function productCardHTML(p) {
  const symbol  = getSymbol()
  const status  = getStockStatus(p.cantidad, p.existencia_minima)
  const fillPct = p.existencia_minima > 0
    ? Math.min(100, (p.cantidad / (p.existencia_minima * 3)) * 100)
    : 80
  return `
  <div class="product-card ${!p.activo ? 'inactive' : ''}">
    <div class="product-card-header">
      <div>
        <div class="product-card-name">${p.nombre}</div>
        ${p.codigo ? `<div class="product-card-code">${p.codigo}</div>` : ''}
      </div>
      <span class="badge ${getStockBadgeClass(status)}">${getStockLabel(status)}</span>
    </div>
    <div class="product-card-price">${formatCurrency(p.precio_venta, symbol)}</div>
    <div class="product-stock">
      <span class="stock-number">${p.cantidad}</span>
      <div class="stock-bar"><div class="stock-fill ${status}" style="width:${fillPct}%"></div></div>
      <span style="font-size:var(--text-xs);color:var(--text-muted)">/${p.existencia_minima} mín</span>
    </div>
    <div class="product-card-actions">
      <button class="btn btn-sm btn-secondary" style="flex:1" data-prod-stock="${p.id}">
        <i class="ph ph-arrow-up-down"></i> Stock
      </button>
      <button class="btn btn-sm btn-secondary" data-prod-edit="${p.id}">
        <i class="ph ph-pencil-simple"></i>
      </button>
      <button class="btn btn-sm btn-ghost" data-prod-history="${p.id}" title="Historial">
        <i class="ph ph-clock-countdown"></i>
      </button>
    </div>
  </div>`
}

function attachProductEvents(container) {
  container.querySelectorAll('[data-prod-edit]').forEach(btn =>
    btn.addEventListener('click', () => openProductForm(getById(btn.dataset.prodEdit))))
  container.querySelectorAll('[data-prod-stock]').forEach(btn =>
    btn.addEventListener('click', () => openStockModal(getById(btn.dataset.prodStock))))
  container.querySelectorAll('[data-prod-history]').forEach(btn =>
    btn.addEventListener('click', () => openHistoryModal(getById(btn.dataset.prodHistory))))
  container.querySelectorAll('[data-prod-toggle]').forEach(btn =>
    btn.addEventListener('click', () => toggleProductStatus(btn.dataset.prodToggle)))
}

// ============================================================
// FILTROS
// ============================================================
function applyFilters() {
  let list = [...allProducts]
  if (currentFilter === 'active') list = list.filter(p => p.activo)
  else if (currentFilter === 'low') list = list.filter(p => p.activo && p.cantidad > 0 && p.cantidad <= p.existencia_minima)
  else if (currentFilter === 'out') list = list.filter(p => p.activo && p.cantidad <= 0)
  if (searchQuery) {
    const q = searchQuery.toLowerCase()
    list = list.filter(p =>
      p.nombre.toLowerCase().includes(q) ||
      (p.codigo || '').toLowerCase().includes(q) ||
      (p.codigo_barras || '').includes(q)
    )
  }
  filteredProducts = list
}

// ============================================================
// FORMULARIO PRODUCTO
// ============================================================
function openProductForm(product = null) {
  const isEdit  = !!product
  const symbol  = getSymbol()
  const catOpts = allCategories.map(c =>
    `<option value="${c.id}" ${product?.categoria_id === c.id ? 'selected' : ''}>${c.nombre}</option>`
  ).join('')
  const unidades = ['unidad','caja','paquete','kg','lb','lt','ml','metro','rollo','par','juego']

  modal.open({
    title: isEdit ? `Editar: ${product.nombre}` : 'Nuevo Producto',
    size: 'lg',
    body: `
    <form id="product-form" autocomplete="off">
      <div class="form-row" style="margin-bottom:var(--space-4)">
        <div class="form-group">
          <label class="required" for="pf-nombre">Nombre del producto</label>
          <input type="text" id="pf-nombre" name="nombre" value="${product?.nombre || ''}" placeholder="Ej: Cubeta de pintura blanca" />
        </div>
        <div class="form-group">
          <label for="pf-categoria">Categoría</label>
          <select id="pf-categoria" name="categoria_id">
            <option value="">Sin categoría</option>${catOpts}
          </select>
        </div>
      </div>
      <div class="form-row" style="margin-bottom:var(--space-4)">
        <div class="form-group">
          <label for="pf-codigo">Código interno</label>
          <input type="text" id="pf-codigo" name="codigo" value="${product?.codigo || ''}" placeholder="PINT-001" />
        </div>
        <div class="form-group">
          <label for="pf-barras">Código de barras</label>
          <input type="text" id="pf-barras" name="codigo_barras" value="${product?.codigo_barras || ''}" placeholder="7890001234567" />
        </div>
      </div>
      <div class="form-group" style="margin-bottom:var(--space-4)">
        <label for="pf-desc">Descripción</label>
        <textarea id="pf-desc" name="descripcion" rows="2" placeholder="Descripción del producto...">${product?.descripcion || ''}</textarea>
      </div>
      <div class="form-row" style="margin-bottom:var(--space-4)">
        <div class="form-group">
          <label class="required" for="pf-costo">Precio compra (${symbol})</label>
          <input type="number" id="pf-costo" name="precio_compra" min="0" step="0.01" value="${product?.precio_compra ?? 0}" />
        </div>
        <div class="form-group">
          <label class="required" for="pf-precio">Precio venta (${symbol})</label>
          <input type="number" id="pf-precio" name="precio_venta" min="0" step="0.01" value="${product?.precio_venta || ''}" />
        </div>
        <div class="form-group">
          <label for="pf-unidad">Unidad de medida</label>
          <select id="pf-unidad" name="unidad_medida">
            ${unidades.map(u => `<option value="${u}" ${(product?.unidad_medida || 'unidad') === u ? 'selected' : ''}>${u}</option>`).join('')}
          </select>
        </div>
      </div>
      ${!isEdit ? `
      <div class="form-row" style="margin-bottom:var(--space-4)">
        <div class="form-group">
          <label for="pf-cantidad">Cantidad inicial</label>
          <input type="number" id="pf-cantidad" name="cantidad" min="0" step="1" value="0" />
        </div>
        <div class="form-group">
          <label for="pf-minima">Existencia mínima</label>
          <input type="number" id="pf-minima" name="existencia_minima" min="0" step="1" value="0" />
          <span class="field-hint">Alerta cuando baje de este nivel</span>
        </div>
      </div>` : `
      <div class="form-group" style="margin-bottom:var(--space-4)">
        <label for="pf-minima">Existencia mínima</label>
        <input type="number" id="pf-minima" name="existencia_minima" min="0" step="1" value="${product?.existencia_minima ?? 0}" />
      </div>`}
      <label class="toggle-wrap">
        <div class="toggle">
          <input type="checkbox" id="pf-activo" ${(product === null || product?.activo) ? 'checked' : ''} />
          <div class="toggle-slider"></div>
        </div>
        <span class="toggle-label">Producto activo</span>
      </label>
    </form>`,
    buttons: [
      { label: 'Cancelar', class: 'btn-secondary', onClick: () => modal.close() },
      { label: isEdit ? 'Guardar cambios' : 'Crear producto', class: 'btn btn-accent',
        onClick: () => submitProductForm(product?.id) }
    ]
  })
}

async function submitProductForm(productId = null) {
  const form = document.getElementById('product-form')
  if (!form) return
  clearFormErrors(form)

  const data = {
    nombre:           form.querySelector('#pf-nombre')?.value?.trim(),
    codigo:           form.querySelector('#pf-codigo')?.value?.trim() || null,
    codigo_barras:    form.querySelector('#pf-barras')?.value?.trim() || null,
    categoria_id:     form.querySelector('#pf-categoria')?.value || null,
    descripcion:      form.querySelector('#pf-desc')?.value?.trim() || null,
    precio_compra:    parseFloat(form.querySelector('#pf-costo')?.value) || 0,
    precio_venta:     parseFloat(form.querySelector('#pf-precio')?.value) || 0,
    existencia_minima: parseFloat(form.querySelector('#pf-minima')?.value) || 0,
    unidad_medida:    form.querySelector('#pf-unidad')?.value || 'unidad',
    activo:           form.querySelector('#pf-activo')?.checked ?? true,
  }
  if (!productId) data.cantidad = parseFloat(form.querySelector('#pf-cantidad')?.value) || 0

  const { valid, errors } = validateProducto(data)
  if (!valid) { showFormErrors(errors, form); return }

  const submitBtn = document.querySelector('#modal-footer .btn-accent')
  if (submitBtn) { submitBtn.disabled = true; submitBtn.innerHTML = '<span class="spinner"></span> Guardando...' }

  try {
    if (productId) {
      const { error } = await supabase.from('productos').update(data).eq('id', productId)
      if (error) throw error
      toast.success('Producto actualizado')
    } else {
      const { error } = await supabase.from('productos').insert(data)
      if (error) throw error
      toast.success('Producto creado')
    }
    modal.close()
    // Recargar lista
    allProducts = await loadProducts()
    renderProducts()
  } catch (err) {
    toast.error(parseSupabaseError(err))
    if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = productId ? 'Guardar cambios' : 'Crear producto' }
  }
}

// ============================================================
// AJUSTE DE STOCK
// ============================================================
function openStockModal(product) {
  if (!product) return

  modal.open({
    title: `Ajustar stock: ${product.nombre}`,
    size: 'sm',
    body: `
    <div class="alert alert-info" style="margin-bottom:var(--space-4)">
      <i class="ph ph-info"></i>
      <div>Stock actual: <strong>${product.cantidad} ${product.unidad_medida || ''}</strong></div>
    </div>
    <form id="stock-form">
      <div class="form-group" style="margin-bottom:var(--space-4)">
        <label>Tipo de movimiento</label>
        <select id="stock-tipo">
          <option value="entrada">Entrada — agregar mercancía</option>
          <option value="ajuste">Ajuste — corregir existencia total</option>
          <option value="salida">Salida — retirar manualmente</option>
        </select>
      </div>
      <div class="form-group" style="margin-bottom:var(--space-4)">
        <label id="stock-qty-label">Cantidad a agregar</label>
        <input type="number" id="stock-cantidad" min="0" step="1" placeholder="0" />
      </div>
      <div class="form-group">
        <label class="required">Motivo</label>
        <textarea id="stock-motivo" rows="2" placeholder="Compra a proveedor, conteo físico..."></textarea>
      </div>
    </form>`,
    buttons: [
      { label: 'Cancelar', class: 'btn-secondary', onClick: () => modal.close() },
      { label: 'Guardar movimiento', class: 'btn btn-primary', onClick: () => saveStockMovement(product) }
    ]
  })

  document.getElementById('stock-tipo')?.addEventListener('change', (e) => {
    const labels = { entrada: 'Cantidad a agregar', ajuste: 'Nueva cantidad total', salida: 'Cantidad a retirar' }
    const lbl = document.getElementById('stock-qty-label')
    if (lbl) lbl.textContent = labels[e.target.value] || 'Cantidad'
  })
}

async function saveStockMovement(product) {
  const tipo     = document.getElementById('stock-tipo')?.value
  const cantidad = parseFloat(document.getElementById('stock-cantidad')?.value)
  const motivo   = document.getElementById('stock-motivo')?.value?.trim()

  let hasError = false
  if (isNaN(cantidad) || cantidad < 0) {
    document.getElementById('stock-cantidad')?.classList.add('error')
    hasError = true
  }
  if (!motivo) {
    document.getElementById('stock-motivo')?.classList.add('error')
    hasError = true
  }
  if (hasError) return

  const submitBtn = document.querySelector('#modal-footer .btn-primary')
  if (submitBtn) { submitBtn.disabled = true; submitBtn.innerHTML = '<span class="spinner"></span> Guardando...' }

  try {
    const { error } = await supabase.rpc('registrar_movimiento_inventario', {
      p_producto_id: product.id,
      p_tipo:        tipo,
      p_cantidad:    cantidad,
      p_motivo:      motivo,
      p_usuario_id:  AppState.user.id,
    })
    if (error) throw error

    modal.close()
    toast.success('Movimiento registrado correctamente')
    allProducts = await loadProducts()
    renderProducts()
  } catch (err) {
    toast.error(parseSupabaseError(err))
    if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Guardar movimiento' }
  }
}

// ============================================================
// HISTORIAL DE MOVIMIENTOS
// ============================================================
async function openHistoryModal(product) {
  if (!product) return

  modal.open({
    title: `Historial: ${product.nombre}`,
    body: `<div class="loading-screen" style="min-height:200px"><div class="spinner"></div></div>`,
    buttons: [{ label: 'Cerrar', class: 'btn-secondary', onClick: () => modal.close() }]
  })

  try {
    const { data: movements, error } = await supabase
      .from('movimientos_inventario')
      .select('*, profiles(nombre)')
      .eq('producto_id', product.id)
      .order('created_at', { ascending: false })
      .limit(30)

    if (error) throw error

    const body = document.getElementById('modal-body')
    if (!body) return

    if (!movements || movements.length === 0) {
      body.innerHTML = `
      <div class="alert alert-info" style="margin-bottom:var(--space-3)">
        <i class="ph ph-package"></i>
        <span>Stock actual: <strong>${product.cantidad} ${product.unidad_medida || ''}</strong></span>
      </div>
      <div class="empty-state"><p>Sin movimientos registrados</p></div>`
      return
    }

    body.innerHTML = `
    <div class="alert alert-info" style="margin-bottom:var(--space-3)">
      <i class="ph ph-package"></i>
      <span>Stock actual: <strong>${product.cantidad} ${product.unidad_medida || ''}</strong></span>
    </div>
    ${movements.map(m => {
      const isPlus = m.tipo === 'entrada' || m.tipo === 'devolucion'
      const icons  = { entrada: 'arrow-circle-down', salida: 'arrow-circle-up', ajuste: 'arrows-counter-clockwise', devolucion: 'arrow-u-down-left' }
      return `
      <div class="movement-item">
        <div class="movement-icon ${m.tipo}">
          <i class="ph ph-${icons[m.tipo] || 'circle'}"></i>
        </div>
        <div class="movement-body">
          <div class="movement-type">${m.tipo.charAt(0).toUpperCase() + m.tipo.slice(1)}</div>
          <div class="movement-detail">${m.motivo || '—'} · ${m.profiles?.nombre || 'Sistema'}</div>
          <div class="movement-date">${formatDate(m.created_at, true)}</div>
        </div>
        <div class="movement-qty ${m.tipo}">
          ${isPlus ? '+' : '-'}${m.cantidad_movimiento}
          <div style="font-size:9px;color:var(--text-muted);margin-top:2px">${m.cantidad_anterior} → ${m.cantidad_nueva}</div>
        </div>
      </div>`
    }).join('')}`
  } catch (err) {
    toast.error('Error al cargar historial')
    console.error('[inventory history]', err)
  }
}

// ============================================================
// TOGGLE ESTADO
// ============================================================
async function toggleProductStatus(productId) {
  const product = getById(productId)
  if (!product) return
  const action = product.activo ? 'desactivar' : 'activar'

  modal.confirm(
    `¿Deseas ${action} <strong>${product.nombre}</strong>?`,
    async () => {
      try {
        const { error } = await supabase
          .from('productos').update({ activo: !product.activo }).eq('id', productId)
        if (error) throw error
        toast.success(`Producto ${product.activo ? 'desactivado' : 'activado'}`)
        allProducts = await loadProducts()
        renderProducts()
      } catch (err) {
        toast.error(parseSupabaseError(err))
      }
    },
    { confirmText: action.charAt(0).toUpperCase() + action.slice(1), confirmClass: product.activo ? 'btn-danger' : 'btn-accent' }
  )
}

// ============================================================
// EVENTOS
// ============================================================
function setupInventoryEvents() {
  document.getElementById('btn-new-product')?.addEventListener('click', () => openProductForm())

  let debounce
  document.getElementById('product-search-filter')?.addEventListener('input', (e) => {
    clearTimeout(debounce)
    debounce = setTimeout(() => { searchQuery = e.target.value.trim(); renderProducts() }, 250)
  })

  document.querySelectorAll('[data-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      currentFilter = btn.dataset.filter
      document.querySelectorAll('[data-filter]').forEach(b => {
        const isOut = b.dataset.filter === 'out'
        b.className = `btn btn-sm ${b.dataset.filter === currentFilter ? (isOut ? 'btn-danger' : 'btn-primary') : 'btn-secondary'}`
      })
      renderProducts()
    })
  })

  const toggleBtn = document.getElementById('toggle-view')
  toggleBtn?.addEventListener('click', () => {
    viewMode = viewMode === 'table' ? 'cards' : 'table'
    toggleBtn.querySelector('i').className = `ph ph-${viewMode === 'table' ? 'squares-four' : 'list-bullets'}`
    renderProducts()
  })
}

// ============================================================
// DATA LOADERS
// ============================================================
async function loadProducts() {
  try {
    const { data, error } = await supabase
      .from('productos')
      .select('*')
      .order('nombre')
    if (error) throw error
    return data || []
  } catch (err) {
    toast.error('Error al cargar productos')
    return []
  }
}

async function loadCategories() {
  try {
    const { data } = await supabase
      .from('categorias')
      .select('id, nombre')
      .eq('activa', true)
      .order('nombre')
    return data || []
  } catch {
    return []
  }
}

function getById(id) { return allProducts.find(p => p.id === id) }
