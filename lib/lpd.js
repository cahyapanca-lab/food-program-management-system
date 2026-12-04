export const LPD_KOLOM_DEFAULT = [
  { key: 'bantuan_program', label: 'Bantuan Program', type: 'currency', width: 20 },
  { key: 'perkap_program', label: 'Perkap Program', type: 'currency', width: 20 },
  { key: 'bbm', label: 'BBM', type: 'currency', width: 16 },
]

export const templateLPDDefault = (tahun) => ({
  jenis_dokumen: 'LPD', program: null, tahun_berlaku: tahun, versi: '1.0',
  nama: `LPD Program Pangan ${tahun} · Format bersama`,
  struktur: {
    judul: 'LAPORAN PEMANFAATAN DANA (LPD)',
    bagian: [{ key: 'bank', label: 'BANK' }, { key: 'petty_cash', label: 'PETTY CASH' }],
    kolom_transaksi: [
      { key: 'no', label: 'No.', type: 'number', width: 7 },
      { key: 'tanggal', label: 'Tanggal', type: 'date', width: 14 },
      { key: 'deskripsi', label: 'Deskripsi', type: 'text', width: 48 },
      ...LPD_KOLOM_DEFAULT,
      { key: 'jumlah', label: 'Jumlah', type: 'total', width: 20 },
    ],
    kolom_tanda_tangan: ['PIC Program', 'Admin', 'Leader Program', 'Finance', 'Paraf Terima Sisa Dana'],
    warna: { header: 'FFFFFF', subtotal: 'E7E6E6', summary: 'D9D9D9' },
  },
})

export const kolomNominalLPD = (snapshot = {}) => {
  const cols = Array.isArray(snapshot.kolom_transaksi) ? snapshot.kolom_transaksi : []
  const fromTemplate = cols.filter((c) => c?.key && c.type === 'currency' && !['jumlah'].includes(c.key))
  return fromTemplate.length ? fromTemplate : LPD_KOLOM_DEFAULT
}

export const jumlahRincianLPD = (item, columns = LPD_KOLOM_DEFAULT) =>
  columns.reduce((sum, col) => sum + (Number(item?.rincian?.[col.key]) || 0), 0)

export const ringkasLPD = (items = [], kanal = 'bank', columns = LPD_KOLOM_DEFAULT) => {
  const rows = items.filter((x) => x.kanal === kanal)
  const perKolom = Object.fromEntries(columns.map((c) => [c.key, rows.reduce((sum, x) => sum + (Number(x.rincian?.[c.key]) || 0), 0)]))
  return { rows, perKolom, total: rows.reduce((sum, x) => sum + jumlahRincianLPD(x, columns), 0) }
}

export const nomorLPDBaru = (program, tanggal, docs = []) => {
  const tahun = String(tanggal || new Date().toISOString().slice(0, 10)).slice(0, 4)
  const prefix = `LPD-${program}-${tahun}-`
  const nomor = docs.reduce((max, x) => {
    const match = String(x.no_lpd || '').match(new RegExp(`^${prefix}(\\d+)$`))
    return match ? Math.max(max, Number(match[1])) : max
  }, 0) + 1
  return `${prefix}${String(nomor).padStart(3, '0')}`
}

export const formatTanggalLPD = (date) => date
  ? new Date(`${date}T00:00:00`).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })
  : '-'
