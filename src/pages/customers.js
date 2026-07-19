// src/pages/customers.js
// Módulo de Clientes — Conectado a Supabase

import { AppState } from '../main.js'
import { supabase, parseSupabaseError } from '../supabase.js?v=20260718-2'
import { validateCliente, showFormErrors, clearFormErrors } from '../utils/validation.js'
import toast from '../components/toast.js'
import modal from '../components/modal.js'

let allCustomers = []
let searchQuery = ''

// ============================================================
// RENDER PRINCIPAL
// ============================================================
export async function renderCustomers() {
  const content = document.getElementById('page-content')
  content.innerHTML = `<div class="loading-screen"><div class="spinner spinner-lg"></div></div>`

  allCustomers = await loadCustomers()

  content.innerHTML = `
<div style="animation:fadeInUp 0.4s ease">
  <div class="page-header">
    <div class="page-header-left">
      <h1 class="page-title">Clientes</h1>
      <p class="page-subtitle">${allCustomers.filter(c => !c.es_consumidor_final).length} cliente(s) registrado(s)</p>
    </div>
    <div class="page-header-actions">
      <button class="btn btn-accent" id="btn-new-customer">
        <i class="ph ph-user-plus"></i> Nuevo Cliente
      </button>
    </div>
  </div>

  <div class="filter-bar">
    <div class="search-input-wrap" style="flex:1;max-width:400px">
      <i class="ph ph-magnifying-glass"></i>
      <input type="text" id="customer-filter" placeholder="Buscar por nombre, teléfono, documento..." value="${searchQuery}" />
    </div>
  </div>

  <div id="customers-container"></div>
</div>`

  renderCustomerList()
  document.getElementById('btn-new-customer')?.addEventListener('click', () => openCustomerForm())

  let debounce
  document.getElementById('customer-filter')?.addEventListener('input', (e) => {
    clearTimeout(debounce)
    debounce = setTimeout(() => { searchQuery = e.target.value.trim(); renderCustomerList() }, 250)
  })
}

// ============================================================
// RENDER LISTA
// ============================================================
function renderCustomerList() {
  const container = document.getElementById('customers-container')
  if (!container) return

  let list = allCustomers.filter(c => !c.es_consumidor_final)

  if (searchQuery) {
    const q = searchQuery.toLowerCase()
    list = list.filter(c =>
      c.nombre.toLowerCase().includes(q) ||
      (c.telefono || '').includes(q) ||
      (c.documento || '').toLowerCase().includes(q) ||
      (c.correo || '').toLowerCase().includes(q)
    )
  }

  if (list.length === 0) {
    container.innerHTML = `
    <div class="empty-state">
      <div class="empty-state-icon"><i class="ph ph-users"></i></div>
      <h3>Sin clientes</h3>
      <p>Registra tu primer cliente para tener seguimiento de ventas.</p>
      <button class="btn btn-accent" id="btn-empty-customer">
        <i class="ph ph-user-plus"></i> Agregar Cliente
      </button>
    </div>`
    document.getElementById('btn-empty-customer')?.addEventListener('click', () => openCustomerForm())
    return
  }

  container.innerHTML = `
  <div class="table-container">
    <table>
      <thead>
        <tr>
          <th>Nombre</th>
          <th>Teléfono</th>
          <th>Documento</th>
          <th>Correo</th>
          <th>Dirección</th>
          <th>Estado</th>
          <th class="text-right">Acciones</th>
        </tr>
      </thead>
      <tbody>
        ${list.map(c => `
        <tr style="${!c.activo ? 'opacity:0.6' : ''}">
          <td data-label="Nombre" style="font-weight:var(--font-medium)">${c.nombre}</td>
          <td data-label="Teléfono">${c.telefono || '—'}</td>
          <td data-label="Documento" style="font-family:monospace;font-size:var(--text-xs)">${c.documento || '—'}</td>
          <td data-label="Correo" style="font-size:var(--text-xs)">${c.correo || '—'}</td>
          <td data-label="Dirección" style="font-size:var(--text-xs);color:var(--text-muted)">${c.direccion ? (c.direccion.length > 30 ? c.direccion.slice(0, 30) + '…' : c.direccion) : '—'}</td>
          <td data-label="Estado"><span class="badge ${c.activo ? 'badge-success' : 'badge-gray'}">${c.activo ? 'Activo' : 'Inactivo'}</span></td>
          <td data-label="Acciones">
            <div class="td-actions">
              <button class="btn btn-icon btn-ghost btn-sm" data-edit-customer="${c.id}" title="Editar">
                <i class="ph ph-pencil-simple"></i>
              </button>
              <button class="btn btn-icon btn-ghost btn-sm" data-view-customer="${c.id}" title="Ver detalle">
                <i class="ph ph-eye"></i>
              </button>
              <button class="btn btn-icon btn-ghost btn-sm" data-toggle-customer="${c.id}" title="${c.activo ? 'Desactivar' : 'Activar'}">
                <i class="ph ph-${c.activo ? 'eye-slash' : 'eye'}"></i>
              </button>
            </div>
          </td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>`

  container.querySelectorAll('[data-edit-customer]').forEach(btn => {
    btn.addEventListener('click', () => {
      const c = allCustomers.find(x => x.id === btn.dataset.editCustomer)
      if (c) openCustomerForm(c)
    })
  })
  container.querySelectorAll('[data-view-customer]').forEach(btn => {
    btn.addEventListener('click', () => {
      const c = allCustomers.find(x => x.id === btn.dataset.viewCustomer)
      if (c) openCustomerDetail(c)
    })
  })
  container.querySelectorAll('[data-toggle-customer]').forEach(btn => {
    btn.addEventListener('click', () => toggleCustomer(btn.dataset.toggleCustomer))
  })
}

// ============================================================
// FORMULARIO CLIENTE
// ============================================================
function openCustomerForm(customer = null) {
  const isEdit = !!customer

  modal.open({
    title: isEdit ? `Editar: ${customer.nombre}` : 'Nuevo Cliente',
    size: 'lg',
    body: `
    <form id="customer-form" autocomplete="off">
      <div class="form-row" style="margin-bottom:var(--space-4)">
        <div class="form-group">
          <label class="required" for="cf-nombre">Nombre completo / Empresa</label>
          <input type="text" id="cf-nombre" name="nombre" value="${customer?.nombre || ''}" placeholder="Juan Pérez García" />
        </div>
        <div class="form-group">
          <label for="cf-documento">Cédula / RNC (opcional)</label>
          <input type="text" id="cf-documento" name="documento" value="${customer?.documento || ''}" placeholder="001-0000000-0" />
        </div>
      </div>
      <div class="form-row" style="margin-bottom:var(--space-4)">
        <div class="form-group">
          <label for="cf-telefono">Teléfono</label>
          <input type="tel" id="cf-telefono" name="telefono" value="${customer?.telefono || ''}" placeholder="809-555-0000" />
        </div>
        <div class="form-group">
          <label for="cf-correo">Correo electrónico</label>
          <input type="email" id="cf-correo" name="correo" value="${customer?.correo || ''}" placeholder="cliente@email.com" />
        </div>
      </div>
      <div class="form-group" style="margin-bottom:var(--space-4)">
        <label for="cf-direccion">Dirección</label>
        <input type="text" id="cf-direccion" name="direccion" value="${customer?.direccion || ''}" placeholder="Calle Principal #123, Ciudad" />
      </div>
      <div class="form-row" style="margin-bottom:var(--space-4)">
        <div class="form-group">
          <label for="cf-referencia">Referencia</label>
          <input type="text" id="cf-referencia" name="referencia" value="${customer?.referencia || ''}" placeholder="Ej: Frente a la farmacia" />
        </div>
        <div class="form-group">
          <label for="cf-notas">Notas</label>
          <textarea id="cf-notas" name="notas" rows="2" placeholder="Condiciones especiales, observaciones...">${customer?.notas || ''}</textarea>
        </div>
      </div>
      <label class="toggle-wrap">
        <div class="toggle">
          <input type="checkbox" id="cf-activo" ${customer === null || customer?.activo ? 'checked' : ''} />
          <div class="toggle-slider"></div>
        </div>
        <span class="toggle-label">Cliente activo</span>
      </label>
    </form>`,
    buttons: [
      { label: 'Cancelar', class: 'btn-secondary', onClick: () => modal.close() },
      { label: isEdit ? 'Guardar cambios' : 'Registrar cliente', class: 'btn btn-accent', onClick: () => submitCustomerForm(customer?.id) }
    ]
  })
}

async function submitCustomerForm(customerId = null) {
  const form = document.getElementById('customer-form')
  if (!form) return
  clearFormErrors(form)

  const data = {
    nombre:     form.querySelector('#cf-nombre')?.value?.trim(),
    documento:  form.querySelector('#cf-documento')?.value?.trim() || null,
    telefono:   form.querySelector('#cf-telefono')?.value?.trim() || null,
    correo:     form.querySelector('#cf-correo')?.value?.trim() || null,
    direccion:  form.querySelector('#cf-direccion')?.value?.trim() || null,
    referencia: form.querySelector('#cf-referencia')?.value?.trim() || null,
    notas:      form.querySelector('#cf-notas')?.value?.trim() || null,
    activo:     form.querySelector('#cf-activo')?.checked ?? true,
    es_consumidor_final: false
  }

  const { valid, errors } = validateCliente(data)
  if (!valid) { showFormErrors(errors, form); return }

  const btn = document.querySelector('#modal-footer .btn-accent')
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Guardando...' }

  try {
    if (customerId) {
      const { error } = await supabase.from('clientes').update(data).eq('id', customerId)
      if (error) throw error
      toast.success('Cliente actualizado')
    } else {
      const { error } = await supabase.from('clientes').insert(data)
      if (error) throw error
      toast.success('Cliente registrado')
    }
    modal.close()
    renderCustomers() // Recarga completo
  } catch (err) {
    toast.error(parseSupabaseError(err))
    if (btn) { btn.disabled = false; btn.innerHTML = customerId ? 'Guardar cambios' : 'Registrar cliente' }
  }
}

// ============================================================
// DETALLE DE CLIENTE
// ============================================================
function openCustomerDetail(c) {
  modal.open({
    title: c.nombre,
    body: `
    <div style="display:flex;flex-direction:column;gap:var(--space-3)">
      ${[
        ['<i class="ph ph-phone"></i> Teléfono', c.telefono || '—'],
        ['<i class="ph ph-envelope"></i> Correo', c.correo || '—'],
        ['<i class="ph ph-identification-card"></i> Documento', c.documento || '—'],
        ['<i class="ph ph-map-pin"></i> Dirección', c.direccion || '—'],
        ['<i class="ph ph-signpost"></i> Referencia', c.referencia || '—'],
        ['<i class="ph ph-note-pencil"></i> Notas', c.notas || '—'],
      ].map(([label, value]) => `
        <div style="display:flex;gap:var(--space-3);font-size:var(--text-sm);">
          <span style="color:var(--text-muted);min-width:120px;">${label}</span>
          <span style="font-weight:var(--font-medium)">${value}</span>
        </div>`).join('')}
    </div>`,
    buttons: [
      { label: 'Cerrar', class: 'btn-secondary', onClick: () => modal.close() },
      { label: 'Editar', class: 'btn btn-primary', onClick: () => { modal.close(); openCustomerForm(c) } },
    ]
  })
}

// ============================================================
// TOGGLE ACTIVO
// ============================================================
function toggleCustomer(id) {
  const c = allCustomers.find(x => x.id === id)
  if (!c) return

  const action = c.activo ? 'Desactivar' : 'Activar'
  modal.confirm(
    `¿${action} el cliente <strong>${c.nombre}</strong>?`,
    async () => {
      try {
        const { error } = await supabase.from('clientes').update({ activo: !c.activo }).eq('id', id)
        if (error) throw error
        toast.success(`Cliente ${c.activo ? 'desactivado' : 'activado'}`)
        renderCustomers()
      } catch (err) {
        toast.error(parseSupabaseError(err))
      }
    },
    { confirmText: action, confirmClass: c.activo ? 'btn-danger' : 'btn-accent' }
  )
}

// ============================================================
// DATA LOADER
// ============================================================
async function loadCustomers() {
  try {
    const { data, error } = await supabase
      .from('clientes')
      .select('*')
      .order('nombre')
    if (error) throw error
    return data || []
  } catch (err) {
    toast.error('Error al cargar clientes')
    return []
  }
}
