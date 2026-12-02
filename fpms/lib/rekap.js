import { loadLib } from '@/lib/loadlib'
import { count, fmt, sum, porsiOf, kgOf, iso, statusAksi, bermasalah, labelStatus, hariKeMinggu, LABEL_MINGGU } from '@/lib/util'
import { rekapRelawan, relawanTerlibat, peserta, namaBulan } from '@/lib/relawan'
import { excelWorkbook, barisAset, barisAksi, barisPengajuan } from '@/lib/ekspor'
import { terlambatTugas, STATUS_TUGAS, URUT_STATUS, PRIORITAS } from '@/lib/tugas'
import { LABEL_TAHAP } from '@/lib/checklist'

const UTAMA = 'C86D19', UTAMA_GELAP = '7C3F09', AKSEN = '1E6B52', TEKS = '1E2430', ABU = '5E6675', LATAR = 'F7F6F3', GARIS = 'E5E0D8', MERAH = 'B91C1C'
const HARI = LABEL_MINGGU
const tglPendek = (s) => new Date(`${s}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })

const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
export function hitungRekap({ jenis, mulai, akhir, jadwal, aset, pengajuan, tugas = [] }) {
  const hari = iso(new Date())
  const dalam = (ts) => { const d = iso(new Date(ts)); return d >= mulai && d <= akhir }
  const aksi = jadwal.filter((j) => j.tanggal >= mulai && j.tanggal <= akhir).sort((a, b) => a.tanggal.localeCompare(b.tanggal))
  const per = (prog) => aksi.filter((j) => j.program === prog)
  let labels, values
  if (jenis === 'mingguan') {
    labels = HARI
    values = HARI.map((_, i) => aksi.filter((j) => hariKeMinggu(new Date(`${j.tanggal}T00:00:00`).getDay()) === i).length)
  } else if (jenis === 'semester' || jenis === 'tahunan') {
    const m0 = Number(mulai.slice(5, 7)) - 1
    labels = Array.from({ length: jenis === 'tahunan' ? 12 : 6 }, (_, i) => BLN[m0 + i])
    values = labels.map((_, i) => aksi.filter((j) => Number(j.tanggal.slice(5, 7)) - 1 === m0 + i).length)
  } else {
    labels = ['Minggu 1', 'Minggu 2', 'Minggu 3', 'Minggu 4', 'Minggu 5']
    values = labels.map((_, i) => aksi.filter((j) => Math.min(5, Math.ceil(Number(j.tanggal.slice(8, 10)) / 7)) === i + 1).length)
  }
  const kendala = aksi.filter((j) => bermasalah(j, hari)).map((j) => ({
    ...j,
    statusLabel: labelStatus(j, hari),
    alasan: j.kendala_alasan || (statusAksi(j) === 'terjadwal' ? 'Belum ada laporan pelaksanaan (lewat jadwal)' : '-'),
    kategori: j.kendala_kategori || (statusAksi(j) === 'terjadwal' ? 'Belum dilaporkan' : 'Belum diisi'),
  }))
  const bottleneck = aksi.filter((j) => String(j.bottleneck || '').trim() || j.bottleneck_tahap)
    .map((j) => ({ ...j, tahapLabel: j.bottleneck_tahap ? (LABEL_TAHAP[j.bottleneck_tahap] || 'Lainnya') : '-', catatan: String(j.bottleneck || '').trim() || '-' }))
  const tSelesai = tugas.filter((t) => t.status === 'selesai' && t.selesai_pada && dalam(t.selesai_pada))
  const tTerlambat = tugas.filter((t) => terlambatTugas(t, hari) && t.tenggat <= akhir)
  const tTenggat = tugas.filter((t) => t.tenggat && t.tenggat >= mulai && t.tenggat <= akhir && t.status !== 'selesai')
  const tMap = new Map()
  ;[...tSelesai, ...tTerlambat, ...tTenggat].forEach((t) => tMap.set(t.id, t))
  const tDaftar = [...tMap.values()].sort((a, b) => (a.tenggat || '9999').localeCompare(b.tenggat || '9999'))
  const tugasStat = {
    selesai: tSelesai.length, terlambat: tTerlambat.length, dibuat: tugas.filter((t) => dalam(t.dibuat_pada)).length,
    proses: tugas.filter((t) => t.status === 'proses').length, total: tugas.length,
    perStatus: URUT_STATUS.map((s) => [STATUS_TUGAS[s], tugas.filter((t) => t.status === s).length]),
  }
  return {
    hari, aksi,
    terlaksana: aksi.filter((j) => statusAksi(j) === 'terlaksana').length,
    terjadwal: aksi.filter((j) => statusAksi(j) === 'terjadwal' && j.tanggal >= hari).length,
    ffc: per('FFC'), buyd: per('BUYD'),
    porsi: porsiOf(aksi), kg: kgOf(aksi), pm: sum(aksi, 'jumlah_pm'),
    perKota: count(aksi, (j) => j.kota).slice(0, 8),
    tren: { labels, values },
    kendala, bottleneck, perKategori: count(kendala, (k) => k.kategori),
    relawan: relawanTerlibat(aksi),
    perRelawan: rekapRelawan(aksi, null, false).slice(0, 8),
    bulanLabel: namaBulan(new Date(`${mulai}T00:00:00`)),
    tugasStat, tugasDaftar: tDaftar, tugasPeriode: new Set(tDaftar.map((t) => t.id)),
    totalAset: aset.length,
    asetLama: aset.filter((a) => !a.dari_pengajuan).length,
    asetDariRelawan: aset.filter((a) => a.dari_pengajuan).length,
    pmSemua: sum(aset, 'jumlah_pm'),
    progAset: { FFC: aset.filter((a) => a.program === 'FFC').length, BUYD: aset.filter((a) => a.program === 'BUYD').length, kosong: aset.filter((a) => !a.program).length },
    perCluster: count(aset, (a) => a.cluster).slice(0, 6),
    asetBaru: aset.filter((a) => a.dari_pengajuan && dalam(a.dibuat_pada)),
    pengajuanMasuk: pengajuan.filter((p) => dalam(p.dibuat_pada)),
  }
}

export async function excelRekapLengkap({ jenis, mulai, akhir, label, jadwal, aset, pengajuan, tugas = [], kegiatan = [] }) {
  const st = hitungRekap({ jenis, mulai, akhir, jadwal, aset, pengajuan, tugas })
  const ringkas = [
    ['Periode', label], ['Total aksi', st.aksi.length], ['Terlaksana', st.terlaksana], ['Masih terjadwal', st.terjadwal], ['Aksi terkendala', st.kendala.length],
    ['Kendala lainnya (bottleneck)', st.bottleneck.length], ['Aksi FFC', st.ffc.length], ['Aksi BUYD', st.buyd.length], ['Total porsi (FFC)', st.porsi],
    ['Total beras kg (BUYD)', st.kg], ['Penerima manfaat (aksi periode)', st.pm], ['Relawan terlibat', st.relawan.length], ['Usulan aset masuk', st.pengajuanMasuk.length],
    ['Aset baru disetujui', st.asetBaru.length], ['Total aset (lama + baru)', st.totalAset], ['Aset lama (data awal)', st.asetLama],
    ['Aset baru dari relawan', st.asetDariRelawan], ['Penerima manfaat seluruh aset', st.pmSemua],
  ]
  const tPer = new Map(rekapRelawan(st.aksi, null, true).map((r) => [r.key, r.jumlah]))
  const lPer = rekapRelawan(st.aksi, null, false)
  const tAll = new Map(rekapRelawan(jadwal, null, true).map((r) => [r.key, r.jumlah]))
  const lAll = new Map(rekapRelawan(jadwal, null, false).map((r) => [r.key, r.jumlah]))
  const nama = new Map()
  ;[...lPer, ...rekapRelawan(jadwal, null, false)].forEach((r) => nama.set(r.key, r.nama))
  const relawan = [...nama.entries()].map(([key, n]) => ({
    Nama: n, 'Aksi diikuti (periode)': lPer.find((r) => r.key === key)?.jumlah || 0, 'Aksi terlaksana (periode)': tPer.get(key) || 0,
    'Aksi diikuti (semua waktu)': lAll.get(key) || 0, 'Aksi terlaksana (semua waktu)': tAll.get(key) || 0,
  })).sort((a, b) => b['Aksi terlaksana (semua waktu)'] - a['Aksi terlaksana (semua waktu)'] || a.Nama.localeCompare(b.Nama, 'id'))
  await excelWorkbook([
    { nama: 'Ringkasan', data: ringkas.map(([k, v]) => ({ Keterangan: k, Nilai: v })) },
    { nama: 'Aksi periode', data: st.aksi.map(barisAksi) },
    ...(kegiatan.length ? [{ nama: 'Dokumentasi kegiatan', data: kegiatan.map((k) => ({ Tanggal: k.tanggal, Program: k.program, Lokasi: k.lokasi, Kota: k.kota, Relawan: (k.relawan || []).join(', '), Cerita: k.story_implementasi || '', 'Link dokumentasi': k.link_dokumentasi || '', 'Foto 1': k.foto_dokumentasi?.[0] || '', 'Foto 2': k.foto_dokumentasi?.[1] || '', 'Foto 3': k.foto_dokumentasi?.[2] || '' })) }] : []),
    { nama: 'Bottleneck', data: st.bottleneck.map((k) => ({ Tanggal: k.tanggal, Program: k.program, Lokasi: k.lokasi, Kota: k.kota, 'Tahap tertahan': k.tahapLabel, 'Bottleneck / kendala lainnya': k.catatan })) },
    { nama: 'Kendala', data: st.kendala.map((k) => ({ Tanggal: k.tanggal, Program: k.program, Lokasi: k.lokasi, Status: k.statusLabel, Kategori: k.kategori, 'Alasan / kendala': k.alasan })) },
    { nama: 'Data aset (lama+baru)', data: aset.map(barisAset) },
    { nama: 'Usulan aset periode', data: st.pengajuanMasuk.map(barisPengajuan) },
    { nama: 'Relawan', data: relawan },
    {
      nama: 'To-do',
      data: tugas.map((t) => ({
        Judul: t.judul, Deskripsi: t.deskripsi, Status: STATUS_TUGAS[t.status], Prioritas: PRIORITAS[t.prioritas], Tenggat: t.tenggat,
        'Terlambat': terlambatTugas(t, st.hari) ? 'Ya' : '', 'Penanggung jawab': t.penanggung_jawab,
        'Aset terkait': aset.find((a) => a.id === t.aset_id)?.nama || '', 'Aksi terkait': jadwal.find((j) => j.id === t.jadwal_id)?.lokasi || '',
        'Tampil di jadwal': t.tampil_di_jadwal ? 'Ya' : '', Dibuat: (t.dibuat_pada || '').slice(0, 10), 'Selesai pada': (t.selesai_pada || '').slice(0, 10),
        'Relevan periode ini': st.tugasPeriode.has(t.id) ? 'Ya' : 'Tidak',
      })),
    },
  ], `Rekap_Lengkap_${jenis}_${mulai}.xlsx`)
}

async function fotoData(url) {
  try {
    const r = await fetch(url)
    if (!r.ok) return null
    const b = await r.blob()
    return await new Promise((res) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = () => res(null); f.readAsDataURL(b) })
  } catch { return null }
}

export async function buatRekap({ jenis, mulai, akhir, label, jadwal, aset, pengajuan, tugas = [], kolaborasi = [], dana = [], alat = [], opname = [], kegiatan = [] }) {
  const Pptx = await loadLib('pptx')
  const st = hitungRekap({ jenis, mulai, akhir, jadwal, aset, pengajuan, tugas })
  const p = new Pptx()
  p.layout = 'LAYOUT_WIDE'
  const nama = { mingguan: 'Mingguan', bulanan: 'Bulanan', semester: 'Per 6 Bulan', tahunan: 'Tahunan' }[jenis] || 'Bulanan'
  p.title = `Rekap Aksi ${nama} Program Pangan`
  p.author = 'Program Pangan - Sekolah Relawan'
  let no = 1

  const slide = (judul, sub) => {
    no += 1
    const s = p.addSlide()
    s.background = { color: LATAR }
    s.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.92, fill: { color: UTAMA_GELAP }, line: { color: UTAMA_GELAP, width: 0 } })
    s.addShape(p.ShapeType.rect, { x: 0, y: 0.92, w: 13.33, h: 0.06, fill: { color: UTAMA }, line: { color: UTAMA, width: 0 } })
    s.addText(judul, { x: 0.55, y: 0.12, w: 8.6, h: 0.68, fontSize: 23, bold: true, color: 'FFFFFF', fontFace: 'Calibri', valign: 'middle' })
    s.addText(sub || `${nama} · ${label}`, { x: 8.2, y: 0.12, w: 4.58, h: 0.68, fontSize: 12, color: 'FFE7C2', fontFace: 'Calibri', align: 'right', valign: 'middle' })
    s.addText(`Laporan PIC Program Pangan · ${label}`, { x: 0.55, y: 7.12, w: 9.5, h: 0.28, fontSize: 9, color: ABU, fontFace: 'Calibri' })
    s.addText(`${no}`, { x: 12.1, y: 7.12, w: 0.68, h: 0.28, fontSize: 9, color: ABU, align: 'right', fontFace: 'Calibri' })
    return s
  }
  const kartu = (s, x, y, w, h, angka, ket, warna = UTAMA) => {
    s.addShape(p.ShapeType.roundRect, { x, y, w, h, fill: { color: 'FFFFFF' }, line: { color: GARIS, width: 1 }, rectRadius: 0.1 })
    s.addShape(p.ShapeType.rect, { x, y: y + 0.12, w: 0.07, h: Math.max(0.2, h - 0.24), fill: { color: warna }, line: { color: warna, width: 0 } })
    s.addText(String(angka), { x: x + 0.16, y: y + 0.1, w: w - 0.24, h: h * 0.55, fontSize: h > 1.5 ? 28 : 22, bold: true, color: warna, align: 'center', valign: 'middle', fontFace: 'Calibri' })
    s.addText(ket, { x: x + 0.16, y: y + h * 0.62, w: w - 0.24, h: h * 0.3, fontSize: 11, color: ABU, align: 'center', valign: 'top', fontFace: 'Calibri' })
  }
  const kosong = (s, x, y, w, h, t = 'Belum ada data') => s.addText(t, { x, y, w, h, fontSize: 13, color: ABU, align: 'center', valign: 'middle', italic: true })
  const head = (cols, warna = UTAMA) => cols.map((h) => ({ text: h, options: { bold: true, color: 'FFFFFF', fill: { color: warna }, fontSize: 11 } }))
  const sel = (v, extra = {}) => ({ text: String(v ?? '-'), options: { fontSize: 10.5, color: TEKS, ...extra } })
  const tabelOpt = { border: { type: 'solid', color: GARIS, pt: 1 }, fill: { color: 'FFFFFF' }, fontFace: 'Calibri', valign: 'middle' }

  const c = p.addSlide()
  c.background = { color: UTAMA_GELAP }
  c.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 0.38, h: 7.5, fill: { color: UTAMA }, line: { color: UTAMA, width: 0 } })
  c.addText(`Rekap Operasional ${nama}`, { x: 0.85, y: 1.75, w: 11.7, h: 0.95, fontSize: 42, bold: true, color: 'FFFFFF', fontFace: 'Calibri' })
  c.addText('Program Pangan - BUYD & FFC (Tim PIC)', { x: 0.85, y: 2.7, w: 11.7, h: 0.5, fontSize: 20, color: 'FFE7C2', fontFace: 'Calibri' })
  c.addText(label, { x: 0.85, y: 3.25, w: 11.7, h: 0.5, fontSize: 18, bold: true, color: 'FFFFFF', fontFace: 'Calibri' })
  ;[
    [st.aksi.length, 'Total aksi'],
    [`${st.terlaksana}/${st.aksi.length}`, 'Terlaksana'],
    [fmt(st.porsi + st.kg), 'Porsi + kg beras'],
    [st.kendala.length + st.bottleneck.length, 'Kendala & bottleneck'],
  ].forEach(([n, k], i) => {
    c.addShape(p.ShapeType.roundRect, { x: 0.85 + i * 3.0, y: 4.5, w: 2.8, h: 1.3, fill: { color: UTAMA }, line: { color: 'E3964A', width: 1 }, rectRadius: 0.1 })
    c.addText(String(n), { x: 0.85 + i * 3.0, y: 4.55, w: 2.8, h: 0.75, fontSize: 26, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', fontFace: 'Calibri' })
    c.addText(k, { x: 0.85 + i * 3.0, y: 5.25, w: 2.8, h: 0.4, fontSize: 12, color: 'FFF4E6', align: 'center', fontFace: 'Calibri' })
  })
  c.addText('Sekolah Relawan · Laporan Operasional PIC', { x: 0.85, y: 6.7, w: 11.7, h: 0.4, fontSize: 12, color: 'FFE7C2', fontFace: 'Calibri' })

  const r = slide('Ringkasan Aksi', label)
  const kpi = [
    [st.aksi.length, 'Total aksi'],
    [st.terlaksana, 'Sudah terlaksana', AKSEN],
    [st.terjadwal, 'Masih terjadwal'],
    [st.kendala.length, 'Aksi terkendala', st.kendala.length ? MERAH : UTAMA],
    [st.bottleneck.length, 'Kendala lainnya', st.bottleneck.length ? UTAMA : AKSEN],
    [st.relawan.length, 'Relawan terlibat'],
    [st.ffc.length, 'Aksi FFC'],
    [st.buyd.length, 'Aksi BUYD'],
    [fmt(st.porsi), 'Total porsi (FFC)'],
    [fmt(st.kg), 'Total beras kg (BUYD)'],
  ]
  kpi.forEach(([a, k, w], i) => kartu(r, 0.55 + (i % 5) * 2.48, 1.35 + Math.floor(i / 5) * 2.3, 2.32, 2.0, a, k, w))
  r.addText(`Penerima manfaat aksi: ${fmt(st.pm)} · Kendala lainnya merupakan catatan hambatan tambahan yang tidak mengubah status aksi.`, { x: 0.55, y: 6.15, w: 12.2, h: 0.5, fontSize: 11, color: ABU, italic: true })

  const g = slide('Infografis Aksi', label)
  if (st.aksi.length === 0) kosong(g, 0.55, 1.5, 12.2, 4.5, 'Belum ada aksi pada periode ini')
  else {
    const prog = [['FFC', st.ffc.length], ['BUYD', st.buyd.length]].filter(([, n]) => n > 0)
    g.addText('Aksi per program', { x: 0.55, y: 1.35, w: 5.6, h: 0.4, fontSize: 15, bold: true, color: TEKS })
    g.addChart(p.ChartType.doughnut, [{ name: 'Program', labels: prog.map(([k]) => k), values: prog.map(([, n]) => n) }],
      { x: 0.55, y: 1.8, w: 5.6, h: 4.8, holeSize: 55, chartColors: prog.map(([k]) => (k === 'FFC' ? UTAMA : AKSEN)), showLegend: true, legendPos: 'b', showPercent: false, showValue: true, dataLabelColor: 'FFFFFF', dataLabelFontSize: 14 })
    g.addText('Aksi per kota', { x: 6.75, y: 1.35, w: 6.0, h: 0.4, fontSize: 15, bold: true, color: TEKS })
    if (st.perKota.length) g.addChart(p.ChartType.bar, [{ name: 'Aksi', labels: st.perKota.map(([k]) => k), values: st.perKota.map(([, n]) => n) }],
      { x: 6.75, y: 1.8, w: 6.0, h: 4.8, barDir: 'bar', chartColors: [UTAMA], catAxisOrientation: 'maxMin', showValue: true, valGridLine: { style: 'none' }, catAxisLabelFontSize: 11, valAxisLabelFontSize: 10, showLegend: false })
    else kosong(g, 6.75, 1.8, 6.0, 4.8, 'Kota belum diisi')
  }

  const t = slide(jenis === 'mingguan' ? 'Aksi per Hari' : jenis === 'bulanan' ? 'Aksi per Minggu' : 'Aksi per Bulan', label)
  t.addText(jenis === 'mingguan' ? 'Jumlah aksi per hari' : jenis === 'bulanan' ? 'Jumlah aksi per minggu' : 'Jumlah aksi per bulan', { x: 0.55, y: 1.35, w: 6.4, h: 0.4, fontSize: 15, bold: true, color: TEKS })
  t.addChart(p.ChartType.bar, [{ name: 'Aksi', labels: st.tren.labels, values: st.tren.values }],
    { x: 0.55, y: 1.8, w: 6.4, h: 4.8, barDir: 'col', chartColors: [UTAMA], showValue: true, valGridLine: { color: GARIS, size: 0.5 }, showLegend: false, valAxisMajorUnit: 1 })
  t.addText('Penerima manfaat per program', { x: 7.35, y: 1.35, w: 5.4, h: 0.4, fontSize: 15, bold: true, color: TEKS })
  t.addChart(p.ChartType.bar, [{ name: 'Penerima manfaat', labels: ['FFC', 'BUYD'], values: [sum(st.ffc, 'jumlah_pm'), sum(st.buyd, 'jumlah_pm')] }],
    { x: 7.35, y: 1.8, w: 5.4, h: 4.8, barDir: 'col', chartColors: [AKSEN], showValue: true, valGridLine: { color: GARIS, size: 0.5 }, showLegend: false })

  const halKendala = Math.max(1, Math.ceil(st.kendala.length / 7), Math.ceil(st.bottleneck.length / 7))
  for (let i = 0; i < halKendala; i++) {
    const skd = slide(i === 0 ? 'Kendala & Kendala Lainnya' : 'Kendala & Kendala Lainnya (lanjutan)', label)
    skd.addText(`Aksi terkendala (${st.kendala.length})`, { x: 0.55, y: 1.25, w: 6.0, h: 0.35, fontSize: 14, bold: true, color: MERAH })
    const kdSlice = st.kendala.slice(i * 7, (i + 1) * 7)
    if (kdSlice.length) {
      skd.addTable(
        [head(['Tgl', 'Lokasi', 'Status', 'Alasan / kendala'], MERAH), ...kdSlice.map((k) => [sel(tglPendek(k.tanggal)), sel(k.lokasi), sel(k.statusLabel, { color: MERAH, bold: true }), sel(k.alasan)])],
        { x: 0.55, y: 1.65, w: 6.0, colW: [0.85, 1.75, 1.15, 2.25], ...tabelOpt }
      )
    } else kosong(skd, 0.55, 1.65, 6.0, 4.5, i === 0 ? 'Tidak ada kendala aksi pada periode ini' : '(selesai)')

    skd.addText(`Kendala lainnya / bottleneck (${st.bottleneck.length})`, { x: 6.78, y: 1.25, w: 6.0, h: 0.35, fontSize: 14, bold: true, color: UTAMA_GELAP })
    const bnSlice = st.bottleneck.slice(i * 7, (i + 1) * 7)
    if (bnSlice.length) {
      skd.addTable(
        [head(['Tgl', 'Lokasi', 'Tahap', 'Kendala lainnya'], UTAMA), ...bnSlice.map((k) => [sel(tglPendek(k.tanggal)), sel(k.lokasi), sel(k.tahapLabel, { color: UTAMA_GELAP, bold: true }), sel(k.catatan)])],
        { x: 6.78, y: 1.65, w: 6.0, colW: [0.85, 1.65, 1.2, 2.3], ...tabelOpt }
      )
    } else kosong(skd, 6.78, 1.65, 6.0, 4.5, i === 0 ? 'Tidak ada kendala lainnya tercatat' : '(selesai)')
  }

  const rl = slide('Relawan Terlibat', label)
  kartu(rl, 0.55, 1.45, 3.0, 2.1, st.relawan.length, 'Relawan terlibat')
  kartu(rl, 0.55, 3.8, 3.0, 2.1, st.aksi.filter((j) => peserta(j).length).length, 'Aksi dengan relawan tercatat', AKSEN)
  rl.addText('Aksi yang diikuti per relawan (8 teratas)', { x: 3.9, y: 1.35, w: 8.88, h: 0.4, fontSize: 15, bold: true, color: TEKS })
  if (st.perRelawan.length) rl.addChart(p.ChartType.bar, [{ name: 'Aksi diikuti', labels: st.perRelawan.map((x) => x.nama), values: st.perRelawan.map((x) => x.jumlah) }],
    { x: 3.9, y: 1.8, w: 8.88, h: 4.8, barDir: 'bar', chartColors: [UTAMA], catAxisOrientation: 'maxMin', showValue: true, valGridLine: { style: 'none' }, catAxisLabelFontSize: 11, showLegend: false, valAxisMajorUnit: 1 })
  else kosong(rl, 3.9, 1.8, 8.88, 4.8, 'Belum ada relawan tercatat pada aksi periode ini')

  const td = slide('To-do & Tindak Lanjut', label)
  ;[
    [st.tugasStat.selesai, 'Selesai pada periode', AKSEN],
    [st.tugasStat.proses, 'Sedang dikerjakan', UTAMA],
    [st.tugasStat.terlambat, 'Terlambat', st.tugasStat.terlambat ? MERAH : AKSEN],
    [st.tugasStat.dibuat, 'To-do baru dibuat', UTAMA_GELAP],
  ].forEach(([n, k, w], i) => kartu(td, 0.55 + i * 3.12, 1.35, 2.92, 1.5, n, k, w))
  const warnaS = { 'Akan dikerjakan': '64748B', 'Sedang dikerjakan': UTAMA, 'Menunggu / terkendala': 'B45309', Selesai: AKSEN }
  const ps = st.tugasStat.perStatus.filter(([, n]) => n > 0)
  if (ps.length) td.addChart(p.ChartType.doughnut, [{ name: 'To-do', labels: ps.map(([k]) => k), values: ps.map(([, n]) => n) }],
    { x: 0.55, y: 3.05, w: 4.2, h: 3.8, holeSize: 55, chartColors: ps.map(([k]) => warnaS[k]), showLegend: true, legendPos: 'b', showValue: true, dataLabelColor: 'FFFFFF' })
  else kosong(td, 0.55, 3.05, 4.2, 3.8, 'Belum ada to-do')
  const tb = st.tugasDaftar.map((t) => [sel(t.judul), sel(t.penanggung_jawab || '-'), sel(t.tenggat ? tglPendek(t.tenggat) : '-'), sel(terlambatTugas(t, st.hari) ? `${STATUS_TUGAS[t.status]} (terlambat)` : STATUS_TUGAS[t.status])])
  if (tb.length) {
    td.addTable([head(['To-do', 'PJ', 'Tenggat', 'Status']), ...tb.slice(0, 5)], { x: 5.05, y: 3.05, w: 7.73, colW: [3.15, 1.4, 1.1, 2.08], ...tabelOpt })
    for (let i = 5; i < tb.length; i += 8) {
      const s = slide('To-do & Tindak Lanjut (lanjutan)', label)
      s.addTable([head(['To-do', 'PJ', 'Tenggat', 'Status']), ...tb.slice(i, i + 8)], { x: 0.55, y: 1.4, w: 12.23, colW: [6.0, 2.0, 1.6, 2.63], ...tabelOpt })
    }
  } else kosong(td, 5.05, 3.05, 7.73, 3.8, 'Tidak ada to-do yang relevan pada periode ini')

  const h = slide('Data Aset Keseluruhan', 'Seluruh aset: data lama dan aset baru dari relawan')
  ;[
    [st.totalAset, 'Total aset'],
    [st.asetLama, 'Aset lama (data awal)'],
    [st.asetDariRelawan, 'Aset baru dari relawan'],
    [fmt(st.pmSemua), 'Penerima manfaat (seluruh aset)'],
  ].forEach(([n, k], i) => kartu(h, 0.55, 1.4 + i * 1.32, 3.0, 1.15, n, k))
  const ap2 = [['FFC', st.progAset.FFC], ['BUYD', st.progAset.BUYD], ['Belum dikategorikan', st.progAset.kosong]].filter(([, n]) => n > 0)
  if (ap2.length) h.addChart(p.ChartType.doughnut, [{ name: 'Aset', labels: ap2.map(([k]) => k), values: ap2.map(([, n]) => n) }],
    { x: 3.85, y: 1.4, w: 4.2, h: 5.1, holeSize: 55, chartColors: ap2.map(([k]) => (k === 'FFC' ? UTAMA : k === 'BUYD' ? AKSEN : '64748B')), showLegend: true, legendPos: 'b', showValue: true, dataLabelColor: 'FFFFFF' })
  else kosong(h, 3.85, 1.4, 4.2, 5.1, 'Belum ada data aset')
  h.addText('Aset per cluster', { x: 8.35, y: 1.4, w: 4.43, h: 0.4, fontSize: 15, bold: true, color: TEKS })
  if (st.perCluster.length) h.addChart(p.ChartType.bar, [{ name: 'Aset', labels: st.perCluster.map(([k]) => k), values: st.perCluster.map(([, n]) => n) }],
    { x: 8.35, y: 1.85, w: 4.43, h: 4.65, barDir: 'bar', chartColors: [UTAMA], catAxisOrientation: 'maxMin', showValue: true, valGridLine: { style: 'none' }, catAxisLabelFontSize: 11, showLegend: false })
  else kosong(h, 8.35, 1.85, 4.43, 4.65, '-')

  const a = slide('Aset Baru & Usulan Aset Periode Ini', label)
  kartu(a, 0.55, 1.45, 3.0, 2.0, st.asetBaru.length, 'Aset baru disetujui', AKSEN)
  kartu(a, 0.55, 3.7, 3.0, 2.0, st.pengajuanMasuk.length, 'Usulan aset masuk', UTAMA)
  const bp = [['FFC', st.asetBaru.filter((x) => x.program === 'FFC').length], ['BUYD', st.asetBaru.filter((x) => x.program === 'BUYD').length], ['Belum dikategorikan', st.asetBaru.filter((x) => !x.program).length]].filter(([, n]) => n > 0)
  if (bp.length) a.addChart(p.ChartType.doughnut, [{ name: 'Aset baru', labels: bp.map(([k]) => k), values: bp.map(([, n]) => n) }],
    { x: 3.85, y: 1.45, w: 4.2, h: 4.25, holeSize: 55, chartColors: bp.map(([k]) => (k === 'FFC' ? UTAMA : k === 'BUYD' ? AKSEN : '64748B')), showLegend: true, legendPos: 'b', showValue: true, dataLabelColor: 'FFFFFF' })
  else kosong(a, 3.85, 1.45, 4.2, 4.25, 'Belum ada aset baru')
  a.addText('Aset baru periode ini', { x: 8.35, y: 1.45, w: 4.43, h: 0.4, fontSize: 15, bold: true, color: TEKS })
  const daftar = st.asetBaru.slice(0, 9).map((x) => ({ text: `${x.nama}${x.kota ? ` (${x.kota})` : ''}`, options: { bullet: true, breakLine: true, ...(x.link_dokumentasi ? { hyperlink: { url: x.link_dokumentasi, tooltip: 'Buka dokumentasi' } } : {}) } }))
  if (daftar.length) a.addText(daftar, { x: 8.35, y: 1.9, w: 4.43, h: 3.8, fontSize: 12, color: TEKS, valign: 'top' })
  else kosong(a, 8.35, 1.9, 4.43, 3.8, '-')

  const adok = st.asetBaru.filter((x) => x.link_dokumentasi)
  const perDok = 8
  for (let i = 0; i < Math.ceil(adok.length / perDok); i++) {
    const sd = slide('Dokumentasi Aset Baru', adok.length > perDok ? `${label} - halaman ${i + 1}` : label)
    const brs = adok.slice(i * perDok, (i + 1) * perDok).map((x) => [sel(x.nama), sel(x.kota || '-'), sel(x.program || '-'),
      { text: 'Buka dokumentasi', options: { fontSize: 11, color: '0563C1', hyperlink: { url: x.link_dokumentasi, tooltip: x.link_dokumentasi } } }])
    sd.addTable([head(['Aset', 'Kota', 'Program', 'Dokumentasi']), ...brs], { x: 0.55, y: 1.4, w: 12.23, colW: [5.0, 2.8, 1.5, 2.93], ...tabelOpt })
  }

  for (const k of kegiatan) {
    const sk = slide('Dokumentasi Kegiatan', `${k.lokasi}${k.kota ? `, ${k.kota}` : ''} - ${k.tanggal}`)
    const info = [k.program, k.jumlah_tersalur != null && `${fmt(k.jumlah_tersalur)} ${k.satuan || ''}`.trim(), (k.relawan || []).length && `Relawan: ${k.relawan.join(', ')}`].filter(Boolean).join('  |  ')
    sk.addText(info, { x: 0.55, y: 1.25, w: 12.23, h: 0.38, fontSize: 12.5, bold: true, color: UTAMA_GELAP })
    sk.addText(String(k.story_implementasi || 'Belum ada cerita pelaksanaan.').slice(0, 700), { x: 0.55, y: 1.68, w: 12.23, h: 1.5, fontSize: 12.5, color: TEKS, valign: 'top' })
    const fotos = (k.foto_dokumentasi || []).slice(0, 3)
    const imgData = await Promise.all(fotos.map((u) => fotoData(u)))
    for (let i = 0; i < fotos.length; i++) {
      const pos = { x: 0.55 + i * 4.15, y: 3.35, w: 3.92, h: 3.0 }
      if (imgData[i]) sk.addImage({ data: imgData[i], ...pos, sizing: { type: 'cover', w: pos.w, h: pos.h } })
      else sk.addText('Buka foto', { ...pos, fontSize: 12, color: '0563C1', align: 'center', valign: 'middle', hyperlink: { url: fotos[i] }, fill: { color: 'EFECE6' } })
    }
    if (k.link_dokumentasi) sk.addText('Buka dokumentasi lengkap', { x: 0.55, y: 6.55, w: 6, h: 0.35, fontSize: 11.5, color: '0563C1', hyperlink: { url: k.link_dokumentasi, tooltip: k.link_dokumentasi } })
  }

  const rp = (n) => 'Rp ' + fmt(n)
  const PAL = [UTAMA, AKSEN, '64748B', '0E7490', 'B45309', '7C3AED', MERAH]
  const dlm = (x) => x.tanggal >= mulai && x.tanggal <= akhir
  const K = kolaborasi.filter(dlm), D = dana.filter(dlm), O = opname.filter(dlm)
  const grup = (rows, kf, vf = () => 1) => { const m = {}; rows.forEach((x) => { const k = kf(x) || 'Lainnya'; m[k] = (m[k] || 0) + vf(x) }); return Object.entries(m).sort((u, v) => v[1] - u[1]) }

  const km = slide('Kolaborasi Mitra', label)
  kartu(km, 0.55, 1.4, 3.0, 1.55, K.length, 'Kolaborasi pada periode')
  kartu(km, 0.55, 3.15, 3.0, 1.55, new Set(K.map((x) => x.mitra.trim().toLowerCase())).size, 'Mitra terlibat', AKSEN)
  kartu(km, 0.55, 4.9, 3.0, 1.55, rp(sum(K, 'nilai')), 'Nilai kontribusi mitra', UTAMA_GELAP)
  const kj = grup(K, (x) => x.jenis)
  if (kj.length) km.addChart(p.ChartType.doughnut, [{ name: 'Jenis', labels: kj.map(([k]) => k), values: kj.map(([, n]) => n) }],
    { x: 3.85, y: 1.4, w: 4.2, h: 5.05, holeSize: 55, chartColors: PAL.slice(0, kj.length), showLegend: true, legendPos: 'b', showValue: true, dataLabelColor: 'FFFFFF' })
  else kosong(km, 3.85, 1.4, 4.2, 5.05, 'Belum ada kolaborasi pada periode ini')
  km.addText('Daftar mitra', { x: 8.35, y: 1.4, w: 4.43, h: 0.4, fontSize: 15, bold: true, color: TEKS })
  const kb = K.slice(0, 8).map((x) => [sel(x.mitra), sel(x.jenis || '-'), sel(x.nilai ? rp(x.nilai) : '-')])
  if (kb.length) km.addTable([head(['Mitra', 'Jenis', 'Nilai']), ...kb], { x: 8.35, y: 1.85, w: 4.43, colW: [1.85, 1.35, 1.23], ...tabelOpt })
  else kosong(km, 8.35, 1.85, 4.43, 3.0, '-')
  if (K.length > 8) km.addText(`+ ${K.length - 8} kolaborasi lainnya (lihat Excel)`, { x: 8.35, y: 6.25, w: 4.43, h: 0.35, fontSize: 10.5, color: ABU })

  const dn = slide('Penggunaan Dana', label)
  kartu(dn, 0.55, 1.45, 3.0, 1.9, rp(sum(D, 'jumlah')), 'Total dana digunakan')
  kartu(dn, 0.55, 3.55, 3.0, 1.9, D.length, 'Transaksi tercatat', AKSEN)
  const dTanpa = sum(D.filter((x) => !x.program), 'jumlah')
  dn.addText([{ text: 'Dana per program', options: { bold: true, breakLine: true } },
    ...['FFC', 'BUYD', 'Umum'].map((k) => ({ text: `${k}: ${rp(sum(D.filter((x) => x.program === k), 'jumlah'))}`, options: { breakLine: true } })),
    ...(dTanpa ? [{ text: `Tanpa program: ${rp(dTanpa)}`, options: { breakLine: true } }] : [])],
    { x: 0.55, y: 5.6, w: 3.0, h: 1.35, fontSize: 11.5, color: TEKS, valign: 'top' })
  const dk = grup(D, (x) => x.kategori, (x) => Number(x.jumlah) || 0)
  const ds = grup(D, (x) => x.sumber, (x) => Number(x.jumlah) || 0).slice(0, 6)
  dn.addText('Dana per kategori', { x: 3.85, y: 1.4, w: 4.2, h: 0.4, fontSize: 15, bold: true, color: TEKS })
  if (dk.length) dn.addChart(p.ChartType.doughnut, [{ name: 'Kategori', labels: dk.map(([k]) => k), values: dk.map(([, n]) => n) }],
    { x: 3.85, y: 1.85, w: 4.2, h: 4.7, holeSize: 55, chartColors: PAL.slice(0, dk.length), showLegend: true, legendPos: 'b', showPercent: true, showValue: false, dataLabelColor: 'FFFFFF' })
  else kosong(dn, 3.85, 1.85, 4.2, 4.7, 'Belum ada dana tercatat pada periode ini')
  dn.addText('Dana per sumber (Rp)', { x: 8.35, y: 1.4, w: 4.43, h: 0.4, fontSize: 15, bold: true, color: TEKS })
  if (ds.length) dn.addChart(p.ChartType.bar, [{ name: 'Dana', labels: ds.map(([k]) => k), values: ds.map(([, n]) => n) }],
    { x: 8.35, y: 1.85, w: 4.43, h: 4.7, barDir: 'bar', chartColors: [UTAMA], catAxisOrientation: 'maxMin', showValue: true, dataLabelFormatCode: '#,##0', valAxisLabelFormatCode: '#,##0', valGridLine: { style: 'none' }, catAxisLabelFontSize: 11, showLegend: false })
  else kosong(dn, 8.35, 1.85, 4.43, 4.7, '-')

  const stok = alat.map((a) => {
    const os = O.filter((x) => x.alat_id === a.id).sort((u, v) => v.tanggal.localeCompare(u.tanggal) || v.id - u.id)
    return { a, o: os[0], n: os.length }
  })
  const perhatian = stok.filter(({ a, o }) => o && (o.jumlah_rusak + o.jumlah_hilang > 0 || (a.jumlah_standar != null && o.jumlah_baik < a.jumlah_standar))).length
  const op = slide('Stock Opname Alat', label)
  ;[
    [O.length, 'Catatan opname'],
    [stok.filter((x) => x.n > 0).length, 'Alat dicek', AKSEN],
    [perhatian, 'Alat perlu perhatian', perhatian ? MERAH : AKSEN],
    [stok.filter((x) => !x.n).length, 'Alat belum dicek', UTAMA],
  ].forEach(([n, k, w], i) => kartu(op, 0.55 + i * 3.12, 1.35, 2.92, 1.5, n, k, w))
  const merah = (v) => (v ? { color: MERAH, bold: true } : {})
  const sb = stok.map(({ a, o, n }) => [sel(a.nama), sel(o ? tglPendek(o.tanggal) : '-'), sel(o ? o.jumlah_baik : '-'), sel(o ? o.jumlah_rusak : '-', o ? merah(o.jumlah_rusak) : {}), sel(o ? o.jumlah_hilang : '-', o ? merah(o.jumlah_hilang) : {}), sel(a.jumlah_standar ?? '-'), sel(n)])
  const hd = head(['Alat', 'Dicek terakhir', 'Baik', 'Rusak', 'Hilang', 'Standar', 'Jml cek'])
  const colOp = [4.23, 2.0, 1.2, 1.2, 1.2, 1.2, 1.2]
  if (!sb.length) kosong(op, 0.55, 3.15, 12.23, 3.2, 'Belum ada alat terdaftar')
  else op.addTable([hd, ...sb.slice(0, 5)], { x: 0.55, y: 3.15, w: 12.23, colW: colOp, ...tabelOpt })
  for (let i = 5; i < sb.length; i += 9) {
    const s = slide('Stock Opname Alat (lanjutan)', label)
    s.addTable([hd, ...sb.slice(i, i + 9)], { x: 0.55, y: 1.4, w: 12.23, colW: colOp, ...tabelOpt })
  }

  const baris = st.aksi.map((j) => {
    const ketKendala = [j.kendala_alasan, String(j.bottleneck || '').trim() && `Lainnya: ${String(j.bottleneck).trim()}`]
      .filter(Boolean)
      .join(' · ') || '-'
    return [
      tglPendek(j.tanggal),
      j.program,
      j.kota || '-',
      j.lokasi,
      j.jumlah_bantuan ? `${j.jumlah_bantuan} ${j.satuan || ''}` : '-',
      j.jumlah_pm ?? '-',
      labelStatus(j, st.hari),
      ketKendala,
    ].map((v) => sel(v))
  })
  const perHal = 9
  for (let i = 0; i < Math.max(1, Math.ceil(baris.length / perHal)); i++) {
    const s = slide('Daftar Aksi', baris.length > perHal ? `${label} - halaman ${i + 1}` : label)
    if (!baris.length) kosong(s, 0.55, 1.6, 12.23, 3.5, 'Belum ada aksi pada periode ini')
    else s.addTable(
      [head(['Tgl', 'Prog', 'Kota', 'Lokasi', 'Bantuan', 'PM', 'Status', 'Kendala / kendala lainnya']), ...baris.slice(i * perHal, (i + 1) * perHal)],
      { x: 0.55, y: 1.4, w: 12.23, colW: [0.85, 0.85, 1.45, 2.8, 1.35, 0.68, 1.25, 3.0], ...tabelOpt }
    )
  }

  await p.writeFile({ fileName: `Rekap_Aksi_${nama}_${mulai}.pptx` })
}
