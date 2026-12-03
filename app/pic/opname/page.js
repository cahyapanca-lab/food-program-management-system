'use client'
import { Fragment, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useTable } from '@/lib/useTable'
import { iso, normTeks } from '@/lib/util'
import { excelWorkbook } from '@/lib/ekspor'
import TombolUnduh from '@/components/TombolUnduh'
import ImporAlat from '@/components/ImporAlat'

const KATEGORI = ['Dapur / masak', 'Armada / kendaraan', 'Distribusi', 'Kemasan', 'Kebersihan / sanitasi', 'Lainnya']
const PERIODE = [['harian', 'Harian'], ['mingguan', 'Mingguan'], ['bulanan', 'Bulanan']]
const teks = (v) => String(v ?? '').trim() || null
const angka = (v) => (v === '' || v == null ? null : Number(v))
const perhatian = (a, o) => !!o && (o.jumlah_rusak + o.jumlah_hilang > 0 || (a.jumlah_standar != null && o.jumlah_baik < a.jumlah_standar))
const pesanDb = (m) => (/alat_unik_nama_lokasi/.test(m) ? 'Alat dengan nama dan lokasi yang sama sudah ada. Edit alat itu, atau pakai Update stok.' : m)

// Tambah / edit data alat (nama, kategori, lokasi, standar). Saat menambah, stok awal boleh diisi sekalian.
function FormAlat({ awal, ada, close, reload }) {
  const [f, setF] = useState({ nama: '', kategori: '', satuan: 'unit', lokasi: '', jumlah_standar: '', catatan: '', baik: '', rusak: '', hilang: '', ...awal })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF((c) => ({ ...c, [k]: e.target.value }))
  const kat = [...new Set([...KATEGORI, ...(f.kategori ? [f.kategori] : [])])]

  async function simpan() {
    setErr('')
    if (!f.nama.trim()) return setErr('Nama alat wajib diisi')
    if (ada(f.nama, f.lokasi, awal?.id)) return setErr('Alat dengan nama dan lokasi yang sama sudah ada. Edit alat itu, atau pakai Update stok.')
    const row = { nama: f.nama.trim(), kategori: teks(f.kategori), satuan: teks(f.satuan) || 'unit', lokasi: teks(f.lokasi), jumlah_standar: angka(f.jumlah_standar), catatan: teks(f.catatan) }
    setBusy(true)
    if (awal?.id) {
      const { error } = await supabase.from('alat').update(row).eq('id', awal.id)
      setBusy(false)
      if (error) return setErr(pesanDb(error.message))
    } else {
      const { data, error } = await supabase.from('alat').insert(row).select('id').single()
      if (error) { setBusy(false); return setErr(pesanDb(error.message)) }
      if (f.baik !== '' || f.rusak !== '' || f.hilang !== '') {
        const { error: e2 } = await supabase.from('opname').insert({ alat_id: data.id, tanggal: iso(new Date()), periode: 'harian', jumlah_baik: angka(f.baik) || 0, jumlah_rusak: angka(f.rusak) || 0, jumlah_hilang: angka(f.hilang) || 0 })
        if (e2) { setBusy(false); reload(); return setErr('Alat tersimpan, tetapi stok awal gagal dicatat: ' + e2.message) }
      }
      setBusy(false)
    }
    reload(); close()
  }
  async function hapus() {
    if (!confirm('Hapus alat ini? Seluruh riwayat stoknya juga akan terhapus dan tidak bisa dikembalikan.')) return
    setBusy(true)
    const { error } = await supabase.from('alat').delete().eq('id', awal.id)
    setBusy(false)
    if (error) return setErr(error.message)
    reload(); close()
  }
  return (
    <div className="modal" onClick={() => !busy && close()}><div onClick={(e) => e.stopPropagation()}>
      <h2>{awal?.id ? 'Edit alat' : 'Tambah alat'}</h2>
      <label>Nama alat *<input value={f.nama} onChange={set('nama')} /></label>
      <div className="grid">
        <label>Kategori<select value={f.kategori || ''} onChange={set('kategori')}><option value="">-</option>{kat.map((k) => <option key={k}>{k}</option>)}</select></label>
        <label>Lokasi penyimpanan<input value={f.lokasi ?? ''} onChange={set('lokasi')} /></label>
        <label>Satuan<input value={f.satuan ?? ''} onChange={set('satuan')} /></label>
        <label>Stok standar<input type="number" min="0" value={f.jumlah_standar ?? ''} onChange={set('jumlah_standar')} /></label>
      </div>
      {!awal?.id && (
        <>
          <div className="m">Stok awal (opsional, dicatat hari ini)</div>
          <div className="grid"><label>Baik<input type="number" min="0" value={f.baik} onChange={set('baik')} /></label><label>Rusak<input type="number" min="0" value={f.rusak} onChange={set('rusak')} /></label><label>Hilang<input type="number" min="0" value={f.hilang} onChange={set('hilang')} /></label></div>
        </>
      )}
      <label>Catatan<textarea rows={2} value={f.catatan ?? ''} onChange={set('catatan')} /></label>
      {err && <div className="err">{err}</div>}
      <div className="f">
        <button disabled={busy} onClick={simpan}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
        <button className="sec" disabled={busy} onClick={close}>Batal</button>
        {awal?.id && <button className="sec" style={{ color: '#d14343', marginLeft: 'auto' }} disabled={busy} onClick={hapus}>Hapus alat</button>}
      </div>
    </div></div>
  )
}

// Update stok: catat jumlah baik/rusak/hilang (terisi dari data terakhir). Dipakai juga untuk mengedit catatan yang sudah ada.
function FormStok({ alat, catatan, terakhir, close, reload }) {
  const dasar = catatan || terakhir || {}
  const [f, setF] = useState({ periode: catatan?.periode || 'harian', tanggal: catatan?.tanggal || iso(new Date()), baik: dasar.jumlah_baik ?? 0, rusak: dasar.jumlah_rusak ?? 0, hilang: dasar.jumlah_hilang ?? 0, petugas: catatan?.petugas || '', catatan: catatan?.catatan || '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF((c) => ({ ...c, [k]: e.target.value }))
  async function simpan() {
    setErr('')
    const n = [f.baik, f.rusak, f.hilang].map((v) => (v === '' ? NaN : Number(v)))
    if (n.some((v) => !Number.isInteger(v) || v < 0)) return setErr('Jumlah baik, rusak, dan hilang harus bilangan bulat 0 atau lebih')
    if (!f.tanggal) return setErr('Tanggal wajib diisi')
    if (f.tanggal > iso(new Date())) return setErr('Tanggal tidak boleh di masa depan')
    const row = { alat_id: alat.id, tanggal: f.tanggal, periode: f.periode, jumlah_baik: n[0], jumlah_rusak: n[1], jumlah_hilang: n[2], petugas: teks(f.petugas), catatan: teks(f.catatan) }
    setBusy(true)
    const { error } = catatan ? await supabase.from('opname').update(row).eq('id', catatan.id) : await supabase.from('opname').insert(row)
    setBusy(false)
    if (error) return setErr(error.message)
    reload(); close()
  }
  return (
    <div className="modal" onClick={() => !busy && close()}><div onClick={(e) => e.stopPropagation()}>
      <h2>{catatan ? 'Edit catatan stok' : 'Update stok'}: {alat.nama}</h2>
      <div className="m">{catatan ? 'Mengubah catatan yang sudah ada.' : 'Terisi dari catatan terakhir, tinggal ubah angkanya. Tersimpan sebagai riwayat dan masuk ke Laporan.'}</div>
      <div className="grid"><label>Baik<input type="number" min="0" value={f.baik} onChange={set('baik')} /></label><label>Rusak<input type="number" min="0" value={f.rusak} onChange={set('rusak')} /></label><label>Hilang<input type="number" min="0" value={f.hilang} onChange={set('hilang')} /></label></div>
      <div className="grid">
        <label>Tanggal<input type="date" max={iso(new Date())} value={f.tanggal} onChange={set('tanggal')} /></label>
        <label>Jenis pengecekan<select value={f.periode} onChange={set('periode')}>{PERIODE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      </div>
      <label>Petugas<input value={f.petugas} onChange={set('petugas')} /></label>
      <label>Catatan<textarea rows={2} value={f.catatan} onChange={set('catatan')} /></label>
      {err && <div className="err">{err}</div>}
      <div className="f"><button disabled={busy} onClick={simpan}>{busy ? 'Menyimpan…' : 'Simpan'}</button><button className="sec" disabled={busy} onClick={close}>Batal</button></div>
    </div></div>
  )
}

export default function StokAlat() {
  const { rows: alat, reload: reloadAlat, error } = useTable('alat', { order: 'nama', asc: true })
  const { rows: opn, reload: reloadOpn } = useTable('opname', { order: 'tanggal', asc: false })
  const [q, setQ] = useState('')
  const [fl, setFl] = useState([])
  const [form, setForm] = useState(null)   // { alat }  tambah/edit alat
  const [stok, setStok] = useState(null)   // { alat, catatan }  update stok / edit catatan
  const [buka, setBuka] = useState(null)
  const [impor, setImpor] = useState(false)
  const reload = () => { reloadAlat(); reloadOpn() }

  const data = useMemo(() => alat.map((a) => {
    const riwayat = opn.filter((x) => x.alat_id === a.id).sort((p, r) => r.tanggal.localeCompare(p.tanggal) || r.id - p.id)
    return { a, o: riwayat[0], riwayat }
  }), [alat, opn])
  const list = data.filter(({ a, o }) => (!fl.length || fl.some((k) => k === 'perhatian' ? perhatian(a, o) : k === 'belum' ? !o : !!o && !perhatian(a, o)))
    && (!q.trim() || `${a.nama} ${a.kategori} ${a.lokasi}`.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((x, y) => String(x.a.nama).localeCompare(String(y.a.nama), 'id'))
  const nPerhatian = data.filter(({ a, o }) => perhatian(a, o)).length
  const nBelum = data.filter(({ o }) => !o).length
  const tot = data.reduce((t, { o }) => (o ? { baik: t.baik + o.jumlah_baik, rusak: t.rusak + o.jumlah_rusak, hilang: t.hilang + o.jumlah_hilang } : t), { baik: 0, rusak: 0, hilang: 0 })
  const ada = (nama, lokasi, kecuali) => alat.some((a) => a.id !== kecuali && normTeks(a.nama) === normTeks(nama) && normTeks(a.lokasi) === normTeks(lokasi))
  const kategoriAda = [...new Set([...KATEGORI, ...alat.map((a) => a.kategori).filter(Boolean)])]

  async function hapusCatatan(c) {
    if (!confirm(`Hapus catatan stok tanggal ${c.tanggal}?`)) return
    await supabase.from('opname').delete().eq('id', c.id); reload()
  }
  const unduh = () => excelWorkbook([
    { nama: 'Stok alat', data: data.map(({ a, o }) => ({ Alat: a.nama, Kategori: a.kategori, Lokasi: a.lokasi, Satuan: a.satuan, Standar: a.jumlah_standar, Baik: o?.jumlah_baik, Rusak: o?.jumlah_rusak, Hilang: o?.jumlah_hilang, 'Dicek terakhir': o?.tanggal, Status: !o ? 'Belum dicek' : perhatian(a, o) ? 'Perlu perhatian' : 'Aman', Catatan: a.catatan })) },
    { nama: 'Riwayat stok', data: opn.map((o) => ({ Tanggal: o.tanggal, Alat: alat.find((a) => a.id === o.alat_id)?.nama, Jenis: o.periode, Baik: o.jumlah_baik, Rusak: o.jumlah_rusak, Hilang: o.jumlah_hilang, Petugas: o.petugas, Catatan: o.catatan })) },
  ], `Stok_Alat_${iso(new Date())}.xlsx`)

  return (
    <>
      <h1>Stok Alat</h1>
      <div className="m">Kondisi alat Program Pangan. Setiap update stok tercatat sebagai riwayat dan otomatis masuk ke Laporan.</div>
      {error && <div className="err">{error}</div>}
      {impor && <ImporAlat alat={alat} kategori={kategoriAda} close={() => setImpor(false)} onSelesai={reload} />}
      <div className="chipkpi">
        {[['', 'Semua alat', data.length], ['aman', 'Aman', data.length - nPerhatian - nBelum], ['perhatian', 'Perlu perhatian', nPerhatian], ['belum', 'Belum dicek', nBelum]].map(([k, l, n]) => (
          <button type="button" key={k || 'semua'} className={k ? (fl.includes(k) ? 'on' : '') : (!fl.length ? 'on' : '')}
            onClick={() => setFl((c) => !k ? [] : c.includes(k) ? c.filter((x) => x !== k) : [...c, k])}>
            <b style={{ color: k === 'perhatian' && n ? 'var(--r)' : undefined }}>{n}</b><span>{l}</span>
          </button>
        ))}
        <button type="button" style={{ cursor: 'default' }}><b>{tot.baik}<small style={{ fontSize: 12, color: 'var(--m)' }}> / {tot.baik + tot.rusak + tot.hilang}</small></b><span>Unit baik · rusak {tot.rusak} · hilang {tot.hilang}</span></button>
      </div>
      <div className="card">
        <div className="f" style={{ margin: 0 }}>
          <input placeholder="Cari alat / kategori / lokasi" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '1 1 200px' }} />
          <button onClick={() => setForm({})}>+ Tambah alat</button>
          <details className="menu-o"><summary><span className="btn-line" style={{ cursor: 'pointer' }}>⋯ Lainnya</span></summary>
            <div className="pop">
              <button type="button" onClick={(e) => { setImpor(true); e.currentTarget.closest('details').open = false }}>⬆ Impor Excel</button>
              <TombolUnduh label="⬇ Unduh Excel" onRun={unduh} />
            </div>
          </details>
        </div>
        <div className="sc scy tinggi" style={{ marginTop: 10 }}><table>
          <thead><tr><th>Alat</th><th>Lokasi</th><th>Baik</th><th>Rusak</th><th>Hilang</th><th>Standar</th><th>Status</th><th>Dicek</th><th /></tr></thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={9} className="m" style={{ textAlign: 'center', padding: 24 }}>{alat.length ? 'Tidak ada alat yang cocok. Klik kartu angka di atas untuk mengganti filter.' : 'Belum ada alat. Klik + Tambah alat atau Impor Excel.'}</td></tr>}
            {list.map(({ a, o, riwayat }) => (
              <Fragment key={a.id}>
                <tr>
                  <td><button type="button" onClick={() => setBuka(buka === a.id ? null : a.id)} title="Lihat riwayat stok" style={{ background: 'none', border: 0, padding: 0, color: 'var(--a)', font: 'inherit', fontWeight: 600, textAlign: 'left', cursor: 'pointer' }}>{buka === a.id ? '▾ ' : '▸ '}{a.nama}</button>{a.kategori && <div className="m" style={{ fontSize: 11 }}>{a.kategori}</div>}</td>
                  <td>{a.lokasi || '-'}</td>
                  <td>{o ? o.jumlah_baik : '-'}</td><td>{o ? o.jumlah_rusak : '-'}</td><td>{o ? o.jumlah_hilang : '-'}</td><td>{a.jumlah_standar ?? '-'}</td>
                  <td>{!o ? <span className="m">Belum dicek</span> : perhatian(a, o) ? '⚠ Perlu perhatian' : '✅ Aman'}</td>
                  <td>{o ? o.tanggal : '-'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}><button onClick={() => setStok({ alat: a, terakhir: o })}>Update stok</button> <button className="sec" onClick={() => setForm({ alat: a })}>Edit</button></td>
                </tr>
                {buka === a.id && (
                  <tr><td colSpan={9} style={{ whiteSpace: 'normal', maxWidth: 'none' }}>
                    {a.catatan && <div className="m" style={{ marginBottom: 6 }}>Catatan alat: {a.catatan}</div>}
                    {riwayat.length === 0 ? <div className="m">Belum ada riwayat stok.</div> : (
                      <div className="sc scy"><table>
                        <thead><tr><th>Tanggal</th><th>Jenis</th><th>Baik</th><th>Rusak</th><th>Hilang</th><th>Petugas</th><th>Catatan</th><th /></tr></thead>
                        <tbody>{riwayat.map((c) => (
                          <tr key={c.id}><td>{c.tanggal}</td><td>{c.periode}</td><td>{c.jumlah_baik}</td><td>{c.jumlah_rusak}</td><td>{c.jumlah_hilang}</td><td>{c.petugas || '-'}</td><td>{c.catatan || '-'}</td>
                            <td style={{ whiteSpace: 'nowrap' }}><button className="sec" onClick={() => setStok({ alat: a, catatan: c })}>Edit</button> <button className="sec" style={{ color: '#d14343' }} onClick={() => hapusCatatan(c)}>Hapus</button></td></tr>
                        ))}</tbody>
                      </table></div>
                    )}
                  </td></tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table></div>
      </div>
      {form && <FormAlat awal={form.alat} ada={ada} close={() => setForm(null)} reload={reload} />}
      {stok && <FormStok alat={stok.alat} catatan={stok.catatan} terakhir={stok.terakhir} close={() => setStok(null)} reload={reload} />}
    </>
  )
}
