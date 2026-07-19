// src/router.js
// SPA Hash Router — Comercializadora Bao

let routes = {}
let currentPage = null
let onNavChange = null

/**
 * Registra las rutas de la aplicación
 * @param {Object} routeMap - { 'path': renderFn }
 */
export function registerRoutes(routeMap) {
  routes = routeMap
}

/**
 * Callback para actualizar el sidebar activo
 */
export function onNavigation(fn) {
  onNavChange = fn
}

/**
 * Navega a una ruta
 */
export function navigate(path) {
  window.location.hash = `#${path}`
}

/**
 * Obtiene la ruta actual desde el hash
 */
export function getCurrentRoute() {
  const hash = window.location.hash || '#/dashboard'
  return hash.replace('#', '') || '/dashboard'
}

/**
 * Inicia el router
 */
export function startRouter() {
  window.addEventListener('hashchange', handleRoute)
  handleRoute()
}

async function handleRoute() {
  const path = getCurrentRoute()
  const page = path.replace('/', '')
  const route = routes[path] || routes['/dashboard']

  if (!route) {
    document.getElementById('page-content').innerHTML = `
      <div class="empty-state" style="margin-top:4rem">
        <div class="empty-state-icon"><i class="ph ph-ghost"></i></div>
        <h3>Página no encontrada</h3>
        <p>La ruta <code>${path}</code> no existe.</p>
        <a href="#/dashboard" class="btn btn-primary" style="margin-top:1rem">Ir al inicio</a>
      </div>
    `
    return
  }

  currentPage = page
  onNavChange?.(page)

  const content = document.getElementById('page-content')
  content.innerHTML = `<div class="loading-screen"><div class="spinner spinner-lg"></div></div>`

  try {
    await route()
  } catch (err) {
    console.error('[Router] Error al cargar página:', err)
    content.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon"><i class="ph ph-warning"></i></div>
        <h3>Error al cargar</h3>
        <p>${err.message}</p>
      </div>
    `
  }
}

export function getCurrentPage() {
  return currentPage
}
