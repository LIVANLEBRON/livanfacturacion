// src/main.js
// Bootstrap principal — Comercializadora Bao
// Integración Supabase real — API v1

import { supabase, DEMO_MODE, demoData, parseSupabaseError } from './supabase.js?v=20260718-2'
import { registerRoutes, startRouter, onNavigation } from './router.js'
import toast from './components/toast.js'

// ============================================================
// ESTADO GLOBAL
// ============================================================
export const AppState = {
  user:       null,   // { id, email, nombre, rol }
  config:     null,   // configuracion del negocio
  isLoggedIn: false,
}

// ============================================================
// ARRANQUE
// ============================================================
async function initApp() {
  try {
    // Verificar sesión activa
    const { data: { session } } = await supabase.auth.getSession()

    if (session) {
      await loadUserSession(session.user)
      showApp()
    } else {
      showLogin()
    }

    // Escuchar cambios de auth
    supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session) {
        await loadUserSession(session.user)
        showApp()
      } else if (event === 'SIGNED_OUT') {
        AppState.user      = null
        AppState.config    = null
        AppState.isLoggedIn = false
        showLogin()
      }
    })
  } catch (err) {
    console.error('[main] Error de inicialización:', err)
    showLogin()
    toast.error('Error de conexión con el servidor.', 'Error')
  }
}

// ============================================================
// LOGIN
// ============================================================
function showLogin() {
  document.getElementById('login-screen')?.classList.remove('hidden')
  document.getElementById('main-layout')?.classList.add('hidden')
  document.getElementById('mobile-bottom-nav')?.classList.add('hidden')
  setupLoginForm()
}

function setupLoginForm() {
  const form = document.getElementById('login-form')
  if (!form || form._initialized) return
  form._initialized = true

  // Toggle password visibility
  document.getElementById('toggle-password')?.addEventListener('click', () => {
    const input = document.getElementById('login-password')
    const icon  = document.getElementById('pass-icon')
    const isPass = input.type === 'password'
    input.type = isPass ? 'text' : 'password'
    icon.className = isPass ? 'ph ph-eye-slash' : 'ph ph-eye'
  })

  form.addEventListener('submit', async (e) => {
    e.preventDefault()

    const email    = document.getElementById('login-email')?.value?.trim()
    const password = document.getElementById('login-password')?.value
    const btnText  = document.getElementById('login-btn-text')
    const spinner  = document.getElementById('login-spinner')
    const errEl    = document.getElementById('login-error')
    const btn      = form.querySelector('[type="submit"]')

    errEl?.classList.add('hidden')
    btnText.textContent = 'Entrando...'
    spinner?.classList.remove('hidden')
    btn.disabled = true

    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) showLoginError(errEl, translateAuthError(error.message))
    } catch (err) {
      showLoginError(errEl, 'Error de conexión. Verifica tu internet.')
    } finally {
      btnText.textContent = 'Entrar'
      spinner?.classList.add('hidden')
      btn.disabled = false
    }
  })
}

function showLoginError(el, msg) {
  if (el) { el.textContent = msg; el.classList.remove('hidden') }
}

function translateAuthError(msg) {
  if (msg.includes('Invalid login credentials')) return 'Correo o contraseña incorrectos.'
  if (msg.includes('Email not confirmed'))        return 'Confirma tu correo antes de entrar.'
  if (msg.includes('Too many requests'))          return 'Demasiados intentos. Espera un momento.'
  return msg
}

// ============================================================
// CARGAR SESIÓN DE USUARIO
// ============================================================
async function loadUserSession(authUser) {
  // Valores base
  AppState.user = {
    id:     authUser.id,
    email:  authUser.email,
    nombre: authUser.email,
    rol:    'cajero',
  }
  AppState.isLoggedIn = true

  // Perfil
  try {
    const { data: profile, error: profErr } = await supabase
      .from('profiles')
      .select('nombre, rol, activo')
      .eq('id', authUser.id)
      .single()

    if (!profErr && profile) {
      if (!profile.activo) {
        await supabase.auth.signOut()
        throw new Error('Tu cuenta está desactivada.')
      }
      AppState.user.nombre = profile.nombre || authUser.email
      AppState.user.rol    = profile.rol    || 'cajero'
    }
  } catch (err) {
    console.warn('[main] Perfil no cargado:', err.message)
  }

  // Configuración del negocio
  try {
    const { data: cfg, error: cfgErr } = await supabase
      .from('configuracion')
      .select('*')
      .single()

    AppState.config = (!cfgErr && cfg) ? cfg : demoData.config
  } catch (err) {
    AppState.config = demoData.config
    console.warn('[main] Config no cargada:', err.message)
  }
}

// ============================================================
// MOSTRAR APP PRINCIPAL
// ============================================================
function showApp() {
  document.getElementById('login-screen')?.classList.add('hidden')
  document.getElementById('main-layout')?.classList.remove('hidden')
  document.getElementById('mobile-bottom-nav')?.classList.remove('hidden')

  // Ocultar acciones según rol
  applyRolePermissions()
  setupSidebar()
  setupTopbar()
  registerAppRoutes()
  startRouter()
}

// ============================================================
// PERMISOS POR ROL
// ============================================================
function applyRolePermissions() {
  const rol = AppState.user?.rol
  // Bodeguero: solo puede ver inventario, no facturar
  if (rol === 'bodeguero') {
    document.getElementById('nav-billing')?.classList.add('hidden')
    document.getElementById('nav-quotes')?.classList.add('hidden')
  }
  // Cajero: puede facturar pero no configurar
  if (rol === 'cajero') {
    document.getElementById('nav-settings')?.classList.add('hidden')
  }
}

// ============================================================
// SIDEBAR
// ============================================================
function setupSidebar() {
  const sidebar  = document.getElementById('sidebar')
  const toggle   = document.getElementById('sidebar-toggle')
  const mobileBtn = document.getElementById('mobile-menu-btn')
  const content  = document.getElementById('main-content')

  let collapsed = localStorage.getItem('sidebar_collapsed') === 'true'
  applyCollapsed(collapsed)

  toggle?.addEventListener('click', () => {
    collapsed = !collapsed
    localStorage.setItem('sidebar_collapsed', collapsed)
    applyCollapsed(collapsed)
  })

  function applyCollapsed(c) {
    sidebar?.classList.toggle('collapsed', c)
    content?.classList.toggle('sidebar-collapsed', c)
  }

  // Mobile overlay
  let overlay = document.querySelector('.sidebar-overlay')
  if (!overlay) {
    overlay = document.createElement('div')
    overlay.className = 'sidebar-overlay'
    document.body.appendChild(overlay)
  }

  const openMobile  = () => { sidebar?.classList.add('mobile-open');    overlay.classList.add('active') }
  const closeMobile = () => { sidebar?.classList.remove('mobile-open'); overlay.classList.remove('active') }

  mobileBtn?.addEventListener('click', openMobile)
  overlay.addEventListener('click', closeMobile)

  sidebar?.querySelectorAll('.nav-item[href]').forEach(link => {
    link.addEventListener('click', () => { if (window.innerWidth <= 768) closeMobile() })
  })

  // Logout
  document.getElementById('logout-btn')?.addEventListener('click', async () => {
    await supabase.auth.signOut()
  })

  onNavigation(updateActiveNav)
}

function updateActiveNav(page) {
  document.querySelectorAll('.nav-item[data-page]').forEach(el => {
    el.classList.toggle('active', el.dataset.page === page)
  })
  document.querySelectorAll('.mobile-nav-item[data-page]').forEach(el => {
    el.classList.toggle('active', el.dataset.page === page)
  })

  const titles = {
    dashboard:  'Inicio',
    inventory:  'Inventario',
    billing:    'Facturación',
    quotes:     'Cotizaciones',
    customers:  'Clientes',
    settings:   'Configuración',
  }
  const titleEl = document.getElementById('topbar-title')
  if (titleEl) titleEl.textContent = titles[page] || 'Comercializadora Bao'
}

// ============================================================
// TOPBAR
// ============================================================
function setupTopbar() {
  const nameEl = document.getElementById('user-name-display')
  if (nameEl && AppState.user) nameEl.textContent = AppState.user.nombre

  const config = AppState.config
  if (config?.nombre_negocio) {
    document.title = `${config.nombre_negocio} — Sistema`
  }
}

// ============================================================
// RUTAS
// ============================================================
function registerAppRoutes() {
  registerRoutes({
    '/dashboard': async () => { const { renderDashboard } = await import('./pages/dashboard.js?v=20260718-3'); await renderDashboard() },
    '/inventory': async () => { const { renderInventory } = await import('./pages/inventory.js?v=20260718-3'); await renderInventory() },
    '/billing':   async () => { const { renderBilling }   = await import('./pages/billing.js?v=20260718-3');   await renderBilling() },
    '/quotes':    async () => { const { renderQuotes }    = await import('./pages/quotes.js?v=20260718-3');    await renderQuotes() },
    '/customers': async () => { const { renderCustomers } = await import('./pages/customers.js?v=20260718-3'); await renderCustomers() },
    '/settings':  async () => { const { renderSettings }  = await import('./pages/settings.js?v=20260718-3');  await renderSettings() },
  })
}

// ============================================================
// ARRANCAR
// ============================================================
document.addEventListener('DOMContentLoaded', initApp)
