// src/pages/dashboard.js
// Dashboard — Comercializadora Bao
// Conectado a Supabase: RPC dashboard_metricas()

import { AppState } from '../main.js'
import { supabase } from '../supabase.js?v=20260718-1'
import { formatCurrency, formatRelativeTime } from '../utils/formatting.js'

export async function renderDashboard() {
  const content = document.getElementById('page-content')
  const config  = AppState.config
  const symbol  = config?.simbolo_moneda || 'RD$'

  // Mostrar skeleton mientras carga
  content.innerHTML = `
  <div style="animation:fadeInUp 0.4s ease">
    <div class="page-header">
      <div class="page-header-left">
        <h1 class="page-title">Buen día 👋</h1>
        <p class="page-subtitle">${config?.nombre_negocio || 'Comercializadora Bao'} — ${new Date().toLocaleDateString('es-DO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
      </div>
      <div class="page-header-actions">
        <a href="#/billing" class="btn btn-accent">
          <i class="ph ph-plus"></i> Nueva Factura
        </a>
      </div>
    </div>
    <div class="grid grid-4 gap-4" style="margin-bottom:var(--space-6)">
      ${[1,2,3,4].map(() => `<div class="stat-card skeleton" style="height:100px"></div>`).join('')}
    </div>
    <div class="grid grid-2 gap-6">
      <div class="card skeleton" style="height:300px"></div>
      <div class="card skeleton" style="height:300px"></div>
    </div>
  </div>`

  // Cargar métricas
  const metrics = await getMetrics()
  const { alertas } = metrics

  content.innerHTML = `
<div style="animation:fadeInUp 0.4s ease">

  <div class="page-header">
    <div class="page-header-left">
      <h1 class="page-title">Buen día, ${AppState.user?.nombre?.split(' ')[0] || ''} 👋</h1>
      <p class="page-subtitle">${config?.nombre_negocio || 'Comercializadora Bao'} — ${new Date().toLocaleDateString('es-DO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
    </div>
    <div class="page-header-actions">
      <a href="#/billing" class="btn btn-accent">
        <i class="ph ph-plus"></i> Nueva Factura
      </a>
    </div>
  </div>

  <!-- ALERTAS -->
  ${alertas.length > 0 ? `
  <div style="display:flex;flex-direction:column;gap:var(--space-2);margin-bottom:var(--space-6)">
    ${alertas.map(a => `
    <div class="alert alert-${a.type}">
      <i class="ph ph-${a.icon}"></i>
      <div>
        <strong>${a.title}</strong>
        <div>${a.message}</div>
      </div>
      ${a.link ? `<a href="${a.link}" class="btn btn-sm btn-ghost" style="margin-left:auto;white-space:nowrap">${a.linkText} →</a>` : ''}
    </div>`).join('')}
  </div>` : ''}

  <!-- STATS -->
  <div class="grid grid-4 gap-4" style="margin-bottom:var(--space-6)">
    <div class="stat-card">
      <div class="stat-icon blue"><i class="ph ph-currency-circle-dollar"></i></div>
      <div>
        <div class="stat-value">${formatCurrency(metrics.ventas_hoy ?? 0, symbol, 0)}</div>
        <div class="stat-label">Ventas del día</div>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-icon green"><i class="ph ph-receipt"></i></div>
      <div>
        <div class="stat-value">${metrics.facturas_hoy ?? 0}</div>
        <div class="stat-label">Facturas hoy</div>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-icon yellow"><i class="ph ph-files"></i></div>
      <div>
        <div class="stat-value">${metrics.cotizaciones_pendientes ?? 0}</div>
        <div class="stat-label">Cotizaciones pendientes</div>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-icon red"><i class="ph ph-package-x"></i></div>
      <div>
        <div class="stat-value">${metrics.productos_agotados ?? 0}</div>
        <div class="stat-label">Productos agotados</div>
      </div>
    </div>
  </div>

  <!-- ACCIONES RÁPIDAS -->
  <div class="card" style="margin-bottom:var(--space-6)">
    <div class="section-header">
      <div class="section-title"><i class="ph ph-lightning"></i> Acciones rápidas</div>
    </div>
    <div class="quick-actions">
      <a href="#/billing" class="quick-action-btn">
        <div class="quick-action-icon blue"><i class="ph ph-receipt"></i></div>
        <span class="quick-action-label">Nueva Factura</span>
      </a>
      <a href="#/quotes" class="quick-action-btn">
        <div class="quick-action-icon yellow"><i class="ph ph-files"></i></div>
        <span class="quick-action-label">Nueva Cotización</span>
      </a>
      <a href="#/inventory" class="quick-action-btn">
        <div class="quick-action-icon green"><i class="ph ph-plus-circle"></i></div>
        <span class="quick-action-label">Agregar Producto</span>
      </a>
      <a href="#/customers" class="quick-action-btn">
        <div class="quick-action-icon purple"><i class="ph ph-user-plus"></i></div>
        <span class="quick-action-label">Nuevo Cliente</span>
      </a>
      <a href="#/inventory" class="quick-action-btn">
        <div class="quick-action-icon yellow"><i class="ph ph-warning"></i></div>
        <span class="quick-action-label">Stock Bajo (${metrics.productos_stock_bajo ?? 0})</span>
      </a>
      <a href="#/settings" class="quick-action-btn">
        <div class="quick-action-icon blue"><i class="ph ph-gear"></i></div>
        <span class="quick-action-label">Configuración</span>
      </a>
    </div>
  </div>

  <!-- ÚLTIMAS FACTURAS + ALERTAS DE INVENTARIO -->
  <div class="grid grid-2 gap-6">

    <div class="card">
      <div class="section-header">
        <div class="section-title"><i class="ph ph-clock-countdown"></i> Últimas facturas</div>
        <a href="#/billing" class="btn btn-ghost btn-sm">Ver todas →</a>
      </div>
      ${metrics.ultimasFacturas.length === 0 ? `
      <div class="empty-state" style="padding:var(--space-8)">
        <div class="empty-state-icon"><i class="ph ph-receipt-x"></i></div>
        <p>Sin facturas hoy</p>
      </div>` : `
      <div style="display:flex;flex-direction:column;gap:var(--space-3)">
        ${metrics.ultimasFacturas.map(f => {
          const clienteNombre = f.clientes?.nombre || f.cliente_nombre || 'Consumidor Final'
          return `
          <div style="display:flex;align-items:center;gap:var(--space-3);padding:var(--space-3);background:var(--bg-dark);border-radius:var(--radius-md);">
            <div style="width:36px;height:36px;border-radius:var(--radius-full);background:var(--info-light);display:flex;align-items:center;justify-content:center;color:var(--info);flex-shrink:0">
              <i class="ph ph-receipt"></i>
            </div>
            <div style="flex:1;min-width:0;">
              <div style="font-size:var(--text-sm);font-weight:var(--font-semibold);font-family:monospace">${f.numero}</div>
              <div style="font-size:var(--text-xs);color:var(--text-muted)">${clienteNombre} · ${formatRelativeTime(f.created_at)}</div>
            </div>
            <div style="text-align:right;flex-shrink:0">
              <div style="font-size:var(--text-sm);font-weight:var(--font-semibold);color:var(--accent)">${formatCurrency(f.total, symbol, 0)}</div>
              <span class="badge ${f.estado === 'activa' ? 'badge-success' : 'badge-danger'}">${f.estado}</span>
            </div>
          </div>`
        }).join('')}
      </div>`}
    </div>

    <div class="card">
      <div class="section-header">
        <div class="section-title"><i class="ph ph-warning"></i> Inventario crítico</div>
        <a href="#/inventory" class="btn btn-ghost btn-sm">Ver todo →</a>
      </div>
      ${metrics.productosAlerta.length === 0 ? `
      <div class="empty-state" style="padding:var(--space-8)">
        <div class="empty-state-icon" style="color:var(--success)"><i class="ph ph-check-circle"></i></div>
        <p>¡Todo el inventario está en orden!</p>
      </div>` : `
      <div style="display:flex;flex-direction:column;gap:var(--space-2)">
        ${metrics.productosAlerta.map(p => {
          const isOut = p.cantidad <= 0
          return `
          <div style="display:flex;align-items:center;gap:var(--space-3);padding:var(--space-2) var(--space-3);border-radius:var(--radius-md);background:${isOut ? 'var(--danger-light)' : 'var(--warning-light)'};">
            <i class="ph ph-${isOut ? 'prohibit' : 'warning'}" style="color:${isOut ? 'var(--danger)' : 'var(--warning)'};font-size:1.1rem;flex-shrink:0"></i>
            <div style="flex:1;min-width:0;">
              <div style="font-size:var(--text-sm);font-weight:var(--font-medium);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${p.nombre}</div>
              <div style="font-size:var(--text-xs);color:var(--text-muted)">${p.codigo || ''}</div>
            </div>
            <span class="badge ${isOut ? 'badge-danger' : 'badge-warning'}">${isOut ? 'Agotado' : `${p.cantidad} uds`}</span>
          </div>`
        }).join('')}
      </div>`}
    </div>

  </div>
</div>`
}

// ============================================================
// MÉTRICAS — Supabase RPC
// ============================================================
async function getMetrics() {
  const empty = {
    ventas_hoy: 0, facturas_hoy: 0,
    cotizaciones_pendientes: 0,
    productos_agotados: 0, productos_stock_bajo: 0,
    ultimasFacturas: [], productosAlerta: [], alertas: [],
  }

  try {
    // RPC dashboard_metricas
    const { data: metricas, error: mErr } = await supabase.rpc('dashboard_metricas')
    if (mErr) console.warn('[dashboard] metricas RPC:', mErr.message)

    // Últimas facturas
    const { data: facturas } = await supabase
      .from('facturas')
      .select('id, numero, total, estado, forma_pago, created_at, cliente_nombre, clientes(nombre)')
      .order('created_at', { ascending: false })
      .limit(5)

    // Productos con stock crítico
    const { data: criticos } = await supabase
      .from('productos')
      .select('id, nombre, codigo, cantidad, existencia_minima')
      .eq('activo', true)
      .order('cantidad', { ascending: true })
      .limit(8)

    const agotados  = (criticos || []).filter(p => p.cantidad <= 0)
    const stockBajo = (criticos || []).filter(p => p.cantidad > 0 && p.cantidad <= p.existencia_minima)
    const alertas   = []

    if (agotados.length > 0) {
      alertas.push({
        type: 'danger', icon: 'package-x',
        title: `${agotados.length} producto(s) agotado(s)`,
        message: agotados.slice(0, 3).map(p => p.nombre).join(', ') + (agotados.length > 3 ? '...' : ''),
        link: '#/inventory', linkText: 'Ver inventario'
      })
    }
    if (stockBajo.length > 0) {
      alertas.push({
        type: 'warning', icon: 'warning',
        title: `${stockBajo.length} producto(s) con poco stock`,
        message: stockBajo.slice(0, 2).map(p => `${p.nombre} (${p.cantidad})`).join(', '),
        link: '#/inventory', linkText: 'Reabastecer'
      })
    }

    return {
      ...(metricas || empty),
      ultimasFacturas: facturas || [],
      productosAlerta: criticos || [],
      alertas,
    }
  } catch (err) {
    console.error('[dashboard] Error cargando métricas:', err)
    return empty
  }
}
