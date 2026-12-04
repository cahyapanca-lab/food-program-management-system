import { fmt } from '@/lib/util'

export const rupiah = (v) => `Rp ${fmt(Math.round(Number(v) || 0))}`
export const nilaiItem = (x) => (Number(x?.qty) || 0) * (Number(x?.frekuensi) || 1) * (Number(x?.harga_satuan) || 0)
export const hariTanggal = (tanggal) => {
  if (!tanggal) return ''
  const d = new Date(`${tanggal}T00:00:00`)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('id-ID', { weekday: 'long' })
}
export const labelTanggal = (tanggal) => {
  if (!tanggal) return '-'
  return new Date(`${tanggal}T00:00:00`).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
}
export const rentangBulan = (bulan) => {
  const [y, m] = String(bulan).split('-').map(Number)
  const mulai = `${y}-${String(m).padStart(2, '0')}-01`
  const akhir = new Date(y, m, 0)
  const akhirISO = `${akhir.getFullYear()}-${String(akhir.getMonth() + 1).padStart(2, '0')}-${String(akhir.getDate()).padStart(2, '0')}`
  const nama = new Date(y, m - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
  return { mulai, akhir: akhirISO, nama }
}
export const templateRABDefault = (program, tahun) => ({
  jenis_dokumen: 'RAB', program, tahun_berlaku: tahun, versi: '1.0',
  nama: `RAB ${program} ${tahun} · Format awal`,
  struktur: {
    judul: 'RENCANA ANGGARAN BIAYA', subjudul: program,
    bagian: ['Bantuan Implementasi', 'Operasional'],
    kolom: program === 'FFC'
      ? ['no','uraian','qty','frekuensi','satuan','harga_satuan','jumlah','keterangan','hari','tanggal']
      : ['no','uraian','qty','frekuensi','satuan','harga_satuan','jumlah','tanggal'],
    warna: { header: 'F4B183', subtotal: 'D9EAD3', total: 'FFF200', meta: '9FC5E8' },
  },
})
