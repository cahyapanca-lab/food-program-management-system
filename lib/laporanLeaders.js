import { loadLib } from '@/lib/loadlib'
import { supabase } from '@/lib/supabase'
import { fmt, iso, mapsLink } from '@/lib/util'
import { excelWorkbook, barisAksi, unduhBlob, namaAman } from '@/lib/ekspor'
import { NAMA_JENIS, rp, tglPendek, tren } from '@/lib/dashboard'
import { LABEL_TAHAP } from '@/lib/checklist'

// Laporan untuk leaders (PowerPoint dan Excel). Hanya membaca: isinya sama dengan yang tampil di dashboard leaders.
// Aksen biru supaya berbeda dari laporan PIC yang hijau.
const BIRU = '3157D5', BIRU_TUA = '1E3A9E', BIRU_MUDA = 'E9EEFF', ORANYE = 'E08A00', ORANYE_MUDA = 'FFF1DC', MERAH = 'C8402F', MERAH_MUDA = 'FDE8E5'
const HIJAU = '2E9E5B', HIJAU_MUDA = 'E3F5EA', KUNING_MUDA = 'FFF8DC', TEKS = '1B2233', ABU = '677089', LATAR = 'F6F7FB', GARIS = 'DDE2F0', NETRAL = '64748B'
const OOXML = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

const peta = (r) => (r.latitude != null && r.longitude != null ? mapsLink(r.latitude, r.longitude) : r.lokasi_maps || '')
const statusUsulan = { baru: 'Menunggu', disetujui: 'Disetujui', ditolak: 'Ditolak' }
const NAMA_STATUS = { terjadwal: 'Terjadwal', terlaksana: 'Terlaksana', terlambat: 'Terlambat', ditunda: 'Ditunda', dibatalkan: 'Dibatalkan', bermasalah: 'Bermasalah' }
const statusDari = (j) => j.status_aksi || (j.selesai ? 'terlaksana' : 'terjadwal')
const dalam = (tgl, per) => { const t = String(tgl || '').slice(0, 10); return t >= per.mulai && t <= per.akhir }
const adaBottleneck = (j) => !!(String(j.bottleneck || '').trim() || j.bottleneck_tahap)
const tahapLabel = (k) => (k ? (LABEL_TAHAP[k] || 'Lainnya') : '')
const potong = (s, n) => { const t = String(s ?? ''); return t.length > n ? `${t.slice(0, n - 1)}…` : t }

async function ambilUsulan() {
  const { data } = await supabase.rpc('leader_pengajuan')
  return Array.isArray(data) ? data : []
}

const barisAsetLeader = (a) => ({
  'Nama aset': a.nama, Kota: a.kota, Cluster: a.cluster, Program: a.program, 'Penerima manfaat': a.jumlah_pm, 'Beras (kg/hari)': a.kg_beras_per_hari,
  PIC: a.pic, Pimpinan: a.pimpinan, Alamat: a.alamat, 'Tahun perolehan': a.tahun_aset, 'Tahun pembaruan': a.tahun_pembaruan,
  Status: a.status === 'perlu_update' ? 'Perlu update' : a.status === 'terbaru' ? 'Terbaru' : '', 'Sudah implementasi': a.sudah_implementasi ? 'Ya' : 'Belum',
  'Implementasi terakhir': a.implementasi_terakhir, 'Sumber data': a.dari_pengajuan ? 'Usulan aset relawan (baru)' : 'Data lama (impor)',
  'Link Google Maps': peta(a), Kondisi: a.kondisi, Kebutuhan: a.kebutuhan, 'Link dokumentasi': a.link_dokumentasi,
})
const barisUsulanLeader = (p) => ({
  Waktu: new Date(p.dibuat_pada).toLocaleString('id-ID'), Status: statusUsulan[p.status] || p.status, Program: p.program,
  'Nama pengusul': p.nama_pengaju, Organisasi: p.organisasi, 'Nama pondok / panti': p.nama_pondok, Jenis: p.jenis, Kota: p.kota,
  'Jumlah santri & pengurus': p.jumlah_penghuni, Pimpinan: p.pimpinan, 'Beras (kg/hari)': p.konsumsi_beras_kg, Kategori: p.kategori,
  Story: p.story, Rekomendasi: p.rekomendasi, 'Link Google Maps': peta(p), 'Link foto': (p.foto_urls || []).join('\n'),
})

// Satu daftar gabungan semua hal yang perlu perhatian (kendala aksi, bottleneck, to-do terlambat, stok alat)
function daftarPerhatian(d, bottleneck) {
  const t = (s) => (s ? String(s) : '')
  return [
    ...d.kendala.map((k) => ({ Jenis: 'Kendala aksi', 'Tanggal / tenggat': k.tanggal, 'Lokasi / item': k.lokasi, Kota: t(k.kota), 'Kategori / tahap': t(k.kategori), Keterangan: [NAMA_STATUS[k.status] || k.status, k.alasan].filter(Boolean).join(' - ') })),
    ...bottleneck.map((j) => ({ Jenis: 'Bottleneck', 'Tanggal / tenggat': j.tanggal, 'Lokasi / item': j.lokasi, Kota: t(j.kota), 'Kategori / tahap': tahapLabel(j.bottleneck_tahap), Keterangan: t(j.bottleneck) })),
    ...d.tugas_terlambat.map((x) => ({ Jenis: 'To-do terlambat', 'Tanggal / tenggat': x.tenggat, 'Lokasi / item': x.judul, Kota: '', 'Kategori / tahap': '', Keterangan: `PJ: ${x.pj || 'tanpa PJ'}` })),
    ...d.alat_perhatian.map((x) => ({ Jenis: 'Stok alat', 'Tanggal / tenggat': '', 'Lokasi / item': x.nama, Kota: '', 'Kategori / tahap': '', Keterangan: `Baik ${x.baik} · rusak ${x.rusak} · hilang ${x.hilang}${x.standar != null ? ` · standar ${x.standar}` : ''}` })),
  ]
}

// ================================================================ EXCEL
const A = (hex) => ({ argb: `FF${hex}` })
const ISI = (hex) => ({ type: 'pattern', pattern: 'solid', fgColor: A(hex) })
const TEPI = { style: 'thin', color: A(GARIS) }
const KOTAK = { top: TEPI, left: TEPI, bottom: TEPI, right: TEPI }
const batang = (n, maks, lebar = 12) => (n > 0 && maks > 0 ? '█'.repeat(Math.max(1, Math.round((n / maks) * lebar))) : '')

function banner(ws, baris, teks, hex, ukuran, kolomAkhir, tinggi) {
  ws.mergeCells(baris, 1, baris, kolomAkhir)
  const c = ws.getCell(baris, 1)
  c.value = teks
  c.font = { bold: true, size: ukuran, color: A('FFFFFF') }
  c.fill = ISI(hex)
  c.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  ws.getRow(baris).height = tinggi
}

function tile(ws, baris, kolom, label, nilai, warna = BIRU) {
  ws.mergeCells(baris, kolom, baris, kolom + 1)
  ws.mergeCells(baris + 1, kolom, baris + 1, kolom + 1)
  const l = ws.getCell(baris, kolom)
  l.value = label; l.font = { size: 9, color: A(ABU) }; l.fill = ISI(BIRU_MUDA); l.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
  const v = ws.getCell(baris + 1, kolom)
  v.value = nilai; v.font = { bold: true, size: 18, color: A(warna) }; v.fill = ISI('FFFFFF'); v.alignment = { horizontal: 'center', vertical: 'middle' }
  for (const r of [baris, baris + 1]) for (const k of [kolom, kolom + 1]) ws.getCell(r, k).border = KOTAK
}

// tabel kecil (2-3 kolom) untuk lembar Ringkasan; mengembalikan baris kosong berikutnya
function miniTabel(ws, baris, kolom, judul, kepala, rows, denganBatang = false) {
  const lebar = kepala.length
  ws.mergeCells(baris, kolom, baris, kolom + lebar - 1)
  const t = ws.getCell(baris, kolom)
  t.value = judul; t.font = { bold: true, color: A(BIRU_TUA) }; t.fill = ISI(BIRU_MUDA)
  kepala.forEach((h, i) => { const c = ws.getCell(baris + 1, kolom + i); c.value = h; c.font = { bold: true, size: 10, color: A('FFFFFF') }; c.fill = ISI(BIRU); c.border = KOTAK })
  const data = rows.length ? rows : [['Belum ada data', ...Array(lebar - 1).fill('')]]
  const maks = Math.max(0, ...rows.map((r) => Number(r[1]) || 0))
  data.forEach((r, ri) => {
    const nilai = denganBatang && rows.length ? [r[0], r[1], batang(Number(r[1]) || 0, maks)] : r
    nilai.forEach((v, i) => {
      const c = ws.getCell(baris + 2 + ri, kolom + i)
      c.value = v; c.border = KOTAK
      c.alignment = { vertical: 'middle', horizontal: typeof v === 'number' ? 'right' : 'left' }
      c.font = i === 2 && denganBatang ? { color: A(BIRU) } : { size: 10 }
      if (ri % 2) c.fill = ISI(LATAR)
    })
  })
  return baris + 2 + data.length
}

// tabel penuh dengan judul, header berwarna, garis, belang-belang, dan filter
function tabelPenuh(ws, judul, rows, { warna = {}, lebarMaks = 46, tab = BIRU } = {}) {
  const data = rows.length ? rows : [{ Keterangan: 'Tidak ada data' }]
  const kolom = Object.keys(data[0])
  ws.properties.tabColor = A(tab)
  banner(ws, 1, judul, BIRU_TUA, 14, Math.max(kolom.length, 4), 26)
  kolom.forEach((k, i) => {
    ws.getColumn(i + 1).width = Math.min(lebarMaks, Math.max(k.length + 4, ...data.slice(0, 60).map((r) => String(r[k] ?? '').split('\n')[0].length + 2)))
    const h = ws.getCell(2, i + 1)
    h.value = k; h.font = { bold: true, color: A('FFFFFF') }; h.fill = ISI(BIRU); h.border = KOTAK; h.alignment = { vertical: 'middle', wrapText: true }
  })
  ws.getRow(2).height = 22
  data.forEach((r, ri) => kolom.forEach((k, i) => {
    const v = r[k]
    const c = ws.getCell(3 + ri, i + 1)
    c.value = v ?? ''
    c.border = KOTAK
    c.alignment = { vertical: 'top', wrapText: true }
    if (typeof v === 'number' && /Rp|Nilai/.test(k)) c.numFmt = '#,##0'
    if (ri % 2) c.fill = ISI(LATAR)
    const w = warna[k]?.(v)
    if (w) { c.fill = ISI(w.bg); c.font = { bold: true, color: A(w.fg) } }
  }))
  ws.views = [{ state: 'frozen', ySplit: 2 }]
  ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: kolom.length } }
  ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
}

const WARNA_JENIS = (v) => ({ 'Kendala aksi': { bg: MERAH_MUDA, fg: MERAH }, Bottleneck: { bg: ORANYE_MUDA, fg: '9A5B00' }, 'To-do terlambat': { bg: KUNING_MUDA, fg: '7A6200' }, 'Stok alat': { bg: BIRU_MUDA, fg: BIRU_TUA } }[v])
const WARNA_STATUS = (v) => ({ Terlaksana: { bg: HIJAU_MUDA, fg: '1F7A43' }, Terjadwal: { bg: BIRU_MUDA, fg: BIRU_TUA }, 'Lewat jadwal': { bg: MERAH_MUDA, fg: MERAH }, Terlambat: { bg: MERAH_MUDA, fg: MERAH }, Bermasalah: { bg: MERAH_MUDA, fg: MERAH }, Ditunda: { bg: ORANYE_MUDA, fg: '9A5B00' }, Dibatalkan: { bg: ORANYE_MUDA, fg: '9A5B00' } }[v])

function lembarRingkasan(ws, { nama, jenis, per, d, bottleneck }) {
  const as = d.aset, a = d.aksi, t = d.tugas
  ws.properties.tabColor = A(BIRU_TUA)
  ws.views = [{ showGridLines: false }]
  for (let i = 1; i <= 12; i++) ws.getColumn(i).width = 13
  banner(ws, 1, 'Laporan Program Pangan · BUYD & FFC', BIRU_TUA, 18, 12, 34)
  banner(ws, 2, `${nama} · ${per.label}   |   dibuat ${new Date().toLocaleString('id-ID')}   |   Dashboard Leaders (hanya baca)`, BIRU, 11, 12, 22)
  const pAset = as.total ? Math.round((as.implementasi / as.total) * 100) : 0
  const baris = [
    [['Total aset', fmt(as.total)], ['Penerima manfaat (aset)', fmt(as.pm)], ['Aset sudah implementasi', `${pAset}%  (${fmt(as.implementasi)})`], ['Aset baru periode ini', fmt(as.baru)], ['Aset FFC', fmt(as.ffc)], ['Aset BUYD', fmt(as.buyd)]],
    [['Total aksi', fmt(a.total)], ['Aksi terlaksana', fmt(a.terlaksana)], ['Aksi terjadwal', fmt(a.terjadwal)], ['Aksi terkendala', fmt(a.terkendala), a.terkendala ? MERAH : BIRU], ['Total porsi (FFC)', fmt(a.porsi)], ['Beras kg (BUYD)', fmt(a.kg)]],
    [['To-do terlambat', fmt(t.terlambat), t.terlambat ? MERAH : BIRU], ['To-do selesai periode ini', fmt(t.selesai)], ['Mitra terlibat', fmt(d.mitra.unik)], ['Dana digunakan', rp(d.dana.total)], ['Bottleneck tercatat', fmt(bottleneck.length), bottleneck.length ? ORANYE : BIRU], ['Alat perlu perhatian', fmt(d.alat.perhatian), d.alat.perhatian ? MERAH : BIRU]],
  ]
  let r = 4
  baris.forEach((tiles) => {
    ws.getRow(r).height = 20; ws.getRow(r + 1).height = 32
    tiles.forEach(([l, v, w], i) => tile(ws, r, 1 + i * 2, l, v, w))
    r += 3
  })
  const sisa = Math.max(0, as.total - as.ffc - as.buyd)
  const e1 = miniTabel(ws, r, 1, 'Tren aksi', ['Periode', 'Aksi', ''], tren(jenis, per.mulai, d.per_tanggal), true)
  const e2 = miniTabel(ws, r, 5, 'Aksi per kota (8 teratas)', ['Kota', 'Aksi', ''], d.per_kota, true)
  const e3 = miniTabel(ws, r, 9, 'Aksi & aset per program', ['Program', 'Aksi', 'Aset'], [['FFC', a.ffc, as.ffc], ['BUYD', a.buyd, as.buyd], ...(sisa ? [['Belum dikategorikan', 0, sisa]] : [])])
  ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1 }
  return Math.max(e1, e2, e3)
}

export async function unduhExcelLeaders({ jenis, per, d, aset, jadwal }) {
  const usulan = await ambilUsulan()
  const nama = NAMA_JENIS[jenis] || 'Bulanan'
  const aksiP = jadwal.filter((j) => dalam(j.tanggal, per)).sort((x, y) => x.tanggal.localeCompare(y.tanggal))
  const bottleneck = aksiP.filter(adaBottleneck)
  const hari = iso(new Date())
  const perhatian = daftarPerhatian(d, bottleneck)
  const aksiBaris = aksiP.map((j) => {
    const b = barisAksi(j)
    return { ...b, Status: b.Status === 'Terjadwal' && j.tanggal < hari ? 'Lewat jadwal' : b.Status }
  })
  const mitra = d.mitra_daftar.map((m) => ({ Mitra: m.mitra, Jenis: m.jenis, 'Nilai (Rp)': m.nilai }))
  const dana = d.dana_kategori.map(([Kategori, n]) => ({ Kategori, 'Jumlah (Rp)': Number(n) }))
  const namaFile = `Laporan_Leaders_${nama.replace(/\s+/g, '_')}_${namaAman(per.label)}.xlsx`

  let E
  try { E = await loadLib('exceljs') } catch { E = null }
  if (!E) { // cadangan: Excel polos (pustaka berwarna gagal dimuat), isi tetap lengkap
    const ringkas = Object.entries({ Periode: `${nama} · ${per.label}`, 'Total aset': d.aset.total, 'Penerima manfaat (aset)': d.aset.pm, 'Aset baru periode': d.aset.baru, 'Total aksi': d.aksi.total, 'Aksi terlaksana': d.aksi.terlaksana, 'Aksi terkendala': d.aksi.terkendala, 'Porsi (FFC)': d.aksi.porsi, 'Beras kg (BUYD)': d.aksi.kg, 'To-do terlambat': d.tugas.terlambat, 'Bottleneck tercatat': bottleneck.length, 'Dana digunakan (Rp)': d.dana.total, 'Mitra unik': d.mitra.unik }).map(([Indikator, Nilai]) => ({ Indikator, Nilai }))
    return excelWorkbook([
      { nama: 'Ringkasan', data: ringkas }, { nama: 'Kendala & Bottleneck', data: perhatian }, { nama: 'Aksi periode', data: aksiBaris },
      { nama: 'Mitra', data: mitra }, { nama: 'Dana per kategori', data: dana }, { nama: 'Data aset', data: aset.map(barisAsetLeader) }, { nama: 'Usulan aset', data: usulan.map(barisUsulanLeader) },
    ], namaFile)
  }

  const wb = new E.Workbook()
  wb.creator = 'Program Pangan - Sekolah Relawan'
  wb.created = new Date()
  lembarRingkasan(wb.addWorksheet('Ringkasan'), { nama, jenis, per, d, bottleneck })
  tabelPenuh(wb.addWorksheet('Kendala & Bottleneck'), `Kendala & Bottleneck · ${per.label}`, perhatian, { warna: { Jenis: WARNA_JENIS }, tab: MERAH })
  tabelPenuh(wb.addWorksheet('Aksi periode'), `Daftar Aksi · ${per.label}`, aksiBaris, { warna: { Status: WARNA_STATUS } })

  // Mitra & dana: dua tabel berdampingan dalam satu lembar
  const wm = wb.addWorksheet('Mitra & Dana')
  wm.properties.tabColor = A(ORANYE)
  wm.views = [{ showGridLines: false }]
  ;[28, 18, 16, 4, 28, 18, 16].forEach((w, i) => { wm.getColumn(i + 1).width = w })
  banner(wm, 1, `Mitra & Dana · ${per.label}`, BIRU_TUA, 14, 7, 26)
  wm.getCell(2, 1).value = `Kolaborasi mitra: ${d.mitra.jumlah} · nilai kontribusi ${rp(d.mitra.nilai)}`; wm.getCell(2, 1).font = { color: A(ABU) }
  wm.getCell(2, 5).value = `Dana digunakan: ${rp(d.dana.total)} · ${d.dana.transaksi} transaksi`; wm.getCell(2, 5).font = { color: A(ABU) }
  miniTabel(wm, 4, 1, 'Kolaborasi mitra', ['Mitra', 'Jenis', 'Nilai (Rp)'], d.mitra_daftar.map((m) => [m.mitra, m.jenis || '', Number(m.nilai) || 0]))
  const maksD = Math.max(0, ...d.dana_kategori.map(([, n]) => Number(n)))
  miniTabel(wm, 4, 5, 'Dana per kategori', ['Kategori', 'Jumlah (Rp)', 'Proporsi'], d.dana_kategori.map(([k, n]) => [k, Number(n), batang(Number(n), maksD)]))
  for (const [kol, n] of [[3, d.mitra_daftar.length], [6, d.dana_kategori.length]]) for (let i = 0; i < n; i++) wm.getCell(6 + i, kol).numFmt = '#,##0'
  wm.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }

  tabelPenuh(wb.addWorksheet('Data aset'), 'Data Aset', aset.map(barisAsetLeader))
  tabelPenuh(wb.addWorksheet('Usulan aset'), 'Usulan Aset dari Relawan', usulan.map(barisUsulanLeader), { warna: { Status: (v) => ({ Menunggu: { bg: ORANYE_MUDA, fg: '9A5B00' }, Disetujui: { bg: HIJAU_MUDA, fg: '1F7A43' }, Ditolak: { bg: MERAH_MUDA, fg: MERAH } }[v]) } })

  unduhBlob(new Blob([await wb.xlsx.writeBuffer()], { type: OOXML }), namaFile)
}

// ================================================================ POWERPOINT (ringkas: 6 slide + lanjutan bila daftar panjang)
export async function unduhPptLeaders({ jenis, per, d, aset, jadwal }) {
  const Pptx = await loadLib('pptx')
  const usulan = await ambilUsulan()
  const nama = NAMA_JENIS[jenis] || 'Bulanan'
  const as = d.aset, a = d.aksi, t = d.tugas
  const hari = iso(new Date())
  const label = per.label
  const aksiP = jadwal.filter((j) => dalam(j.tanggal, per)).sort((x, y) => x.tanggal.localeCompare(y.tanggal))
  const bottleneck = aksiP.filter(adaBottleneck)
  const p = new Pptx()
  p.layout = 'LAYOUT_WIDE'
  p.title = `Laporan Leaders ${nama} - Program Pangan`
  p.author = 'Program Pangan - Sekolah Relawan'
  let no = 1

  const slide = (judul) => {
    no += 1
    const s = p.addSlide()
    s.background = { color: LATAR }
    s.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.95, fill: { color: BIRU_TUA }, line: { color: BIRU_TUA, width: 0 } })
    s.addShape(p.ShapeType.rect, { x: 0, y: 0.95, w: 13.33, h: 0.06, fill: { color: BIRU }, line: { color: BIRU, width: 0 } })
    s.addText(judul, { x: 0.45, y: 0.12, w: 8.5, h: 0.7, fontSize: 24, bold: true, color: 'FFFFFF', fontFace: 'Calibri', valign: 'middle' })
    s.addText(`${nama} · ${label}`, { x: 7.6, y: 0.12, w: 5.3, h: 0.7, fontSize: 13, color: 'DCE4FF', fontFace: 'Calibri', align: 'right', valign: 'middle' })
    s.addText('Laporan Leaders · Program Pangan - Sekolah Relawan', { x: 0.45, y: 7.1, w: 8, h: 0.3, fontSize: 9, color: ABU, fontFace: 'Calibri' })
    s.addText(`${no}`, { x: 12.3, y: 7.1, w: 0.6, h: 0.3, fontSize: 9, color: ABU, align: 'right', fontFace: 'Calibri' })
    return s
  }
  const panel = (s, x, y, w, h, judul, warna = BIRU) => {
    s.addShape(p.ShapeType.roundRect, { x, y, w, h, fill: { color: 'FFFFFF' }, line: { color: GARIS, width: 1 }, rectRadius: 0.08 })
    s.addShape(p.ShapeType.rect, { x, y: y + 0.1, w: 0.07, h: 0.32, fill: { color: warna }, line: { color: warna, width: 0 } })
    s.addText(judul, { x: x + 0.18, y: y + 0.07, w: w - 0.3, h: 0.38, fontSize: 13, bold: true, color: TEKS, fontFace: 'Calibri', valign: 'middle' })
  }
  const tile = (s, x, y, w, h, angka, ket, warna = BIRU) => {
    s.addShape(p.ShapeType.roundRect, { x, y, w, h, fill: { color: 'FFFFFF' }, line: { color: GARIS, width: 1 }, rectRadius: 0.08 })
    s.addShape(p.ShapeType.rect, { x, y: y + 0.12, w: 0.07, h: h - 0.24, fill: { color: warna }, line: { color: warna, width: 0 } })
    s.addText(String(angka), { x: x + 0.12, y: y + 0.05, w: w - 0.18, h: h * 0.58, fontSize: h > 1 ? 26 : 22, bold: true, color: warna, valign: 'middle', fontFace: 'Calibri' })
    s.addText(ket, { x: x + 0.12, y: y + h * 0.58, w: w - 0.18, h: h * 0.38, fontSize: 10, color: ABU, valign: 'top', fontFace: 'Calibri' })
  }
  const kosong = (s, x, y, w, h, teks = 'Belum ada data') => s.addText(teks, { x, y, w, h, fontSize: 12, color: ABU, align: 'center', valign: 'middle', italic: true })
  const head = (cols, warna = BIRU) => cols.map((h) => ({ text: h, options: { bold: true, color: 'FFFFFF', fill: { color: warna }, fontSize: 10 } }))
  const sel = (v, extra = {}) => ({ text: String(v ?? '-'), options: { fontSize: 10, color: TEKS, ...extra } })
  const tabel = (s, kolom, baris, x, y, w, colW, warna) => s.addTable([head(kolom, warna), ...baris], { x, y, w, colW, rowH: 0.3, border: { type: 'solid', color: GARIS, pt: 1 }, fill: { color: 'FFFFFF' }, fontFace: 'Calibri', valign: 'middle' })
  const batang = (s, labels, values, x, y, w, h, warna = BIRU, horizontal = false) => s.addChart(p.ChartType.bar, [{ name: 'Jumlah', labels, values }],
    { x, y, w, h, barDir: horizontal ? 'bar' : 'col', chartColors: [warna], ...(horizontal ? { catAxisOrientation: 'maxMin', valGridLine: { style: 'none' } } : { valGridLine: { color: GARIS, size: 0.5 } }), showValue: true, showLegend: false, catAxisLabelFontSize: 10, valAxisLabelFontSize: 9, valAxisMajorUnit: 1 })
  const donat = (s, labels, values, warna, x, y, w, h) => s.addChart(p.ChartType.doughnut, [{ name: 'Data', labels, values }],
    { x, y, w, h, holeSize: 55, chartColors: warna, showLegend: true, legendPos: 'b', legendFontSize: 10, showPercent: false, showValue: true, dataLabelColor: 'FFFFFF', dataLabelFontSize: 12 })
  const warnaStatus = (j) => { const s = statusDari(j); return s === 'terlaksana' ? HIJAU : s === 'terjadwal' ? (j.tanggal < hari ? MERAH : BIRU) : MERAH }

  // 1. Sampul
  const c = p.addSlide()
  c.background = { color: BIRU_TUA }
  c.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 0.4, h: 7.5, fill: { color: BIRU }, line: { color: BIRU, width: 0 } })
  c.addText('Laporan Program Pangan', { x: 0.9, y: 1.7, w: 11.7, h: 1.0, fontSize: 44, bold: true, color: 'FFFFFF', fontFace: 'Calibri' })
  c.addText('Beras Untuk Yatim Dhuafa (BUYD) dan Free Food Car (FFC)', { x: 0.9, y: 2.7, w: 11.7, h: 0.5, fontSize: 20, color: 'DCE4FF', fontFace: 'Calibri' })
  c.addText(`${nama} · ${label}`, { x: 0.9, y: 3.25, w: 11.7, h: 0.5, fontSize: 18, bold: true, color: 'FFFFFF', fontFace: 'Calibri' })
  ;[[fmt(as.total), 'Aset'], [fmt(as.pm), 'Penerima manfaat'], [`${a.terlaksana}/${a.total}`, 'Aksi terlaksana'], [fmt(a.porsi + a.kg), 'Porsi + kg beras']].forEach(([n, k], i) => {
    c.addShape(p.ShapeType.roundRect, { x: 0.9 + i * 3.0, y: 4.5, w: 2.8, h: 1.3, fill: { color: BIRU }, line: { color: '5A7BEA', width: 1 }, rectRadius: 0.1 })
    c.addText(n, { x: 0.9 + i * 3.0, y: 4.55, w: 2.8, h: 0.75, fontSize: 28, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', fontFace: 'Calibri' })
    c.addText(k, { x: 0.9 + i * 3.0, y: 5.25, w: 2.8, h: 0.4, fontSize: 12, color: 'DCE4FF', align: 'center', fontFace: 'Calibri' })
  })
  c.addText('Sekolah Relawan · Dashboard Leaders (hanya baca)', { x: 0.9, y: 6.7, w: 11.7, h: 0.4, fontSize: 12, color: 'DCE4FF', fontFace: 'Calibri' })

  // 2. Ringkasan (angka, tren, kota, program dalam satu slide)
  const r = slide('Ringkasan')
  const pAset = as.total ? Math.round((as.implementasi / as.total) * 100) : 0
  ;[
    [fmt(as.total), 'Total aset'], [fmt(as.pm), 'Penerima manfaat (aset)'], [`${pAset}%`, 'Aset sudah implementasi'], [a.total, 'Total aksi periode'], [a.terlaksana, 'Aksi terlaksana'], [a.terkendala, 'Aksi terkendala', a.terkendala ? MERAH : BIRU],
  ].forEach(([n, k, w], i) => tile(r, 0.4 + i * 2.1, 1.25, 1.95, 1.05, n, k, w))
  ;[
    [fmt(a.porsi), 'Porsi (FFC)'], [fmt(a.kg), 'Beras kg (BUYD)'], [fmt(a.pm), 'Penerima manfaat aksi'], [d.mitra.unik, 'Mitra terlibat'], [rp(d.dana.total), 'Dana digunakan'], [bottleneck.length, 'Bottleneck tercatat', bottleneck.length ? ORANYE : BIRU],
  ].forEach(([n, k, w], i) => tile(r, 0.4 + i * 2.1, 2.45, 1.95, 0.95, n, k, w))
  const tr = tren(jenis, per.mulai, d.per_tanggal)
  panel(r, 0.4, 3.6, 5.3, 3.4, jenis === 'mingguan' ? 'Aksi per hari' : jenis === 'bulanan' ? 'Aksi per minggu' : 'Aksi per bulan')
  batang(r, tr.map(([k]) => k), tr.map(([, n]) => n), 0.5, 4.05, 5.1, 2.9)
  panel(r, 5.85, 3.6, 3.9, 3.4, 'Aksi per kota (8 teratas)')
  if (d.per_kota.length) batang(r, d.per_kota.map(([k]) => k), d.per_kota.map(([, n]) => n), 5.95, 4.05, 3.7, 2.9, BIRU, true)
  else kosong(r, 5.95, 4.05, 3.7, 2.9, 'Kota belum diisi')
  panel(r, 9.9, 3.6, 3.03, 3.4, 'Aksi per program', ORANYE)
  const ap = [['FFC', a.ffc], ['BUYD', a.buyd]].filter(([, n]) => n > 0)
  if (ap.length) donat(r, ap.map(([k]) => k), ap.map(([, n]) => n), ap.map(([k]) => (k === 'FFC' ? BIRU : ORANYE)), 9.95, 4.05, 2.95, 2.9)
  else kosong(r, 9.95, 4.05, 2.95, 2.9, 'Belum ada aksi')

  // 3. Kendala & bottleneck (dua tabel berdampingan; berlanjut ke slide berikutnya bila panjang)
  const PER = 8
  const hal = Math.max(1, Math.ceil(d.kendala.length / PER), Math.ceil(bottleneck.length / PER))
  for (let i = 0; i < hal; i++) {
    const s = slide(i === 0 ? 'Kendala & Bottleneck' : 'Kendala & Bottleneck (lanjutan)')
    panel(s, 0.4, 1.25, 6.2, 5.7, `Aksi terkendala (${d.kendala.length})`, MERAH)
    const kd = d.kendala.slice(i * PER, (i + 1) * PER)
    if (kd.length) tabel(s, ['Tanggal', 'Lokasi', 'Status', 'Alasan / kategori'], kd.map((k) => [sel(tglPendek(k.tanggal)), sel(potong(k.lokasi, 26)), sel(NAMA_STATUS[k.status] || k.status, { color: MERAH, bold: true }), sel(potong([k.kategori, k.alasan].filter(Boolean).join(' - ') || '-', 70))]), 0.55, 1.8, 5.9, [0.8, 1.6, 1.0, 2.5], MERAH)
    else kosong(s, 0.55, 1.8, 5.9, 4.5, i === 0 ? '✅ Tidak ada kendala pada periode ini' : '(selesai)')
    panel(s, 6.75, 1.25, 6.18, 5.7, `Bottleneck & kendala lainnya (${bottleneck.length})`, ORANYE)
    const bn = bottleneck.slice(i * PER, (i + 1) * PER)
    if (bn.length) tabel(s, ['Tanggal', 'Lokasi', 'Tahap tertahan', 'Catatan'], bn.map((j) => [sel(tglPendek(j.tanggal)), sel(potong(j.lokasi, 24)), sel(tahapLabel(j.bottleneck_tahap) || '-', { color: '9A5B00', bold: true }), sel(potong(j.bottleneck || '-', 80))]), 6.9, 1.8, 5.9, [0.8, 1.5, 1.2, 2.4], ORANYE)
    else kosong(s, 6.9, 1.8, 5.9, 4.5, i === 0 ? '✅ Tidak ada bottleneck tercatat' : '(selesai)')
  }

  // 4. To-do, stok alat, mitra & dana (empat panel)
  const q = slide('To-do, Stok Alat, Mitra & Dana')
  panel(q, 0.4, 1.25, 6.2, 2.8, `To-do · ${t.terlambat} terlambat`, t.terlambat ? MERAH : BIRU)
  q.addText(`Akan dikerjakan ${t.todo}  ·  Sedang dikerjakan ${t.proses}  ·  Menunggu ${t.menunggu}  ·  Selesai periode ini ${t.selesai}`, { x: 0.55, y: 1.68, w: 5.9, h: 0.3, fontSize: 10, color: ABU })
  if (d.tugas_terlambat.length) tabel(q, ['To-do terlambat', 'PJ', 'Tenggat'], d.tugas_terlambat.slice(0, 5).map((x) => [sel(potong(x.judul, 44)), sel(potong(x.pj || 'Tanpa PJ', 14)), sel(tglPendek(x.tenggat))]), 0.55, 2.05, 5.9, [3.6, 1.4, 0.9])
  else kosong(q, 0.55, 2.1, 5.9, 1.8, '✅ Tidak ada to-do terlambat')
  panel(q, 6.75, 1.25, 6.18, 2.8, `Stok alat · ${d.alat.perhatian} perlu perhatian`, d.alat.perhatian ? MERAH : BIRU)
  q.addText(`${d.alat.total} jenis alat tercatat  ·  ${d.alat.belum_dicek} belum pernah dicek`, { x: 6.9, y: 1.68, w: 5.9, h: 0.3, fontSize: 10, color: ABU })
  if (d.alat_perhatian.length) tabel(q, ['Alat', 'Baik', 'Rusak', 'Hilang', 'Standar'], d.alat_perhatian.slice(0, 5).map((x) => [sel(potong(x.nama, 28)), sel(x.baik), sel(x.rusak), sel(x.hilang), sel(x.standar ?? '-')]), 6.9, 2.05, 5.9, [2.6, 0.8, 0.8, 0.8, 0.9])
  else kosong(q, 6.9, 2.1, 5.9, 1.8, '✅ Semua alat yang dicek aman')
  if (d.alat_perhatian.length > 5) q.addText(`+${d.alat_perhatian.length - 5} alat lainnya (lihat Excel)`, { x: 6.9, y: 3.75, w: 5.9, h: 0.25, fontSize: 9, italic: true, color: ABU })
  panel(q, 0.4, 4.2, 6.2, 2.8, `Kolaborasi mitra · ${d.mitra.jumlah} · ${rp(d.mitra.nilai)}`, ORANYE)
  if (d.mitra_daftar.length) tabel(q, ['Mitra', 'Jenis', 'Nilai'], d.mitra_daftar.slice(0, 6).map((m) => [sel(potong(m.mitra, 34)), sel(potong(m.jenis || '-', 14)), sel(m.nilai ? rp(m.nilai) : '-')]), 0.55, 4.7, 5.9, [3.2, 1.3, 1.4], ORANYE)
  else kosong(q, 0.55, 4.7, 5.9, 2.0, 'Belum ada kolaborasi pada periode ini')
  panel(q, 6.75, 4.2, 6.18, 2.8, `Dana per kategori · ${rp(d.dana.total)} (${d.dana.transaksi} transaksi)`, ORANYE)
  if (d.dana_kategori.length) batang(q, d.dana_kategori.map(([k]) => k), d.dana_kategori.map(([, n]) => Number(n)), 6.85, 4.65, 6.0, 2.3, ORANYE, true)
  else kosong(q, 6.85, 4.65, 6.0, 2.3, 'Belum ada penggunaan dana')

  // 5. Daftar aksi (padat: 12 baris per slide, maksimal 60 aksi; selengkapnya di Excel)
  const BARIS = 12
  const daftarAksi = aksiP.slice(0, 60)
  for (let i = 0; i < Math.max(1, Math.ceil(daftarAksi.length / BARIS)); i++) {
    const s = slide(i === 0 ? 'Daftar Aksi' : 'Daftar Aksi (lanjutan)')
    if (!daftarAksi.length) { kosong(s, 0.4, 1.8, 12.5, 4, 'Belum ada aksi pada periode ini'); break }
    tabel(s, ['Tanggal', 'Program', 'Lokasi', 'Kota', 'Bantuan', 'PM', 'Status', 'Kendala / bottleneck'],
      daftarAksi.slice(i * BARIS, (i + 1) * BARIS).map((j) => {
        const st = statusDari(j)
        return [sel(tglPendek(j.tanggal)), sel(j.program, { bold: true, color: j.program === 'BUYD' ? ORANYE : BIRU }), sel(potong(j.lokasi, 30)), sel(potong(j.kota || '-', 16)),
          sel(j.jumlah_bantuan ? `${fmt(j.jumlah_bantuan)} ${j.satuan || ''}` : '-'), sel(j.jumlah_pm ?? '-'),
          sel(st === 'terjadwal' && j.tanggal < hari ? 'Lewat jadwal' : NAMA_STATUS[st], { bold: true, color: warnaStatus(j) }),
          sel(potong([j.kendala_alasan, j.bottleneck && `Bottleneck: ${j.bottleneck}`].filter(Boolean).join(' | ') || '-', 60))]
      }), 0.4, 1.3, 12.5, [0.8, 0.8, 2.7, 1.5, 1.4, 0.7, 1.2, 3.4])
    if (i === Math.ceil(daftarAksi.length / BARIS) - 1 && aksiP.length > daftarAksi.length) s.addText(`Menampilkan ${daftarAksi.length} dari ${aksiP.length} aksi. Daftar lengkap ada di file Excel.`, { x: 0.4, y: 6.8, w: 12.5, h: 0.3, fontSize: 10, italic: true, color: ABU })
  }

  // 6. Aset & usulan aset
  const asetBaru = aset.filter((x) => x.dari_pengajuan && dalam(x.dibuat_pada, per))
  const usulanP = usulan.filter((x) => dalam(x.dibuat_pada, per))
  const ab = slide('Aset & Usulan Aset')
  tile(ab, 0.4, 1.3, 3.0, 1.2, asetBaru.length, 'Aset baru disetujui (periode ini)')
  tile(ab, 0.4, 2.65, 3.0, 1.2, usulanP.length, 'Usulan aset masuk (periode ini)')
  tile(ab, 0.4, 4.0, 3.0, 1.2, usulan.filter((x) => x.status === 'baru').length, 'Usulan menunggu verifikasi', ORANYE)
  tile(ab, 0.4, 5.35, 3.0, 1.2, `${pAset}%`, `Aset sudah implementasi (${fmt(as.implementasi)} dari ${fmt(as.total)})`, HIJAU)
  panel(ab, 3.6, 1.3, 4.2, 5.25, 'Seluruh aset per program')
  const sisa = Math.max(0, as.total - as.ffc - as.buyd)
  const pa = [['FFC', as.ffc], ['BUYD', as.buyd], ['Belum dikategorikan', sisa]].filter(([, n]) => n > 0)
  if (pa.length) donat(ab, pa.map(([k]) => k), pa.map(([, n]) => n), pa.map(([k]) => (k === 'FFC' ? BIRU : k === 'BUYD' ? ORANYE : NETRAL)), 3.7, 1.8, 4.0, 4.6)
  else kosong(ab, 3.7, 1.8, 4.0, 4.6, 'Belum ada aset')
  panel(ab, 7.95, 1.3, 4.98, 5.25, 'Aset baru periode ini', HIJAU)
  const daftar = asetBaru.slice(0, 12).map((x) => ({ text: `${x.nama}${x.kota ? ` (${x.kota})` : ''}${x.program ? ` · ${x.program}` : ''}`, options: { bullet: true, breakLine: true } }))
  if (daftar.length) ab.addText(daftar, { x: 8.1, y: 1.8, w: 4.7, h: 4.6, fontSize: 11, color: TEKS, valign: 'top', fontFace: 'Calibri' })
  else kosong(ab, 8.1, 1.8, 4.7, 4.6, 'Belum ada aset baru pada periode ini')
  if (asetBaru.length > 12) ab.addText(`+${asetBaru.length - 12} aset lainnya (lihat Excel)`, { x: 8.1, y: 6.2, w: 4.7, h: 0.3, fontSize: 9, italic: true, color: ABU })
  ab.addText(`Dibuat otomatis dari Dashboard Leaders pada ${new Date().toLocaleString('id-ID')}. Data hanya untuk dibaca.`, { x: 3.6, y: 6.7, w: 9.3, h: 0.3, fontSize: 9, italic: true, color: ABU })

  await p.writeFile({ fileName: `Laporan_Leaders_${nama.replace(/\s+/g, '_')}_${namaAman(per.label)}.pptx` })
}
