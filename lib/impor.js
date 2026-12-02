import { normTeks } from '@/lib/util'

// Impor data lama: membaca baris dari Excel/CSV, mencocokkan nama aset, dan menandai baris ganda.
const ALIAS = {
  tanggal: ['tanggal', 'tgl', 'date', 'tanggalimplementasi', 'tanggalaksi', 'tanggalpelaksanaan'],
  aset: ['aset', 'namaaset', 'nama', 'lokasi', 'pondok', 'panti', 'namapondok', 'namapondokpanti', 'lokasiaksi'],
  kota: ['kota', 'kabupaten', 'kotakabupaten'],
  program: ['program'],
  pm: ['jumlahpm', 'pm', 'penerimamanfaat', 'jumlahpenerimamanfaat'],
  bantuan: ['jumlahbantuan', 'bantuan', 'jumlah', 'tersalur', 'jumlahtersalur', 'tersalurkan'],
  satuan: ['satuan'],
  pelaksana: ['pelaksana', 'lembaga'],
  relawan: ['relawan', 'relawanyangbertugas', 'relawanyangterlibat'],
  dana: ['sumberdana', 'dana'],
  keterangan: ['keterangan', 'keteranganstory', 'story', 'storyimplementasi', 'catatan', 'cerita'],
  link: ['linkdokumentasi', 'link', 'dokumentasi', 'linkdrive'],
}
export const KOLOM_TEMPLATE = ['Tanggal', 'Nama aset', 'Kota', 'Program', 'Jumlah PM', 'Jumlah bantuan', 'Satuan', 'Pelaksana', 'Relawan', 'Sumber dana', 'Keterangan / story', 'Link dokumentasi']

const BLN = { januari: 1, jan: 1, februari: 2, feb: 2, maret: 3, mar: 3, april: 4, apr: 4, mei: 5, juni: 6, jun: 6, juli: 7, jul: 7, agustus: 8, agu: 8, agt: 8, agustus_: 8, september: 9, sep: 9, sept: 9, oktober: 10, okt: 10, november: 11, nov: 11, desember: 12, des: 12 }
const p2 = (n) => String(n).padStart(2, '0')
const valid = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d }
const ymd = (y, m, d) => (y >= 2000 && y <= 2100 && valid(y, m, d) ? `${y}-${p2(m)}-${p2(d)}` : '')

// Menerima: nomor seri Excel, Date, "2026-01-05", "05/01/2026", "5-1-26", "5 Januari 2026"
export function parseTanggal(v) {
  if (v === null || v === undefined || v === '') return ''
  if (v instanceof Date) return ymd(v.getFullYear(), v.getMonth() + 1, v.getDate())
  if (typeof v === 'number') {
    if (v < 20000 || v > 80000) return ''
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000)
    return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
  }
  const s = String(v).trim().toLowerCase()
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (m) return ymd(+m[1], +m[2], +m[3])
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/)
  if (m) return ymd(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1])
  m = s.match(/^(\d{1,2})\s+([a-z]+)\.?\s+(\d{2,4})/)
  if (m && BLN[m[2]]) return ymd(+m[3] < 100 ? 2000 + +m[3] : +m[3], BLN[m[2]], +m[1])
  return ''
}

const angka = (v) => {
  if (v === '' || v == null) return null
  if (typeof v === 'number') return v >= 0 ? v : null
  const t = String(v).trim().replace(/\s/g, '')
  // "1.500" (ribuan Indonesia) atau "1,5" (desimal)
  const n = /^\d{1,3}(\.\d{3})+$/.test(t) ? Number(t.replace(/\./g, '')) : Number(t.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : null
}
const teks = (v) => String(v ?? '').trim().replace(/\s+/g, ' ')

function ambil(baris, kunci) {
  const peta = {}
  Object.keys(baris).forEach((h) => { peta[normTeks(h)] = baris[h] })
  for (const a of ALIAS[kunci]) if (peta[a] !== undefined && peta[a] !== '') return peta[a]
  return ''
}

export function cocokAset(nama, kota, asets) {
  const k = normTeks(nama)
  if (!k) return { id: null, cocok: 'tidak' }
  const sama = asets.filter((a) => normTeks(a.nama) === k)
  if (sama.length === 1) return { id: sama[0].id, cocok: 'ya' }
  if (sama.length > 1) {
    const kk = normTeks(kota)
    const byKota = kk ? sama.filter((a) => normTeks(a.kota) === kk) : []
    return byKota.length === 1 ? { id: byKota[0].id, cocok: 'ya' } : { id: null, cocok: 'tidak' }
  }
  if (k.length >= 4) {
    const mirip = asets.filter((a) => { const n = normTeks(a.nama); return n.length >= 4 && (n.includes(k) || k.includes(n)) })
    if (mirip.length === 1) return { id: mirip[0].id, cocok: 'mirip' }
  }
  return { id: null, cocok: 'tidak' }
}

// rawRows: array objek (judul kolom -> nilai). adaKey: Set "asetId|tanggal" yang sudah tercatat.
export function siapkanBaris(rawRows, asets, adaKey, hariIni) {
  const lihat = new Set(adaKey)
  const peta = new Map(asets.map((a) => [a.id, a]))
  return rawRows.map((raw, i) => {
    const tanggal = parseTanggal(ambil(raw, 'tanggal'))
    const nama = teks(ambil(raw, 'aset'))
    const kota = teks(ambil(raw, 'kota'))
    const c = cocokAset(nama, kota, asets)
    let program = teks(ambil(raw, 'program')).toUpperCase()
    if (program !== 'FFC' && program !== 'BUYD') program = ''
    const a = c.id ? peta.get(c.id) : null
    if (!program && a?.program) program = a.program
    const link = teks(ambil(raw, 'link'))
    const r = {
      no: i + 2, tanggal, nama, kota, program, asetId: c.id, cocok: c.cocok,
      pm: angka(ambil(raw, 'pm')), bantuan: angka(ambil(raw, 'bantuan')),
      satuan: teks(ambil(raw, 'satuan')) || (program === 'FFC' ? 'porsi' : program === 'BUYD' ? 'kg' : ''),
      pelaksana: teks(ambil(raw, 'pelaksana')), relawan: teks(ambil(raw, 'relawan')), dana: teks(ambil(raw, 'dana')),
      keterangan: teks(ambil(raw, 'keterangan')), link: /^https?:\/\//i.test(link) ? link : '', galat: '',
    }
    if (!nama && !tanggal && !r.bantuan) r.galat = 'kosong'
    else if (!tanggal) r.galat = 'Tanggal tidak terbaca'
    else if (tanggal > hariIni) r.galat = 'Tanggal di masa depan'
    return r
  }).filter((r) => r.galat !== 'kosong').map((r) => {
    r.ganda = false
    if (!r.galat && r.asetId) {
      const k = `${r.asetId}|${r.tanggal}`
      if (lihat.has(k)) r.ganda = true
      lihat.add(k)
    }
    r.ikut = !r.galat && r.cocok === 'ya' && !r.ganda
    return r
  })
}

// ubah ke baris tabel implementasi_aset
export function keBarisDb(r) {
  return {
    aset_id: r.asetId, tanggal: r.tanggal, program: r.program || null, jumlah_pm: r.pm == null ? null : Math.round(r.pm), jumlah_bantuan: r.bantuan,
    satuan: r.satuan.slice(0, 30) || null, pelaksana: r.pelaksana.slice(0, 200) || null, relawan: r.relawan.slice(0, 500) || null,
    sumber_dana: r.dana.slice(0, 200) || null, keterangan: r.keterangan.slice(0, 3000) || null, link_dokumentasi: r.link.slice(0, 1000) || null,
  }
}

// Mode impor arsip lama ke Data Aset: setiap baris dipertahankan.
// Jika aset sudah ada, arsip ditautkan ke aset tersebut; jika belum, aset dibuat otomatis.
const jsonAman = (v) => {
  if (v instanceof Date) return v.toISOString()
  if (v === undefined) return null
  if (typeof v === 'number' && !Number.isFinite(v)) return null
  if (typeof v === 'string') return v.trim()
  return v
}

function cariAsetTepat(nama, kota, asets) {
  const n = normTeks(nama)
  const k = normTeks(kota)
  if (!n) return null
  const sama = asets.filter((a) => normTeks(a.nama) === n)
  if (k) return sama.find((a) => normTeks(a.kota) === k) || null
  const tanpaKota = sama.filter((a) => !normTeks(a.kota))
  if (tanpaKota.length === 1) return tanpaKota[0]
  return sama.length === 1 ? sama[0] : null
}

export function siapkanDataAsetLama(rawRows, asets) {
  const namaBaruDiFile = new Set()
  return rawRows.map((raw, i) => {
    const dataAsli = Object.fromEntries(Object.entries(raw || {}).map(([k, v]) => [String(k), jsonAman(v)]))
    const tanggal = parseTanggal(ambil(raw, 'tanggal'))
    const nama = teks(ambil(raw, 'aset'))
    const kota = teks(ambil(raw, 'kota'))
    const programInput = teks(ambil(raw, 'program')).toUpperCase()
    const program = ['FFC', 'BUYD'].includes(programInput) ? programInput : ''
    const asetAda = cariAsetTepat(nama, kota, asets)
    const kunci = `${normTeks(nama)}|${normTeks(kota)}`
    const sudahDiFile = !!nama && namaBaruDiFile.has(kunci)
    if (!asetAda && nama) namaBaruDiFile.add(kunci)
    const link = teks(ambil(raw, 'link'))
    const adaIsi = Object.values(dataAsli).some((v) => v !== null && v !== '')
    return {
      no: i + 2,
      nama,
      kota,
      tanggal,
      program,
      pm: angka(ambil(raw, 'pm')),
      bantuan: angka(ambil(raw, 'bantuan')),
      satuan: teks(ambil(raw, 'satuan')),
      pelaksana: teks(ambil(raw, 'pelaksana')),
      relawan: teks(ambil(raw, 'relawan')),
      dana: teks(ambil(raw, 'dana')),
      keterangan: teks(ambil(raw, 'keterangan')),
      link: /^https?:\/\//i.test(link) ? link : '',
      asetId: asetAda?.id || null,
      statusAset: asetAda ? 'ada' : sudahDiFile ? 'ikut' : 'baru',
      dataAsli,
      adaIsi,
      galat: !adaIsi ? 'Baris kosong' : !nama ? 'Nama aset belum diisi' : '',
      ikut: adaIsi && !!nama,
    }
  }).filter((r) => r.adaIsi)
}

// Bentuk payload untuk RPC Supabase. Data asli tetap dibawa utuh, termasuk kolom
// yang tidak mempunyai padanan pada skema utama Data Aset.
export function kePayloadDataAsetLama(r) {
  return {
    nomor_baris: r.no,
    data_asli: r.dataAsli,
    tanggal_iso: r.tanggal || null,
    nama: r.nama,
    kota: r.kota || null,
    program: r.program || null,
    jumlah_pm: r.pm == null ? null : Math.round(r.pm),
    jumlah_bantuan: r.bantuan,
    satuan: r.satuan.slice(0, 30) || null,
    pelaksana: r.pelaksana.slice(0, 200) || null,
    relawan: r.relawan.slice(0, 500) || null,
    sumber_dana: r.dana.slice(0, 200) || null,
    keterangan: r.keterangan.slice(0, 3000) || null,
    link_dokumentasi: r.link.slice(0, 1000) || null,
  }
}
