// src/pages/settings.js
// Módulo de Configuración — Conectado a Supabase

import { AppState } from '../main.js'
import { supabase, parseSupabaseError } from '../supabase.js?v=20260718-1'
import toast from '../components/toast.js'
import modal from '../components/modal.js'

export async function renderSettings() {
  const config = AppState.config || {}
  const content = document.getElementById('page-content')

  content.innerHTML = `
<div style="animation:fadeInUp 0.4s ease;max-width:800px">
  <div class="page-header">
    <div class="page-header-left">
      <h1 class="page-title">Configuración</h1>
      <p class="page-subtitle">Configura los datos del negocio y preferencias del sistema</p>
    </div>
  </div>

  <form id="settings-form" style="display:flex;flex-direction:column;gap:var(--space-6)">
    <!-- DATOS DEL NEGOCIO -->
    <div class="card">
      <div class="section-header" style="margin-bottom:var(--space-5)">
        <div class="section-title"><i class="ph ph-buildings"></i> Datos del Negocio</div>
      </div>

      <div class="form-row" style="margin-bottom:var(--space-4)">
        <div class="form-group">
          <label class="required" for="s-nombre">Nombre del negocio</label>
          <input type="text" id="s-nombre" name="nombre_negocio" value="${config.nombre_negocio || ''}" placeholder="Mi Empresa SRL" />
        </div>
        <div class="form-group">
          <label for="s-rnc">RNC / Cédula fiscal (opcional)</label>
          <input type="text" id="s-rnc" name="rnc" value="${config.rnc || ''}" placeholder="1-23-45678-9" />
        </div>
      </div>

      <div class="form-row" style="margin-bottom:var(--space-4)">
        <div class="form-group">
          <label for="s-telefono">Teléfono</label>
          <input type="tel" id="s-telefono" name="telefono" value="${config.telefono || ''}" placeholder="809-555-0000" />
        </div>
        <div class="form-group">
          <label for="s-direccion">Dirección</label>
          <input type="text" id="s-direccion" name="direccion" value="${config.direccion || ''}" placeholder="Calle Principal #123" />
        </div>
      </div>
    </div>

    <!-- MONEDA E IMPUESTOS -->
    <div class="card">
      <div class="section-header" style="margin-bottom:var(--space-5)">
        <div class="section-title"><i class="ph ph-currency-dollar"></i> Moneda e Impuestos</div>
      </div>

      <div class="form-row" style="margin-bottom:var(--space-4)">
        <div class="form-group">
          <label for="s-moneda">Moneda</label>
          <select id="s-moneda" name="moneda">
            <option value="RD$" ${config.moneda === 'RD$' ? 'selected' : ''}>RD$ — Peso Dominicano</option>
            <option value="$" ${config.moneda === '$' ? 'selected' : ''}>$ — Dólar Americano</option>
            <option value="€" ${config.moneda === '€' ? 'selected' : ''}>€ — Euro</option>
          </select>
        </div>
        <div class="form-group">
          <label for="s-simbolo">Símbolo de moneda</label>
          <input type="text" id="s-simbolo" name="simbolo_moneda" value="${config.simbolo_moneda || 'RD$'}" maxlength="5" />
        </div>
      </div>

      <label class="toggle-wrap" style="margin-bottom:var(--space-4)">
        <div class="toggle">
          <input type="checkbox" id="s-imp-hab" name="impuesto_habilitado" ${config.impuesto_habilitado ? 'checked' : ''} />
          <div class="toggle-slider"></div>
        </div>
        <div>
          <div class="toggle-label">Habilitar cálculo de impuestos</div>
          <div style="font-size:var(--text-xs);color:var(--text-muted)">Si está inactivo, los precios serán finales.</div>
        </div>
      </label>

      <div class="form-row" style="margin-bottom:var(--space-4)">
        <div class="form-group">
          <label for="s-imp-nombre">Nombre del impuesto</label>
          <input type="text" id="s-imp-nombre" name="impuesto_nombre" value="${config.impuesto_nombre || 'ITBIS'}" placeholder="ITBIS" />
        </div>
        <div class="form-group">
          <label for="s-imp-pct">Porcentaje (%)</label>
          <input type="number" id="s-imp-pct" name="impuesto_porcentaje" value="${config.impuesto_porcentaje || 0}" min="0" max="100" step="0.01" />
        </div>
      </div>
    </div>

    <!-- FACTURACIÓN Y NUMERACIÓN -->
    <div class="card">
      <div class="section-header" style="margin-bottom:var(--space-5)">
        <div class="section-title"><i class="ph ph-receipt"></i> Facturación y Numeración</div>
      </div>

      <div class="form-row" style="margin-bottom:var(--space-4)">
        <div class="form-group">
          <label for="s-prefix-fact">Prefijo facturas</label>
          <input type="text" id="s-prefix-fact" name="prefijo_facturas" value="${config.prefijo_facturas || 'BAO-'}" maxlength="10" />
        </div>
        <div class="form-group">
          <label for="s-prefix-cot">Prefijo cotizaciones</label>
          <input type="text" id="s-prefix-cot" name="prefijo_cotizaciones" value="${config.prefijo_cotizaciones || 'COT-'}" maxlength="10" />
        </div>
      </div>
      <div class="form-group" style="margin-bottom:var(--space-4)">
        <label for="s-prefix-b02">Prefijo Control (NCF / B02)</label>
        <input type="text" id="s-prefix-b02" name="prefijo_control_b02" value="${config.prefijo_control_b02 || 'B02'}" maxlength="11" />
        <span class="field-hint">Usado para generación interna de comprobantes.</span>
      </div>
    </div>

    <!-- IMPRESIÓN -->
    <div class="card">
      <div class="section-header" style="margin-bottom:var(--space-5)">
        <div class="section-title"><i class="ph ph-printer"></i> Impresión</div>
      </div>

      <div class="form-group" style="margin-bottom:var(--space-4)">
        <label>Tamaño de papel de impresora térmica</label>
        <div style="display:flex;gap:var(--space-4)">
          <label class="radio-option" style="display:flex;align-items:center;gap:var(--space-2);cursor:pointer">
            <input type="radio" name="papel_impresora" value="58mm" ${config.papel_impresora === '58mm' ? 'checked' : ''} />
            <span>58mm (pequeña)</span>
          </label>
          <label class="radio-option" style="display:flex;align-items:center;gap:var(--space-2);cursor:pointer">
            <input type="radio" name="papel_impresora" value="80mm" ${(config.papel_impresora || '80mm') === '80mm' ? 'checked' : ''} />
            <span>80mm (estándar)</span>
          </label>
        </div>
      </div>

      <div class="form-group" style="margin-bottom:var(--space-4)">
        <label for="s-mensaje">Mensaje al pie del ticket</label>
        <textarea id="s-mensaje" name="mensaje_ticket" rows="3">${config.mensaje_ticket || ''}</textarea>
      </div>
    </div>

    <!-- INVENTARIO -->
    <div class="card">
      <div class="section-header" style="margin-bottom:var(--space-5)">
        <div class="section-title"><i class="ph ph-package"></i> Control de Inventario</div>
      </div>

      <label class="toggle-wrap">
        <div class="toggle">
          <input type="checkbox" id="s-neg-inv" name="permitir_inventario_negativo" ${config.permitir_inventario_negativo ? 'checked' : ''} />
          <div class="toggle-slider"></div>
        </div>
        <div>
          <div class="toggle-label">Permitir ventas con inventario en negativo</div>
          <div style="font-size:var(--text-xs);color:var(--text-muted)">Si está activado, se podrá facturar aunque no haya existencia.</div>
        </div>
      </label>
    </div>

    <!-- BOTONES -->
    <div style="display:flex;gap:var(--space-3);justify-content:flex-end;padding-bottom:var(--space-6)">
      <button type="submit" class="btn btn-accent btn-lg" id="btn-save-settings">
        <i class="ph ph-floppy-disk"></i> Guardar configuración
      </button>
    </div>
  </form>
</div>`

  document.getElementById('settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault()
    const form = e.target

    const newConfig = {
      nombre_negocio:          form.querySelector('#s-nombre')?.value?.trim(),
      rnc:                     form.querySelector('#s-rnc')?.value?.trim() || null,
      telefono:                form.querySelector('#s-telefono')?.value?.trim() || null,
      direccion:               form.querySelector('#s-direccion')?.value?.trim() || null,
      moneda:                  form.querySelector('#s-moneda')?.value,
      simbolo_moneda:          form.querySelector('#s-simbolo')?.value?.trim(),
      impuesto_habilitado:     form.querySelector('#s-imp-hab')?.checked ?? false,
      impuesto_nombre:         form.querySelector('#s-imp-nombre')?.value?.trim() || 'ITBIS',
      impuesto_porcentaje:     parseFloat(form.querySelector('#s-imp-pct')?.value) || 0,
      prefijo_facturas:        form.querySelector('#s-prefix-fact')?.value || 'BAO-',
      prefijo_cotizaciones:    form.querySelector('#s-prefix-cot')?.value || 'COT-',
      prefijo_control_b02:     form.querySelector('#s-prefix-b02')?.value || 'B02',
      mensaje_ticket:          form.querySelector('#s-mensaje')?.value?.trim() || '',
      papel_impresora:         form.querySelector('[name="papel_impresora"]:checked')?.value || '80mm',
      permitir_inventario_negativo: form.querySelector('#s-neg-inv')?.checked ?? false,
    }

    if (!newConfig.nombre_negocio) {
      form.querySelector('#s-nombre')?.classList.add('error')
      toast.error('El nombre del negocio es requerido.')
      return
    }

    const btn = document.getElementById('btn-save-settings')
    btn.innerHTML = '<span class="spinner"></span> Guardando...'
    btn.disabled = true

    try {
      const { error } = await supabase.from('configuracion').upsert({ id: 1, ...newConfig })
      if (error) throw error
      Object.assign(AppState.config, newConfig)
      toast.success('Configuración guardada correctamente')
    } catch (err) {
      toast.error(parseSupabaseError(err))
    } finally {
      btn.innerHTML = '<i class="ph ph-floppy-disk"></i> Guardar configuración'
      btn.disabled = false
    }
  })
}
