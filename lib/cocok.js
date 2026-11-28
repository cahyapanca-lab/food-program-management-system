import { normTeks } from '@/lib/util'

// aset yang cocok untuk satu jadwal: lewat aset_id, atau nama lokasi sama persis (kalau ada kembar, dibedakan dengan kota)
// longgar=true: bila tidak ada yang persis sama, pakai aset yang namanya MIRIP (salah satu nama memuat yang lain, minimal 6 huruf) dan hanya satu
export function cariAset(j, asets, peta, perNama, longgar = false) {
  if (j.aset_id && peta.has(j.aset_id)) return { a: peta.get(j.aset_id), tautkan: false }
  const nama = normTeks(j.lokasi)
  const kandidat = perNama.get(nama) || []
  if (kandidat.length === 1) return { a: kandidat[0], tautkan: true }
  if (kandidat.length > 1) {
    const k = kandidat.filter((a) => normTeks(a.kota) === normTeks(j.kota))
    if (k.length === 1) return { a: k[0], tautkan: true }
    return null
  }
  if (longgar && nama.length >= 6) {
    let m = asets.filter((a) => { const n = normTeks(a.nama); return n.length >= 6 && (n.includes(nama) || nama.includes(n)) })
    if (m.length > 1 && j.kota) m = m.filter((a) => normTeks(a.kota) === normTeks(j.kota))
    if (m.length === 1) return { a: m[0], tautkan: true, mirip: true }
  }
  return null
}

