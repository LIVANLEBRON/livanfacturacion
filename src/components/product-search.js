// src/components/product-search.js
// Buscador de productos para Facturación y Cotizaciones — Conectado a Supabase

import { supabase } from '../supabase.js?v=20260718-2'
import { formatCurrency } from '../utils/formatting.js'

let searchDebounce = null

export function productSearchHTML(id) {
  return `
  <div class="product-search-container" id="${id}-container" style="position:relative;">
    <div class="search-input-wrap" style="width:100%">
      <i class="ph ph-magnifying-glass"></i>
      <input type="text" id="${id}-input" class="product-search-input"
        placeholder="Buscar producto por nombre, código o código de barras... (F2)" autocomplete="off" />
      <div class="shortcut-hint">F2</div>
    </div>
    <div id="${id}-results" class="product-search-results hidden"></div>
  </div>`
}

export function initProductSearch({ containerId, symbol = 'RD$', onSelect }) {
  const input   = document.getElementById(`${containerId}-input`)
  const results = document.getElementById(`${containerId}-results`)
  const container = document.getElementById(`${containerId}-container`)
  if (!input || !results || !container) return

  let currentProducts = []
  let selectedIndex   = -1

  // Atajo de teclado global F2
  document.addEventListener('keydown', (e) => {
    if (e.key === 'F2') {
      e.preventDefault()
      input.focus()
    }
  })

  // Evento Input
  input.addEventListener('input', (e) => {
    const query = e.target.value.trim()
    clearTimeout(searchDebounce)

    if (!query) {
      hideResults()
      return
    }

    searchDebounce = setTimeout(async () => {
      currentProducts = await fetchProducts(query)
      selectedIndex = -1
      renderResults(currentProducts, query)
    }, 250)
  })

  // Navegación con teclado
  input.addEventListener('keydown', (e) => {
    if (results.classList.contains('hidden') || currentProducts.length === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      selectedIndex = Math.min(selectedIndex + 1, currentProducts.length - 1)
      updateSelection()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      selectedIndex = Math.max(selectedIndex - 1, 0)
      updateSelection()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (selectedIndex >= 0 && selectedIndex < currentProducts.length) {
        selectProduct(currentProducts[selectedIndex])
      } else if (currentProducts.length === 1) {
        selectProduct(currentProducts[0]) // Si solo hay 1, enter lo selecciona
      }
    } else if (e.key === 'Escape') {
      hideResults()
    }
  })

  // Clic fuera para cerrar
  document.addEventListener('click', (e) => {
    if (!container.contains(e.target)) hideResults()
  })

  // Funciones internas
  async function fetchProducts(query) {
    try {
      const q = query.toLowerCase()
      const { data, error } = await supabase
        .from('productos')
        .select('id, nombre, codigo, codigo_barras, precio_venta, cantidad, unidad_medida, activo')
        .eq('activo', true)
        .or(`nombre.ilike.%${q}%,codigo.ilike.%${q}%,codigo_barras.ilike.%${q}%`)
        .limit(10)

      if (error) throw error
      return data || []
    } catch {
      return []
    }
  }

  function renderResults(products, query) {
    if (products.length === 0) {
      results.innerHTML = `<div class="search-result-empty">No se encontraron productos para "${query}"</div>`
      results.classList.remove('hidden')
      return
    }

    results.innerHTML = products.map((p, idx) => {
      const isOut = p.cantidad <= 0
      return `
      <div class="search-result-item" data-idx="${idx}">
        <div class="search-result-info">
          <div class="search-result-name">${highlightText(p.nombre, query)}</div>
          <div class="search-result-code">
            ${p.codigo ? highlightText(p.codigo, query) : ''}
            ${p.codigo && p.codigo_barras ? ' · ' : ''}
            ${p.codigo_barras ? `<i class="ph ph-barcode"></i> ${highlightText(p.codigo_barras, query)}` : ''}
          </div>
        </div>
        <div class="search-result-meta text-right">
          <div class="search-result-price">${formatCurrency(p.precio_venta, symbol)}</div>
          <div class="search-result-stock ${isOut ? 'out' : ''}">
            ${isOut ? 'Agotado' : `${p.cantidad} ${p.unidad_medida || 'uds'}`}
          </div>
        </div>
      </div>`
    }).join('')

    results.querySelectorAll('.search-result-item').forEach(el => {
      el.addEventListener('mousedown', (e) => {
        // Usar mousedown en lugar de click previene el blur del input
        e.preventDefault()
        const idx = parseInt(el.dataset.idx)
        if (!isNaN(idx)) selectProduct(currentProducts[idx])
      })
      el.addEventListener('mouseenter', () => {
        selectedIndex = parseInt(el.dataset.idx)
        updateSelection()
      })
    })

    results.classList.remove('hidden')
  }

  function updateSelection() {
    results.querySelectorAll('.search-result-item').forEach((el, idx) => {
      el.classList.toggle('selected', idx === selectedIndex)
      if (idx === selectedIndex) {
        // Auto scroll
        el.scrollIntoView({ block: 'nearest' })
      }
    })
  }

  function selectProduct(p) {
    if (onSelect) onSelect(p)
    hideResults()
    input.value = ''
    input.focus()
  }

  function hideResults() {
    results.classList.add('hidden')
    selectedIndex = -1
  }

  function highlightText(text, query) {
    if (!text || !query) return text
    const regex = new RegExp(`(${query.replace(/[.*+?^$\\{}()|[\\]\\\\]/g, '\\\\$&')})`, 'gi')
    return text.replace(regex, '<mark>$1</mark>')
  }
}
