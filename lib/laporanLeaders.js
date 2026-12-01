import { loadLib } from '@/lib/loadlib'
import { supabase } from '@/lib/supabase'
import { fmt, iso, mapsLink } from '@/lib/util'
import { excelWorkbook, barisAksi, unduhBlob, namaAman } from '@/lib/ekspor'
import { NAMA_JENIS, rp, tglPendek, tren } from '@/lib/dashboard'

// Laporan untuk leaders (PPT dan Excel). Hanya membaca: isinya adalah data yang sama dengan yang tampil di dashboard leaders.
// Aksen warna biru supaya berbeda dari laporan PIC yang hijau.
const BIRU = '3157D5', BIRU_TUA = '1E3A9E', BIRU_MUDA = 'E9EEFF', ORANYE = 'E08A00', MERAH = 'C8402F', TEKS = '1B2233', ABU = '677089', LATAR = 'F6F7FB', GARIS = 'DDE2F0', NETRAL = '64748B'
const OOXML = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

const peta = (r) => (r.latitude != null && r.longitude != null ? mapsLink(r.latitude, r.longitude) : r.lokasi_maps || '')
const statusUsulan = { baru: 'Menunggu', disetujui: 'Disetujui', ditolak: 'Ditolak' }
const dalam = (tgl, per) => { const t = String(tgl || '').slice(0, 10); return t >= per.mulai && t <= per.akhir }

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

// ---------------------------------------------------------------- Excel (berwarna biru; bila pustaka gagal dimuat, Excel polos)
async function tulisExcel(sheets, namaFile) {
  let E
  try { E = await loadLib('exceljs') } catch { return excelWorkbook(sheets, namaFile) }
  const wb = new E.Workbook()
  wb.creator = 'Program Pangan - Sekolah Relawan'
  wb.created = new Date()
  sheets.forEach(({ nama, data }) => {
    const rows = data.length ? data : [{ Keterangan: 'Tidak ada data' }]
    const kolom = Object.keys(rows[0])
    const ws = wb.addWorksheet(nama.slice(0, 31), { properties: { tabColor: { argb: `FF${BIRU}` } }, views: [{ state: 'frozen', ySplit: 1 }] })
    ws.columns = kolom.map((k) => ({ header: k, key: k, width: Math.min(48, Math.max(k.length + 2, ...rows.slice(0, 50).map((r) => String(r[k] ?? '').split('\n')[0].length + 2))) }))
    rows.forEach((r) => ws.addRow(kolom.map((k) => r[k] ?? '')))
    const h = ws.getRow(1)
    h.height = 22
    h.eachCell((c) => {
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${BIRU}` } }
      c.alignment = { vertical: 'middle' }
    })
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: kolom.length } }
  })
  const buf = await wb.xlsx.writeBuffer()
  unduhBlob(new Blob([buf], { type: OOXML }), namaFile)
}

export async function unduhExcelLeaders({ jenis, per, d, aset, jadwal }) {
  const usulan = await ambilUsulan()
  const nama = NAMA_JENIS[jenis] || 'Bulanan'
  const as = d.aset, a = d.aksi, t = d.tugas
  const ringkas = [
    ['Periode', `${nama} · ${per.label}`], ['Dibuat pada', new Date().toLocaleString('id-ID')],
    ['Total aset', as.total], ['Penerima manfaat (seluruh aset)', as.pm], ['Aset sudah implementasi', as.implementasi], ['Aset FFC', as.ffc], ['Aset BUYD', as.buyd], ['Aset baru pada periode', as.baru],
    ['Total aksi periode', a.total], ['Aksi terlaksana', a.terlaksana], ['Aksi terjadwal', a.terjadwal], ['Aksi terkendala', a.terkendala], ['Aksi FFC', a.ffc], ['Aksi BUYD', a.buyd],
    ['Total porsi (FFC)', a.porsi], ['Beras (kg, BUYD)', a.kg], ['Penerima manfaat aksi periode', a.pm],
    ['To-do akan dikerjakan', t.todo], ['To-do sedang dikerjakan', t.proses], ['To-do menunggu / terkendala', t.menunggu], ['To-do selesai pada periode', t.selesai], ['To-do terlambat', t.terlambat],
    ['Kolaborasi mitra', d.mitra.jumlah], ['Mitra unik', d.mitra.unik], ['Nilai kontribusi mitra (Rp)', d.mitra.nilai], ['Dana digunakan (Rp)', d.dana.total], ['Transaksi dana', d.dana.transaksi],
    ['Alat perlu perhatian', d.alat.perhatian], ['Alat belum pernah dicek', d.alat.belum_dicek],
  ].map(([Indikator, Nilai]) => ({ Indikator, Nilai }))
  const aksiPeriode = jadwal.filter((j) => dalam(j.tanggal, per)).sort((x, y) => x.tanggal.localeCompare(y.tanggal))

  await tulisExcel([
    { nama: 'Ringkasan', data: ringkas },
    { nama: 'Tren aksi', data: tren(jenis, per.mulai, d.per_tanggal).map(([Periode, n]) => ({ Periode, 'Jumlah aksi': n })) },
    { nama: 'Aksi per kota', data: d.per_kota.map(([Kota, n]) => ({ Kota, 'Jumlah aksi': n })) },
    { nama: 'Aksi periode', data: aksiPeriode.map(barisAksi) },
    { nama: 'Kendala', data: d.kendala.map((k) => ({ Tanggal: k.tanggal, Lokasi: k.lokasi, Kota: k.kota, Status: k.status, Kategori: k.kategori, 'Alasan / kendala': k.alasan })) },
    { nama: 'To-do terlambat', data: d.tugas_terlambat.map((x) => ({ 'To-do': x.judul, 'Penanggung jawab': x.pj, Tenggat: x.tenggat })) },
    { nama: 'Alat perhatian', data: d.alat_perhatian.map((x) => ({ Alat: x.nama, Baik: x.baik, Rusak: x.rusak, Hilang: x.hilang, Standar: x.standar })) },
    { nama: 'Mitra', data: d.mitra_daftar.map((m) => ({ Mitra: m.mitra, Jenis: m.jenis, 'Nilai (Rp)': m.nilai })) },
    { nama: 'Dana per kategori', data: d.dana_kategori.map(([Kategori, n]) => ({ Kategori, 'Jumlah (Rp)': Number(n) })) },
    { nama: 'Data aset', data: aset.map(barisAsetLeader) },
    { nama: 'Usulan aset', data: usulan.map(barisUsulanLeader) },
  ], `Laporan_Leaders_${nama.replace(/\s+/g, '_')}_${namaAman(per.label)}.xlsx`)
}

// ---------------------------------------------------------------- PowerPoint (biru)
export async function unduhPptLeaders({ jenis, per, d, aset, jadwal }) {
  const Pptx = await loadLib('pptx')
  const usulan = await ambilUsulan()
  const nama = NAMA_JENIS[jenis] || 'Bulanan'
  const as = d.aset, a = d.aksi, t = d.tugas
  const hari = iso(new Date())
  const label = per.label
  const p = new Pptx()
  p.layout = 'LAYOUT_WIDE'
  p.title = `Laporan Leaders ${nama} - Program Pangan`
  p.author = 'Program Pangan - Sekolah Relawan'

  const slide = (judul, sub) => {
    const s = p.addSlide()
    s.background = { color: LATAR }
    s.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.18, fill: { color: BIRU }, line: { color: BIRU, width: 0 } })
    s.addText(judul, { x: 0.6, y: 0.4, w: 12.1, h: 0.7, fontSize: 28, bold: true, color: BIRU_TUA, fontFace: 'Calibri' })
    if (sub) s.addText(sub, { x: 0.6, y: 1.0, w: 12.1, h: 0.4, fontSize: 14, color: ABU, fontFace: 'Calibri' })
    return s
  }
  const kartu = (s, x, y, w, h, angka, ket, warna = BIRU) => {
    s.addShape(p.ShapeType.roundRect, { x, y, w, h, fill: { color: 'FFFFFF' }, line: { color: GARIS, width: 1 }, rectRadius: 0.12 })
    s.addText(String(angka), { x: x + 0.1, y: y + 0.12, w: w - 0.2, h: h * 0.55, fontSize: 28, bold: true, color: warna, align: 'center', valign: 'middle', fontFace: 'Calibri' })
    s.addText(ket, { x: x + 0.1, y: y + h * 0.64, w: w - 0.2, h: h * 0.28, fontSize: 12, color: ABU, align: 'center', valign: 'top', fontFace: 'Calibri' })
  }
  const kosong = (s, x, y, w, h, teks = 'Belum ada data') => s.addText(teks, { x, y, w, h, fontSize: 14, color: ABU, align: 'center', valign: 'middle', italic: true })
  const judulKecil = (s, teks, x, y, w) => s.addText(teks, { x, y, w, h: 0.4, fontSize: 16, bold: true, color: TEKS, fontFace: 'Calibri' })
  const head = (cols) => cols.map((h) => ({ text: h, options: { bold: true, color: 'FFFFFF', fill: { color: BIRU }, fontSize: 12 } }))
  const sel = (v, extra = {}) => ({ text: String(v ?? '-'), options: { fontSize: 11, color: TEKS, ...extra } })
  const tabel = (s, kolom, baris, x, y, w, colW) => s.addTable([head(kolom), ...baris], { x, y, w, colW, border: { type: 'solid', color: GARIS, pt: 1 }, fill: { color: 'FFFFFF' }, fontFace: 'Calibri', valign: 'middle' })
  const batang = (s, labels, values, x, y, w, h, warna = BIRU, horizontal = false) => s.addChart(p.ChartType.bar,
    [{ name: 'Jumlah', labels, values }],
    { x, y, w, h, barDir: horizontal ? 'bar' : 'col', chartColors: [warna], ...(horizontal ? { catAxisOrientation: 'maxMin', valGridLine: { style: 'none' } } : { valGridLine: { color: GARIS, size: 0.5 } }), showValue: true, showLegend: false, catAxisLabelFontSize: 11, valAxisLabelFontSize: 10 })
  const donat = (s, labels, values, warna, x, y, w, h) => s.addChart(p.ChartType.doughnut, [{ name: 'Data', labels, values }],
    { x, y, w, h, holeSize: 55, chartColors: warna, showLegend: true, legendPos: 'b', showPercent: false, showValue: true, dataLabelColor: 'FFFFFF', dataLabelFontSize: 14 })

  // 1. Sampul
  const c = p.addSlide()
  c.background = { color: BIRU_TUA }
  c.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 0.35, h: 7.5, fill: { color: BIRU }, line: { color: BIRU, width: 0 } })
  c.addText(`Laporan Program Pangan`, { x: 0.9, y: 2.3, w: 11.7, h: 1.0, fontSize: 44, bold: true, color: 'FFFFFF', fontFace: 'Calibri' })
  c.addText('Beras Untuk Yatim Dhuafa (BUYD) dan Free Food Car (FFC)', { x: 0.9, y: 3.3, w: 11.7, h: 0.6, fontSize: 22, color: 'DCE4FF', fontFace: 'Calibri' })
  c.addText(`${nama} · ${label}`, { x: 0.9, y: 3.95, w: 11.7, h: 0.5, fontSize: 18, color: 'DCE4FF', fontFace: 'Calibri' })
  c.addText('Sekolah Relawan · Dashboard Leaders (hanya baca)', { x: 0.9, y: 6.3, w: 11.7, h: 0.4, fontSize: 14, color: 'DCE4FF', fontFace: 'Calibri' })

  // 2. Ringkasan
  const r = slide('Ringkasan', `${nama} · ${label}`)
  const pAset = as.total ? Math.round((as.implementasi / as.total) * 100) : 0
  ;[
    [fmt(as.total), 'Total aset'], [fmt(as.pm), 'Penerima manfaat (aset)'], [`${pAset}%`, 'Aset sudah implementasi'], [fmt(as.baru), 'Aset baru periode ini'], [d.mitra.unik, 'Mitra terlibat'],
    [a.total, 'Total aksi'], [a.terlaksana, 'Aksi terlaksana'], [a.terkendala, 'Aksi terkendala', a.terkendala ? MERAH : BIRU], [fmt(a.porsi), 'Total porsi (FFC)'], [fmt(a.kg), 'Beras kg (BUYD)'],
  ].forEach(([n, k, w], i) => kartu(r, 0.6 + (i % 5) * 2.45, 1.7 + Math.floor(i / 5) * 2.3, 2.3, 2.0, n, k, w))
  r.addText(`Dana digunakan pada periode: ${rp(d.dana.total)} (${d.dana.transaksi} transaksi) · Nilai kontribusi mitra: ${rp(d.mitra.nilai)}`, { x: 0.6, y: 6.4, w: 12.1, h: 0.5, fontSize: 12, color: ABU, italic: true })

  // 3. Tren & per kota
  const tr = tren(jenis, per.mulai, d.per_tanggal)
  const g = slide(jenis === 'mingguan' ? 'Aksi per Hari' : jenis === 'bulanan' ? 'Aksi per Minggu' : 'Aksi per Bulan', label)
  judulKecil(g, 'Tren jumlah aksi', 0.6, 1.6, 6.4)
  batang(g, tr.map(([k]) => k), tr.map(([, n]) => n), 0.6, 2.0, 6.4, 4.8)
  judulKecil(g, 'Aksi per kota (8 teratas)', 7.4, 1.6, 5.3)
  if (d.per_kota.length) batang(g, d.per_kota.map(([k]) => k), d.per_kota.map(([, n]) => n), 7.4, 2.0, 5.3, 4.8, BIRU, true)
  else kosong(g, 7.4, 2.0, 5.3, 4.8, 'Kota belum diisi')

  // 4. Program
  const pr = slide('Aksi dan Aset per Program', label)
  const ap = [['FFC', a.ffc], ['BUYD', a.buyd]].filter(([, n]) => n > 0)
  judulKecil(pr, 'Aksi periode ini', 0.6, 1.6, 5.6)
  if (ap.length) donat(pr, ap.map(([k]) => k), ap.map(([, n]) => n), ap.map(([k]) => (k === 'FFC' ? BIRU : ORANYE)), 0.6, 2.0, 5.6, 4.8)
  else kosong(pr, 0.6, 2.0, 5.6, 4.8, 'Belum ada aksi pada periode ini')
  const sisa = Math.max(0, as.total - as.ffc - as.buyd)
  const pa = [['FFC', as.ffc], ['BUYD', as.buyd], ['Belum dikategorikan', sisa]].filter(([, n]) => n > 0)
  judulKecil(pr, 'Seluruh aset', 6.9, 1.6, 5.8)
  if (pa.length) donat(pr, pa.map(([k]) => k), pa.map(([, n]) => n), pa.map(([k]) => (k === 'FFC' ? BIRU : k === 'BUYD' ? ORANYE : NETRAL)), 6.9, 2.0, 5.8, 4.8)
  else kosong(pr, 6.9, 2.0, 5.8, 4.8, 'Belum ada aset')

  // 5. Kendala
  const kd = slide('Kendala & Bottleneck', label)
  if (!d.kendala.length) kosong(kd, 0.6, 1.8, 12.1, 4, 'Tidak ada kendala atau keterlambatan tercatat pada periode ini')
  else tabel(kd, ['Tanggal', 'Lokasi', 'Status', 'Kategori', 'Alasan / kendala'],
    d.kendala.slice(0, 10).map((k) => [sel(tglPendek(k.tanggal)), sel(k.lokasi), sel(k.status), sel(k.kategori || '-'), sel(k.alasan || '-')]), 0.6, 1.6, 12.1, [1.2, 3.0, 1.5, 2.2, 4.2])

  // 6. To-do
  const td = slide('To-do & Tindak Lanjut', label)
  ;[[t.todo, 'Akan dikerjakan'], [t.proses, 'Sedang dikerjakan'], [t.menunggu, 'Menunggu / terkendala'], [t.selesai, 'Selesai pada periode'], [t.terlambat, 'Terlambat', t.terlambat ? MERAH : BIRU]]
    .forEach(([n, k, w], i) => kartu(td, 0.6 + i * 2.45, 1.6, 2.3, 1.6, n, k, w))
  if (d.tugas_terlambat.length) tabel(td, ['To-do terlambat', 'Penanggung jawab', 'Tenggat'],
    d.tugas_terlambat.map((x) => [sel(x.judul), sel(x.pj || 'Tanpa PJ'), sel(tglPendek(x.tenggat))]), 0.6, 3.5, 12.1, [7.0, 3.0, 2.1])
  else kosong(td, 0.6, 3.5, 12.1, 2.5, 'Tidak ada to-do terlambat')

  // 7. Stok alat
  const al = slide('Stok Alat', label)
  kartu(al, 0.6, 1.6, 3.0, 1.6, d.alat.total, 'Jenis alat tercatat')
  kartu(al, 0.6, 3.4, 3.0, 1.6, d.alat.perhatian, 'Perlu perhatian', d.alat.perhatian ? MERAH : BIRU)
  kartu(al, 0.6, 5.2, 3.0, 1.6, d.alat.belum_dicek, 'Belum pernah dicek', ORANYE)
  if (d.alat_perhatian.length) tabel(al, ['Alat', 'Baik', 'Rusak', 'Hilang', 'Standar'],
    d.alat_perhatian.slice(0, 9).map((x) => [sel(x.nama), sel(x.baik), sel(x.rusak), sel(x.hilang), sel(x.standar ?? '-')]), 4.0, 1.6, 8.7, [3.9, 1.1, 1.2, 1.2, 1.3])
  else kosong(al, 4.0, 1.6, 8.7, 4.5, 'Semua alat yang dicek dalam kondisi aman')

  // 8. Mitra & dana
  const md = slide('Mitra & Dana', label)
  kartu(md, 0.6, 1.6, 3.0, 1.5, d.mitra.jumlah, 'Kolaborasi mitra')
  kartu(md, 0.6, 3.3, 3.0, 1.5, rp(d.mitra.nilai), 'Nilai kontribusi mitra')
  kartu(md, 0.6, 5.0, 3.0, 1.5, rp(d.dana.total), `Dana digunakan (${d.dana.transaksi} transaksi)`)
  if (d.mitra_daftar.length) tabel(md, ['Mitra', 'Jenis', 'Nilai'], d.mitra_daftar.map((m) => [sel(m.mitra), sel(m.jenis || '-'), sel(m.nilai ? rp(m.nilai) : '-')]), 4.0, 1.6, 4.7, [2.2, 1.2, 1.3])
  else kosong(md, 4.0, 1.6, 4.7, 2.5, 'Belum ada kolaborasi')
  judulKecil(md, 'Dana per kategori (Rp)', 9.0, 1.6, 3.7)
  if (d.dana_kategori.length) batang(md, d.dana_kategori.map(([k]) => k), d.dana_kategori.map(([, n]) => Number(n)), 9.0, 2.0, 3.7, 4.6, BIRU, true)
  else kosong(md, 9.0, 2.0, 3.7, 4.6, 'Belum ada penggunaan dana')

  // 9. Daftar aksi periode (maks. 40 baris; selengkapnya di Excel)
  const aksiP = jadwal.filter((j) => dalam(j.tanggal, per)).sort((x, y) => x.tanggal.localeCompare(y.tanggal))
  const BARIS = 8
  const potong = aksiP.slice(0, 40)
  for (let i = 0; i < Math.max(1, Math.ceil(potong.length / BARIS)); i++) {
    const s = slide('Daftar Aksi', potong.length > BARIS ? `${label} · halaman ${i + 1}` : label)
    if (!potong.length) { kosong(s, 0.6, 1.8, 12.1, 4, 'Belum ada aksi pada periode ini'); break }
    tabel(s, ['Tanggal', 'Program', 'Lokasi', 'Kota', 'Bantuan', 'PM', 'Status'],
      potong.slice(i * BARIS, (i + 1) * BARIS).map((j) => [sel(tglPendek(j.tanggal)), sel(j.program), sel(j.lokasi), sel(j.kota || '-'),
        sel(j.jumlah_bantuan ? `${fmt(j.jumlah_bantuan)} ${j.satuan || ''}` : '-'), sel(j.jumlah_pm ?? '-'),
        sel(j.status_aksi === 'terjadwal' && j.tanggal < hari ? 'Lewat jadwal' : ({ terjadwal: 'Terjadwal', terlaksana: 'Terlaksana', terlambat: 'Terlambat', ditunda: 'Ditunda', dibatalkan: 'Dibatalkan', bermasalah: 'Bermasalah' }[j.status_aksi || (j.selesai ? 'terlaksana' : 'terjadwal')]))]),
      0.6, 1.6, 12.1, [1.2, 1.1, 3.6, 2.0, 1.8, 0.9, 1.5])
    if (i === Math.ceil(potong.length / BARIS) - 1 && aksiP.length > potong.length) s.addText(`Menampilkan ${potong.length} dari ${aksiP.length} aksi. Daftar lengkap ada di file Excel.`, { x: 0.6, y: 6.9, w: 12.1, h: 0.4, fontSize: 11, color: ABU, italic: true })
  }

  // 10. Aset baru & usulan aset
  const asetBaru = aset.filter((x) => x.dari_pengajuan && dalam(x.dibuat_pada, per))
  const usulanP = usulan.filter((x) => dalam(x.dibuat_pada, per))
  const ab = slide('Aset Baru & Usulan Aset', label)
  kartu(ab, 0.6, 1.6, 3.0, 1.5, asetBaru.length, 'Aset baru disetujui')
  kartu(ab, 0.6, 3.3, 3.0, 1.5, usulanP.length, 'Usulan aset masuk')
  kartu(ab, 0.6, 5.0, 3.0, 1.5, usulan.filter((x) => x.status === 'baru').length, 'Usulan menunggu verifikasi', ORANYE)
  ab.addText('Aset baru periode ini', { x: 4.0, y: 1.6, w: 8.7, h: 0.4, fontSize: 16, bold: true, color: TEKS })
  const daftar = asetBaru.slice(0, 10).map((x) => ({ text: `${x.nama}${x.kota ? ` (${x.kota})` : ''}${x.program ? ` · ${x.program}` : ''}`, options: { bullet: true, breakLine: true } }))
  if (daftar.length) ab.addText(daftar, { x: 4.0, y: 2.0, w: 8.7, h: 4.2, fontSize: 13, color: TEKS, valign: 'top' })
  else kosong(ab, 4.0, 2.0, 8.7, 4.2, 'Belum ada aset baru pada periode ini')

  // 11. Penutup
  const z = p.addSlide()
  z.background = { color: BIRU_TUA }
  z.addText('Terima kasih', { x: 0.9, y: 2.6, w: 11.7, h: 1.0, fontSize: 40, bold: true, color: 'FFFFFF', fontFace: 'Calibri' })
  z.addText(`Laporan ini dibuat otomatis dari Dashboard Leaders pada ${new Date().toLocaleString('id-ID')}. Data hanya untuk dibaca.`, { x: 0.9, y: 3.6, w: 11.7, h: 0.8, fontSize: 16, color: 'DCE4FF', fontFace: 'Calibri' })

  await p.writeFile({ fileName: `Laporan_Leaders_${nama.replace(/\s+/g, '_')}_${namaAman(per.label)}.pptx` })
}
