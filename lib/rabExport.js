import { loadLib } from '@/lib/loadlib'
import { unduhBlob, namaAman } from '@/lib/ekspor'
import { nilaiItem, hariTanggal } from '@/lib/rab'

const angka = (v) => Number(v || 0)
const hari = (v) => v ? hariTanggal(v) : ''
const defaultCols = (ffc) => ffc
  ? [
      { key:'no', label:'No.', width:6 }, { key:'uraian', label:'Uraian', width:36 },
      { key:'qty', label:'Qty', width:10 }, { key:'jumlah_pm', label:'Penerima Manfaat', width:18 }, { key:'frekuensi', label:'Frek', width:9 },
      { key:'satuan', label:'Satuan', width:17 }, { key:'harga_satuan', label:'Harga Satuan', width:17 },
      { key:'jumlah', label:'Jumlah', width:18 }, { key:'keterangan', label:'Keterangan', width:30 },
      { key:'hari', label:'Hari', width:14 }, { key:'tanggal', label:'Tanggal', width:14 },
    ]
  : [
      { key:'no', label:'No.', width:6 }, { key:'uraian', label:'Uraian', width:38 },
      { key:'qty', label:'Qty', width:10 }, { key:'jumlah_pm', label:'Penerima Manfaat', width:18 }, { key:'frekuensi', label:'Frek', width:9 },
      { key:'satuan', label:'Satuan', width:17 }, { key:'harga_satuan', label:'Harga Satuan', width:17 },
      { key:'jumlah', label:'Jumlah', width:18 }, { key:'tanggal', label:'Tanggal', width:14 },
    ]
function nilaiKolom(x, key, index) {
  const values = {
    no:index, uraian:x.uraian, qty:angka(x.qty), frekuensi:angka(x.frekuensi), satuan:x.satuan || '',
    harga_satuan:angka(x.harga_satuan), jumlah_pm:x.jumlah_pm ?? '', jumlah:nilaiItem(x), keterangan:x.keterangan || '',
    hari:x.hari || hari(x.tanggal), tanggal:x.tanggal ? new Date(`${x.tanggal}T00:00:00`) : '', kota:x.kota || '',
  }
  return Object.prototype.hasOwnProperty.call(values,key) ? values[key] : (x.data_tambahan || {})[key] ?? ''
}

export async function eksporRABExcel(dokumen, items) {
  const ExcelJS = await loadLib('exceljs')
  const wb = new ExcelJS.Workbook()
  wb.creator = 'FPMS - Sekolah Relawan'
  wb.subject = `RAB ${dokumen.program}`
  wb.title = dokumen.judul
  wb.created = new Date()
  const ffc = dokumen.program === 'FFC'
  const schema = dokumen.template_snapshot || {}
  const savedCols = Array.isArray(schema.kolom) ? schema.kolom : null
  const baseCols = (savedCols?.length ? savedCols : defaultCols(ffc)).map((c) => typeof c === 'string'
    ? ({ key:c, label:c.replaceAll('_',' '), width:16 })
    : ({ key:c.key, label:c.label || c.key, width:c.width || 16 }))
  // Include penerima manfaat pada dokumen baru maupun snapshot template lama.
  if (!baseCols.some((col) => col.key === 'jumlah_pm')) {
    const qtyIndex = baseCols.findIndex((col) => col.key === 'qty')
    baseCols.splice(qtyIndex >= 0 ? qtyIndex + 1 : 2, 0, { key:'jumlah_pm', label:'Penerima Manfaat', width:18 })
  }
  const customCols = (schema.field_item || [])
    .filter((field) => field?.key && !baseCols.some((col) => col.key === field.key))
    .map((field) => ({ key:field.key, label:field.label || field.key, width:field.width || 18 }))
  const cols = [...baseCols, ...customCols]
  const countCols = Math.max(1, cols.length)
  const jumlahIndex = Math.max(0, cols.findIndex((c) => c.key === 'jumlah'))
  const warna = schema.warna || { header:'F4B183', subtotal:'D9EAD3', total:'FFF200', meta:'9FC5E8' }
  const ws = wb.addWorksheet(`RAB ${dokumen.program}`, { views: [{ state:'frozen', ySplit:11 }] })
  ws.columns = cols.map((c) => ({ width:c.width || 16 }))
  const merge = (row, start = 1, end = countCols) => { if (end > start) ws.mergeCells(row,start,row,end) }
  const full = (row, value, opts = {}) => {
    ws.getCell(row,1).value = value
    merge(row)
    ws.getRow(row).height = opts.height || 22
    ws.getCell(row,1).alignment = { horizontal:opts.align || 'center', vertical:'middle', wrapText:true }
    ws.getCell(row,1).font = { bold:opts.bold !== false, size:opts.size || 11, color:{argb:'FF202830'} }
    if (opts.fill) ws.getCell(row,1).fill = { type:'pattern', pattern:'solid', fgColor:{argb:`FF${opts.fill}`} }
  }
  const meta = (row,label,value) => {
    ws.getCell(row,1).value = label
    ws.getCell(row,1).font = { bold:true, size:10 }
    if (countCols > 1) ws.mergeCells(row,2,row,countCols)
    ws.getCell(row,2).value = value || '-'
    ws.getCell(row,2).font = { size:10 }
    ws.getRow(row).height = 19
    for (let c=1;c<=countCols;c++) ws.getCell(row,c).border = { bottom:{style:'thin',color:{argb:'FF444444'}} }
  }
  const periode = `${dokumen.periode_mulai} s.d. ${dokumen.periode_akhir}`
  full(1, schema.judul || 'RENCANA ANGGARAN BIAYA', { size:13, height:24 })
  full(2, dokumen.judul || `${dokumen.program} ${periode}`, { size:11 })
  meta(4,'KEGIATAN',dokumen.judul)
  meta(5,'LOKASI',dokumen.lokasi)
  meta(6,'SUMBER DANA',dokumen.sumber_dana)
  meta(7,'TANGGAL IMPLEMENTASI',periode)
  const totalPM = items.filter((x) => x.jenis === 'implementasi').reduce((sum, x) => sum + (Number(x.jumlah_pm) || 0), 0)
  meta(8,'TOTAL PENERIMA MANFAAT',totalPM.toLocaleString('id-ID'))
  for (const field of (schema.field_header || [])) {
    const row = ws.lastRow.number + 1
    meta(row,field.label || field.key,(dokumen.data_tambahan || {})[field.key])
  }
  const impl = items.filter((x) => x.jenis === 'implementasi').sort((a,b) => String(a.tanggal || '').localeCompare(String(b.tanggal || '')) || a.id-b.id)
  const ops = items.filter((x) => x.jenis === 'operasional').sort((a,b) => a.urutan-b.urutan || a.id-b.id)
  const totalImpl = impl.reduce((s,x) => s + nilaiItem(x),0)
  const totalOps = ops.reduce((s,x) => s + nilaiItem(x),0)
  const summaryRow = ws.lastRow.number + 2
  ws.getCell(summaryRow,1).value = 'Sub Total'
  if (jumlahIndex > 1) merge(summaryRow,1,Math.max(1,jumlahIndex))
  ws.getCell(summaryRow,Math.max(1,jumlahIndex+1)).value = `Total RAB: Rp ${(totalImpl+totalOps).toLocaleString('id-ID')}`
  if (jumlahIndex + 1 < countCols) merge(summaryRow, jumlahIndex+1, countCols)
  ws.getRow(summaryRow).font = { bold:true }
  ws.getRow(summaryRow).fill = { type:'pattern', pattern:'solid', fgColor:{argb:`FF${warna.meta || '9FC5E8'}`} }
  const headerRow = summaryRow + 2
  const heads = ws.getRow(headerRow)
  cols.forEach((c,i) => { heads.getCell(i+1).value = c.label })
  heads.height = 30
  heads.eachCell((c) => {
    c.font = { bold:true, color:{argb:'FF202020'} }
    c.alignment = { horizontal:'center', vertical:'middle', wrapText:true }
    c.fill = { type:'pattern', pattern:'solid', fgColor:{argb:`FF${warna.header || 'F4B183'}`} }
    c.border = { top:{style:'thin'}, bottom:{style:'thin'}, left:{style:'thin'}, right:{style:'thin'} }
  })
  const addSection = (label, rows) => {
    const section = ws.addRow([label]); merge(section.number)
    section.height = 20; section.font = { bold:true, size:10 }
    section.fill = { type:'pattern', pattern:'solid', fgColor:{argb:`FF${warna.subtotal || 'D9EAD3'}`} }
    let total = 0
    rows.forEach((x,i) => {
      total += nilaiItem(x)
      const row = ws.addRow(cols.map((c) => nilaiKolom(x,c.key,i+1)))
      row.height = 23
      row.eachCell((cell,col) => {
        const key = cols[col-1]?.key
        cell.border = { top:{style:'thin',color:{argb:'FF777777'}}, bottom:{style:'thin',color:{argb:'FF777777'}}, left:{style:'thin',color:{argb:'FF777777'}}, right:{style:'thin',color:{argb:'FF777777'}} }
        cell.alignment = { vertical:'middle', horizontal:['no','qty','jumlah_pm','frekuensi','satuan'].includes(key) ? 'center' : ['harga_satuan','jumlah'].includes(key) ? 'right' : 'left', wrapText:true }
        if (['harga_satuan','jumlah'].includes(key)) cell.numFmt = '"Rp" #,##0'
        if (key === 'tanggal') cell.numFmt = 'dd/mm/yyyy'
      })
    })
    const tr = ws.addRow(Array(countCols).fill(''))
    tr.getCell(1).value = 'Subtotal'
    if (jumlahIndex > 0) merge(tr.number,1,jumlahIndex)
    tr.getCell(jumlahIndex+1 || countCols).value = total
    tr.getCell(jumlahIndex+1 || countCols).numFmt = '"Rp" #,##0'
    tr.font = { bold:true }; tr.fill = { type:'pattern', pattern:'solid', fgColor:{argb:`FF${warna.subtotal || 'D9EAD3'}`} }
    return total
  }
  const rowsStart = ws.lastRow.number + 1
  const implTotal = addSection(schema.bagian?.[0] || 'Bantuan Implementasi',impl)
  const opsTotal = addSection(schema.bagian?.[1] || 'Operasional',ops)
  const final = ws.addRow(Array(countCols).fill(''))
  final.getCell(1).value = 'TOTAL RENCANA ANGGARAN'
  if (jumlahIndex > 0) merge(final.number,1,jumlahIndex)
  final.getCell(jumlahIndex+1 || countCols).value = implTotal+opsTotal
  final.getCell(jumlahIndex+1 || countCols).numFmt = '"Rp" #,##0'
  final.height = 24; final.font = { bold:true }; final.fill = { type:'pattern', pattern:'solid', fgColor:{argb:`FF${warna.total || 'FFF200'}`} }
  const pagu = ws.addRow(Array(countCols).fill(''))
  pagu.getCell(1).value = 'PAGU / SPT'
  if (jumlahIndex > 0) merge(pagu.number,1,jumlahIndex)
  if (dokumen.nilai_spt != null) pagu.getCell(jumlahIndex+1 || countCols).value = Number(dokumen.nilai_spt)
  pagu.getCell(jumlahIndex+1 || countCols).numFmt = '"Rp" #,##0'
  pagu.font = { bold:true }
  ws.addRow([]).height = 30
  const mengetahui = ws.addRow(['Mengetahui']); mengetahui.height = 25
  const tanda = ws.addRow(['Senior Manager Program','','','','Manager SDM','','','Admin']); tanda.height = 28
  tanda.font = { bold:true, size:10 }; tanda.alignment = { horizontal:'center' }
  ws.views = [{state:'frozen',ySplit:headerRow}]
  ws.pageSetup = { paperSize:ws.PAPERSIZE_A4, orientation:'landscape', fitToPage:true, fitToWidth:1, fitToHeight:0, margins:{left:0.25,right:0.25,top:0.4,bottom:0.4,header:0.2,footer:0.2} }
  ws.headerFooter.oddFooter = '&CFPMS · Halaman &P dari &N'
  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
  const ym = String(dokumen.periode_mulai || '').slice(0,7)
  unduhBlob(blob,`RAB_${dokumen.program}_${namaAman(dokumen.judul)}_${ym || 'periode'}.xlsx`)
}
