export const TAHUN = new Date().getFullYear()
export const fmt = (n) => Number(n || 0).toLocaleString('id-ID')
export const sum = (a, k) => a.reduce((s, x) => s + (Number(x[k]) || 0), 0)

export function count(a, f) {
  const o = {}
  a.forEach((x) => { const k = f(x) || '-'; o[k] = (o[k] || 0) + 1 })
  return Object.entries(o).sort((a, b) => b[1] - a[1])
}

export function iso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function waNumber(phone) {
  if (!phone) return null
  let n = String(phone).replace(/\D/g, '')
  if (n.startsWith('0')) n = '62' + n.slice(1)
  else if (n.startsWith('8')) n = '62' + n
  return n.length >= 10 ? n : null
}

export function waLink(phone, text) {
  const n = waNumber(phone)
  if (!n) return null
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}

export const mapsLink = (lat, lng) => `https://www.google.com/maps?q=${lat},${lng}`

// jumlah yang dihitung: yang benar-benar tersalurkan (laporan implementasi) bila ada, jika tidak jumlah di jadwal
const jumlahAksi = (j) => (j.jumlah_tersalur != null ? Number(j.jumlah_tersalur) : Number(j.jumlah_bantuan) || 0)
export const porsiOf = (a) => a.filter((j) => /porsi/i.test(j.satuan || '')).reduce((n, j) => n + jumlahAksi(j), 0)
export const kgOf = (a) => a.filter((j) => /kg/i.test(j.satuan || '')).reduce((n, j) => n + jumlahAksi(j), 0)

// urutkan: nilai kosong selalu di bawah
export function cmp(a, b, key, dir) {
  const va = a[key], vb = b[key]
  const ea = va === null || va === undefined || va === ''
  const eb = vb === null || vb === undefined || vb === ''
  if (ea && eb) return 0
  if (ea) return 1
  if (eb) return -1
  const r = typeof va === 'number' && typeof vb === 'number'
    ? va - vb
    : String(va).localeCompare(String(vb), 'id', { numeric: true })
  return dir === 'asc' ? r : -r
}

// kecilkan foto agar upload cepat dan hemat penyimpanan
export async function compressImage(file, max = 1280, quality = 0.72) {
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * scale)
    c.height = Math.round(bmp.height * scale)
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', quality))
    if (!blob) return file
    return new File([blob], 'foto.jpg', { type: 'image/jpeg' })
  } catch {
    return file
  }
}

// ---------- status pelaksanaan aksi & kendala ----------
export const STATUS_LABEL = { terjadwal: 'Terjadwal', terlaksana: 'Terlaksana', terlambat: 'Terlambat', ditunda: 'Ditunda', dibatalkan: 'Dibatalkan', bermasalah: 'Bermasalah' }
export const STATUS_IKON = { terjadwal: '🗓', terlaksana: '✅', terlambat: '⏰', ditunda: '⏸', dibatalkan: '✖', bermasalah: '⚠' }
export const STATUS_KENDALA = ['terlambat', 'ditunda', 'dibatalkan', 'bermasalah']
export const KATEGORI_KENDALA = ['Dana / anggaran', 'Armada / logistik', 'Relawan kurang', 'Cuaca', 'Perizinan / koordinasi lokasi', 'Mitra / jejaring', 'Data / administrasi', 'Lainnya']

export const statusAksi = (j) => j.status_aksi || (j.selesai ? 'terlaksana' : 'terjadwal')
// aksi dianggap terkendala bila berstatus bermasalah, atau sudah lewat tanggal tapi belum dilaporkan terlaksana
export const bermasalah = (j, hari) => STATUS_KENDALA.includes(statusAksi(j)) || (statusAksi(j) === 'terjadwal' && j.tanggal < hari)
export function labelStatus(j, hari) {
  const s = statusAksi(j)
  return s === 'terjadwal' && hari && j.tanggal < hari ? 'Lewat jadwal' : STATUS_LABEL[s]
}

// harus sama dengan fungsi norm_teks() di database: huruf kecil, hanya a-z dan 0-9
export const normTeks = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '')

// Minggu laporan ditutup pada hari ini (0=Minggu, 5=Jumat, 6=Sabtu); minggu baru dimulai sehari setelahnya.
// Ganti angka ini bila hari penutupan berubah.
export const TUTUP_MINGGU = 5
const PENDEK = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const PANJANG = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
export const hariKeMinggu = (dow) => (dow - (TUTUP_MINGGU + 1) + 7) % 7 // 0 = hari pertama minggu laporan
export const LABEL_MINGGU = Array.from({ length: 7 }, (_, i) => PENDEK[(TUTUP_MINGGU + 1 + i) % 7])
export const RENTANG_MINGGU = `${PANJANG[(TUTUP_MINGGU + 1) % 7]}-${PANJANG[TUTUP_MINGGU]}`
