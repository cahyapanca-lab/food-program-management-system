'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useTable } from '@/lib/useTable'
import JadwalBulan from '@/components/JadwalBulan'
import PetaEmbed from '@/components/PetaEmbed'
import GeoTombol from '@/components/GeoTombol'
import { parseCoords } from '@/lib/maps'
import ChipsInput from '@/components/ChipsInput'
import TugasForm from '@/components/TugasForm'
import { STATUS_TUGAS } from '@/lib/tugas'
import { STATUS_LABEL, STATUS_KENDALA, KATEGORI_KENDALA, compressImage, waNumber } from '@/lib/util'
import { uploadFoto } from '@/lib/storage'
import { useEffect, useMemo, useRef } from 'react'
import { rencanaSinkron, terapkanSinkron, sinkronOtomatisAktif, setSinkronOtomatis } from '@/lib/sinkron'
import WaKirim from '@/components/WaKirim'
import { ambilPrefWa, linkLaporanWa } from '@/lib/wa'

const KOSONG = { tanggal: '', program: 'FFC', kota: '', lokasi: '', sumber_dana: '', pelaksana: 'SR', jejaring: '', jumlah_bantuan: '', satuan: 'porsi', jumlah_pm: '', segmentasi: '', armada: '', pic_driver: '', keterangan: '', selesai: false, publik: true, aset_id: '', lokasi_maps: '', latitude: '', longitude: '', status_aksi: 'terjadwal', kendala_kategori: '', kendala_alasan: '', relawan: [] }

// Sinkronisasi jadwal aksi dengan data aset: otomatis (bisa dimatikan) dan manual (tombol, dengan pratinjau)
function SinkronAset({ rows, aset, reload }) {
  const [auto, setAuto] = useState(true)
  const [info, setInfo] = useState('')
  const [pratinjau, setPratinjau] = useState(null)
  const [busy, setBusy] = useState(false)
  const terakhir = useRef('')
  const rencana = useMemo(() => (rows.length && aset.length ? rencanaSinkron(rows, aset) : []), [rows, aset])
  useEffect(() => { setAuto(sinkronOtomatisAktif()) }, [])
  useEffect(() => {
    if (!auto || !rencana.length || busy) return
    const sig = rencana.map((r) => r.j.id + JSON.stringify(r.patch)).join('|')
    if (sig === terakhir.current) return // cegah pengulangan bila gagal
    terakhir.current = sig
    setBusy(true)
    terapkanSinkron(rencana).then(({ ok, galat }) => {
      setBusy(false)
      setInfo(galat ? `Sinkron otomatis gagal sebagian: ${galat}` : `🔄 ${ok} jadwal otomatis disesuaikan dengan data aset.`)
      reload()
    })
  }, [auto, rencana, busy, reload])
  async function terapkan() {
    setBusy(true)
    const { ok, galat } = await terapkanSinkron(pratinjau)
    setBusy(false); setPratinjau(null)
    setInfo(galat ? `Sebagian gagal: ${galat}` : `✅ ${ok} jadwal disinkronkan dengan data aset.`)
    reload()
  }
  return (
    <div className="f" style={{ margin: '0 0 10px' }}>
      <button type="button" className="sec" disabled={busy} onClick={() => { setInfo(''); rencana.length ? setPratinjau(rencana) : setInfo('✅ Semua jadwal sudah sesuai dengan data aset.') }}>🔄 Sinkronkan dengan data aset{rencana.length > 0 && <span className="badge">{rencana.length}</span>}</button>
      <label style={{ display: 'flex', gap: 6, alignItems: 'center', margin: 0, color: 'var(--t)' }}>
        <input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.target.checked); setSinkronOtomatis(e.target.checked); terakhir.current = '' }} /> Otomatis
      </label>
      {info && <span className="m">{info}</span>}
      {pratinjau && (
        <div className="modal" onClick={() => !busy && setPratinjau(null)}><div onClick={(e) => e.stopPropagation()}>
          <h2>Sinkronkan {pratinjau.length} jadwal?</h2>
          <div className="m">Nama lokasi, kota, titik peta, dan (untuk aksi yang belum terlaksana) jumlah penerima manfaat disamakan dengan data aset. Aksi yang sudah terlaksana tidak diubah angkanya.</div>
          <div className="scy" style={{ maxHeight: 300, marginTop: 10 }}>
            {pratinjau.map((r) => (
              <div className="rel" key={r.j.id} style={{ padding: '8px 10px' }}>
                <b>{r.j.tanggal}</b> · {r.aset.nama}
                <div className="m">{r.ringkas.join(' · ')}</div>
              </div>
            ))}
          </div>
          <div className="f"><button type="button" disabled={busy} onClick={terapkan}>{busy ? 'Menyinkronkan…' : 'Terapkan'}</button><button type="button" className="sec" disabled={busy} onClick={() => setPratinjau(null)}>Batal</button></div>
        </div></div>
      )}
    </div>
  )
}

export default function JadwalPage() {
  const { rows, reload, error } = useTable('jadwal_aksi', { order: 'tanggal' })
  const { rows: aset } = useTable('aset')
  const { rows: tugas, reload: reloadTugas } = useTable('tugas')
  const [edit, setEdit] = useState(null)
  const [editTugas, setEditTugas] = useState(null)
  const kenal = [...new Set(rows.flatMap((r) => r.relawan || []))]
  const pj = [...new Set(tugas.map((t) => t.penanggung_jawab).filter(Boolean))]
  // to-do bertanda "tampilkan di jadwal" muncul di kalender sebagai item tambahan (tidak masuk hitungan aksi)
  const extra = tugas.filter((t) => t.tampil_di_jadwal && t.tenggat).map((t) => ({ id: `t${t.id}`, tipe: 'tugas', tanggal: t.tenggat, program: 'TUGAS', lokasi: `☑ ${t.judul}`, selesai: t.status === 'selesai', _t: t }))
  return (
    <>
      <h1>Jadwal Aksi</h1>
      <div className="m">Klik tanggal kosong untuk menambah aksi, klik jadwal untuk mengubah atau menandai terlaksana. Item ☑ biru adalah to-do yang ditampilkan di jadwal.</div>
      {error && <div className="err">{error}</div>}
      <div className="card">
        <SinkronAset rows={rows} aset={aset} reload={reload} />
        <div className="f" style={{ marginTop: 0 }}>
          <button onClick={() => setEdit({ ...KOSONG })}>+ Tambah jadwal</button>
          <button className="sec" onClick={() => setEditTugas({ tampil_di_jadwal: true })}>+ To-do</button>
          <GeoTombol table="jadwal_aksi" rows={rows} query={(j) => `${j.lokasi}, ${j.kota || ''}, Indonesia`} onDone={reload} />
        </div>
        <JadwalBulan events={rows} extra={extra} onDay={(d) => setEdit({ ...KOSONG, tanggal: d })}
          onEvent={(e) => (e.tipe === 'tugas' ? setEditTugas(e._t) : setEdit({ ...KOSONG, ...e, aset_id: e.aset_id ?? '' }))} />
      </div>
      {edit && (
        <FormJadwal j={edit} aset={aset} kenal={kenal} close={() => setEdit(null)} reload={reload}
          tugasTerkait={edit.id ? tugas.filter((t) => t.jadwal_id === edit.id) : []}
          onTambahTugas={(j) => { setEdit(null); setEditTugas({ jadwal_id: j.id, tenggat: j.tanggal, tampil_di_jadwal: true, judul: `Tindak lanjut: ${j.lokasi}` }) }} />
      )}
      {editTugas && <TugasForm t={editTugas} aset={aset} jadwal={rows} pj={pj} close={() => setEditTugas(null)} reload={reloadTugas} />}
    </>
  )
}

function FormJadwal({ j, aset, kenal, close, reload, tugasTerkait = [], onTambahTugas }) {
  const [f, setF] = useState(j)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [waSiap, setWaSiap] = useState(null) // link WhatsApp bila pop-up diblokir browser
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const inp = (k, l, t = 'text') => <label>{l}<input type={t} value={f[k] ?? ''} onChange={set(k)} /></label>
  function pilihAset(e) {
    const a = aset.find((x) => String(x.id) === e.target.value)
    setF({ ...f, aset_id: e.target.value, lokasi: a ? a.nama : f.lokasi, kota: a?.kota || f.kota, jumlah_pm: a?.jumlah_pm ?? f.jumlah_pm, program: a?.program || f.program, latitude: a?.latitude ?? f.latitude, longitude: a?.longitude ?? f.longitude, lokasi_maps: a?.lokasi_maps || f.lokasi_maps })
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
    if (f.status_aksi === 'terlaksana') {
      if (f.jumlah_tersalur === '' || f.jumlah_tersalur == null) return setErr('Laporan implementasi: isi jumlah yang tersalurkan')
      if (!(f.relawan || []).length) return setErr('Laporan implementasi: isi relawan yang terlibat')
      if (!(f.story_implementasi || '').trim()) return setErr('Laporan implementasi: tulis story implementasi')
      if (!(f.foto_dokumentasi || []).length && !(f.link_dokumentasi || '').trim()) return setErr('Laporan implementasi: tambahkan minimal 1 foto atau link dokumentasi')
      if ((f.link_dokumentasi || '').trim() && !/^https?:\/\//i.test(f.link_dokumentasi.trim())) return setErr('Link dokumentasi harus diawali http:// atau https://')
    }
    const { id, ...rest } = f
    rest.selesai = rest.status_aksi === 'terlaksana'
    if (rest.selesai) {
      rest.story_implementasi = rest.story_implementasi.trim()
      rest.link_dokumentasi = (rest.link_dokumentasi || '').trim() || null
      rest.foto_dokumentasi = rest.foto_dokumentasi || []
      rest.laporan_pada = rest.laporan_pada || new Date().toISOString()
    }
    if ('jumlah_tersalur' in rest) rest.jumlah_tersalur = rest.jumlah_tersalur === '' || rest.jumlah_tersalur == null ? null : Number(rest.jumlah_tersalur)
    rest.kendala_kategori = rest.kendala_kategori || null
    rest.kendala_alasan = (rest.kendala_alasan || '').trim() || null
    rest.relawan = rest.relawan || []
    for (const k of ['jumlah_bantuan', 'jumlah_pm', 'aset_id', 'latitude', 'longitude']) rest[k] = rest[k] === '' || rest[k] == null ? null : Number(rest[k])
    setBusy(true)
    // kirim otomatis ke WhatsApp: tab dibuka sekarang (saat klik) supaya tidak diblokir browser, diisi setelah laporan tersimpan
    const pref = ambilPrefWa()
    const kirimWa = rest.selesai && pref.auto && waNumber(pref.nomor)
    const tabWa = kirimWa ? window.open('', '_blank') : null
    const r = id ? await supabase.from('jadwal_aksi').update(rest).eq('id', id) : await supabase.from('jadwal_aksi').insert(rest)
    setBusy(false)
    if (r.error) tabWa?.close()
    if (r.error) return setErr(/jumlah_tersalur|story_implementasi|foto_dokumentasi|link_dokumentasi|laporan_pada/.test(r.error.message) && /column|schema cache/.test(r.error.message) ? 'Kolom laporan implementasi belum ada di database. Jalankan migrasi_v14.sql di Supabase SQL Editor.' : r.error.message)
    reload()
    if (kirimWa) {
      const url = linkLaporanWa(pref.nomor, rest)
      if (tabWa) { tabWa.location.href = url; return close() }
      return setWaSiap(url) // pop-up diblokir: tampilkan tombol sekali ketuk
    }
    close()
  }
  async function hapus() {
    if (!confirm('Hapus jadwal ini?')) return
    await supabase.from('jadwal_aksi').delete().eq('id', f.id)
    reload(); close()
  }
  const terlaksana = f.status_aksi === 'terlaksana'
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
      <label>Relawan yang terlibat{terlaksana && <b className="err"> (wajib)</b>}</label>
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
      <h2>{f.id ? 'Ubah jadwal aksi' : 'Tambah jadwal aksi'}</h2>
      {inp('tanggal', 'Tanggal', 'date')}
      <label>Program<select value={f.program} onChange={(e) => setF({ ...f, program: e.target.value, satuan: e.target.value === 'BUYD' ? 'kg' : 'porsi' })}><option>FFC</option><option>BUYD</option></select></label>
      <label>Ambil dari data aset (opsional)<select value={f.aset_id} onChange={pilihAset}><option value="">-</option>{aset.map((a) => <option key={a.id} value={a.id}>{a.nama}</option>)}</select></label>
      {inp('kota', 'Kota')}{inp('lokasi', 'Lokasi / nama aset')}{inp('sumber_dana', 'Sumber dana')}
      <label>Pelaksana<select value={f.pelaksana || ''} onChange={set('pelaksana')}><option>SR</option><option>Jejaring</option></select></label>
      {inp('jejaring', 'Nama jejaring')}{inp('jumlah_bantuan', 'Jumlah bantuan', 'number')}
      <label>Satuan<select value={f.satuan || ''} onChange={set('satuan')}><option value="kg">kg</option><option value="porsi">porsi</option></select></label>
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
          <h3 style={{ marginTop: 0 }}>Laporan implementasi <span className="m">(wajib untuk aksi terlaksana)</span></h3>
          <label>Jumlah yang tersalurkan ({f.satuan || 'satuan'})<input type="number" min="0" step="any" value={f.jumlah_tersalur ?? ''} onChange={set('jumlah_tersalur')} /></label>
          <div className="m" style={{ marginBottom: 8 }}>Terisi otomatis sesuai jadwal ({f.jumlah_bantuan || 0} {f.satuan}); ubah bila yang tersalur berbeda. {String(f.jumlah_tersalur ?? '') !== String(f.jumlah_bantuan ?? '') && <button type="button" className="sec" onClick={() => setF({ ...f, jumlah_tersalur: f.jumlah_bantuan ?? '' })}>Samakan dengan jadwal</button>}</div>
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
          <WaKirim j={f} />
        </div>
      )}
      {f.id && (
        <>
          <label>To-do terkait aksi ini ({tugasTerkait.length})</label>
          {tugasTerkait.map((t) => <div className="row" key={t.id}>☑ {t.judul} <span className="m">- {STATUS_TUGAS[t.status]}{t.tenggat ? `, tenggat ${t.tenggat}` : ''}</span></div>)}
          <div className="f" style={{ margin: '4px 0' }}><button type="button" className="sec" onClick={() => onTambahTugas(f)}>+ Tambah to-do untuk aksi ini</button></div>
        </>
      )}
      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={!!f.publik} onChange={(e) => setF({ ...f, publik: e.target.checked })} /> Tampilkan di halaman relawan</label>
      {err && <div className="err">{err}</div>}
      <div className="f"><button disabled={busy} onClick={simpan}>Simpan</button><button className="sec" onClick={close}>Batal</button>{f.id && <button className="red" onClick={hapus}>Hapus</button>}</div>
    </div></div>
  )
}
