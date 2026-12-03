'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { loadLib } from '@/lib/loadlib'
import { normTeks, iso } from '@/lib/util'
import MultiSelectFilter from '@/components/MultiSelectFilter'

const KOLOM = ['nama_alat', 'kategori', 'satuan', 'lokasi', 'jumlah_standar', 'jumlah_baik', 'jumlah_rusak', 'jumlah_hilang', 'tanggal_cek', 'jenis_cek', 'petugas', 'catatan']
const ALIAS = {
  nama: ['namaalat', 'nama', 'alat', 'barang', 'namabarang'], kategori: ['kategori', 'jenis', 'kelompok'], satuan: ['satuan', 'unit'],
  lokasi: ['lokasi', 'lokasipenyimpanan', 'tempat', 'gudang'], standar: ['jumlahstandar', 'standar', 'stokstandar', 'jumlahseharusnya', 'targetstok'],
  baik: ['jumlahbaik', 'baik', 'kondisibaik', 'stok', 'jumlah'], rusak: ['jumlahrusak', 'rusak'], hilang: ['jumlahhilang', 'hilang'],
  tanggal: ['tanggalcek', 'tanggal', 'tglcek', 'tgl'], jenis: ['jeniscek', 'periode', 'jenispengecekan'], petugas: ['petugas', 'pencatat'], catatan: ['catatan', 'keterangan'],
}
const PETA = Object.fromEntries(Object.entries(ALIAS).flatMap(([k, v]) => v.map((x) => [x, k])))
const LABEL = { baru: '✅ Alat baru', perbarui: '🔄 Perbarui alat', sama: '⏭ Tidak ada perubahan', dobel: '⏭ Ganda di file', salah: '❌ Perlu diperbaiki' }
const PERIODE = ['harian', 'mingguan', 'bulanan']

function tanggal(v) {
  const s = String(v ?? '').trim()
  let y, m, d, x
  if ((x = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) [y, m, d] = [x[1], x[2], x[3]]
  else if ((x = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/))) [d, m, y] = [x[1], x[2], x[3]]
  else return null
  const t = new Date(Number(y), Number(m) - 1, Number(d))
  return t.getFullYear() === Number(y) && t.getMonth() === Number(m) - 1 && t.getDate() === Number(d) ? iso(t) : null
}
// bilangan bulat >= 0; kosong = null; tidak valid = NaN
function bulat(v) {
  const s = String(v ?? '').trim().replace(/\s/g, '')
  if (!s) return null
  const n = Number(s.replace(',', '.'))
  return Number.isInteger(n) && n >= 0 ? n : NaN
}
const teks = (v) => String(v ?? '').trim()

export default function ImporAlat({ alat, kategori, close, onSelesai }) {
  const [hasil, setHasil] = useState(null)
  const [nama, setNama] = useState('')
  const [info, setInfo] = useState([])
  const [filter, setFilter] = useState([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  async function templat() {
    const X = await loadLib('xlsx')
    const ws = X.utils.aoa_to_sheet([KOLOM, ['Panci besar 50 liter', 'Dapur / masak', 'unit', 'Gudang A', 10, 8, 1, 1, iso(new Date()), 'bulanan', 'Andi', 'contoh baris (hapus)']])
    ws['!cols'] = KOLOM.map(() => ({ wch: 20 }))
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Stok alat'); X.writeFile(wb, 'Templat_Impor_Stok_Alat.xlsx')
  }

  async function baca(e) {
    const file = e.target.files[0]; e.target.value = ''
    if (!file) return
    setErr(''); setMsg(''); setHasil(null); setNama(file.name); setInfo([]); setFilter([])
    try {
      const X = await loadLib('xlsx')
      const wb = X.read(await file.arrayBuffer(), { type: 'array', cellDates: true })
      const baris = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false, dateNF: 'yyyy-mm-dd' })
      if (!baris.length) return setErr('File kosong atau tidak ada baris data.')
      if (baris.length > 1000) return setErr('Maksimal 1000 baris per file. Pecah file menjadi beberapa bagian.')
      const header = Object.keys(baris[0])
      const dikenal = header.filter((h) => PETA[String(h).toLowerCase().replace(/[^a-z]/g, '')])
      const abaikan = header.filter((h) => !PETA[String(h).toLowerCase().replace(/[^a-z]/g, '')])
      if (!dikenal.some((h) => PETA[String(h).toLowerCase().replace(/[^a-z]/g, '')] === 'nama')) return setErr('Kolom nama alat tidak ditemukan. Pakai judul kolom "nama_alat" (unduh templat untuk contoh).')
      setInfo(abaikan)

      const ada = new Map(alat.map((a) => [`${normTeks(a.nama)}|${normTeks(a.lokasi)}`, a]))
      const seen = new Set(), hariIni = iso(new Date())
      setHasil(baris.map((raw, i) => {
        const r = {}
        for (const [k, v] of Object.entries(raw)) { const key = PETA[String(k).toLowerCase().replace(/[^a-z]/g, '')]; if (key && r[key] === undefined) r[key] = v }
        if (Object.values(r).every((v) => !teks(v))) return null
        const no = i + 2, n = teks(r.nama)
        const salah = (pesan) => ({ no, status: 'salah', pesan, nama: n })
        if (!n) return salah('Nama alat kosong')
        if (n.length > 200) return salah('Nama alat terlalu panjang (maks. 200 huruf)')
        const [st, ba, ru, hi] = [bulat(r.standar), bulat(r.baik), bulat(r.rusak), bulat(r.hilang)]
        if ([st, ba, ru, hi].some(Number.isNaN)) return salah('Jumlah harus bilangan bulat 0 atau lebih (standar, baik, rusak, hilang)')
        let tgl = hariIni
        if (teks(r.tanggal)) { tgl = tanggal(r.tanggal); if (!tgl) return salah('Tanggal cek tidak valid (pakai 2026-01-15 atau 15/01/2026)'); if (tgl > hariIni) return salah('Tanggal cek di masa depan') }
        const catatPeringatan = []
        let jenis = teks(r.jenis).toLowerCase()
        if (jenis && !PERIODE.includes(jenis)) { catatPeringatan.push(`Jenis cek "${jenis}" tidak dikenal, dipakai harian`); jenis = 'harian' }
        if (!jenis) jenis = 'harian'
        const kat = teks(r.kategori)
        if (kat && !kategori.includes(kat)) catatPeringatan.push(`Kategori baru "${kat}"`)
        const lok = teks(r.lokasi), kunci = `${normTeks(n)}|${normTeks(lok)}`
        if (seen.has(kunci)) return { no, status: 'dobel', pesan: 'Alat dan lokasi yang sama sudah ada di baris sebelumnya', nama: n }
        seen.add(kunci)
        const punyaStok = ba != null || ru != null || hi != null
        const opname = punyaStok ? { tanggal: tgl, periode: jenis, jumlah_baik: ba ?? 0, jumlah_rusak: ru ?? 0, jumlah_hilang: hi ?? 0, petugas: teks(r.petugas) || null, catatan: null } : null
        const lama = ada.get(kunci)
        const dasar = { nama: n, kategori: kat || null, satuan: teks(r.satuan) || null, lokasi: lok || null, jumlah_standar: st, catatan: teks(r.catatan) || null }
        if (!lama) return { no, status: 'baru', pesan: [punyaStok ? 'stok awal dicatat' : 'tanpa stok awal', ...catatPeringatan].join('; '), nama: n, kunci, alat: { ...dasar, satuan: dasar.satuan || 'unit' }, opname }
        const ubah = {}
        for (const k of ['kategori', 'satuan', 'jumlah_standar', 'catatan']) if (dasar[k] !== null && dasar[k] !== lama[k]) ubah[k] = dasar[k]
        if (!Object.keys(ubah).length && !opname) return { no, status: 'sama', pesan: 'Alat sudah ada dan tidak ada data baru', nama: n }
        return { no, status: 'perbarui', pesan: [Object.keys(ubah).length ? `ubah: ${Object.keys(ubah).join(', ')}` : '', punyaStok ? 'stok baru dicatat' : '', ...catatPeringatan].filter(Boolean).join('; '), nama: n, id: lama.id, ubah, opname }
      }).filter(Boolean))
    } catch (er) { setErr('File tidak bisa dibaca: ' + er.message) }
  }

  const hitung = (s) => (hasil || []).filter((h) => h.status === s).length
  const kirim = (hasil || []).filter((h) => h.status === 'baru' || h.status === 'perbarui')
  const tampil = (hasil || []).filter((h) => !filter.length || filter.includes(h.status))

  async function simpan() {
    if (!kirim.length) return
    const bermasalah = hitung('salah')
    if (bermasalah && !confirm(`${bermasalah} baris bermasalah TIDAK akan diimpor. Lanjutkan mengimpor ${kirim.length} baris yang valid?`)) return
    setBusy(true); setErr(''); setMsg('')
    let selesai = 0
    try {
      const baru = kirim.filter((h) => h.status === 'baru')
      for (let i = 0; i < baru.length; i += 100) {
        const potong = baru.slice(i, i + 100)
        const { data, error } = await supabase.from('alat').insert(potong.map((h) => h.alat)).select('id,nama,lokasi')
        if (error) throw error
        const id = new Map(data.map((d) => [`${normTeks(d.nama)}|${normTeks(d.lokasi)}`, d.id]))
        potong.forEach((h) => { h.id = id.get(h.kunci) })
        selesai += potong.length
      }
      for (const h of kirim.filter((x) => x.status === 'perbarui' && Object.keys(x.ubah).length)) {
        const { error } = await supabase.from('alat').update(h.ubah).eq('id', h.id)
        if (error) throw error
      }
      const ops = kirim.filter((h) => h.opname && h.id).map((h) => ({ alat_id: h.id, ...h.opname }))
      for (let i = 0; i < ops.length; i += 100) {
        const { error } = await supabase.from('opname').insert(ops.slice(i, i + 100))
        if (error) throw error
      }
      setMsg(`✅ Selesai: ${hitung('baru')} alat baru, ${hitung('perbarui')} alat diperbarui, ${ops.length} catatan stok disimpan.`)
      setHasil(null); setNama(''); onSelesai()
    } catch (er) {
      setErr(/alat_unik_nama_lokasi|duplicate key/.test(er.message) ? 'Ada alat dengan nama dan lokasi yang sama sudah tersimpan. Muat ulang halaman lalu impor lagi (baris yang sudah ada akan dilewati).' : `Berhenti di tengah proses (${selesai} alat baru sudah tersimpan): ${er.message}`)
      onSelesai()
    }
    setBusy(false)
  }

  return (
    <div className="card">
      <div className="f" style={{ justifyContent: 'space-between', margin: 0 }}>
        <h2 style={{ margin: 0 }}>Impor stok dari Excel</h2>
        <button type="button" className="sec" onClick={close}>Tutup</button>
      </div>
      <div className="m" style={{ margin: '6px 0' }}>Wajib: <b>nama_alat</b>. Alat dengan nama dan lokasi yang sama dengan data lama akan <b>diperbarui</b>, bukan digandakan. Jika jumlah baik / rusak / hilang diisi, otomatis dicatat sebagai stok (opname) pada tanggal_cek (kosong = hari ini). Semua baris diperiksa dulu sebelum disimpan.</div>
      <div className="f">
        <button type="button" className="sec" onClick={templat}>⬇ Unduh templat Excel</button>
        <label style={{ margin: 0 }}>Pilih file (.xlsx / .csv)<input type="file" accept=".xlsx,.xls,.csv" onChange={baca} disabled={busy} /></label>
      </div>
      {info.length > 0 && <div className="m" style={{ color: 'var(--r)' }}>Kolom tidak dikenali dan diabaikan: {info.join(', ')}</div>}
      {err && <div className="err">{err}</div>}
      {msg && <div className="ok">{msg}</div>}
      {hasil && (
        <>
          <h3 style={{ marginBottom: 6 }}>Pratinjau: {nama}</h3>
          <div className="f" style={{ margin: 0 }}>
            <MultiSelectFilter label="Status impor" allLabel={`Semua status (${hasil.length})`} options={Object.keys(LABEL).filter((s) => hitung(s) > 0).map((s) => [s, `${LABEL[s]} (${hitung(s)})`])} value={filter} onChange={setFilter} />
            <span className="m">{tampil.length} dari {hasil.length} baris ditampilkan</span>
          </div>
          {hitung('salah') > 0 && <div className="err" style={{ marginTop: 8 }}>{hitung('salah')} baris perlu diperbaiki dan tidak akan disimpan. Perbaiki di Excel lalu unggah ulang, atau lanjutkan untuk baris yang valid saja.</div>}
          <div className="sc scy" style={{ marginTop: 8 }}><table>
            <thead><tr><th>Baris</th><th>Status</th><th>Alat</th><th>Catatan</th></tr></thead>
            <tbody>{tampil.map((h) => <tr key={h.no}><td>{h.no}</td><td>{LABEL[h.status]}</td><td>{h.nama || '-'}</td><td style={{ whiteSpace: 'normal' }}>{h.pesan}</td></tr>)}</tbody>
          </table></div>
          <div className="f"><button type="button" disabled={busy || !kirim.length} onClick={simpan}>{busy ? 'Menyimpan…' : `Simpan ${kirim.length} baris valid`}</button><button type="button" className="sec" disabled={busy} onClick={() => { setHasil(null); setNama('') }}>Batal</button></div>
        </>
      )}
    </div>
  )
}
