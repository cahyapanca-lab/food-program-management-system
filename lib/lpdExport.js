import { loadLib } from '@/lib/loadlib'
import { unduhBlob, namaAman } from '@/lib/ekspor'
import { kolomNominalLPD, jumlahRincianLPD, ringkasLPD } from '@/lib/lpd'

const rupiah = (v) => Number(v || 0)
const tanggalExcel = (v) => v ? new Date(`${v}T00:00:00`) : ''

export async function eksporLPDExcel(dokumen, items) {
  const ExcelJS = await loadLib('exceljs')
  const wb = new ExcelJS.Workbook()
  wb.creator = 'FPMS - Sekolah Relawan'
  wb.subject = `LPD ${dokumen.program}`
  wb.title = dokumen.no_lpd || dokumen.kegiatan
  wb.created = new Date()

  const schema = dokumen.template_snapshot || {}
  const colsTemplate = Array.isArray(schema.kolom_transaksi) ? schema.kolom_transaksi : []
  const baseCols = colsTemplate.length ? colsTemplate : [
    {key:'no',label:'No.',width:7},{key:'tanggal',label:'Tanggal',width:14},{key:'deskripsi',label:'Deskripsi',width:48},
    {key:'bantuan_program',label:'Bantuan Program',type:'currency',width:20},
    {key:'perkap_program',label:'Perkap Program',type:'currency',width:20},
    {key:'bbm',label:'BBM',type:'currency',width:16},{key:'jumlah',label:'Jumlah',type:'total',width:20},
  ]
  const customCols = (schema.field_item || []).filter((f) => f?.key && !baseCols.some((c) => c.key === f.key)).map((f) => ({ key:f.key, label:f.label || f.key, type:f.type || 'text', width:f.width || 18 }))
  const cols = [...baseCols.filter((c) => c.key !== 'jumlah'), ...customCols, ...baseCols.filter((c) => c.key === 'jumlah')]
  const categories = kolomNominalLPD({ kolom_transaksi: cols })
  const ws = wb.addWorksheet('LPD', { views: [{ state: 'frozen', ySplit: 7 }] })
  ws.columns = cols.map((c) => ({ width: c.width || 16 }))
  const ncol = cols.length
  const merge = (row, start, end) => { if (end > start) ws.mergeCells(row, start, row, end) }
  const cell = (row, col, value, opts = {}) => {
    const c = ws.getCell(row, col); c.value = value
    c.alignment = { vertical: 'middle', horizontal: opts.align || 'left', wrapText: true }
    if (opts.bold) c.font = { bold: true, size: opts.size || 10 }
    if (opts.fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${opts.fill}` } }
    if (opts.border) c.border = { top:{style:'thin'},bottom:{style:'thin'},left:{style:'thin'},right:{style:'thin'} }
    return c
  }
  const full = (row, value, opts = {}) => {
    cell(row, 1, value, { bold: opts.bold !== false, size: opts.size || 11, align: 'center', fill: opts.fill })
    merge(row, 1, ncol)
    ws.getRow(row).height = opts.height || 22
  }
  const meta = (row, label, value, rightLabel, rightValue) => {
    cell(row, 1, label, { bold: true })
    cell(row, 2, value || '-')
    const leftEnd = rightLabel && ncol >= 7 ? 3 : ncol
    merge(row, 2, Math.max(2, leftEnd))
    if (rightLabel && ncol >= 7) {
      cell(row, 5, rightLabel, { bold: true })
      cell(row, 6, rightValue || '-')
      merge(row, 6, ncol)
    }
    ws.getRow(row).height = 20
  }

  full(1, schema.judul || 'LAPORAN PEMANFAATAN DANA (LPD)', { size: 14, height: 28 })
  meta(3, 'Kegiatan', dokumen.kegiatan, 'No. LPD', dokumen.no_lpd)
  meta(4, 'Divisi', dokumen.divisi || 'Program Pangan')
  meta(5, 'Tanggal', dokumen.tanggal)
  meta(6, 'Jumlah Penerima Manfaat', dokumen.jumlah_pm == null ? '-' : Number(dokumen.jumlah_pm).toLocaleString('id-ID'))
  let metaRow = 7
  for (const field of (schema.field_header || [])) {
    cell(metaRow, 1, field.label || field.key, { bold: true })
    cell(metaRow, 2, (dokumen.data_tambahan || {})[field.key] || '-')
    merge(metaRow, 2, ncol)
    metaRow += 1
  }
  const headerRow = Math.max(7, metaRow + 1)
  cols.forEach((c, i) => cell(headerRow, i + 1, c.label || c.key, { bold: true, align: 'center', fill: schema.warna?.header || 'F4B183', border: true }))
  ws.getRow(headerRow).height = 30

  const moneyFmt = '"Rp" #,##0;[Red]("Rp" #,##0);-'
  const totals = {}
  const addChannel = (key, sectionLabel, advance, summaryLabel) => {
    let row = ws.lastRow.number + 1
    full(row, sectionLabel, { fill: 'D9EAD3', height: 20 })
    const rows = items.filter((x) => x.kanal === key).sort((a,b) => String(a.tanggal || '').localeCompare(String(b.tanggal || '')) || a.urutan - b.urutan || a.id - b.id)
    const summary = ringkasLPD(items, key, categories)
    rows.forEach((x, idx) => {
      row = ws.lastRow.number + 1
      cols.forEach((c, i) => {
        let value = ''
        if (c.key === 'no') value = idx + 1
        else if (c.key === 'tanggal') value = tanggalExcel(x.tanggal)
        else if (c.key === 'deskripsi') value = x.deskripsi || ''
        else if (c.key === 'jumlah') value = jumlahRincianLPD(x, categories)
        else value = x.rincian?.[c.key] ?? x.data_tambahan?.[c.key] ?? ''
        const out = cell(row, i + 1, value, { align: ['no'].includes(c.key) ? 'center' : ['jumlah', ...categories.map((z) => z.key)].includes(c.key) ? 'right' : 'left', border: true })
        if (c.key === 'tanggal') out.numFmt = 'dd/mm/yyyy'
        if (c.type === 'currency' || c.type === 'total' || categories.some((z) => z.key === c.key)) out.numFmt = moneyFmt
      })
      ws.getRow(row).height = 23
    })
    row = ws.lastRow.number + 1
    cell(row, 1, 'Jumlah', { bold: true, fill: 'E2F0D9' }); merge(row, 1, Math.max(1, cols.findIndex((c) => c.key === categories[0]?.key) || 3))
    categories.forEach((c) => {
      const idx = cols.findIndex((x) => x.key === c.key)
      if (idx >= 0) { const out = cell(row, idx + 1, summary.perKolom[c.key] || 0, { bold: true, align: 'right', fill: 'E2F0D9' }); out.numFmt = moneyFmt }
    })
    const totalIndex = cols.findIndex((c) => c.key === 'jumlah')
    if (totalIndex >= 0) { const out = cell(row, totalIndex + 1, summary.total, { bold: true, align: 'right', fill: 'E2F0D9' }); out.numFmt = moneyFmt }
    totals[key] = summary.total

    const addSummary = (title, label, amount) => {
      row = ws.lastRow.number + 1
      cell(row, 1, title, { bold: true, fill: 'D9D9D9' }); merge(row, 1, Math.max(1, ncol - 2))
      cell(row, ncol - 1, label, { bold: true, fill: 'D9D9D9' })
      const out = cell(row, ncol, amount, { bold: true, align: 'right', fill: 'D9D9D9' }); out.numFmt = moneyFmt
    }
    addSummary('TOTAL PENGELUARAN', summaryLabel || sectionLabel, summary.total)
    addSummary('DANA DICAIRKAN (UANG MUKA)', summaryLabel || sectionLabel, Number(advance || 0))
    addSummary('SISA DANA', summaryLabel || sectionLabel, Number(advance || 0) - summary.total)
  }

  addChannel('bank', 'BANK', dokumen.dana_dicairkan_bank, 'Bank')
  ws.addRow([])
  addChannel('petty_cash', 'PETTY CASH', dokumen.dana_dicairkan_petty_cash, 'Petty Cash')

  let row = ws.lastRow.number + 2
  cell(row, 1, 'TANGGAL PENERIMAAN SISA DANA (TRANSFER/TUNAI)', { bold: true }); merge(row, 1, Math.max(1, ncol - 2))
  cell(row, ncol - 1, dokumen.tanggal_penerimaan_sisa ? tanggalExcel(dokumen.tanggal_penerimaan_sisa) : '')
  ws.getCell(row, ncol - 1).numFmt = 'dd/mm/yyyy'
  cell(row, ncol, dokumen.metode_penerimaan_sisa || '')

  row += 2
  const labels = schema.kolom_tanda_tangan || ['PIC Program','Admin','Leader Program','Finance','Paraf Terima Sisa Dana']
  const names = [dokumen.nama_pic, dokumen.nama_admin, dokumen.nama_leader, dokumen.nama_finance, dokumen.nama_penerima_sisa]
  const spans = Array.from({ length: 5 }, (_, i) => { const start = Math.floor(i * ncol / 5) + 1; const end = i === 4 ? ncol : Math.max(start, Math.floor((i + 1) * ncol / 5)); return [start, end] })
  const rowHead = row
  spans.forEach(([s,e], i) => { cell(rowHead, s, labels[i] || '', { bold: true, align: 'center', border: true }); merge(rowHead, s, e) })
  row += 1
  spans.forEach(([s,e], i) => { cell(row, s, '\n\n\n\n', { align: 'center', border: true }); merge(row, s, e) })
  row += 1
  spans.forEach(([s,e], i) => { cell(row, s, names[i] || '(                                 )', { align: 'center', border: true }); merge(row, s, e) })
  ws.getRow(rowHead).height = 22; ws.getRow(rowHead + 1).height = 70; ws.getRow(row).height = 24

  ws.eachRow((r) => r.eachCell((c) => { c.alignment = { ...c.alignment, vertical: 'middle', wrapText: true } }))
  ws.pageSetup = { paperSize: ws.PAPERSIZE_A4, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.25, right: 0.25, top: 0.35, bottom: 0.35, header: 0.2, footer: 0.2 } }
  ws.headerFooter.oddFooter = '&CFPMS · LPD · Halaman &P dari &N'
  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  unduhBlob(blob, `LPD_${dokumen.program}_${namaAman(dokumen.no_lpd || dokumen.kegiatan)}.xlsx`)
}
