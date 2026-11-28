import { normTeks, iso } from '@/lib/util'
import { cariAset } from '@/lib/cocok'

const terlaksana = (j) => j.status_aksi === 'terlaksana' || (!j.status_aksi && j.selesai)
export const KOSONG = { list: [], total: 0, tahunIni: 0, perTahun: {}, terakhir: null }

// Riwayat implementasi per aset = catatan manual (implementasi_aset) + aksi Terlaksana di Jadwal Aksi yang terhubung
// (lewat aset_id, atau nama lokasi sama persis dengan nama aset). Hasil: Map(aset_id -> { list, total, tahunIni, perTahun, terakhir })
export function bangunRiwayat(asets, jadwal = [], impl = []) {
  const peta = new Map(asets.map((a) => [a.id, []]))
  const perNama = new Map()
  asets.forEach((a) => { const k = normTeks(a.nama); if (k) perNama.set(k, [...(perNama.get(k) || []), a]) })
  const petaAset = new Map(asets.map((a) => [a.id, a]))
  const cache = new Map()
  impl.forEach((r) => peta.get(r.aset_id)?.push({
    key: `m${r.id}`, sumber: 'manual', id: r.id, tanggal: r.tanggal, program: r.program, pm: r.jumlah_pm, bantuan: r.jumlah_bantuan,
    satuan: r.satuan, pelaksana: r.pelaksana, relawan: r.relawan, dana: r.sumber_dana, keterangan: r.keterangan,
    foto: r.foto_urls || [], link: r.link_dokumentasi, raw: r,
  }))
  jadwal.filter(terlaksana).forEach((j) => {
    let id = j.aset_id && peta.has(j.aset_id) ? j.aset_id : undefined
    if (id === undefined) {
      const ck = `${normTeks(j.lokasi)}|${normTeks(j.kota)}`
      if (!cache.has(ck)) cache.set(ck, cariAset(j, asets, petaAset, perNama, true)?.a.id)
      id = cache.get(ck)
    }
    peta.get(id)?.push({
      key: `j${j.id}`, sumber: 'jadwal', id: j.id, tanggal: j.tanggal, program: j.program, pm: j.jumlah_pm, bantuan: j.jumlah_tersalur ?? j.jumlah_bantuan,
      satuan: j.satuan, pelaksana: j.pelaksana, relawan: Array.isArray(j.relawan) ? j.relawan.join(', ') : j.relawan, dana: j.sumber_dana,
      keterangan: j.keterangan, story: j.story_implementasi, foto: j.foto_dokumentasi || [], link: j.link_dokumentasi || null,
    })
  })
  const tahun = String(new Date().getFullYear())
  const hasil = new Map()
  peta.forEach((list, id) => {
    list.sort((x, y) => String(y.tanggal).localeCompare(String(x.tanggal)))
    const perTahun = {}
    list.forEach((e) => { const y = String(e.tanggal).slice(0, 4); perTahun[y] = (perTahun[y] || 0) + 1 })
    hasil.set(id, { list, total: list.length, tahunIni: perTahun[tahun] || 0, perTahun, terakhir: list[0]?.tanggal || null })
  })
  return hasil
}

// jumlah aksi dalam 1 bulan, 6 bulan, dan 1 tahun terakhir (mundur dari hari ini) dari daftar riwayat satu aset
export function hitungAksi(list) {
  const n = new Date()
  const hari = iso(n)
  const dari = (b, t = 0) => iso(new Date(n.getFullYear() - t, n.getMonth() - b, n.getDate()))
  const [b1, b6, b12] = [dari(1), dari(6), dari(0, 1)]
  const c = (d) => list.filter((e) => e.tanggal >= d && e.tanggal <= hari).length
  return { c1: c(b1), c6: c(b6), c12: c(b12) }
}
