import { supabase } from '@/lib/supabase'

// Tahap checklist persiapan sebuah aksi. Urutan di sini = urutan tampil.
//  off   : selisih hari tenggat dari tanggal aksi (negatif = sebelum aksi). Ubah angkanya sesuai alur kerja tim.
//  hanya : tahap hanya dibuat bila syarat ini terpenuhi oleh jadwal aksinya.
export const TAHAP = [
  { k: 'rab', label: 'Susun RAB', off: -21 },
  { k: 'finance', label: 'Pengajuan dana ke Finance', off: -14 },
  { k: 'konf_lokasi', label: 'Konfirmasi ke lokasi aksi', off: -7 },
  { k: 'kendaraan', label: 'Kesiapan kendaraan', off: -3, hanya: (j) => j.pelaksana === 'SR' },
  { k: 'konf_jejaring', label: 'Konfirmasi ke jejaring', off: -3, hanya: (j) => j.pelaksana === 'Jejaring' || !!String(j.jejaring || '').trim() },
  { k: 'implementasi', label: 'Implementasi', off: 0 },
  { k: 'dokumentasi', label: 'Dokumentasi', off: 2 },
  { k: 'lpd', label: 'Susun LPD', off: 7 },
]
export const URUT_TAHAP = Object.fromEntries(TAHAP.map((t, i) => [t.k, i]))
export const LABEL_TAHAP = Object.fromEntries(TAHAP.map((t) => [t.k, t.label]))

const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
function geser(tanggal, hari) {
  const d = new Date(`${tanggal}T00:00:00`)
  d.setDate(d.getDate() + hari)
  return fmt(d)
}

// Tahap yang berlaku untuk jadwal ini tetapi belum punya to-do. ada = to-do checklist yang sudah ada.
export function tahapKurang(j, ada = []) {
  const sudah = new Set(ada.map((t) => t.tahap))
  return TAHAP.filter((s) => (!s.hanya || s.hanya(j)) && !sudah.has(s.k))
}

export function barisChecklist(j, ada = [], hari = fmt(new Date())) {
  const terlaksana = j.status_aksi === 'terlaksana' || !!j.selesai
  const adaDok = (j.foto_dokumentasi || []).length > 0 || !!String(j.link_dokumentasi || '').trim()
  const kini = Date.now()
  return tahapKurang(j, ada).map((s) => {
    let tenggat = geser(j.tanggal, s.off)
    if (s.off < 0 && j.tanggal >= hari && tenggat < hari) tenggat = hari // aksi sudah dekat: tahap persiapan jatuh tempo hari ini, bukan langsung "terlambat"
    const selesai = terlaksana && (s.k === 'implementasi' || (s.k === 'dokumentasi' && adaDok))
    return {
      judul: `${s.label} · ${j.lokasi}`.slice(0, 200), status: selesai ? 'selesai' : 'todo', prioritas: 'sedang', tenggat,
      aset_id: j.aset_id || null, jadwal_id: j.id, tahap: s.k, tampil_di_jadwal: false,
      urutan: kini + URUT_TAHAP[s.k], selesai_pada: selesai ? new Date().toISOString() : null,
    }
  })
}

export const pesanKolomTahap = (msg) => (/tahap/.test(msg || '') && /column|schema cache/.test(msg || '')
  ? 'Kolom checklist belum ada di database. Jalankan migrasi_v17.sql di Supabase SQL Editor.' : msg)

// Buat to-do untuk tahap yang belum ada. Mengembalikan { rows, error }.
export async function buatChecklist(j, ada = [], hari) {
  const baris = barisChecklist(j, ada, hari)
  if (!baris.length) return { rows: [] }
  const { data, error } = await supabase.from('tugas').insert(baris).select('*')
  return { rows: data || [], error: error ? pesanKolomTahap(error.message) : '' }
}

// Setelah laporan implementasi disimpan: tahap Implementasi (dan Dokumentasi bila ada foto / link) ditandai selesai.
export async function selesaikanTahapLaporan(jadwalId, j) {
  const kunci = ['implementasi']
  if ((j.foto_dokumentasi || []).length > 0 || String(j.link_dokumentasi || '').trim()) kunci.push('dokumentasi')
  await supabase.from('tugas').update({ status: 'selesai', selesai_pada: new Date().toISOString() })
    .eq('jadwal_id', jadwalId).in('tahap', kunci).neq('status', 'selesai')
}
