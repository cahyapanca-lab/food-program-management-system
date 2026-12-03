'use client'
import { useMemo, useState } from 'react'
import { bangunRiwayat } from '@/lib/riwayat'
import { excelWorkbook } from '@/lib/ekspor'
import { fmt } from '@/lib/util'
import TombolUnduh from '@/components/TombolUnduh'
import MultiSelectFilter from '@/components/MultiSelectFilter'

const tgl = (s) => new Date(`${s}T00:00:00`).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const tglPendek = (s) => new Date(`${s}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
const JENIS = { FFC: 'Free Food Car (FFC)', BUYD: 'Beras Untuk Yatim Dhuafa (BUYD)' }
const cerita = (e) => (e.story || e.keterangan || '').trim()

// Dokumentasi aset otomatis: dikelompokkan per aset dan diurutkan kronologis. Sumbernya Data Aset + Jadwal Aksi (Terlaksana) + catatan implementasi,
// jadi setiap perubahan di sana langsung tampil di sini tanpa input ulang.
export default function LaporanDokumentasi({ aset, jadwal, impl, mulai, akhir, label }) {
  const [cakup, setCakup] = useState('periode')
  const [prog, setProg] = useState([])
  const [q, setQ] = useState('')
  const [urut, setUrut] = useState('lama')
  const [hanyaDok, setHanyaDok] = useState(false)
  const [kosongToo, setKosongToo] = useState(false)
  const [maks, setMaks] = useState(30)
  const rw = useMemo(() => bangunRiwayat(aset, jadwal, impl), [aset, jadwal, impl])

  const grup = useMemo(() => {
    const kw = q.trim().toLowerCase()
    return aset.filter((a) => (!prog.length || prog.includes(a.program)) && (!kw || `${a.nama} ${a.kota} ${a.cluster}`.toLowerCase().includes(kw))).map((a) => {
      const r = rw.get(a.id) || { list: [], total: 0 }
      let list = r.list.filter((e) => cakup === 'semua' || (e.tanggal >= mulai && e.tanggal <= akhir))
      if (hanyaDok) list = list.filter((e) => e.foto.length || e.link)
      list = [...list].sort((x, y) => (urut === 'lama' ? String(x.tanggal).localeCompare(String(y.tanggal)) : String(y.tanggal).localeCompare(String(x.tanggal))))
      return { a, list, total: r.total }
    }).filter((g) => g.list.length > 0 || kosongToo).sort((x, y) => String(x.a.nama).localeCompare(String(y.a.nama), 'id'))
  }, [aset, rw, cakup, mulai, akhir, prog, q, urut, hanyaDok, kosongToo])

  const nKegiatan = grup.reduce((n, g) => n + g.list.length, 0)
  const nFoto = grup.reduce((n, g) => n + g.list.reduce((m, e) => m + e.foto.length, 0), 0)

  const unduh = () => excelWorkbook([
    { nama: 'Kegiatan per aset', data: grup.flatMap((g) => g.list.map((e) => ({
      Aset: g.a.nama, Kota: g.a.kota, Cluster: g.a.cluster, Tanggal: e.tanggal, 'Jenis kegiatan': JENIS[e.program] || e.program || '', Lokasi: [g.a.nama, g.a.alamat, g.a.kota].filter(Boolean).join(', '),
      Tersalurkan: e.bantuan, Satuan: e.satuan, 'Penerima manfaat': e.pm, Pelaksana: e.pelaksana, Relawan: e.relawan, Cerita: cerita(e),
      'Link dokumentasi': e.link || '', 'Jumlah foto': e.foto.length, 'Foto (link)': e.foto.join('\n'), Sumber: e.sumber === 'jadwal' ? 'Jadwal Aksi' : 'Catatan implementasi',
    }))) },
    { nama: 'Ringkasan per aset', data: grup.map((g) => ({
      Aset: g.a.nama, Kota: g.a.kota, Program: g.a.program, 'Kegiatan dalam cakupan': g.list.length, 'Total kegiatan': g.total,
      'Kegiatan terakhir': (rw.get(g.a.id) || {}).terakhir || '', 'Link dokumentasi aset': g.a.link_dokumentasi || '',
    })) },
  ], `Dokumentasi_Aset_${mulai}_${akhir}.xlsx`)

  return (
    <div className="card">
      <h2>Dokumentasi aset</h2>
      <div className="m">Terkumpul otomatis dari Data Aset dan Jadwal Aksi (aksi Terlaksana), tersusun per aset dan kronologis. Berubah sendiri bila data aset atau jadwal diperbarui. Periode laporan: <b>{label}</b></div>
      <div className="f">
        <select value={cakup} onChange={(e) => { setCakup(e.target.value); setMaks(30) }}><option value="periode">Periode laporan ini</option><option value="semua">Semua riwayat</option></select>
        <MultiSelectFilter label="Program" allLabel="Semua program" options={[["FFC", 'FFC'], ["BUYD", 'BUYD']]} value={prog} onChange={setProg} />
        <select value={urut} onChange={(e) => setUrut(e.target.value)}><option value="lama">Urutan: terlama → terbaru</option><option value="baru">Urutan: terbaru → terlama</option></select>
        <input value={q} onChange={(e) => { setQ(e.target.value); setMaks(30) }} placeholder="Cari aset / kota…" style={{ flex: '1 1 160px' }} />
      </div>
      <div className="f" style={{ marginTop: 0 }}>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', margin: 0, color: 'var(--t)' }}><input type="checkbox" checked={hanyaDok} onChange={(e) => setHanyaDok(e.target.checked)} /> Hanya yang ada foto / link</label>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', margin: 0, color: 'var(--t)' }}><input type="checkbox" checked={kosongToo} onChange={(e) => setKosongToo(e.target.checked)} /> Tampilkan aset tanpa kegiatan</label>
        <TombolUnduh label="⬇ Excel dokumentasi" onRun={unduh} />
      </div>
      <div className="m" style={{ margin: '6px 0 10px' }}><b>{grup.length}</b> aset · <b>{nKegiatan}</b> kegiatan · <b>{nFoto}</b> foto dokumentasi</div>

      {grup.slice(0, maks).map(({ a, list, total }) => (
        <details key={a.id} className="card" style={{ margin: '8px 0', padding: 12 }} open={list.length > 0 && grup.length <= 6}>
          <summary style={{ cursor: 'pointer' }}>
            <b>{a.nama}</b> {a.program && <span className={`tag ${a.program}`}>{a.program}</span>}
            <span className="m"> · {a.kota || '-'} · {list.length} kegiatan{cakup === 'periode' && total > list.length ? ` (total ${total})` : ''}</span>
          </summary>
          <div className="m" style={{ margin: '6px 0' }}>{[a.alamat, a.cluster].filter(Boolean).join(' · ')}{a.link_dokumentasi && <> · <a href={a.link_dokumentasi} target="_blank" rel="noreferrer">📎 Dokumentasi aset ↗</a></>}</div>
          {(a.foto_urls || []).length > 0 && <div className="thumbs">{a.foto_urls.slice(0, 4).map((u, i) => <a key={u + i} href={u} target="_blank" rel="noreferrer"><img src={u} alt={`foto ${a.nama}`} loading="lazy" /></a>)}</div>}
          {list.length === 0 && <div className="m">Belum ada kegiatan pada cakupan ini.</div>}
          {list.map((e) => (
            <div className="tl" key={e.key}>
              <b>{tgl(e.tanggal)}</b>
              <div className="m">{[JENIS[e.program] || e.program, [a.nama, a.kota].filter(Boolean).join(', '), e.sumber === 'jadwal' ? 'dari Jadwal Aksi' : 'catatan implementasi'].filter(Boolean).join(' · ')}</div>
              <div className="m">{[e.bantuan != null && `Tersalurkan ${fmt(e.bantuan)} ${e.satuan || ''}`.trim(), e.pm != null && `${fmt(e.pm)} penerima manfaat`, e.pelaksana && `Pelaksana: ${e.pelaksana}`, e.relawan && `Relawan: ${e.relawan}`].filter(Boolean).join(' · ')}</div>
              {cerita(e) && <div style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{cerita(e)}</div>}
              {e.link && <div><a href={e.link} target="_blank" rel="noreferrer">📎 Link dokumentasi ↗</a></div>}
              {e.foto.length > 0 && <div className="thumbs">{e.foto.map((u, i) => <a key={u + i} href={u} target="_blank" rel="noreferrer" title={tglPendek(e.tanggal)}><img src={u} alt={`dokumentasi ${tglPendek(e.tanggal)}`} loading="lazy" /></a>)}</div>}
            </div>
          ))}
        </details>
      ))}
      {grup.length === 0 && <div className="m">Belum ada kegiatan terdokumentasi pada pilihan ini.</div>}
      {grup.length > maks && <div className="f" style={{ justifyContent: 'center' }}><button type="button" className="sec" onClick={() => setMaks(maks + 30)}>Tampilkan 30 lagi ({grup.length - maks} tersisa)</button></div>}
    </div>
  )
}
