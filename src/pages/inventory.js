// src/pages/inventory.js
// Módulo de Inventario — Conectado a Supabase

import { AppState } from '../main.js'
import { supabase, parseSupabaseError } from '../supabase.js?v=20260718-2'
import { formatCurrency, formatDate, getStockStatus, getStockLabel, getStockBadgeClass } from '../utils/formatting.js'
import { validateProducto, showFormErrors, clearFormErrors } from '../utils/validation.js'
import toast from '../components/toast.js'
import modal from '../components/modal.js'

let allProducts    = []
let filteredProducts = []
let viewMode       = 'list'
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

  allProducts = await loadProducts()
  filteredProducts = [...allProducts]

  content.innerHTML = `
<div style="animation:fadeInUp 0.4s ease">
  <div class="page-header">
    <div class="page-header-left">
      <h1 class="page-title">Inventario</h1>
      <p class="page-subtitle" id="prod-count">${allProducts.length} producto(s)</p>
    </div>
    <div class="page-header-actions">
      <button class="btn btn-secondary btn-icon" id="toggle-view" title="Cambiar vista" style="display:none">
        <i class="ph ph-squares-four"></i>
      </button>
      <button class="btn btn-accent d-mobile-hidden" id="btn-new-product" data-action="new-product">
        <i class="ph ph-plus"></i>
        Nuevo Producto
      </button>
    </div>
  </div>

  <div class="filter-bar">
    <div class="search-input-wrap" style="width:100%">
      <i class="ph ph-magnifying-glass"></i>
      <input type="text" id="product-search-filter" placeholder="Buscar por nombre..." value="${searchQuery}" style="font-size:1rem" />
    </div>
    <div class="filter-group">
      <span class="filter-label">Ver:</span>
      <button class="btn btn-sm ${currentFilter==='all'    ? 'btn-primary'   : 'btn-secondary'}" data-filter="all">Todos</button>
      <button class="btn btn-sm ${currentFilter==='active' ? 'btn-primary'   : 'btn-secondary'}" data-filter="active">Activos</button>
      <button class="btn btn-sm ${currentFilter==='out'    ? 'btn-danger'    : 'btn-secondary'}" data-filter="out">Agotados</button>
    </div>
  </div>

  <div id="products-container"></div>

  <!-- FAB Nuevo Producto (solo móvil) -->
  <button id="btn-new-product-mobile" style="
    display:none;
    position:fixed;
    bottom:calc(var(--mobile-nav-height) + 16px);
    right:16px;
    z-index:50;
    background:var(--accent);
    color:white;
    border:none;
    border-radius:28px;
    padding:14px 20px;
    font-size:1rem;
    font-weight:700;
    cursor:pointer;
    box-shadow:0 4px 16px rgba(22,163,74,0.4);
    align-items:center;
    gap:8px;
  ">
    <i class="ph ph-plus" style="font-size:1.25rem"></i>
    Nuevo Producto
  </button>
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

  // Mostrar/ocultar FAB móvil
  const fab = document.getElementById('btn-new-product-mobile')
  if (fab) {
    fab.style.display = window.innerWidth <= 768 ? 'flex' : 'none'
    fab.onclick = () => openProductForm()
  }

  if (filteredProducts.length === 0) {
    container.innerHTML = `
    <div class="empty-state">
      <div class="empty-state-icon"><i class="ph ph-package"></i></div>
      <h3>Sin productos</h3>
      <p>No hay productos con ese filtro. Agrega uno para comenzar.</p>
      <button class="btn btn-accent btn-lg" id="btn-empty-new" style="margin-top:8px"><i class="ph ph-plus"></i> Agregar Producto</button>
    </div>`
    document.getElementById('btn-empty-new')?.addEventListener('click', () => openProductForm())
    return
  }

  if (viewMode === 'cards') {
    container.innerHTML = `<div class="grid grid-auto gap-4">${filteredProducts.map(productCardHTML).join('')}</div>`
  } else {
    // Lista compacta (default) — funciona bien en móvil y desktop
    container.innerHTML = `<div class="product-list">${filteredProducts.map(productListItemHTML).join('')}</div>`
  }

  attachProductEvents(container)
}

function productRowHTML(p) {
  // Mantener como fallback para compatibilidad
  return productListItemHTML(p)
}

function productListItemHTML(p) {
  const symbol = getSymbol()
  const status = getStockStatus(p.cantidad_almacen, 0)
  const stockBadge = `<span class="badge ${getStockBadgeClass(status)}">${p.cantidad_almacen}</span>`
  return `
  <div class="product-list-item ${!p.activo ? 'inactive' : ''}">
    <div class="product-list-info">
      <div class="product-list-name">${p.nombre}</div>
      <div class="product-list-sub">Cantidad en almacén</div>
    </div>
    <div class="product-list-price">${formatCurrency(p.precio_venta, symbol)}</div>
    <div class="product-list-stock">${stockBadge}</div>
    <div class="product-list-actions">
      <button class="btn btn-icon btn-ghost" data-prod-stock="${p.id}" title="Ajustar stock" style="color:var(--primary)">
        <i class="ph ph-arrow-up-down"></i>
      </button>
      <button class="btn btn-icon btn-ghost" data-prod-edit="${p.id}" title="Editar" style="color:var(--text-secondary)">
        <i class="ph ph-pencil-simple"></i>
      </button>
      ${p.activo ? `
      <button class="btn btn-icon btn-ghost" data-prod-delete="${p.id}" title="Eliminar" style="color:var(--danger)">
        <i class="ph ph-trash"></i>
      </button>` : ''}
    </div>
  </div>`
}

function productCardHTML(p) {
  const symbol  = getSymbol()
  const status  = getStockStatus(p.cantidad_almacen, 0)
  const fillPct = p.cantidad_almacen > 0 ? 100 : 0
  return `
  <div class="product-card ${!p.activo ? 'inactive' : ''}">
    <div class="product-card-header">
      <div>
        <div class="product-card-name">${p.nombre}</div>
      </div>
      <span class="badge ${getStockBadgeClass(status)}">${getStockLabel(status)}</span>
    </div>
    <div class="product-card-price">${formatCurrency(p.precio_venta, symbol)}</div>
    <div class="product-stock">
      <span class="stock-number">${p.cantidad_almacen}</span>
      <div class="stock-bar"><div class="stock-fill ${status}" style="width:${fillPct}%"></div></div>
      <span style="font-size:var(--text-xs);color:var(--text-muted)">en almacén</span>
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
  container.querySelectorAll('[data-prod-delete]').forEach(btn =>
    btn.addEventListener('click', () => deleteProduct(btn.dataset.prodDelete)))
  container.querySelectorAll('[data-prod-toggle]').forEach(btn =>
    btn.addEventListener('click', () => toggleProductStatus(btn.dataset.prodToggle)))
}

// ============================================================
// FILTROS
// ============================================================
function applyFilters() {
  let list = [...allProducts]
  if (currentFilter === 'active') list = list.filter(p => p.activo)
  else if (currentFilter === 'out') list = list.filter(p => p.activo && p.cantidad_almacen <= 0)
  if (searchQuery) {
    const q = searchQuery.toLowerCase()
    list = list.filter(p => p.nombre.toLowerCase().includes(q))
  }
  filteredProducts = list
}

// ============================================================
// FORMULARIO PRODUCTO
// ============================================================
function openProductForm(product = null) {
  const isEdit  = !!product
  const symbol  = getSymbol()

  modal.open({
    title: isEdit ? `Editar: ${product.nombre}` : 'Nuevo Producto',
    size: 'lg',
    body: `
    <form id="product-form" autocomplete="off">
      <div class="form-group" style="margin-bottom:var(--space-4)">
        <label class="required" for="pf-nombre">Nombre del producto</label>
        <input type="text" id="pf-nombre" name="nombre" value="${product?.nombre || ''}" placeholder="Ej: Cubeta de pintura blanca" />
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
      </div>
      <div class="form-group" style="margin-bottom:var(--space-4)">
        <label class="required" for="pf-cantidad">Cantidad en almacén</label>
        <input type="number" id="pf-cantidad" name="cantidad_almacen" min="0" step="0.001" value="${product?.cantidad_almacen ?? 0}" />
      </div>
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
    precio_compra:    parseFloat(form.querySelector('#pf-costo')?.value) || 0,
    precio_venta:     parseFloat(form.querySelector('#pf-precio')?.value) || 0,
    cantidad_almacen: parseFloat(form.querySelector('#pf-cantidad')?.value),
  }

  const { valid, errors } = validateProducto(data)
  if (!valid) { showFormErrors(errors, form); return }

  const submitBtn = document.querySelector('#modal-footer .btn-accent')
  if (submitBtn) { submitBtn.disabled = true; submitBtn.innerHTML = '<span class="spinner"></span> Guardando...' }

  try {
    const { error } = await supabase.rpc('guardar_producto', {
      p_producto_id:      productId,
      p_nombre:           data.nombre,
      p_precio_compra:    data.precio_compra,
      p_precio_venta:     data.precio_venta,
      p_cantidad_almacen: data.cantidad_almacen,
      p_usuario_id:       AppState.user.id,
    })
    if (error) throw error
    toast.success(productId ? 'Producto actualizado' : 'Producto creado')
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
      <div>Cantidad en almacén: <strong>${product.cantidad_almacen}</strong></div>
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
        <span>Cantidad en almacén: <strong>${product.cantidad_almacen}</strong></span>
      </div>
      <div class="empty-state"><p>Sin movimientos registrados</p></div>`
      return
    }

    body.innerHTML = `
    <div class="alert alert-info" style="margin-bottom:var(--space-3)">
      <i class="ph ph-package"></i>
      <span>Cantidad en almacén: <strong>${product.cantidad_almacen}</strong></span>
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

function deleteProduct(productId) {
  const product = getById(productId)
  if (!product) return
  modal.confirm(
    `¿Deseas eliminar <strong>${product.nombre}</strong>? Las ventas anteriores se conservarán.`,
    async () => {
      try {
        const { error } = await supabase.rpc('eliminar_producto', {
          p_producto_id: productId,
          p_usuario_id: AppState.user.id,
        })
        if (error) throw error
        toast.success('Producto eliminado')
        allProducts = await loadProducts()
        renderProducts()
      } catch (err) {
        toast.error(parseSupabaseError(err))
      }
    },
    { confirmText: 'Eliminar', confirmClass: 'btn-danger' }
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

  // FAB móvil se configura en renderProducts()
  // Actualizar al cambiar tamaño de ventana
  window.addEventListener('resize', () => {
    const fab = document.getElementById('btn-new-product-mobile')
    const desktopBtn = document.getElementById('btn-new-product')
    if (fab) fab.style.display = window.innerWidth <= 768 ? 'flex' : 'none'
    if (desktopBtn) desktopBtn.style.display = window.innerWidth <= 768 ? 'none' : 'inline-flex'
  }, { passive: true })

  // Ocultar botón desktop en móvil desde el inicio
  if (window.innerWidth <= 768) {
    const desktopBtn = document.getElementById('btn-new-product')
    if (desktopBtn) desktopBtn.style.display = 'none'
  }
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

function getById(id) { return allProducts.find(p => p.id === id) }
