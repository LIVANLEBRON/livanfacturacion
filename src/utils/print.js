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
  const items   = isQuote ? doc.cotizacion_items : doc.factura_items
  const b02     = !isQuote && doc.numero_b02 ? doc.numero_b02 : null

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
      font-size: ${size === '58mm' ? '11px' : '12px'};
      line-height: 1.2;
      color: #000;
      background: #fff;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .bold { font-weight: bold; }
    .mb-1 { margin-bottom: 5px; }
    .mb-2 { margin-bottom: 10px; }
    .border-top { border-top: 1px dashed #000; padding-top: 5px; }
    .border-bottom { border-bottom: 1px dashed #000; padding-bottom: 5px; margin-bottom: 5px; }
    .logo { max-width: ${size === '58mm' ? '120px' : '160px'}; margin-bottom: 5px; }

    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 2px 0; vertical-align: top; }
    th { border-bottom: 1px dashed #000; text-align: left; }

    .item-name { display: block; max-width: 100%; word-wrap: break-word; }
  </style>
</head>
<body>
  <div class="text-center mb-2">
    ${config?.logo_url ? `<img src="${config.logo_url}" class="logo" />` : ''}
    <div class="bold" style="font-size:1.2em">${config?.nombre_negocio || 'Comercializadora Bao'}</div>
    ${config?.rnc ? `<div>RNC: ${config.rnc}</div>` : ''}
    ${config?.telefono ? `<div>Tel: ${config.telefono}</div>` : ''}
    ${config?.direccion ? `<div>${config.direccion}</div>` : ''}
  </div>

  <div class="border-top mb-2">
    <div class="text-center bold mb-1" style="font-size:1.1em">
      ${isQuote ? 'COTIZACIÓN' : 'FACTURA AL CONTADO'}
    </div>
    <div><span class="bold">Doc:</span> ${doc.numero}</div>
    ${b02 ? `<div><span class="bold">NCF/B02:</span> ${b02}</div>` : ''}
    <div><span class="bold">Fecha:</span> ${formatDate(doc.created_at, true)}</div>
    ${isQuote && doc.fecha_vencimiento ? `<div><span class="bold">Vence:</span> ${formatDate(doc.fecha_vencimiento, false)}</div>` : ''}
    <div><span class="bold">Cliente:</span> ${cliente}</div>
    ${!isQuote ? `<div><span class="bold">Pago:</span> ${doc.forma_pago?.toUpperCase() || ''}</div>` : ''}
  </div>

  <table class="mb-2">
    <thead>
      <tr>
        <th style="width:15%">Cant</th>
        <th style="width:50%">Desc</th>
        <th class="text-right" style="width:35%">Importe</th>
      </tr>
    </thead>
    <tbody>
      ${items.map(item => `
      <tr>
        <td>${item.cantidad}</td>
        <td>
          <span class="item-name">${item.producto_nombre}</span>
          ${item.descuento_porcentaje > 0 ? `<div style="font-size:0.9em">- Desc ${item.descuento_porcentaje}%</div>` : ''}
        </td>
        <td class="text-right">${formatCurrency(item.importe, symbol, 0).replace(symbol,'').trim()}</td>
      </tr>
      `).join('')}
    </tbody>
  </table>

  <div class="border-top border-bottom">
    <table style="width:100%">
      <tr>
        <td>Subtotal:</td>
        <td class="text-right">${formatCurrency(doc.subtotal, symbol, 0)}</td>
      </tr>
      ${doc.descuento_total > 0 ? `
      <tr>
        <td>Descuento:</td>
        <td class="text-right">- ${formatCurrency(doc.descuento_total, symbol, 0)}</td>
      </tr>` : ''}
      ${doc.impuesto_monto > 0 ? `
      <tr>
        <td>${impName} (${impPct}%):</td>
        <td class="text-right">${formatCurrency(doc.impuesto_monto, symbol, 0)}</td>
      </tr>` : ''}
      <tr>
        <td class="bold" style="font-size:1.1em">TOTAL:</td>
        <td class="text-right bold" style="font-size:1.1em">${formatCurrency(doc.total, symbol, 0)}</td>
      </tr>
    </table>
  </div>

  ${(!isQuote && doc.monto_recibido > doc.total) ? `
  <table style="width:100%" class="mb-2">
    <tr>
      <td>Recibido:</td>
      <td class="text-right">${formatCurrency(doc.monto_recibido, symbol, 0)}</td>
    </tr>
    <tr>
      <td class="bold">Devuelta:</td>
      <td class="text-right bold">${formatCurrency(doc.cambio, symbol, 0)}</td>
    </tr>
  </table>` : ''}

  <div class="text-center mb-2" style="font-size:0.9em">
    ${config?.mensaje_ticket ? config.mensaje_ticket.replace(/\\n/g, '<br>') : '¡Gracias por preferirnos!'}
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
