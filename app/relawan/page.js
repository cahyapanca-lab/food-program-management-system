'use client'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { uploadFoto, uploadDokumen, DOK_EXT } from '@/lib/storage'
import { compressImage, mapsLink } from '@/lib/util'
import JadwalPublik from '@/components/JadwalPublik'
import TopBar from '@/components/TopBar'
import { bacaDraft, simpanDraft, bacaBerkas, simpanBerkas, hapusDraft } from '@/lib/draft'

const MIN_FOTO = 5
const MAX_FOTO = 10
const MAX_DOK = 3
const MAX_DOK_MB = 10

const AWAL = {
  program: 'BUYD', nama_pengaju: '', no_telp: '', organisasi: '', alamat_pengaju: '',
  nama_pondok: '', jenis: 'Pondok pesantren', kota: '', alamat_pondok: '', jumlah_penghuni: '',
  pimpinan: '', konsumsi_beras_kg: '', kategori: '', story: '', rekomendasi: '', lokasi_maps: '', website: '',
}

export default function Relawan() {
  const [f, setF] = useState(AWAL)
  const [fotos, setFotos] = useState(Array(MIN_FOTO).fill(null))
  const [docs, setDocs] = useState([])
  const [loc, setLoc] = useState(null)
  const [locMsg, setLocMsg] = useState('')
  const [locBusy, setLocBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [docMsg, setDocMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [pulih, setPulih] = useState('')
  const siap = useRef(false)
  const terbaru = useRef({})
  terbaru.current = { f, loc, fotos, docs }

  // Simpan sementara di perangkat: isian teks, titik lokasi, foto, dan berkas. Dipulihkan saat halaman dibuka lagi (mis. setelah pindah aplikasi).
  const simpanSemua = () => {
    if (!siap.current) return
    const { f: ff, loc: ll, fotos: fo, docs: dd } = terbaru.current
    const adaIsi = JSON.stringify(ff) !== JSON.stringify(AWAL) || ll || fo.some(Boolean) || dd.length > 0
    if (!adaIsi) { hapusDraft(); return }
    simpanDraft({ f: ff, loc: ll, t: Date.now() })
    simpanBerkas({ fotos: fo.map((x) => (x ? x.file : null)), docs: dd })
  }
  useEffect(() => {
    let batal = false
    ;(async () => {
      const d = bacaDraft()
      const b = await bacaBerkas()
      if (batal) return
      let ada = false
      if (d?.f) { setF({ ...AWAL, ...d.f, website: '' }); ada = true }
      if (d?.loc) { setLoc(d.loc); ada = true }
      if (b?.fotos?.some(Boolean)) {
        setFotos(Array.from({ length: Math.min(MAX_FOTO, Math.max(MIN_FOTO, b.fotos.length)) }, (_, i) => (b.fotos[i] ? { file: b.fotos[i], url: URL.createObjectURL(b.fotos[i]) } : null)))
        ada = true
      }
      if (b?.docs?.length) { setDocs(b.docs.slice(0, MAX_DOK)); ada = true }
      if (ada) setPulih('Isian yang belum terkirim sudah dipulihkan dari penyimpanan sementara di perangkat ini.')
      siap.current = true
    })()
    return () => { batal = true }
  }, [])
  useEffect(() => { const t = setTimeout(simpanSemua, 500); return () => clearTimeout(t) }, [f, loc, fotos, docs])
  useEffect(() => {
    const saat = () => { if (document.visibilityState === 'hidden') simpanSemua() }
    document.addEventListener('visibilitychange', saat)
    window.addEventListener('pagehide', simpanSemua)
    return () => { document.removeEventListener('visibilitychange', saat); window.removeEventListener('pagehide', simpanSemua) }
  }, [])
  function mulaiBaru() {
    if (!confirm('Hapus semua isian yang tersimpan sementara dan mulai dari awal?')) return
    setF(AWAL); setFotos(Array(MIN_FOTO).fill(null)); setDocs([]); setLoc(null); setPulih(''); hapusDraft()
  }

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const terisi = fotos.filter(Boolean).length

  async function pilihFoto(i, e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    const kecil = await compressImage(file)
    setFotos((cur) => cur.map((x, k) => (k === i ? { file: kecil, url: URL.createObjectURL(kecil) } : x)))
  }
  const hapusFoto = (i) => setFotos((cur) => cur.map((x, k) => (k === i ? null : x)))

  function pilihDokumen(e) {
    const baru = [...e.target.files]
    e.target.value = ''
    setDocMsg('')
    const ok = []
    for (const file of baru) {
      const ext = (file.name.split('.').pop() || '').toLowerCase()
      if (!DOK_EXT.includes(ext)) { setDocMsg(`"${file.name}" dilewati: gunakan PDF, Word, atau gambar.`); continue }
      if (file.size > MAX_DOK_MB * 1024 * 1024) { setDocMsg(`"${file.name}" dilewati: maksimal ${MAX_DOK_MB} MB per berkas.`); continue }
      ok.push(file)
    }
    setDocs((cur) => {
      const gabung = [...cur, ...ok]
      if (gabung.length > MAX_DOK) setDocMsg(`Maksimal ${MAX_DOK} berkas.`)
      return gabung.slice(0, MAX_DOK)
    })
  }

  function ambilLokasi() {
    setLocMsg('')
    if (!navigator.geolocation) return setLocMsg('Browser ini tidak mendukung GPS. Tempel link Google Maps di bawah.')
    setLocBusy(true)
    navigator.geolocation.getCurrentPosition(
      (p) => { setLoc({ lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy) }); setLocBusy(false) },
      () => { setLocMsg('Lokasi tidak bisa diambil. Izinkan akses lokasi di browser, atau tempel link Google Maps di bawah.'); setLocBusy(false) },
      { enableHighAccuracy: true, timeout: 15000 }
    )
  }

  async function kirim(e) {
    e.preventDefault()
    setMsg('')
    if (terisi < MIN_FOTO) return setMsg(`Foto dokumentasi minimal ${MIN_FOTO} (baru ${terisi}).`)
    if (!loc && !f.lokasi_maps.trim()) return setMsg('Ambil titik lokasi atau tempel link Google Maps.')
    const { data: ada } = await supabase.rpc('cek_aset_ada', { p_nama: f.nama_pondok, p_kota: f.kota })
    if (ada === 'aset') return setMsg('Aset dengan nama dan kota ini sudah terdaftar, jadi tidak perlu diusulkan lagi. Hubungi PIC bila datanya perlu diperbarui.')
    if (ada === 'menunggu') return setMsg('Usulan aset ini sudah masuk dan sedang diperiksa PIC.')
    setBusy(true)
    try {
      const urls = []
      for (const x of fotos.filter(Boolean)) urls.push(await uploadFoto('pengajuan', x.file))
      const dokumen = []
      for (const file of docs) {
        const isi = file.type.startsWith('image/') ? await compressImage(file) : file
        const ext = file.type.startsWith('image/') ? 'jpg' : file.name.split('.').pop()
        const dok = await uploadDokumen(new File([isi], `${file.name.replace(/\.[^.]+$/, '')}.${ext}`, { type: isi.type }))
        dokumen.push({ nama: file.name.slice(0, 120), path: dok.path })
      }
      const num = (v) => (v === '' ? null : Number(v))
      const row = {
        ...f,
        jumlah_penghuni: num(f.jumlah_penghuni),
        konsumsi_beras_kg: num(f.konsumsi_beras_kg),
        rekomendasi: f.rekomendasi.trim() || null,
        foto_urls: urls,
        dokumen_santri: dokumen,
        latitude: loc ? loc.lat : null,
        longitude: loc ? loc.lng : null,
        lokasi_maps: f.lokasi_maps.trim() || (loc ? mapsLink(loc.lat, loc.lng) : null),
      }
      const { error } = await supabase.from('pengajuan').insert(row)
      if (error) throw error

      const hook = process.env.NEXT_PUBLIC_SHEETS_WEBHOOK
      if (hook) {
        fetch(hook, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ ...row, foto_urls: urls.join('\n'), dokumen_santri: dokumen.map((d) => d.nama).join('\n') }) }).catch(() => {})
      }
      setMsg('ok'); setF(AWAL); setFotos(Array(MIN_FOTO).fill(null)); setDocs([]); setLoc(null); setPulih(''); hapusDraft()
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setMsg('Gagal mengirim: ' + (err.message || 'coba lagi'))
    }
    setBusy(false)
  }

  return (
    <>
    <TopBar kembali />
    <div className="wrap" style={{ maxWidth: 760 }}>
      <h1>Form Usulan Aset BUYD / FFC</h1>
      <p className="m">Sekolah Relawan - Program Pangan</p>
      <p className="m">💾 Isian, foto, dan berkas tersimpan otomatis di perangkat ini sampai usulan terkirim, jadi aman bila kamu berpindah aplikasi sebentar.</p>
      {msg === 'ok' && <div className="card ok">✅ Terima kasih! Usulan aset sudah terkirim ke tim Program Pangan.</div>}
      {pulih && <div className="card ok">💾 {pulih} <button type="button" className="sec" onClick={mulaiBaru}>Hapus &amp; mulai dari awal</button></div>}

      <form className="card" onSubmit={kirim}>
        <h2>Data Pengusul</h2>
        <label>Nama pengusul<input required value={f.nama_pengaju} onChange={set('nama_pengaju')} maxLength={120} /></label>
        <label>No. Telp / WhatsApp<input required inputMode="tel" value={f.no_telp} onChange={set('no_telp')} maxLength={20} /></label>
        <label>Nama organisasi<input value={f.organisasi} onChange={set('organisasi')} maxLength={150} /></label>
        <label>Alamat pengusul<textarea rows={2} value={f.alamat_pengaju} onChange={set('alamat_pengaju')} maxLength={400} /></label>

        <h2 style={{ marginTop: 22 }}>Data Pondok / Panti</h2>
        <label>Program yang diusulkan
          <select value={f.program} onChange={set('program')}>
            <option value="BUYD">BUYD - Beras Untuk Yatim Dhuafa</option>
            <option value="FFC">FFC - Free Food Car</option>
          </select>
        </label>
        <label>Jenis lembaga
          <select value={f.jenis} onChange={set('jenis')}>
            <option>Pondok pesantren</option><option>Panti asuhan</option><option>Komunitas / kampung</option><option>Lainnya</option>
          </select>
        </label>
        <label>Nama pondok / panti<input required value={f.nama_pondok} onChange={set('nama_pondok')} maxLength={150} /></label>
        <label>Kota / Kabupaten<input required value={f.kota} onChange={set('kota')} maxLength={80} /></label>
        <label>Alamat lengkap<textarea required rows={3} value={f.alamat_pondok} onChange={set('alamat_pondok')} maxLength={500} /></label>
        <label>Jumlah santri &amp; pengurus<input type="number" min="0" value={f.jumlah_penghuni} onChange={set('jumlah_penghuni')} /></label>
        <label>Pimpinan pondok / panti<input value={f.pimpinan} onChange={set('pimpinan')} maxLength={120} /></label>
        <label>Konsumsi beras (kg / hari)<input type="number" min="0" step="0.1" value={f.konsumsi_beras_kg} onChange={set('konsumsi_beras_kg')} /></label>
        <label>Kategori santri<input value={f.kategori} onChange={set('kategori')} maxLength={200} placeholder="contoh: 80% dhuafa, hampir semua gratis" /></label>
        <label>Kenapa harus dibantu? (story / biografi)<textarea rows={6} value={f.story} onChange={set('story')} maxLength={3000} /></label>
        <label>Keterangan tambahan <span className="m">(opsional)</span>
          <textarea rows={3} value={f.rekomendasi} onChange={set('rekomendasi')} maxLength={2000} placeholder="Contoh: rekomendasi program Ramadhan, kebutuhan khusus, atau catatan lain" />
        </label>

        <h2 style={{ marginTop: 22 }}>Foto Dokumentasi (minimal {MIN_FOTO})</h2>
        <div className="m">Di HP, tombol “Kamera” langsung membuka kamera. Terisi: <b style={{ color: terisi >= MIN_FOTO ? 'var(--a)' : 'var(--r)' }}>{terisi} / {MIN_FOTO}</b></div>
        <div className="thumbs" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(110px,1fr))' }}>
          {fotos.map((x, i) => (
            <div className="slot" key={i}>
              {x ? (<><img src={x.url} alt={`foto ${i + 1}`} /><button type="button" className="x" onClick={() => hapusFoto(i)} aria-label="Hapus foto">×</button></>) : (<>
                <label>📷 Kamera<input type="file" accept="image/*" capture="environment" hidden onChange={(e) => pilihFoto(i, e)} /></label>
                <small><label style={{ fontSize: 11, color: 'var(--m)', fontWeight: 400 }}>atau galeri<input type="file" accept="image/*" hidden onChange={(e) => pilihFoto(i, e)} /></label></small>
              </>)}
            </div>
          ))}
        </div>
        {fotos.length < MAX_FOTO && (
          <div className="f"><button type="button" className="sec" onClick={() => setFotos((c) => [...c, null])}>+ Tambah foto lain (maks. {MAX_FOTO})</button></div>
        )}

        <h2 style={{ marginTop: 22 }}>Data Santri <span className="m">(opsional)</span></h2>
        <div className="m">Unggah daftar / data santri dalam format PDF, Word, atau gambar (maks. {MAX_DOK} berkas, {MAX_DOK_MB} MB per berkas). Berkas disimpan privat dan hanya bisa dibuka PIC Program Pangan.</div>
        <div className="f"><input type="file" accept=".pdf,.doc,.docx,image/*" multiple onChange={pilihDokumen} disabled={docs.length >= MAX_DOK} /></div>
        {docs.map((d, i) => (
          <div className="row" key={`${d.name}-${i}`}>📄 {d.name} <span className="m">({(d.size / 1024 / 1024).toFixed(1)} MB)</span>
            <button type="button" className="sec" onClick={() => setDocs((c) => c.filter((_, k) => k !== i))}>Hapus</button></div>
        ))}
        {docMsg && <div className="err">{docMsg}</div>}

        <h2 style={{ marginTop: 22 }}>Titik Lokasi (Google Maps)</h2>
        <div className="f">
          <button type="button" onClick={ambilLokasi} disabled={locBusy}>{locBusy ? 'Mengambil lokasi…' : '📍 Ambil lokasi saya sekarang'}</button>
        </div>
        <div className="m">Lakukan ini saat berada di lokasi pondok / panti, dan izinkan akses lokasi.</div>
        {locMsg && <div className="err">{locMsg}</div>}
        {loc && (<>
          <div className="ok" style={{ marginTop: 8 }}>Lokasi didapat (akurasi sekitar {loc.acc} m) - <a href={mapsLink(loc.lat, loc.lng)} target="_blank" rel="noreferrer">buka di Google Maps</a></div>
          <iframe className="map" title="Pratinjau lokasi" loading="lazy" src={`https://maps.google.com/maps?q=${loc.lat},${loc.lng}&z=16&output=embed`} />
        </>)}
        <label>Atau tempel link Google Maps<input value={f.lokasi_maps} onChange={set('lokasi_maps')} placeholder="https://maps.app.goo.gl/…" /></label>

        <input className="hp" tabIndex={-1} autoComplete="off" name="website" value={f.website} onChange={set('website')} aria-hidden="true" />

        <div className="f" style={{ marginTop: 18 }}><button disabled={busy}>{busy ? 'Mengirim… (jangan tutup halaman)' : 'Kirim Usulan Aset'}</button></div>
        {msg && msg !== 'ok' && <div className="err">{msg}</div>}
      </form>

      <div className="card">
        <h2>Jadwal Aksi</h2>
        <JadwalPublik hideDownload />
      </div>
    </div>
    </>
  )
}
