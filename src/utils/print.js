// src/utils/print.js
// Utilidades para imprimir ticket en impresora térmica y PDF

import { AppState } from '../main.js'
import { formatCurrency, formatDate } from './formatting.js'

// ============================================================
// GENERADOR DE HTML DEL TICKET
// ============================================================
function generateTicketHTML(doc, config, docType = 'factura') {
  const symbol  = config?.simbolo_moneda || 'RD$'
  const impPct  = config?.impuesto_porcentaje || 0
  const impName = config?.impuesto_nombre || 'ITBIS'
  const isQuote = docType === 'cotizacion'
  const size    = config?.papel_impresora === '58mm' ? '58mm' : '80mm'
  const cliente = doc.clientes?.nombre || doc.cliente_nombre || 'Consumidor Final'
  const direccion = doc.clientes?.direccion || ''
  const items   = isQuote ? doc.cotizacion_items : doc.factura_items
  const b02     = !isQuote && doc.numero_b02 ? doc.numero_b02 : null

  const d = new Date(doc.created_at)
  const day = d.getDate().toString().padStart(2, '0')
  const month = (d.getMonth() + 1).toString().padStart(2, '0')
  const year = d.getFullYear().toString().slice(-2)

  return `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>${doc.numero}</title>
  <style>
    @page { margin: 0; }
    body {
      font-family: 'Courier New', Courier, monospace;
      margin: 0; padding: 10px;
      width: ${size === '58mm' ? '48mm' : '70mm'};
      font-size: ${size === '58mm' ? '12px' : '14px'};
      line-height: 1.1;
      color: #000;
      background: #fff;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .bold { font-weight: bold; }
    .mb-1 { margin-bottom: 5px; }
    .mb-2 { margin-bottom: 10px; }
    .title { font-size: 1.3em; font-weight: bold; }
    .divider { border-bottom: 1px dashed #000; margin: 8px 0; }

    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 2px 0; vertical-align: top; }
    th { font-weight: normal; font-size: 0.9em; }

    .date-box {
      border: 1px solid #000;
      border-radius: 4px;
      padding: 2px;
      font-size: 0.8em;
      text-align: center;
      width: 70px;
    }
    .date-box .title-date { border-bottom: 1px solid #000; padding-bottom: 1px; margin-bottom: 1px; }
    .date-box .headers { display: flex; justify-content: space-around; font-size: 0.7em; }
    .date-box .values { display: flex; justify-content: space-around; }

    .signatures { display: flex; justify-content: space-between; margin-top: 50px; }
    .sig-line { border-top: 1px solid #000; width: 45%; text-align: center; padding-top: 2px; font-size: 0.9em; }

    .logo { max-width: ${size === '58mm' ? '120px' : '160px'}; margin: 0 auto 5px auto; display: block; filter: grayscale(100%); }
  </style>
</head>
<body>
  <div class="text-center mb-1">
    ${config?.logo_url ? `<img src="${config.logo_url}" class="logo" />` : ''}
    <div class="title">${config?.nombre_negocio || 'Comercializadora Bao'}</div>
    <div>DISTRIBUCIÓN EFECTIVA</div>
    <div>${config?.direccion || 'Av. Isabel Aguilar #126, Herrera, Sto. Dgo. R.D.'}</div>
    ${config?.telefono ? `<div>Tel.: ${config.telefono}</div>` : ''}
  </div>

  <div class="divider"></div>

  <div style="display:flex; justify-content:space-between; align-items:center;" class="mb-1">
    <div style="font-size: 1.1em;">No. ${doc.numero.replace('BAO-', '').replace('COT-', '')}</div>
    <div class="date-box">
      <div class="title-date">FECHA</div>
      <div class="headers"><span>DIA</span><span>MES</span><span>AÑO</span></div>
      <div class="values"><span>${day}</span><span>${month}</span><span>${year}</span></div>
    </div>
  </div>

  <div class="divider"></div>

  <div class="mb-2">
    <div>Vendido A: <span style="text-decoration:underline">${cliente}</span></div>
    ${direccion ? `<div>Dirección: <span style="text-decoration:underline">${direccion}</span></div>` : ''}
    ${b02 ? `<div>NCF: <span style="text-decoration:underline">${b02}</span></div>` : ''}
    ${isQuote ? `<div class="bold text-center mt-2">-- COTIZACIÓN --</div>` : ''}
  </div>

  <table>
    <thead>
      <tr style="border-top:1px dashed #000; border-bottom:1px dashed #000;">
        <th style="text-align:left; width:50%">DESCRIPCIÓN</th>
        <th style="text-align:center; width:20%">CANT.</th>
        <th style="text-align:right; width:30%">VALOR</th>
      </tr>
    </thead>
    <tbody>
      ${items.map(item => `
      <tr>
        <td colspan="3">${item.producto_nombre}</td>
      </tr>
      <tr>
        <td></td>
        <td class="text-center">${item.cantidad}</td>
        <td class="text-right">${formatCurrency(item.importe, symbol, 0).replace(symbol,'').trim()}</td>
      </tr>
      `).join('')}
    </tbody>
  </table>

  <div class="divider"></div>

  <div class="text-center bold mb-2" style="font-size:1.1em; margin-top:20px;">
    TOTAL ${symbol} ${formatCurrency(doc.total, symbol, 0).replace(symbol,'').trim()}.-
  </div>

  <div class="signatures">
    <div class="sig-line">FACTURADO</div>
    <div class="sig-line">RECIBIDO</div>
  </div>
</body>
</html>`
}

// ============================================================
// IMPRIMIR / VENTANA NUEVA
// ============================================================
export function printTicket(doc, config, docType = 'factura') {
  const html = generateTicketHTML(doc, config, docType)

  const printWindow = window.open('', '_blank', 'width=400,height=600')
  if (!printWindow) {
    alert('Por favor permite las ventanas emergentes (pop-ups) para imprimir.')
    return
  }

  printWindow.document.write(html)
  printWindow.document.close()
  printWindow.focus()

  setTimeout(() => {
    printWindow.print()
    printWindow.close()
  }, 500)
}

// ============================================================
// DESCARGAR PDF (vía ventana y window.print)
// ============================================================
export function downloadTicketPDF(doc, config, docType = 'factura') {
  // Como no usamos librerías pesadas como jsPDF,
  // la mejor forma en un sistema local es abrir la ventana de impresión
  // y que el usuario seleccione "Guardar como PDF".
  printTicket(doc, config, docType)
}
