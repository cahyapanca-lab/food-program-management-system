'use client'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useTable } from '@/lib/useTable'
import MultiSelectFilter from '@/components/MultiSelectFilter'
import TombolUnduh from '@/components/TombolUnduh'
import { excelRekomendasiKegiatan } from '@/lib/ekspor'

const KATEGORI = [
  ['iftar_ramadhan', 'Iftar Ramadhan'],
  ['sahur_ramadhan', 'Sahur Ramadhan'],
  ['hatay', 'HATAY'],
  ['ulang_tahun_sr', 'Ulang Tahun Sekolah Relawan'],
  ['lainnya', 'Kegiatan lainnya'],
]
const KATEGORI_LABEL = Object.fromEntries(KATEGORI)
const STATUS = [
  ['direkomendasikan', 'Direkomendasikan'], ['ditinjau', 'Sedang ditinjau'],
  ['disetujui', 'Disetujui'], ['ditugaskan', 'Ditugaskan'],
  ['terjadwal', 'Terjadwal'], ['selesai', 'Selesai'], ['ditolak', 'Tidak dipilih'],
]
const PRIORITAS = [['rendah', 'Rendah'], ['sedang', 'Sedang'], ['tinggi', 'Tinggi']]
const kosong = () => ({ sumber: 'aset', sumber_id: '', kategori: 'iftar_ramadhan', nama_kegiatan: 'Iftar Ramadhan', tanggal_mulai: '', tanggal_selesai: '', jumlah_pm: '', penanggung_jawab: '', prioritas: 'sedang', status: 'direkomendasikan', kebutuhan: '', catatan: '' })
const tgl = (v) => v ? new Date(`${v}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Tanggal belum ditentukan'
const namaProfil = (p) => p?.nama || p?.nama_pondok || 'Sumber aset tidak ditemukan'
const lokasiProfil = (p) => [p?.kota, p?.cluster || p?.jenis].filter(Boolean).join(' · ')
const petaProfil = (p) => p?.latitude != null && p?.longitude != null ? `https://www.google.com/maps?q=${p.latitude},${p.longitude}` : p?.lokasi_maps || ''

export default function RekomendasiKegiatanPage() {
  const { rows: aset, loading: asetLoading, error: asetError } = useTable('aset')
  const { rows: pengajuan, loading: pgjLoading, error: pgjError } = useTable('pengajuan', { order: 'id', asc: false })
  const { rows, loading, error, reload } = useTable('rekomendasi_kegiatan', { order: 'dibuat_pada', asc: false })
  const [form, setForm] = useState(kosong())
  const [editing, setEditing] = useState(null)
  const [formBuka, setFormBuka] = useState(false)
  const [busy, setBusy] = useState(false)
  const [pesan, setPesan] = useState('')
  const [gagal, setGagal] = useState('')
  const [q, setQ] = useState('')
  const [filterKategori, setFilterKategori] = useState([])
  const [filterStatus, setFilterStatus] = useState([])
  const [terbuka, setTerbuka] = useState(null)
  const [paramDibaca, setParamDibaca] = useState(false)
  const [cariSumber, setCariSumber] = useState('')

  const asetById = useMemo(() => new Map(aset.map((a) => [String(a.id), a])), [aset])
  const pengajuanById = useMemo(() => new Map(pengajuan.map((p) => [String(p.id), p])), [pengajuan])
  const gabung = useMemo(() => rows.map((r) => {
    const a = r.aset_id ? asetById.get(String(r.aset_id)) : null
    const p = r.pengajuan_id ? pengajuanById.get(String(r.pengajuan_id)) : null
    // Jika usulan sudah disetujui tetapi trigger migrasi belum berjalan, tampilkan profil aset yang sudah terbentuk.
    const pAset = p?.aset_id ? asetById.get(String(p.aset_id)) : null
    return { ...r, profil: a || pAset || p || {}, sumberLabel: a || pAset ? 'Data Aset' : 'Usulan Aset' }
  }), [rows, asetById, pengajuanById])

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return gabung.filter((r) => (!filterKategori.length || filterKategori.includes(r.kategori))
      && (!filterStatus.length || filterStatus.includes(r.status))
      && (!s || [r.nama_kegiatan, r.penanggung_jawab, r.catatan, r.kebutuhan, namaProfil(r.profil), r.profil?.kota, r.profil?.program]
        .some((v) => String(v || '').toLowerCase().includes(s))))
  }, [gabung, q, filterKategori, filterStatus])

  const asetTersedia = aset.filter((a) => a.nama)
  const usulanTersedia = pengajuan.filter((p) => p.status !== 'ditolak')
  const daftarSumber = (form.sumber === 'aset' ? asetTersedia : usulanTersedia).filter((r) => {
    const id = String(r.id)
    const nama = r.nama || r.nama_pondok || ''
    const kota = r.kota || ''
    const cocok = `${nama} ${kota} ${r.program || ''}`.toLowerCase().includes(cariSumber.trim().toLowerCase())
    return cocok || id === String(form.sumber_id)
  })
  const sumberAktif = form.sumber === 'aset' ? asetById.get(String(form.sumber_id)) : pengajuanById.get(String(form.sumber_id))
  const jumlahMenunggu = gabung.filter((r) => ['direkomendasikan', 'ditinjau'].includes(r.status)).length
  const jumlahDitugaskan = gabung.filter((r) => ['disetujui', 'ditugaskan', 'terjadwal'].includes(r.status)).length
  const jumlahSelesai = gabung.filter((r) => r.status === 'selesai').length

  useEffect(() => {
    if (paramDibaca || asetLoading || pgjLoading || typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const idAset = params.get('aset')
    const idPengajuan = params.get('pengajuan')
    if (idAset && asetById.has(idAset)) {
      const a = asetById.get(idAset)
      setForm({ ...kosong(), sumber: 'aset', sumber_id: idAset, jumlah_pm: a.jumlah_pm ?? '', nama_kegiatan: 'Iftar Ramadhan' })
      setFormBuka(true)
    } else if (idPengajuan && pengajuanById.has(idPengajuan)) {
      const p = pengajuanById.get(idPengajuan)
      const a = p.aset_id ? asetById.get(String(p.aset_id)) : null
      setForm({ ...kosong(), sumber: a ? 'aset' : 'pengajuan', sumber_id: String(a?.id || p.id), jumlah_pm: a?.jumlah_pm ?? p.jumlah_penghuni ?? '' })
      setFormBuka(true)
    }
    setParamDibaca(true)
  }, [paramDibaca, asetLoading, pgjLoading, asetById, pengajuanById])

  function ubah(k, v) { setForm((x) => ({ ...x, [k]: v })) }
  function ubahSumber(jenis, id) {
    const r = jenis === 'aset' ? asetById.get(String(id)) : pengajuanById.get(String(id))
    setForm((x) => ({ ...x, sumber: jenis, sumber_id: String(id), jumlah_pm: (jenis === 'aset' ? r?.jumlah_pm : r?.jumlah_penghuni) ?? '' }))
  }
  function bukaBaru() {
    setEditing(null); setForm(kosong()); setCariSumber(''); setPesan(''); setGagal(''); setFormBuka(true)
  }
  function bukaEdit(r) {
    setEditing(r.id); setCariSumber(''); setPesan(''); setGagal('')
    setForm({ sumber: r.aset_id ? 'aset' : 'pengajuan', sumber_id: String(r.aset_id || r.pengajuan_id || ''), kategori: r.kategori || 'lainnya', nama_kegiatan: r.nama_kegiatan || '', tanggal_mulai: r.tanggal_mulai || '', tanggal_selesai: r.tanggal_selesai || '', jumlah_pm: r.jumlah_pm ?? '', penanggung_jawab: r.penanggung_jawab || '', prioritas: r.prioritas || 'sedang', status: r.status || 'direkomendasikan', kebutuhan: r.kebutuhan || '', catatan: r.catatan || '' })
    setFormBuka(true)
  }

  async function simpan(e) {
    e.preventDefault(); setPesan(''); setGagal('')
    if (!form.sumber_id) return setGagal('Pilih Data Aset atau Usulan Aset terlebih dahulu.')
    if (!form.nama_kegiatan.trim()) return setGagal('Nama kegiatan wajib diisi.')
    if (form.tanggal_mulai && form.tanggal_selesai && form.tanggal_selesai < form.tanggal_mulai) return setGagal('Tanggal selesai tidak boleh sebelum tanggal mulai.')
    const payload = {
      aset_id: form.sumber === 'aset' ? Number(form.sumber_id) : (sumberAktif?.aset_id ? Number(sumberAktif.aset_id) : null),
      pengajuan_id: form.sumber === 'pengajuan' && !sumberAktif?.aset_id ? Number(form.sumber_id) : null,
      kategori: form.kategori,
      nama_kegiatan: form.nama_kegiatan.trim(),
      tanggal_mulai: form.tanggal_mulai || null,
      tanggal_selesai: form.tanggal_selesai || null,
      jumlah_pm: form.jumlah_pm === '' ? null : Number(form.jumlah_pm),
      penanggung_jawab: form.penanggung_jawab.trim() || null,
      prioritas: form.prioritas,
      status: form.status,
      kebutuhan: form.kebutuhan.trim() || null,
      catatan: form.catatan.trim() || null,
      diperbarui_pada: new Date().toISOString(),
    }
    if (!payload.aset_id && !payload.pengajuan_id) return setGagal('Sumber data tidak ditemukan. Muat ulang halaman dan pilih kembali.')
    setBusy(true)
    const hasil = editing
      ? await supabase.from('rekomendasi_kegiatan').update(payload).eq('id', editing).select('id').maybeSingle()
      : await supabase.from('rekomendasi_kegiatan').insert(payload).select('id').single()
    setBusy(false)
    if (hasil.error) return setGagal(hasil.error.message)
    if (!hasil.data?.id) return setGagal('Data tidak tersimpan. Periksa izin akun dan kebijakan Supabase.')
    setPesan(editing ? 'Rekomendasi berhasil diperbarui.' : 'Aset berhasil direkomendasikan untuk kegiatan ini.')
    setFormBuka(false); setEditing(null); setForm(kosong())
    await reload()
  }

  async function ubahStatus(r, status) {
    setGagal(''); setPesan('')
    const { error: e } = await supabase.from('rekomendasi_kegiatan').update({ status, diperbarui_pada: new Date().toISOString() }).eq('id', r.id)
    if (e) return setGagal(e.message)
    setPesan(`Status rekomendasi ${r.nama_kegiatan} diperbarui.`)
    reload()
  }

  async function hapus(r) {
    if (!confirm(`Hapus rekomendasi ${namaProfil(r.profil)} untuk ${r.nama_kegiatan}? Data Aset dan Usulan Aset sumber tidak akan dihapus.`)) return
    setGagal(''); setPesan('')
    const { data, error: e } = await supabase.from('rekomendasi_kegiatan').delete().eq('id', r.id).select('id')
    if (e) return setGagal(e.message)
    if (!data?.length) return setGagal('Tidak ada rekomendasi yang terhapus. Periksa hak akses akun.')
    setPesan('Rekomendasi berhasil dihapus. Data sumber tetap aman.')
    reload()
  }

  const loadingAwal = asetLoading || pgjLoading || loading
  return (
    <>
      <div className="rec-hero">
        <div>
          <div className="rec-eyebrow">PENUGASAN & PEMANFAATAN ASET</div>
          <h1>Rekomendasi Kegiatan</h1>
          <p>Delegasikan aset untuk berbagai kegiatan Sekolah Relawan, di luar alur khusus FFC dan BUYD.</p>
        </div>
        <div className="f" style={{ margin: 0 }}>
          <TombolUnduh label="⬇ Excel lengkap" onRun={() => excelRekomendasiKegiatan(list)} />
          <button type="button" onClick={bukaBaru}>＋ Rekomendasikan aset</button>
        </div>
      </div>

      {(error || asetError || pgjError) && <div className="err card">{error || asetError || pgjError}. Pastikan migrasi_v25.sql sudah dijalankan di Supabase.</div>}
      {pesan && <div className="ok rec-message">{pesan}</div>}
      {gagal && <div className="err rec-message">{gagal}</div>}

      <div className="rec-kpis">
        <button type="button" className="card rec-kpi" onClick={() => { setFilterKategori([]); setFilterStatus([]) }}><span>Total rekomendasi</span><b>{gabung.length}</b><small>Semua kegiatan</small></button>
        <button type="button" className="card rec-kpi" onClick={() => { setFilterStatus(['direkomendasikan', 'ditinjau']) }}><span>Perlu ditinjau</span><b>{jumlahMenunggu}</b><small>Rekomendasi baru</small></button>
        <button type="button" className="card rec-kpi" onClick={() => { setFilterStatus(['disetujui', 'ditugaskan', 'terjadwal']) }}><span>Disetujui / ditugaskan</span><b>{jumlahDitugaskan}</b><small>Siap ditindaklanjuti</small></button>
        <button type="button" className="card rec-kpi" onClick={() => { setFilterStatus(['selesai']) }}><span>Selesai</span><b>{jumlahSelesai}</b><small>Sudah dimanfaatkan</small></button>
      </div>

      <div className="card rec-filter">
        <div className="f" style={{ margin: 0 }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari kegiatan, aset, kota, PIC…" aria-label="Cari rekomendasi" />
          <MultiSelectFilter label="Jenis kegiatan" allLabel="Semua kegiatan" options={KATEGORI} value={filterKategori} onChange={setFilterKategori} />
          <MultiSelectFilter label="Status" allLabel="Semua status" options={STATUS} value={filterStatus} onChange={setFilterStatus} />
          <span className="m">{list.length} dari {gabung.length} rekomendasi</span>
        </div>
      </div>

      {formBuka && (
        <div className="modal" onClick={() => !busy && setFormBuka(false)}>
          <div className="rec-form-modal" onClick={(e) => e.stopPropagation()}>
            <div className="row rec-modal-head"><div><h2>{editing ? 'Ubah rekomendasi' : 'Rekomendasikan aset untuk kegiatan'}</h2><div className="m">Pilih aset atau usulan relawan sebagai kandidat kegiatan.</div></div><button type="button" className="sec" onClick={() => setFormBuka(false)} aria-label="Tutup">✕</button></div>
            <form onSubmit={simpan}>
              <div className="rec-form-grid">
                <label>Sumber kandidat
                  <select value={form.sumber} onChange={(e) => setForm((x) => ({ ...x, sumber: e.target.value, sumber_id: '', jumlah_pm: '' }))}>
                    <option value="aset">Data Aset</option><option value="pengajuan">Usulan Aset dari Relawan</option>
                  </select>
                </label>
                <label>{form.sumber === 'aset' ? 'Pilih Data Aset' : 'Pilih Usulan Aset'}
                  <input type="search" value={cariSumber} onChange={(e) => setCariSumber(e.target.value)} placeholder="Cari nama aset, kota, atau program…" />
                  <select required value={form.sumber_id} onChange={(e) => ubahSumber(form.sumber, e.target.value)} style={{ marginTop: 6 }}>
                    <option value="">Pilih sumber…</option>
                    {daftarSumber.map((r) => <option key={r.id} value={r.id}>{r.nama || r.nama_pondok} · {r.kota || 'Kota belum diisi'}{r.program ? ` · ${r.program}` : ''}{form.sumber === 'pengajuan' ? ` · ${r.status}` : ''}</option>)}
                  </select>
                  {daftarSumber.length === 0 && <small>Tidak ada hasil yang cocok. Ubah kata pencarian.</small>}
                  {form.sumber === 'pengajuan' && <small>Usulan yang disetujui otomatis dialihkan ke Data Aset saat rekomendasi disimpan.</small>}
                </label>
                <label>Jenis kegiatan
                  <select value={form.kategori} onChange={(e) => setForm((x) => ({ ...x, kategori: e.target.value, nama_kegiatan: x.nama_kegiatan === (KATEGORI_LABEL[x.kategori] || '') || x.nama_kegiatan === 'Iftar Ramadhan' ? (KATEGORI_LABEL[e.target.value] || 'Kegiatan lainnya') : x.nama_kegiatan }))}>{KATEGORI.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                </label>
                <label>Nama / tema kegiatan
                  <input required maxLength={180} value={form.nama_kegiatan} onChange={(e) => ubah('nama_kegiatan', e.target.value)} placeholder="Contoh: Iftar Ramadhan 1448 H wilayah Jabodetabek" />
                </label>
                <label>Tanggal mulai<input type="date" value={form.tanggal_mulai} onChange={(e) => ubah('tanggal_mulai', e.target.value)} /></label>
                <label>Tanggal selesai<input type="date" value={form.tanggal_selesai} onChange={(e) => ubah('tanggal_selesai', e.target.value)} min={form.tanggal_mulai || undefined} /></label>
                <label>Perkiraan penerima manfaat<input type="number" min="0" step="1" value={form.jumlah_pm} onChange={(e) => ubah('jumlah_pm', e.target.value)} placeholder="Isi bila sudah diketahui" /></label>
                <label>Penanggung jawab / PIC<input maxLength={160} value={form.penanggung_jawab} onChange={(e) => ubah('penanggung_jawab', e.target.value)} placeholder="Nama PIC / jejaring" /></label>
                <label>Prioritas<select value={form.prioritas} onChange={(e) => ubah('prioritas', e.target.value)}>{PRIORITAS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                <label>Status<select value={form.status} onChange={(e) => ubah('status', e.target.value)}>{STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
              </div>
              {sumberAktif && <div className="rec-source-preview"><b>{namaProfil(sumberAktif)}</b><span>{lokasiProfil(sumberAktif) || 'Lokasi belum diisi'} · {sumberAktif.program || '-'}</span><span>{sumberAktif.jumlah_pm ?? sumberAktif.jumlah_penghuni ?? '-'} penerima manfaat pada profil</span></div>}
              <label>Kebutuhan / alasan rekomendasi<textarea rows={3} maxLength={3000} value={form.kebutuhan} onChange={(e) => ubah('kebutuhan', e.target.value)} placeholder="Mengapa aset ini cocok untuk kegiatan tersebut?" /></label>
              <label>Catatan PIC<textarea rows={3} maxLength={3000} value={form.catatan} onChange={(e) => ubah('catatan', e.target.value)} placeholder="Catatan koordinasi, kesiapan, atau tindak lanjut…" /></label>
              <div className="f rec-form-actions"><button disabled={busy || loadingAwal}>{busy ? 'Menyimpan…' : editing ? 'Simpan perubahan' : 'Simpan rekomendasi'}</button><button type="button" className="sec" disabled={busy} onClick={() => setFormBuka(false)}>Batal</button></div>
              {gagal && <div className="err">{gagal}</div>}
            </form>
          </div>
        </div>
      )}

      {loadingAwal && <div className="card m">Memuat Data Aset, Usulan, dan rekomendasi…</div>}
      {!loadingAwal && !list.length && <div className="card rec-empty"><div className="rec-empty-icon">🌾</div><b>Belum ada rekomendasi kegiatan</b><p className="m">Mulai dengan memilih aset atau usulan relawan, lalu tentukan kegiatan yang akan memanfaatkannya.</p><button onClick={bukaBaru}>＋ Buat rekomendasi pertama</button></div>}

      <div className="rec-list">
        {list.map((r) => {
          const p = r.profil || {}
          const foto = p.foto_urls || []
          const peta = petaProfil(p)
          const opened = terbuka === r.id
          return (
            <article className={`card rec-item${opened ? ' is-open' : ''}`} key={r.id}>
              <button type="button" className="rec-item-main" onClick={() => setTerbuka(opened ? null : r.id)} aria-expanded={opened}>
                <div className="rec-item-heading"><span className="rec-event-icon">{r.kategori === 'iftar_ramadhan' ? '🌙' : r.kategori === 'sahur_ramadhan' ? '🌅' : r.kategori === 'hatay' ? '🤝' : r.kategori === 'ulang_tahun_sr' ? '🎉' : '🌾'}</span><span className="rec-item-title"><b>{r.nama_kegiatan}</b><small>{KATEGORI_LABEL[r.kategori] || r.kategori}</small></span><span className={`rec-status status-${r.status}`}>{(STATUS.find(([v]) => v === r.status) || [null, r.status])[1]}</span></div>
                <div className="rec-item-info"><b>{namaProfil(p)}</b><span>{lokasiProfil(p) || 'Lokasi belum diisi'}</span><span>{r.jumlah_pm ?? p.jumlah_pm ?? p.jumlah_penghuni ?? '—'} PM</span><span>{tgl(r.tanggal_mulai)}{r.tanggal_selesai ? ` – ${tgl(r.tanggal_selesai)}` : ''}</span></div>
                <span className="rec-expand">{opened ? 'Tutup detail −' : 'Lihat profil & dokumentasi +'}</span>
              </button>
              {opened && (
                <div className="rec-detail">
                  <div className="rec-detail-grid">
                    <div><span className="m">Sumber</span><b>{p.sumber || r.sumberLabel}</b></div>
                    <div><span className="m">Program asal</span><b>{p.program || 'Tidak ditentukan'}</b></div>
                    <div><span className="m">Pimpinan</span><b>{p.pimpinan || '-'}</b></div>
                    <div><span className="m">Penanggung jawab</span><b>{r.penanggung_jawab || '-'}</b></div>
                    <div><span className="m">Prioritas</span><b>{r.prioritas}</b></div>
                    <div><span className="m">Jumlah PM profil</span><b>{p.jumlah_pm ?? p.jumlah_penghuni ?? '-'}</b></div>
                    <div className="wide"><span className="m">Alamat</span><b>{p.alamat || p.alamat_pondok || '-'}</b></div>
                    <div className="wide"><span className="m">Story / latar belakang</span><p>{p.story || '-'}</p></div>
                    <div className="wide"><span className="m">Kondisi</span><p>{p.kondisi || p.keterangan || '-'}</p></div>
                    <div className="wide"><span className="m">Kebutuhan aset</span><p>{p.kebutuhan || r.kebutuhan || '-'}</p></div>
                    <div className="wide"><span className="m">Alasan rekomendasi</span><p>{r.kebutuhan || p.rekomendasi || '-'}</p></div>
                    <div className="wide"><span className="m">Catatan PIC</span><p>{r.catatan || '-'}</p></div>
                  </div>
                  {foto.length > 0 && <div className="rec-docs"><b>Dokumentasi foto ({foto.length})</b><div className="thumbs">{foto.map((u, i) => <a href={u} key={`${u}-${i}`} target="_blank" rel="noreferrer"><img src={u} alt={`Dokumentasi ${namaProfil(p)} ${i + 1}`} loading="lazy" /></a>)}</div></div>}
                  <div className="f rec-links">
                    {peta && <a href={peta} target="_blank" rel="noreferrer" className="btn-line">📍 Buka lokasi</a>}
                    {p.link_dokumentasi && <a href={p.link_dokumentasi} target="_blank" rel="noreferrer" className="btn-line">📎 Folder dokumentasi</a>}
                    {foto.length === 0 && !p.link_dokumentasi && <span className="m">Belum ada dokumentasi foto atau tautan folder.</span>}
                  </div>
                </div>
              )}
              <div className="rec-item-actions">
                <label>Perbarui status<select value={r.status} onChange={(e) => ubahStatus(r, e.target.value)}>{STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                <button type="button" className="sec" onClick={() => bukaEdit(r)}>Edit</button>
                <button type="button" className="red" onClick={() => hapus(r)}>Hapus rekomendasi</button>
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}
