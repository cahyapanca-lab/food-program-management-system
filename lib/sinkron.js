import { normTeks, statusAksi } from '@/lib/util'
import { supabase } from '@/lib/supabase'
import { bangunRiwayat } from '@/lib/riwayat'
import { cariAset } from '@/lib/cocok'

// Sinkronisasi jadwal aksi <-> data aset.
// Disalin dari aset ke jadwal: nama lokasi, kota, titik peta, link maps. Jumlah penerima manfaat hanya untuk aksi yang BELUM terlaksana
// (aksi terlaksana adalah catatan sejarah, jadi angkanya tidak diubah). Program dan satuan tidak pernah diubah otomatis.
const K_AUTO = 'fpms_sinkron_auto'
export const sinkronOtomatisAktif = () => { try { return localStorage.getItem(K_AUTO) !== '0' } catch { return true } }
export const setSinkronOtomatis = (v) => { try { localStorage.setItem(K_AUTO, v ? '1' : '0') } catch {} }

const beda = (a, b) => {
  if (a == null && b == null) return false
  if (typeof a === 'number' || typeof b === 'number') return !(Number(a) === Number(b) || Math.abs(Number(a) - Number(b)) < 1e-7)
  return String(a ?? '') !== String(b ?? '')
}
const BELUM_SELESAI = (j) => !['terlaksana', 'dibatalkan'].includes(statusAksi(j))

// hasil: [{ j, aset, patch, ringkas: ['lokasi: A → B', ...] }]
export function rencanaSinkron(jadwal, asets, longgar = false) {
  const peta = new Map(asets.map((a) => [a.id, a]))
  const perNama = new Map()
  asets.forEach((a) => { const k = normTeks(a.nama); if (k) perNama.set(k, [...(perNama.get(k) || []), a]) })
  const out = []
  jadwal.forEach((j) => {
    const c = cariAset(j, asets, peta, perNama, longgar)
    if (!c) return
    const a = c.a
    const patch = {}
    const ringkas = []
    const ubah = (k, v, label) => { patch[k] = v; ringkas.push(label ? `${label}: ${j[k] ?? '-'} → ${v}` : k) }
    if (c.tautkan) { patch.aset_id = a.id; ringkas.push(c.mirip ? `hubungkan ke aset (nama mirip: ${j.lokasi})` : 'hubungkan ke aset') }
    if (a.nama && beda(j.lokasi, a.nama)) ubah('lokasi', a.nama, 'lokasi')
    if (a.kota && beda(j.kota, a.kota)) ubah('kota', a.kota, 'kota')
    if (a.latitude != null && a.longitude != null && (beda(j.latitude, a.latitude) || beda(j.longitude, a.longitude))) {
      patch.latitude = a.latitude; patch.longitude = a.longitude; patch.titik_perkiraan = !!a.titik_perkiraan; ringkas.push('titik peta')
    }
    if (a.lokasi_maps && beda(j.lokasi_maps, a.lokasi_maps)) { patch.lokasi_maps = a.lokasi_maps; ringkas.push('link maps') }
    if (a.jumlah_pm != null && BELUM_SELESAI(j) && beda(j.jumlah_pm, a.jumlah_pm)) ubah('jumlah_pm', a.jumlah_pm, 'penerima manfaat')
    if (Object.keys(patch).length) out.push({ j, aset: a, patch, ringkas })
  })
  return out
}

export async function terapkanSinkron(rencana) {
  let ok = 0
  let galat = ''
  for (let i = 0; i < rencana.length; i += 10) {
    const hasil = await Promise.all(rencana.slice(i, i + 10).map((r) => supabase.from('jadwal_aksi').update(r.patch).eq('id', r.j.id)))
    hasil.forEach((h) => { if (h.error) galat = h.error.message; else ok++ })
  }
  return { ok, galat }
}

// dipanggil setelah satu aset disimpan: perbarui jadwal yang terhubung ke aset itu
export async function sinkronDariAset(aset) {
  if (!aset?.id || !sinkronOtomatisAktif()) return { ok: 0 }
  const { data } = await supabase.from('jadwal_aksi').select('*').eq('aset_id', aset.id).limit(2000)
  const rencana = rencanaSinkron(data || [], [aset])
  return rencana.length ? terapkanSinkron(rencana) : { ok: 0 }
}

// Penanda di Data Aset ("sudah implementasi" dan "implementasi terakhir") disamakan dengan riwayat sebenarnya
// (aksi Terlaksana di jadwal + catatan manual). Hanya dinaikkan, tidak pernah diturunkan.
export function rencanaAset(asets, jadwal, impl) {
  const rw = bangunRiwayat(asets, jadwal, impl)
  const out = []
  asets.forEach((a) => {
    const t = rw.get(a.id)?.terakhir
    if (!t) return
    const patch = {}
    if (!a.sudah_implementasi) patch.sudah_implementasi = true
    if (!a.implementasi_terakhir || t > a.implementasi_terakhir) patch.implementasi_terakhir = t
    if (Object.keys(patch).length) out.push({ aset: a, patch, ringkas: [`implementasi terakhir ${a.implementasi_terakhir || '-'} → ${patch.implementasi_terakhir || a.implementasi_terakhir}`, ...(patch.sudah_implementasi ? ['tandai sudah implementasi'] : [])] })
  })
  return out
}

export async function terapkanAset(rencana) {
  let ok = 0
  let galat = ''
  for (let i = 0; i < rencana.length; i += 10) {
    const hasil = await Promise.all(rencana.slice(i, i + 10).map((r) => supabase.from('aset').update(r.patch).eq('id', r.aset.id)))
    hasil.forEach((h) => { if (h.error) galat = h.error.message; else ok++ })
  }
  return { ok, galat }
}
