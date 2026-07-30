// Utilidades independientes para impresión térmica y descarga de PDF.

import { formatCurrency } from './formatting.js'
import modal from '../components/modal.js'

function getItems(doc, docType) {
  return docType === 'cotizacion' ? (doc.cotizacion_items || []) : (doc.factura_items || [])
}

function generateTicketHTML(doc, config, docType = 'factura') {
  const symbol = config?.simbolo_moneda || 'RD$'
  const isQuote = docType === 'cotizacion'
  const cliente = doc.clientes?.nombre || doc.cliente_nombre || 'Consumidor Final'
  const direccion = doc.clientes?.direccion || ''
  const items = getItems(doc, docType)
  const b02 = !isQuote && doc.numero_b02 ? doc.numero_b02 : null
  const d = new Date(doc.created_at)
  const date = Number.isNaN(d.getTime()) ? new Date() : d
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const year = String(date.getFullYear()).slice(-2)

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>${doc.numero || 'Documento'}</title>
  <style>
    @page { size: 58mm auto; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; background: #fff; }
    body {
      font-family: "Courier New", Courier, monospace;
      padding: 4mm;
      width: 58mm;
      font-size: 11px;
      line-height: 1.2;
      color: #000;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .bold { font-weight: bold; }
    .mb-1 { margin-bottom: 5px; }
    .mb-2 { margin-bottom: 10px; }
    .title { font-size: 1.25em; font-weight: bold; }
    .divider { border-bottom: 1px dashed #000; margin: 8px 0; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 2px 0; vertical-align: top; overflow-wrap: anywhere; }
    th { font-weight: normal; font-size: 0.9em; }
    .date-box { border: 1px solid #000; border-radius: 4px; padding: 2px; font-size: 0.8em; text-align: center; width: 66px; }
    .date-box .title-date { border-bottom: 1px solid #000; }
    .date-box .headers, .date-box .values { display: flex; justify-content: space-around; }
    .date-box .headers { font-size: 0.7em; }
    .signatures { display: flex; justify-content: space-between; margin-top: 42px; }
    .sig-line { border-top: 1px solid #000; width: 45%; text-align: center; padding-top: 2px; font-size: 0.85em; }
    .logo { max-width: 110px; max-height: 55px; margin: 0 auto 5px; display: block; filter: grayscale(100%); }
  </style>
</head>
<body>
  <div class="text-center mb-1">
    ${config?.logo_url ? `<img src="${config.logo_url}" class="logo" alt="">` : ''}
    <div class="title">${config?.nombre_negocio || 'Comercializadora Bao'}</div>
    <div>DISTRIBUCIÓN EFECTIVA</div>
    <div>${config?.direccion || 'Av. Isabel Aguilar #126, Herrera, Sto. Dgo. R.D.'}</div>
    ${config?.telefono ? `<div>Tel.: ${config.telefono}</div>` : ''}
  </div>
  <div class="divider"></div>
  <div style="display:flex;justify-content:space-between;align-items:center" class="mb-1">
    <div>No. ${(doc.numero || '').replace('BAO-', '').replace('COT-', '')}</div>
    <div class="date-box">
      <div class="title-date">FECHA</div>
      <div class="headers"><span>DIA</span><span>MES</span><span>AÑO</span></div>
      <div class="values"><span>${day}</span><span>${month}</span><span>${year}</span></div>
    </div>
  </div>
  <div class="divider"></div>
  <div class="mb-2">
    <div>Vendido A: <u>${cliente}</u></div>
    ${direccion ? `<div>Dirección: <u>${direccion}</u></div>` : ''}
    ${b02 ? `<div>NCF: <u>${b02}</u></div>` : ''}
    ${isQuote ? '<div class="bold text-center">-- COTIZACIÓN --</div>' : ''}
  </div>
  <table>
    <thead><tr style="border-top:1px dashed #000;border-bottom:1px dashed #000">
      <th style="text-align:left;width:50%">DESCRIPCIÓN</th>
      <th style="text-align:center;width:20%">CANT.</th>
      <th style="text-align:right;width:30%">VALOR</th>
    </tr></thead>
    <tbody>${items.map(item => `
      <tr><td colspan="3">${item.producto_nombre}</td></tr>
      <tr><td></td><td class="text-center">${item.cantidad}</td><td class="text-right">${formatCurrency(item.importe, symbol, 0).replace(symbol, '').trim()}</td></tr>
    `).join('')}</tbody>
  </table>
  <div class="divider"></div>
  <div class="text-center bold mb-2" style="font-size:1.1em;margin-top:20px">
    TOTAL ${symbol} ${formatCurrency(doc.total, symbol, 0).replace(symbol, '').trim()}.-
  </div>
  <div class="signatures"><div class="sig-line">FACTURADO</div><div class="sig-line">RECIBIDO</div></div>
</body>
</html>`
}

export function printTicket(doc, config, docType = 'factura') {
  if (!doc) return
  const printWindow = window.open('', '_blank', 'width=400,height=700')
  if (!printWindow) {
    alert('Permite las ventanas emergentes para imprimir.')
    return
  }
  printWindow.document.write(generateTicketHTML(doc, config, docType))
  printWindow.document.close()
  printWindow.focus()
  setTimeout(() => printWindow.print(), 350)
}

export function showThermalPreview(doc, config, docType = 'factura') {
  if (!doc) return
  const wrapper = document.createElement('div')
  wrapper.style.cssText = 'display:flex;justify-content:center;overflow:auto;background:#d9d9d9;padding:16px;max-height:65vh'
  const frame = document.createElement('iframe')
  frame.title = `Vista previa térmica ${doc.numero || ''}`
  frame.style.cssText = 'width:58mm;min-width:58mm;height:520px;border:0;background:white;box-shadow:0 2px 12px rgba(0,0,0,.18)'
  frame.srcdoc = generateTicketHTML(doc, config, docType)
  wrapper.appendChild(frame)

  modal.open({
    title: `Vista previa 58 mm · ${doc.numero || ''}`,
    size: 'lg',
    body: wrapper,
    buttons: [
      { label: 'Cerrar', class: 'btn-secondary', onClick: () => modal.close() },
      { label: 'Imprimir', class: 'btn-primary', onClick: () => printTicket(doc, config, docType) },
    ],
  })
}

export function downloadTicketPDF(doc, config, docType = 'factura') {
  if (!doc) throw new Error('No se encontraron los datos del documento.')
  const JsPDF = window.jspdf?.jsPDF
  if (!JsPDF) throw new Error('No se pudo cargar el generador de PDF. Revisa tu conexión e inténtalo de nuevo.')

  const pdf = new JsPDF({ unit: 'mm', format: 'a4' })
  const symbol = config?.simbolo_moneda || 'RD$'
  const items = getItems(doc, docType)
  const cliente = doc.clientes?.nombre || doc.cliente_nombre || 'Consumidor Final'
  const title = docType === 'cotizacion' ? 'COTIZACIÓN' : 'FACTURA'
  const money = value => `${symbol} ${Number(value || 0).toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  let y = 18

  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(18)
  pdf.text(config?.nombre_negocio || 'Comercializadora Bao', 15, y)
  pdf.setFontSize(14)
  pdf.text(title, 195, y, { align: 'right' })
  y += 8
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(10)
  if (config?.direccion) { pdf.text(config.direccion, 15, y); y += 5 }
  if (config?.telefono) { pdf.text(`Tel.: ${config.telefono}`, 15, y); y += 5 }
  y += 3
  pdf.line(15, y, 195, y)
  y += 8
  pdf.text(`Número: ${doc.numero || ''}`, 15, y)
  pdf.text(`Fecha: ${new Date(doc.created_at || Date.now()).toLocaleString('es-DO')}`, 195, y, { align: 'right' })
  y += 6
  pdf.text(`Cliente: ${cliente}`, 15, y)
  if (doc.numero_b02) pdf.text(`NCF: ${doc.numero_b02}`, 195, y, { align: 'right' })
  y += 10

  const drawHeader = () => {
    pdf.setFillColor(238, 238, 238)
    pdf.rect(15, y - 5, 180, 8, 'F')
    pdf.setFont('helvetica', 'bold')
    pdf.text('Producto', 17, y)
    pdf.text('Cant.', 132, y, { align: 'right' })
    pdf.text('Precio', 163, y, { align: 'right' })
    pdf.text('Importe', 193, y, { align: 'right' })
    pdf.setFont('helvetica', 'normal')
    y += 7
  }
  drawHeader()

  items.forEach(item => {
    const nameLines = pdf.splitTextToSize(String(item.producto_nombre || ''), 100)
    const rowHeight = Math.max(7, nameLines.length * 5)
    if (y + rowHeight > 276) {
      pdf.addPage()
      y = 18
      drawHeader()
    }
    pdf.text(nameLines, 17, y)
    pdf.text(String(item.cantidad ?? ''), 132, y, { align: 'right' })
    pdf.text(money(item.precio_unitario), 163, y, { align: 'right' })
    pdf.text(money(item.importe), 193, y, { align: 'right' })
    y += rowHeight
    pdf.setDrawColor(225, 225, 225)
    pdf.line(15, y - 2, 195, y - 2)
  })

  if (y > 260) { pdf.addPage(); y = 18 }
  y += 4
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(13)
  pdf.text(`TOTAL: ${money(doc.total)}`, 195, y, { align: 'right' })
  if (doc.notas) {
    y += 12
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(10)
    pdf.text(pdf.splitTextToSize(`Notas: ${doc.notas}`, 175), 15, y)
  }
  pdf.save(`${doc.numero || title.toLowerCase()}.pdf`)
}
