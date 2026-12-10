'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import PetaEmbed from '@/components/PetaEmbed'
import { parseCoords } from '@/lib/maps'
import ChipsInput from '@/components/ChipsInput'
import AssetPicker from '@/components/AssetPicker'
import { STATUS_TUGAS } from '@/lib/tugas'
import { STATUS_LABEL, STATUS_KENDALA, KATEGORI_KENDALA, compressImage, waNumber, iso } from '@/lib/util'
import { uploadFoto } from '@/lib/storage'
import WaKirim from '@/components/WaKirim'
import { ambilPrefWa, linkLaporanWa } from '@/lib/wa'
import { TAHAP, URUT_TAHAP, LABEL_TAHAP, tahapKurang, buatChecklist, selesaikanTahapLaporan, pesanKolomTahap } from '@/lib/checklist'

// Form jadwal aksi. Dipakai di halaman Jadwal dan di Data Aset (tombol "Jadwalkan").
export const JADWAL_KOSONG = { tanggal: '', program: 'FFC', kota: '', lokasi: '', sumber_dana: '', pelaksana: 'SR', jejaring: '', jumlah_bantuan: '', satuan: 'porsi', rab_frekuensi: 1, rab_harga_satuan: '', rab_keterangan: '', jumlah_pm: '', segmentasi: '', armada: '', pic_driver: '', keterangan: '', selesai: false, publik: true, aset_id: '', programs: ['FFC'], lokasi_maps: '', latitude: '', longitude: '', status_aksi: 'terjadwal', kendala_kategori: '', kendala_alasan: '', relawan: [] }

export default function FormJadwal({ j, aset, kenal, close, reload, onSaved, jadwal = [], tugasTerkait = [], onTambahTugas, reloadTugas }) {
  const [f, setF] = useState(j)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [waSiap, setWaSiap] = useState(null) // link WhatsApp bila pop-up diblokir browser
  const [buatCl, setBuatCl] = useState(true) // jadwal baru: buat checklist persiapan otomatis
  const [cl, setCl] = useState(() => tugasTerkait.filter((t) => t.tahap)) // checklist persiapan aksi ini
  const [clBusy, setClBusy] = useState(false)
  const riwayatOtomatis = !!(f.implementasi_aset_id || f.riwayat_aset_sumber)
  const asetTerpilih = aset.find((a) => String(a.id) === String(f.aset_id))
  const programAset = asetTerpilih?.programs?.length ? asetTerpilih.programs : (asetTerpilih?.program ? [asetTerpilih.program] : [])
  const programAktif = f.program || f.programs?.[0] || 'FFC'
  const pilihanProgram = [...new Set([...(asetTerpilih && programAset.length ? programAset : ['FFC', 'BUYD']), programAktif])]
  const aksiLainPadaAset = (jadwal || []).filter((x) => f.aset_id && String(x.aset_id) === String(f.aset_id) && String(x.id) !== String(f.id || '') && String(x.status_aksi || '').toLowerCase() !== 'dibatalkan').sort((a, b) => String(a.tanggal || '').localeCompare(String(b.tanggal || '')))
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const inp = (k, l, t = 'text') => <label>{l}<input type={t} value={f[k] ?? ''} onChange={set(k)} /></label>
  function pilihAset(id) {
    const a = aset.find((x) => String(x.id) === String(id))
    const tersedia = a?.programs?.length ? a.programs : (a?.program ? [a.program] : [])
    const program = tersedia.includes(programAktif) ? programAktif : (tersedia[0] || programAktif)
    setF({ ...f, aset_id: id, lokasi: a ? a.nama : f.lokasi, kota: a?.kota || f.kota, jumlah_pm: a?.jumlah_pm ?? f.jumlah_pm, program, programs: [program], satuan: program === 'BUYD' ? 'kg' : 'porsi', latitude: a?.latitude ?? f.latitude, longitude: a?.longitude ?? f.longitude, lokasi_maps: a?.lokasi_maps || f.lokasi_maps })
  }
  function pilihProgramAksi(program) {
    if (program === programAktif) return
    const adaRincian = [f.jumlah_bantuan, f.rab_harga_satuan, f.rab_keterangan].some((v) => v !== '' && v != null)
    if (adaRincian && !confirm(`Ganti program aksi ke ${program}? Isian jumlah bantuan dan anggaran RAB akan dikosongkan agar tidak tercampur dengan program sebelumnya.`)) return
    setF({ ...f, program, programs: [program], satuan: program === 'BUYD' ? 'kg' : 'porsi', jumlah_bantuan: '', rab_frekuensi: 1, rab_harga_satuan: '', rab_keterangan: '' })
  }
  function gps() {
    if (!navigator.geolocation) return setErr('Browser tidak mendukung GPS')
    navigator.geolocation.getCurrentPosition(
      (p) => setF((x) => ({ ...x, latitude: p.coords.latitude, longitude: p.coords.longitude, titik_perkiraan: false })),
      () => setErr('Lokasi tidak bisa diambil, izinkan akses lokasi di browser'),
      { enableHighAccuracy: true, timeout: 15000 })
  }
  async function simpan() {
    if (!f.tanggal || !f.lokasi) return setErr('Isi tanggal dan lokasi')
    if (STATUS_KENDALA.includes(f.status_aksi) && !(f.kendala_alasan || '').trim()) return setErr('Isi alasan / kendala untuk status ini')
    if (f.status_aksi === 'terlaksana' && !riwayatOtomatis) {
      if (f.jumlah_tersalur === '' || f.jumlah_tersalur == null) return setErr('Laporan implementasi: isi jumlah yang tersalurkan')
      if (!(f.relawan || []).length) return setErr('Laporan implementasi: isi relawan yang terlibat')
      if (!(f.story_implementasi || '').trim()) return setErr('Laporan implementasi: tulis story implementasi')
      if (!(f.foto_dokumentasi || []).length && !(f.link_dokumentasi || '').trim()) return setErr('Laporan implementasi: tambahkan minimal 1 foto atau link dokumentasi')
      if ((f.link_dokumentasi || '').trim() && !/^https?:\/\//i.test(f.link_dokumentasi.trim())) return setErr('Link dokumentasi harus diawali http:// atau https://')
    }
    const { id, ...rest } = f
    rest.program = ['FFC','BUYD'].includes(rest.program) ? rest.program : (rest.programs?.[0] || 'FFC');
    // Satu baris Jadwal Aksi hanya mewakili satu program supaya bantuan dan RAB tidak tercampur.
    rest.programs = [rest.program];
    rest.selesai = rest.status_aksi === 'terlaksana'
    if (rest.selesai) {
      rest.story_implementasi = (rest.story_implementasi || '').trim() || null
      rest.link_dokumentasi = (rest.link_dokumentasi || '').trim() || null
      rest.foto_dokumentasi = rest.foto_dokumentasi || []
      if (!riwayatOtomatis) rest.laporan_pada = rest.laporan_pada || new Date().toISOString()
    }
    if ('jumlah_tersalur' in rest) rest.jumlah_tersalur = rest.jumlah_tersalur === '' || rest.jumlah_tersalur == null ? null : Number(rest.jumlah_tersalur)
    rest.kendala_kategori = rest.kendala_kategori || null
    rest.kendala_alasan = (rest.kendala_alasan || '').trim() || null
    rest.relawan = rest.relawan || []
    for (const k of ['jumlah_bantuan', 'jumlah_pm', 'aset_id', 'latitude', 'longitude', 'rab_harga_satuan']) rest[k] = rest[k] === '' || rest[k] == null ? null : Number(rest[k])
    rest.rab_frekuensi = rest.rab_frekuensi === '' || rest.rab_frekuensi == null ? 1 : Number(rest.rab_frekuensi)
    rest.rab_keterangan = (rest.rab_keterangan || '').trim() || null
    setBusy(true)
    // kirim otomatis ke WhatsApp: tab dibuka sekarang (saat klik) supaya tidak diblokir browser, diisi setelah laporan tersimpan
    const pref = ambilPrefWa()
    const kirimWa = rest.selesai && pref.auto && waNumber(pref.nomor)
    const tabWa = kirimWa ? window.open('', '_blank') : null
    const r = id ? await supabase.from('jadwal_aksi').update(rest).eq('id', id) : await supabase.from('jadwal_aksi').insert(rest).select('id')
    if (r.error) { setBusy(false); tabWa?.close() }
    if (r.error) return setErr(/jumlah_tersalur|story_implementasi|foto_dokumentasi|link_dokumentasi|laporan_pada/.test(r.error.message) && /column|schema cache/.test(r.error.message) ? 'Kolom laporan implementasi belum ada di database. Jalankan migrasi_v14.sql di Supabase SQL Editor.' : r.error.message)
    const idAksi = id || r.data?.[0]?.id
    let errCl = ''
    if (!id && idAksi && buatCl) errCl = (await buatChecklist({ ...rest, id: idAksi }, [], iso(new Date()))).error || ''
    if (id && rest.selesai) await selesaikanTahapLaporan(id, rest)
    setBusy(false)
    reload(); reloadTugas?.(); onSaved?.({ ...rest, id: idAksi })
    if (errCl) { tabWa?.close(); setF((x) => ({ ...x, id: idAksi })); return setErr(`Jadwal tersimpan, tetapi checklist gagal dibuat: ${errCl}`) }
    if (kirimWa) {
      const url = linkLaporanWa(pref.nomor, rest)
      if (tabWa) { tabWa.location.href = url; return close() }
      return setWaSiap(url) // pop-up diblokir: tampilkan tombol sekali ketuk
    }
    close()
  }
  async function hapus() {
    if (!f.id || busy) return
    const pesan = `Hapus Jadwal Aksi ini secara permanen?${cl.length ? `\n${cl.length} checklist persiapan akan ikut dihapus.` : ''}

Semua to-do dan checklist yang terhubung akan dihapus.
Rincian RAB yang terkait dengan jadwal ini akan dihapus. Dokumen RAB bersama yang masih dipakai jadwal lain tetap dipertahankan.
LPD yang terhubung ke jadwal/RAB yang ikut terhapus, termasuk revisinya, akan dihapus.
Master Data Aset dan seluruh Riwayat Implementasi Aset tetap aman dan tidak akan dihapus.

Tindakan ini tidak dapat dibatalkan.`
    if (!confirm(pesan)) return
    setBusy(true); setErr('')
    let berhasil = false
    try {
      const { data, error } = await supabase.rpc('fpms_hapus_jadwal_aksi', { p_jadwal_id: Number(f.id) })
      if (error) {
        setErr(/fpms_hapus_jadwal_aksi|function.*does not exist|schema cache/i.test(error.message || '')
          ? `Fitur hapus jadwal belum aktif. Pastikan migrasi_v25 sudah diterapkan di Supabase Production. Detail: ${error.message}`
          : `Jadwal belum terhapus: ${error.message}`)
        return
      }
      if (!data?.deleted) {
        setErr('Supabase tidak mengonfirmasi penghapusan jadwal. Muat ulang halaman dan periksa kembali.')
        return
      }
      reload(); reloadTugas?.(); berhasil = true
    } catch (e) {
      setErr(`Jadwal belum terhapus: ${e?.message || 'Koneksi ke database gagal.'}`)
    } finally {
      setBusy(false)
    }
    if (berhasil) close()
  }
  const terlaksana = f.status_aksi === 'terlaksana'
  const clUrut = [...cl].sort((a, b) => (URUT_TAHAP[a.tahap] ?? 99) - (URUT_TAHAP[b.tahap] ?? 99))
  const clKurang = f.id ? tahapKurang(f, cl) : []
  async function centangTahap(t, v) {
    const ubah = { status: v ? 'selesai' : 'todo', selesai_pada: v ? new Date().toISOString() : null }
    setCl((x) => x.map((y) => (y.id === t.id ? { ...y, ...ubah } : y)))
    const { error } = await supabase.from('tugas').update(ubah).eq('id', t.id)
    if (error) { setErr(error.message); setCl((x) => x.map((y) => (y.id === t.id ? t : y))) } else reloadTugas?.()
  }
  async function lengkapiChecklist() {
    setClBusy(true); setErr('')
    const { rows, error } = await buatChecklist(f, cl, iso(new Date()))
    setClBusy(false)
    if (error) return setErr(pesanKolomTahap(error))
    setCl((x) => [...x, ...rows]); reloadTugas?.()
  }
  // pilih Terlaksana -> jumlah tersalur terisi otomatis dari jadwal (bisa diubah)
  function ubahStatus(e) {
    const v = e.target.value
    setF((c) => ({ ...c, status_aksi: v, ...(v === 'terlaksana' && (c.jumlah_tersalur === '' || c.jumlah_tersalur == null) ? { jumlah_tersalur: c.jumlah_bantuan ?? '' } : {}) }))
  }
  async function tambahFoto(e) {
    const files = [...e.target.files].slice(0, 10 - (f.foto_dokumentasi || []).length)
    e.target.value = ''
    if (!files.length) return
    setBusy(true); setErr('')
    try {
      const urls = []
      for (const file of files) urls.push(await uploadFoto('implementasi', await compressImage(file)))
      setF((x) => ({ ...x, foto_dokumentasi: [...(x.foto_dokumentasi || []), ...urls] }))
    } catch (er) { setErr('Gagal mengunggah foto: ' + er.message) }
    setBusy(false)
  }
  const relawanUI = (
    <>
      <label>Relawan yang terlibat{terlaksana && !riwayatOtomatis && <b className="err"> (wajib)</b>}</label>
      <ChipsInput value={f.relawan || []} onChange={(v) => setF({ ...f, relawan: v })} saran={kenal} />
    </>
  )
  if (waSiap) return (
    <div className="modal"><div>
      <h2>✅ Laporan tersimpan</h2>
      <div className="m">Browser menahan jendela baru. Ketuk tombol di bawah untuk membuka WhatsApp.</div>
      <div className="f"><a href={waSiap} target="_blank" rel="noreferrer" onClick={() => setTimeout(close, 300)}><button type="button">💬 Buka WhatsApp</button></a><button type="button" className="sec" onClick={close}>Tutup</button></div>
    </div></div>
  )
  return (
    <div className="modal" onClick={() => !busy && close()}><div onClick={(e) => e.stopPropagation()}>
      <h2>{riwayatOtomatis ? 'Riwayat implementasi di Jadwal Aksi' : f.id ? 'Ubah jadwal aksi' : 'Tambah jadwal aksi'}</h2>
      {riwayatOtomatis && <div className="card" style={{ margin: '8px 0', borderColor: 'var(--a)' }}><b>Catatan historis · hanya lihat</b><div className="m">Entri ini berasal dari {f.riwayat_aset_sumber === 'aset_terakhir' ? 'tanggal implementasi terakhir pada profil Data Aset' : 'Riwayat Implementasi / impor data lama'}. Untuk memperbaiki rincian sumber, buka Data Aset → Detail Aset → Riwayat Implementasi, lalu jalankan kembali sinkronisasi riwayat pada halaman ini. Data sumber tidak diubah dari kalender.</div></div>}
      <fieldset disabled={riwayatOtomatis} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      {inp('tanggal', 'Tanggal', 'date')}
      <label>Program untuk aksi ini</label>
      <div className="grid2" style={{margin:'4px 0 12px'}}>
        {pilihanProgram.map((p) => <label key={p} className="card" style={{display:'flex',alignItems:'center',gap:9,padding:11,cursor:'pointer',borderColor:programAktif===p?'var(--a)':'var(--b)'}}>
          <input type="radio" name="program-jadwal" checked={programAktif===p} onChange={() => pilihProgramAksi(p)}/>
          <span><b>{p}</b><small className="m" style={{display:'block'}}> {p === 'FFC' ? 'Free Food Car · porsi' : 'Beras Untuk Yatim Dhuafa · kg'}</small></span>
        </label>)}
      </div>
      {programAset.length > 1 && <div className="card" style={{margin:'0 0 12px',padding:11,borderColor:'#d6a34a',background:'var(--a2)'}}>
        <b>Aset terdaftar di FFC dan BUYD</b>
        <div className="m" style={{marginTop:4}}>Pilih satu program untuk jadwal ini. Jumlah bantuan, satuan, dan harga RAB akan dihitung sendiri-sendiri. Untuk program lainnya, buat Jadwal Aksi baru dengan aset yang sama.</div>
      </div>}
      <label>Ambil dari data aset (opsional)<AssetPicker assets={aset} value={f.aset_id} onChange={pilihAset} disabled={riwayatOtomatis} /></label>
      {aksiLainPadaAset.length > 0 && <div className="card" role="status" style={{ margin: '8px 0 12px', borderColor: '#f5b544', background: '#fffaeb' }}><b style={{ color: '#93370d' }}>⚠️ Aset ini sudah digunakan di {aksiLainPadaAset.length} aksi lain</b><div className="m" style={{ marginTop: 4, color: '#7a2e0e' }}>Aksi baru tetap bisa disimpan. Periksa jadwal berikut agar tidak terjadi penjadwalan ganda yang tidak disengaja:</div>{aksiLainPadaAset.map((x) => <div key={x.id} style={{ marginTop: 5, fontSize: 13, color: '#7a2e0e' }}>• {x.tanggal || 'Tanggal belum diisi'} · {x.program || 'Program belum diisi'} · {x.lokasi || x.kota || 'Lokasi belum diisi'} · {x.status_aksi || 'Terjadwal'}</div>)}</div>}
      {inp('kota', 'Kota')}{inp('lokasi', 'Lokasi / nama aset')}{inp('sumber_dana', 'Sumber dana')}
      <label>Pelaksana<select value={f.pelaksana || ''} onChange={set('pelaksana')}><option>SR</option><option>Jejaring</option></select></label>
      {inp('jejaring', 'Nama jejaring')}{inp('jumlah_bantuan', 'Jumlah bantuan', 'number')}
      <label>Satuan<select value={f.satuan || ''} onChange={set('satuan')}><option value="kg">kg</option><option value="porsi">porsi</option></select></label>
      <details style={{ margin: '10px 0' }}>
        <summary className="btn-line" style={{ cursor: 'pointer' }}>Anggaran RAB (opsional)</summary>
        <div className="card" style={{ margin: '8px 0', padding: 12 }}>
          <div className="m">Isian ini akan menjadi dasar rincian anggaran ketika jadwal dimasukkan ke RAB {f.program}. Bisa dilengkapi sekarang atau nanti dari halaman RAB.</div>
          <div className="grid2">
            {inp('rab_frekuensi', 'Frekuensi aksi', 'number')}
            {inp('rab_harga_satuan', 'Harga satuan (Rp)', 'number')}
          </div>
          <label>Keterangan RAB {f.program === 'FFC' ? '/ menu makanan' : '/ rincian bantuan'}
            <textarea rows={2} value={f.rab_keterangan ?? ''} onChange={set('rab_keterangan')} placeholder={f.program === 'FFC' ? 'Contoh: ayam goreng, capcay, buah, air mineral' : 'Rincian bantuan atau keterangan tambahan'} />
          </label>
        </div>
      </details>
      {inp('jumlah_pm', 'Jumlah penerima manfaat', 'number')}{inp('segmentasi', 'Segmentasi PM')}
      <label>Link Google Maps lokasi aksi<input value={f.lokasi_maps ?? ''} onChange={(e) => { const c = parseCoords(e.target.value); setF({ ...f, lokasi_maps: e.target.value, ...(c ? { latitude: c.lat, longitude: c.lng, titik_perkiraan: false } : {}) }) }} placeholder="tempel link Google Maps" /></label>
      <div className="f"><button type="button" className="sec" onClick={gps}>📍 Ambil titik lokasi saya</button>{f.titik_perkiraan && <span className="m">Titik perkiraan otomatis - periksa lalu simpan</span>}</div>
      <PetaEmbed lat={f.latitude} lng={f.longitude} q={`${f.lokasi || ''} ${f.kota || ''}`} />{inp('armada', 'Armada')}{inp('pic_driver', 'PIC / Driver')}{inp('keterangan', 'Keterangan')}
      <label>Status pelaksanaan
        <select value={f.status_aksi || 'terjadwal'} onChange={ubahStatus}>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label>Kategori kendala / bottleneck (jika ada)
        <select value={f.kendala_kategori || ''} onChange={set('kendala_kategori')}>
          <option value="">-</option>{KATEGORI_KENDALA.map((k) => <option key={k}>{k}</option>)}
        </select>
      </label>
      <label>Alasan / kendala {STATUS_KENDALA.includes(f.status_aksi) && <b className="err">(wajib untuk status ini)</b>}
        <textarea rows={3} value={f.kendala_alasan ?? ''} onChange={set('kendala_alasan')} placeholder="Contoh: armada rusak sehingga distribusi mundur satu hari" />
      </label>
      {!terlaksana && relawanUI}
      {terlaksana && (
        <div className="card" style={{ margin: '10px 0', borderColor: 'var(--a)' }}>
          <h3 style={{ marginTop: 0 }}>Laporan implementasi <span className="m">{riwayatOtomatis ? '(catatan historis)' : '(wajib untuk aksi terlaksana)'}</span></h3>
          <label>Jumlah yang tersalurkan ({f.satuan || 'satuan'})<input type="number" min="0" step="any" value={f.jumlah_tersalur ?? ''} onChange={set('jumlah_tersalur')} /></label>
          {!riwayatOtomatis && <div className="m" style={{ marginBottom: 8 }}>Terisi otomatis sesuai jadwal ({f.jumlah_bantuan || 0} {f.satuan}); ubah bila yang tersalur berbeda. {String(f.jumlah_tersalur ?? '') !== String(f.jumlah_bantuan ?? '') && <button type="button" className="sec" onClick={() => setF({ ...f, jumlah_tersalur: f.jumlah_bantuan ?? '' })}>Samakan dengan jadwal</button>}</div>}
          {relawanUI}
          <label>Story implementasi<textarea rows={5} maxLength={5000} value={f.story_implementasi ?? ''} onChange={set('story_implementasi')} placeholder="Ceritakan jalannya implementasi: siapa yang dibantu, suasana, hal yang berkesan, dan kendala yang dihadapi" /></label>
          <label>Dokumentasi implementasi (foto, maks. 10)</label>
          <div className="thumbs">
            {(f.foto_dokumentasi || []).map((u, i) => (
              <div className="thumb" key={u}><img src={u} alt={`foto ${i + 1}`} />
                <button type="button" onClick={() => setF((x) => ({ ...x, foto_dokumentasi: x.foto_dokumentasi.filter((y) => y !== u) }))} aria-label="Hapus foto">×</button></div>))}
          </div>
          {(f.foto_dokumentasi || []).length < 10 && <input type="file" accept="image/*" multiple onChange={tambahFoto} disabled={busy} style={{ marginTop: 8 }} />}
          <label>Link dokumentasi (Google Drive / lainnya) <span className="m">- boleh dipakai sebagai pengganti foto</span><input value={f.link_dokumentasi ?? ''} onChange={set('link_dokumentasi')} inputMode="url" placeholder="https://drive.google.com/…" /></label>
          {!riwayatOtomatis && <WaKirim j={f} />}
        </div>
      )}
      {f.id && (
        <div className="card" style={{ margin: '10px 0' }}>
          <h3 style={{ marginTop: 0 }}>Checklist persiapan <span className="m">{cl.filter((t) => t.status === 'selesai').length} / {cl.length} selesai</span></h3>
          {clUrut.map((t) => (
            <label key={t.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '3px 0' }}>
              <input type="checkbox" checked={t.status === 'selesai'} onChange={(e) => centangTahap(t, e.target.checked)} />
              <span style={{ textDecoration: t.status === 'selesai' ? 'line-through' : 'none', opacity: t.status === 'selesai' ? 0.6 : 1 }}>{LABEL_TAHAP[t.tahap] || t.judul}</span>
              {t.tenggat && <span className="m">· tenggat {t.tenggat}</span>}
            </label>))}
          {cl.length === 0 && <div className="m">Belum ada checklist untuk aksi ini.</div>}
          {clKurang.length > 0 && <div className="f" style={{ margin: '8px 0 0' }}><button type="button" className="sec" disabled={clBusy} onClick={lengkapiChecklist}>{clBusy ? 'Membuat…' : cl.length ? `+ Lengkapi ${clKurang.length} tahap yang belum ada` : '☑ Buat checklist persiapan'}</button></div>}
          <div className="m" style={{ marginTop: 6 }}>Tahap Implementasi dan Dokumentasi otomatis tercentang saat laporan implementasi disimpan. Item juga muncul di halaman To-do.</div>
        </div>
      )}
      {f.id && (
        <>
          <label>To-do lain terkait aksi ini ({tugasTerkait.filter((t) => !t.tahap).length})</label>
          {tugasTerkait.filter((t) => !t.tahap).map((t) => <div className="row" key={t.id}>☑ {t.judul} <span className="m">- {STATUS_TUGAS[t.status]}{t.tenggat ? `, tenggat ${t.tenggat}` : ''}</span></div>)}
          <div className="f" style={{ margin: '4px 0' }}><button type="button" className="sec" onClick={() => onTambahTugas(f)}>+ Tambah to-do lain untuk aksi ini</button></div>
        </>
      )}
      {!f.id && <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={buatCl} onChange={(e) => setBuatCl(e.target.checked)} /> Buat checklist persiapan otomatis ({tahapKurang(f, []).length} tahap, masuk ke To-do)</label>}
      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={!!f.publik} onChange={(e) => setF({ ...f, publik: e.target.checked })} /> Tampilkan di halaman relawan</label>
      </fieldset>
      {err && <div className="err">{err}</div>}
      {riwayatOtomatis
        ? <div className="f"><button type="button" className="sec" onClick={close}>Tutup</button></div>
        : <div className="f"><button disabled={busy} onClick={simpan}>Simpan</button><button className="sec" onClick={close}>Batal</button>{f.id && <button type="button" className="red" disabled={busy} onClick={hapus}>{busy ? 'Menghapus…' : 'Hapus'}</button>}</div>}
    </div></div>
  )
}
