'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { sinkronDariAset } from '@/lib/sinkron'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useTable } from '@/lib/useTable'
import { uploadFoto } from '@/lib/storage'
import { compressImage, cmp, waLink, TAHUN, normTeks } from '@/lib/util'
import CekDuplikat from '@/components/CekDuplikat'
import { openUrl, parseCoords } from '@/lib/maps'
import PetaSemua from '@/components/PetaSemua'
import PetaEmbed from '@/components/PetaEmbed'
import GeoTombol from '@/components/GeoTombol'
import { STATUS_TUGAS } from '@/lib/tugas'
import TombolUnduh from '@/components/TombolUnduh'
import MultiSelectFilter from '@/components/MultiSelectFilter'
import DokumenSantriAset from '@/components/DokumenSantriAset'
import DetailAset from '@/components/DetailAset'
import { bangunRiwayat, KOSONG, hitungAksi } from '@/lib/riwayat'
import SinkronAset from '@/components/SinkronAset'
import FormJadwal, { JADWAL_KOSONG } from '@/components/FormJadwal'
import { excelAset, profilAset, unduhDocx, unduhPaket } from '@/lib/ekspor'
import { StatusJadwalAset, NotifikasiJadwalAset } from '@/components/StatusJadwalAset'

function petaLink(a) {
  if (a.latitude != null && a.longitude != null) return openUrl({ lat: a.latitude, lng: a.longitude })
  if (/^https?:/.test(a.lokasi_maps || '')) return a.lokasi_maps
  return openUrl({ q: `${a.nama} ${a.kota || ''}` })
}

const COLS = [
  ['Selesai', 'sudah_implementasi'], ['Nama aset', 'nama'], ['Kota', 'kota'], ['Cluster', 'cluster'],
  ['Program', 'program'], ['PM', 'jumlah_pm'], ['PIC', 'pic'], ['Telepon', null], ['Status', 'status'], ['Tahun perolehan / pembaruan', 'tahun_aset'],
  ['Aksi terakhir', 'aksi_terakhir'], ['Aksi 1 bln / 6 bln / 1 thn', null], ['Dokumentasi', null], ['Maps', null], ['WhatsApp', null], ['', null],
]
const SORTS = [
  ['nama:asc', 'Nama aset: A-Z'], ['nama:desc', 'Nama aset: Z-A'], ['kota:asc', 'Kota: A-Z'], ['kota:desc', 'Kota: Z-A'],
  ['cluster:asc', 'Cluster: A-Z'], ['program:asc', 'Program: A-Z'], ['jumlah_pm:desc', 'Penerima manfaat: terbanyak'],
  ['jumlah_pm:asc', 'Penerima manfaat: tersedikit'], ['tahun_aset:desc', 'Tahun perolehan: terbaru'], ['aksi_terakhir:desc', 'Aksi terakhir: terbaru'], ['aksi_terakhir:asc', 'Aksi terakhir: paling lama'], ['id:desc', 'Terakhir ditambahkan'],
]

const AKTIVITAS = [['', 'Semua aktivitas'], ['c1', 'Ada aksi 1 bulan terakhir'], ['c6', 'Ada aksi 6 bulan terakhir'], ['c12', 'Ada aksi 1 tahun terakhir'],
  ['sepi6', 'Tidak ada aksi 6 bulan terakhir'], ['nol', 'Belum pernah ada aksi'], ['cerita', 'Punya cerita / story']]
const cocokAkt = (x, f) => !!x && (f === 'c1' ? x.c1 > 0 : f === 'c6' ? x.c6 > 0 : f === 'c12' ? x.c12 > 0 : f === 'sepi6' ? x.c6 === 0 : f === 'nol' ? x.total === 0 : x.cerita)

export default function AsetPage() {
  const router = useRouter()
  const { rows, reload, error } = useTable('aset')
  const { rows: tugas, reload: reloadTugas } = useTable('tugas')
  const { rows: jadwal, reload: reloadJadwal } = useTable('jadwal_aksi', { order: 'tanggal' })
  const { rows: impl, reload: reloadImpl, error: implErr } = useTable('implementasi_aset', { order: 'tanggal' })
  const { rows: arsipDataLama, error: arsipLamaErr } = useTable('aset_data_lama', { order: 'id' })
  const { rows: rekomendasiRows } = useTable('rekomendasi_kegiatan', { order: 'dibuat_pada', asc: false })
  const rw = useMemo(() => bangunRiwayat(rows, jadwal, impl), [rows, jadwal, impl])
  const rekomendasiByAset = useMemo(() => { const m = new Map(); rekomendasiRows.filter((r) => r.aset_id).forEach((r) => { const k = String(r.aset_id); m.set(k, [...(m.get(k) || []), r]) }); return m }, [rekomendasiRows])
  // ringkasan aktivitas tiap aset (dihitung otomatis dari Jadwal Aksi + catatan implementasi)
  const akt = useMemo(() => {
    const m = new Map()
    rows.forEach((a) => { const r = rw.get(a.id) || KOSONG; m.set(a.id, { ...hitungAksi(r.list), terakhir: r.terakhir, total: r.total, cerita: !!(a.story || r.list.some((e) => (e.story || e.keterangan || '').trim())) }) })
    return m
  }, [rows, rw])
  const [q, setQ] = useState(''); const [fk, setFk] = useState([]); const [fc, setFc] = useState([])
  const [fp, setFp] = useState([]); const [fi, setFi] = useState([]); const [fa, setFa] = useState([])
  const [sort, setSort] = useState('nama:asc')
  const [edit, setEdit] = useState(null)
  const [detail, setDetail] = useState(null)
  const [hapus, setHapus] = useState(null)
  const [tampil, setTampil] = useState('tabel')
  const [cek, setCek] = useState(false)
  const [jadwalBaru, setJadwalBaru] = useState(null) // aset yang sedang dijadwalkan langsung dari tabel
  const [info, setInfo] = useState('')
  const kenal = useMemo(() => [...new Set(jadwal.flatMap((r) => r.relawan || []))], [jadwal])
  // data awal form jadwal diisi dari aset (sama seperti memilih "Ambil dari data aset" di halaman Jadwal)
  const awalJadwal = (a) => { const program = (a.programs?.length ? a.programs : (a.program ? [a.program] : ['FFC']))[0]; return { ...JADWAL_KOSONG, aset_id: a.id, lokasi: a.nama, kota: a.kota || '', jumlah_pm: a.jumlah_pm ?? '', program, programs: [program], satuan: program === 'BUYD' ? 'kg' : 'porsi', latitude: a.latitude ?? '', longitude: a.longitude ?? '', lokasi_maps: a.lokasi_maps || '' } }
  const nDup = useMemo(() => {
    const m = {}
    rows.forEach((a) => { const k = normTeks(a.nama); if (k) m[k] = (m[k] || 0) + 1 })
    return Object.values(m).filter((n) => n > 1).length
  }, [rows])
  const [key, dir] = sort.split(':')

  const uniq = (k) => [...new Set(rows.map((r) => r[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id'))
  const kotas = useMemo(() => uniq('kota'), [rows])
  const clusters = useMemo(() => uniq('cluster'), [rows])

  const list = useMemo(() => {
    const kw = q.trim().toLowerCase()
    return rows
      .filter((a) =>
        (!kw || `${a.nama} ${a.kota} ${a.cluster} ${a.pic} ${a.no_hp} ${(a.programs?.length ? a.programs : (a.program ? [a.program] : [])).join(' ')}`.toLowerCase().includes(kw)) &&
        (!fk.length || fk.includes(String(a.kota || ''))) && (!fc.length || fc.includes(String(a.cluster || ''))) &&
        (!fp.length || (a.programs?.length ? a.programs : (a.program ? [a.program] : ['-'])).some((p) => fp.includes(p))) &&
        (!fi.length || fi.includes(String(a.sudah_implementasi))) &&
        (!fa.length || fa.some((f) => cocokAkt(akt.get(a.id), f))))
      .sort((a, b) => {
        if (key !== 'aksi_terakhir') return cmp(a, b, key, dir) || a.id - b.id
        const x = akt.get(a.id)?.terakhir || '', y = akt.get(b.id)?.terakhir || ''
        return (x < y ? -1 : x > y ? 1 : 0) * (dir === 'asc' ? 1 : -1) || a.id - b.id
      })
  }, [rows, q, fk, fc, fp, fi, fa, akt, key, dir])

  function klikKolom(k) {
    if (!k) return
    setSort(k === key ? `${k}:${dir === 'asc' ? 'desc' : 'asc'}` : `${k}:${k === 'jumlah_pm' || k === 'aksi_terakhir' ? 'desc' : 'asc'}`)
  }
  async function centang(a, v) {
    await supabase.from('aset').update({ sudah_implementasi: v, implementasi_terakhir: v ? new Date().toISOString().slice(0, 10) : null }).eq('id', a.id)
    reload()
  }
  const reset = () => { setQ(''); setFk([]); setFc([]); setFp([]); setFi([]); setFa([]); setSort('nama:asc') }

  return (
    <>
      <h1>Data Aset</h1>
      <div className="m">Master aset bersifat permanen. Data operasional dapat dikelola melalui Jadwal Aksi, RAB, dan LPD.</div>
      <div className="m">Cari, urutkan, edit, dan hubungi PIC langsung lewat WhatsApp</div>
      {error && <div className="err">{error}</div>}
      {info && <div className="ok">{info} <Link href="/pic/jadwal">Buka Jadwal</Link> <button type="button" className="sec" onClick={() => setInfo('')}>Tutup</button></div>}
      {cek && <CekDuplikat rows={rows} reload={reload} tutup={() => setCek(false)} />}
      <NotifikasiJadwalAset aset={rows} jadwal={jadwal} />
      <SinkronAset jadwal={jadwal} aset={rows} impl={impl} reload={() => { reloadJadwal(); reload() }} />
      <div className="card">
        <div className="f aset-toolbar">
          <input placeholder="Cari nama aset / kota / PIC / nomor" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
          <button className={tampil === 'tabel' ? '' : 'sec'} onClick={() => setTampil('tabel')}>📋 Tabel</button>
          <button className={tampil === 'peta' ? '' : 'sec'} onClick={() => setTampil('peta')}>🗺 Peta</button>
          <button onClick={() => setEdit({ nama: '', tahun_aset: TAHUN, status: 'terbaru', foto_urls: [], sudah_implementasi: false })}>+ Aset</button>
          <Link href="/pic/impor" className="btn-line">⬆ Impor data lama</Link>
          <button className="sec" onClick={() => setCek((v) => !v)}>🔍 Cek duplikat{nDup > 0 && <span className="badge">{nDup}</span>}</button>
        </div>
        <details className="mobile-filter-panel">
          <summary>⚙️ Filter, urutkan & ekspor <span className="m">{[fk, fc, fp, fi, fa].reduce((n, x) => n + x.length, 0) || 'Belum ada filter'}</span></summary>
          <div className="mobile-filter-content">
            <div className="f filt">
              <MultiSelectFilter label="Kota" allLabel="Semua kota" options={kotas.map((v) => [v, v])} value={fk} onChange={setFk} />
              <MultiSelectFilter label="Cluster" allLabel="Semua cluster" options={clusters.map((v) => [v, v])} value={fc} onChange={setFc} />
              <MultiSelectFilter label="Program" allLabel="Semua program" options={[['FFC', 'FFC'], ['BUYD', 'BUYD'], ['-', 'Belum dikategorikan']]} value={fp} onChange={setFp} />
              <MultiSelectFilter label="Status implementasi" allLabel="Semua status implementasi" options={[["true", 'Sudah implementasi'], ["false", 'Belum implementasi']]} value={fi} onChange={setFi} />
              <MultiSelectFilter label="Aktivitas aksi" allLabel="Semua aktivitas" options={AKTIVITAS.filter(([v]) => !!v)} value={fa} onChange={setFa} align="end" />
              <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Urutkan berdasarkan">
                {SORTS.map(([v, l]) => <option key={v} value={v}>Urutkan: {l}</option>)}
                {!SORTS.some(([v]) => v === sort) && <option value={sort}>Urutan kolom: {key} {dir === 'asc' ? '↑' : '↓'}</option>}
              </select>
              <button className="sec" onClick={reset}>Reset filter</button>
              <TombolUnduh label="⬇ Excel (sesuai filter)" onRun={() => excelAset(list)} />
              <TombolUnduh label="⬇ Excel semua aset" onRun={() => excelAset(rows)} />
            </div>
          </div>
        </details>
        <div className="m">Menampilkan {list.length} dari {rows.length} aset. Klik judul kolom untuk mengurutkan.</div>
        {tampil === 'peta' ? (
          <>
            <div className="f">
              <GeoTombol table="aset" rows={rows} query={(a) => `${a.nama}, ${a.kota || ''}, Indonesia`} onDone={reload} />
              <span className="m">{list.filter((a) => a.latitude != null && a.longitude != null).length} dari {list.length} aset (sesuai filter) punya titik lokasi</span>
            </div>
            <PetaSemua height={460} items={list.filter((a) => a.latitude != null && a.longitude != null).map((a) => ({
              id: a.id, lat: a.latitude, lng: a.longitude, title: a.nama, program: (a.programs?.length ? a.programs : (a.program ? [a.program] : [])).join(' · '),
              sub: `${a.kota || ''}${a.program ? ' - ' + a.program : ''}${a.jumlah_pm ? ' - ' + a.jumlah_pm + ' PM' : ''}${a.titik_perkiraan ? ' - titik perkiraan' : ''}`,
            }))} />
          </>
        ) : (
        <div className="sc scy tinggi"><table>
          <thead><tr>{COLS.map(([l, k]) => (
            <th key={l || 'aksi'} className={k ? 's' : ''} onClick={() => klikKolom(k)}>{l}{k && k === key ? (dir === 'asc' ? ' ▲' : ' ▼') : ''}</th>))}</tr></thead>
          <tbody>{list.map((a) => {
            const wa = waLink(a.no_hp, `Assalamu'alaikum ${a.pic || ''}, kami dari Program Pangan Sekolah Relawan. Kami ingin berkoordinasi terkait ${a.nama}.`)
            return (
              <tr key={a.id}>
                <td><input type="checkbox" checked={!!a.sudah_implementasi} onChange={(e) => centang(a, e.target.checked)} aria-label="Sudah implementasi" /></td>
                <td><button type="button" onClick={() => setDetail(a)} title="Lihat detail aset" style={{ background: 'none', border: 0, padding: 0, color: 'var(--a)', font: 'inherit', fontWeight: 600, textAlign: 'left', cursor: 'pointer' }}>{a.nama}</button>{a.dari_pengajuan && <span className="badge">baru</span>}<br/><StatusJadwalAset asetId={a.id} jadwal={jadwal} dariPengajuan={a.dari_pengajuan} />{(rekomendasiByAset.get(String(a.id)) || []).length > 0 && <span className="badge">{rekomendasiByAset.get(String(a.id)).length} kegiatan</span>}</td>
                <td>{a.kota}</td><td>{a.cluster}</td>
                <td>{(a.programs?.length ? a.programs : (a.program ? [a.program] : [])).length ? (a.programs?.length ? a.programs : [a.program]).map((p) => <span key={p} className={`tag ${p}`} style={{ marginRight: 4 }}>{p}</span>) : '-'}</td>
                <td>{a.jumlah_pm ?? '-'}</td><td>{a.pic || '-'}</td><td>{a.no_hp || '-'}</td>
                <td>{a.status === 'perlu_update' ? 'Perlu update' : a.status === 'terbaru' ? 'Terbaru' : '-'}</td>
                <td>{a.tahun_aset || '-'}{a.tahun_pembaruan ? ` / ${a.tahun_pembaruan}` : ''}</td>
                <td>{akt.get(a.id)?.terakhir || <span className="m">-</span>}</td>
                <td>{akt.get(a.id)?.c1 ?? 0}× / {akt.get(a.id)?.c6 ?? 0}× / {akt.get(a.id)?.c12 ?? 0}×</td>
                <td>{a.link_dokumentasi ? <a target="_blank" rel="noreferrer" href={a.link_dokumentasi}>📎 Buka</a> : <span className="m">-</span>}</td>
                <td><a target="_blank" rel="noreferrer" href={petaLink(a)}>Buka</a></td>
                <td>{wa ? <a target="_blank" rel="noopener noreferrer" href={wa}><button type="button">Chat PIC</button></a> : <span className="m">Tidak ada nomor</span>}</td>
                <td style={{ whiteSpace: 'nowrap' }}><button onClick={() => { setInfo(''); setJadwalBaru(a) }} title="Tambahkan aset ini ke Jadwal Aksi">📅 Jadwalkan</button> <Link className="btn-line" href={`/pic/rekomendasi?aset=${a.id}`} title="Rekomendasikan aset untuk kegiatan lain">🌾 Rekomendasi</Link> <button className="sec" onClick={() => setDetail(a)}>Detail</button> <button className="sec" onClick={() => setEdit(a)}>Edit</button> <span className="badge">Master permanen</span></td>
              </tr>)
          })}
            {list.length === 0 && <tr><td colSpan={16} className="m" style={{ textAlign: 'center', padding: 24 }}>Tidak ada aset yang cocok.</td></tr>}
          </tbody></table></div>
        )}
      </div>
      {detail && <DetailAset
        a={rows.find((r) => r.id === detail.id) || detail}
        tugas={tugas.filter((t) => t.aset_id === detail.id)}
        dataLama={arsipDataLama.filter((r) => r.aset_id === detail.id)}
        dataLamaErr={arsipLamaErr}
        riwayat={rw.get(detail.id) || KOSONG}
        riwayatErr={implErr}
        onRiwayat={() => { reloadImpl(); reload() }}
        onDokumenChanged={() => reload()}
        tutup={() => setDetail(null)}
        jadwalkan={() => { const a = rows.find((r) => r.id === detail.id) || detail; setDetail(null); setInfo(''); setJadwalBaru(a) }}
        rekomendasikan={() => { const a = rows.find((r) => r.id === detail.id) || detail; setDetail(null); router.push(`/pic/rekomendasi?aset=${encodeURIComponent(a.id)}`) }}
        edit={() => { const a = rows.find((r) => r.id === detail.id) || detail; setDetail(null); setEdit(a) }}
      />}
      {jadwalBaru && <FormJadwal j={awalJadwal(jadwalBaru)} aset={rows} kenal={kenal} jadwal={jadwal} close={() => setJadwalBaru(null)} reload={reloadJadwal} reloadTugas={reloadTugas}
        onSaved={(j) => setInfo(`✅ ${j.lokasi} ditambahkan ke Jadwal Aksi (${j.tanggal}).`)} />}
      {hapus && <HapusAset a={hapus} nTugas={tugas.filter((t) => String(t.aset_id) === String(hapus.id)).length} close={() => setHapus(null)} selesai={() => { setHapus(null); reload() }} />}
      {edit && <EditAset
        a={edit}
        close={() => setEdit(null)}
        reload={reload}
        onHapus={(a) => { setEdit(null); setHapus(a) }}
        onDokumenChanged={() => reload()}
        onJadwalkan={(a) => { setEdit(null); setInfo(''); setJadwalBaru(a) }}
        onRekomendasikan={(a) => { setEdit(null); router.push(`/pic/rekomendasi?aset=${encodeURIComponent(a.id)}`) }}
        tugasTerkait={edit.id ? tugas.filter((t) => t.aset_id === edit.id) : []}
      />}

    </>
  )
}

// Hapus aset (permanen). Jadwal aksi, to-do, dan usulan aset yang terhubung TIDAK ikut terhapus; hanya terlepas dari aset ini.
function HapusAset({ a, nTugas, close, selesai }) {
  const [n, setN] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    let batal = false
    Promise.all(['jadwal_aksi', 'pengajuan'].map((t) => supabase.from(t).select('id', { count: 'exact', head: true }).eq('aset_id', a.id)))
      .then(([j, p]) => { if (!batal) setN({ jadwal: j.count || 0, pengajuan: p.count || 0 }) })
    return () => { batal = true }
  }, [a.id])

  async function hapus() {
    setBusy(true); setErr('')
    const { data, error } = await supabase.from('aset').delete().eq('id', a.id).select('id')
    setBusy(false)
    if (error) return setErr(error.message)
    if (!data || data.length === 0) return setErr('Tidak ada data yang terhapus. Aset mungkin sudah dihapus, atau akunmu tidak punya izin.')
    selesai()
  }
  return (
    <div className="modal" onClick={() => !busy && close()}><div onClick={(e) => e.stopPropagation()}>
      <h2>Hapus aset ini?</h2>
      <div className="card" style={{ margin: '8px 0' }}>
        <b>{a.nama}</b>
        <div className="m">{[a.kota, a.cluster, a.program].filter(Boolean).join(' · ') || '-'}{a.jumlah_pm ? ` · ${a.jumlah_pm} PM` : ''}</div>
      </div>
      <div>Aset akan dihapus <b>permanen</b> dan tidak bisa dikembalikan.</div>
      <div className="m" style={{ marginTop: 6 }}>
        {n === null ? 'Memeriksa data terkait…' : (n.jadwal + n.pengajuan + nTugas === 0
          ? 'Tidak ada jadwal aksi, to-do, atau usulan aset yang terhubung ke aset ini.'
          : `Data terkait tetap ada dan hanya terlepas dari aset ini: ${n.jadwal} jadwal aksi, ${nTugas} to-do, ${n.pengajuan} usulan aset.`)}
        {' '}Foto dan dokumen di penyimpanan tidak ikut dihapus.
      </div>
      <div className="f"><TombolUnduh label="⬇ Cadangkan dulu (Word)" onRun={() => unduhDocx(profilAset(a))} /></div>
      {err && <div className="err" style={{ marginTop: 8 }}>{err}</div>}
      <div className="f">
        <button disabled={busy || n === null} style={{ background: '#d14343', borderColor: '#d14343', color: '#fff' }} onClick={hapus}>{busy ? 'Menghapus…' : 'Ya, hapus permanen'}</button>
        <button className="sec" disabled={busy} onClick={close}>Batal</button>
      </div>
    </div></div>
  )
}

function EditAset({ a, close, reload, onHapus, onDokumenChanged, onJadwalkan, onRekomendasikan, tugasTerkait = [] }) {
  const [f, setF] = useState({ ...a, foto_urls: a.foto_urls || [] })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const inp = (k, l, t = 'text') => <label>{l}<input type={t} value={f[k] ?? ''} onChange={set(k)} /></label>
  const programTerpilih = f.programs?.length ? f.programs : (f.program ? [f.program] : [])
  function ubahProgramAset(program, checked) {
    const next = checked ? [...new Set([...programTerpilih, program])] : programTerpilih.filter((p) => p !== program)
    setF({ ...f, programs: next, program: next[0] || '' })
  }

  async function tambahFoto(e) {
    const files = [...e.target.files].slice(0, 10 - f.foto_urls.length)
    if (!files.length) return
    setBusy(true); setErr('')
    try {
      const urls = []
      for (const file of files) urls.push(await uploadFoto('aset', await compressImage(file)))
      setF((x) => ({ ...x, foto_urls: [...x.foto_urls, ...urls] }))
    } catch (er) { setErr('Gagal mengunggah foto: ' + er.message) }
    setBusy(false)
    e.target.value = ''
  }
  function gps() {
    if (!navigator.geolocation) return setErr('Browser tidak mendukung GPS')
    navigator.geolocation.getCurrentPosition(
      (p) => setF((x) => ({ ...x, latitude: p.coords.latitude, longitude: p.coords.longitude, titik_perkiraan: false })),
      () => setErr('Lokasi tidak bisa diambil, izinkan akses lokasi di browser'),
      { enableHighAccuracy: true, timeout: 15000 })
  }
  async function simpan(setelahSimpan) {
    if (!f.nama?.trim()) return setErr('Nama aset wajib diisi')
    const { id, dibuat_pada, ...rest } = f
    rest.programs = [...new Set((Array.isArray(rest.programs) && rest.programs.length ? rest.programs : (rest.program ? [rest.program] : [])).filter((p) => ['FFC', 'BUYD'].includes(p)))];
    rest.program = rest.programs[0] || null;
    for (const k of ['jumlah_pm', 'kg_beras_per_hari', 'tahun_aset', 'tahun_pembaruan', 'latitude', 'longitude']) rest[k] = rest[k] === '' || rest[k] == null ? null : Number(rest[k])
    for (const k of ['program', 'status', 'implementasi_terakhir', 'kota', 'cluster', 'pic', 'no_hp', 'lokasi_maps', 'story', 'keterangan', 'alamat', 'pimpinan', 'rekomendasi']) if (!rest[k]) rest[k] = null
    if ('link_dokumentasi' in rest) rest.link_dokumentasi = String(rest.link_dokumentasi ?? '').trim() || null
    if (rest.link_dokumentasi && !/^https?:\/\//i.test(rest.link_dokumentasi)) return setErr('Link dokumentasi harus diawali http:// atau https://')
    for (const k of ['organisasi', 'alamat_pengaju', 'kondisi', 'kebutuhan']) if (k in rest) rest[k] = String(rest[k] ?? '').trim() || null
    setBusy(true)
    const r = id ? await supabase.from('aset').update(rest).eq('id', id) : await supabase.from('aset').insert(rest)
    setBusy(false)
    if (r.error && /link_dokumentasi/.test(r.error.message)) return setErr(/aset_link_dokumentasi_cek/.test(r.error.message) ? 'Link dokumentasi harus diawali http:// atau https://' : 'Kolom link dokumentasi belum ada di database. Jalankan migrasi_v11.sql di Supabase.')
    if (r.error && /organisasi|alamat_pengaju|kondisi|kebutuhan/.test(r.error.message) && /column|schema cache/.test(r.error.message)) return setErr('Kolom baru belum ada di database. Jalankan migrasi_v12.sql dan migrasi_v16.sql di Supabase SQL Editor.')
    if (r.error) return setErr(/aset_unik_nama_kota/.test(r.error.message) ? 'Aset dengan nama dan kota yang sama sudah ada. Cari di daftar lalu edit data yang lama, atau gunakan Cek duplikat.' : r.error.message)
    if (id) await sinkronDariAset({ id, ...rest })
    reload()
    if (setelahSimpan) setelahSimpan({ ...a, ...rest, ...(id ? { id } : {}) })
    else close()
    return true
  }
  return (
    <div className="modal" onClick={() => !busy && close()}><div onClick={(e) => e.stopPropagation()}>
      <h2>{a.id ? 'Edit aset' : 'Tambah aset'}</h2>
      {a.id && <div className="f" style={{ margin: '8px 0 14px' }}>
        {onJadwalkan && <button type="button" disabled={busy} onClick={() => simpan(onJadwalkan)}>📅 Jadwalkan</button>}
        {onRekomendasikan && <button type="button" className="sec" disabled={busy} onClick={() => simpan(onRekomendasikan)}>🌾 Rekomendasikan kegiatan</button>}
      </div>}
      <h3 style={{ margin: '12px 0 0' }}>Data pengusul</h3>
      {inp('pic', 'Nama pengusul / PIC')}{inp('no_hp', 'No. Telp / WhatsApp (08… atau 62…)')}{inp('organisasi', 'Nama organisasi')}
      <label>Alamat pengusul<textarea rows={2} value={f.alamat_pengaju ?? ''} onChange={set('alamat_pengaju')} maxLength={400} /></label>
      <h3 style={{ margin: '16px 0 0' }}>Data pondok / panti</h3>
      <label>Program aset (bisa pilih lebih dari satu)</label>
      <div className="grid2" style={{ margin: '4px 0 8px' }}>
        {['FFC', 'BUYD'].map((p) => <label key={p} className="card" style={{ display: 'flex', alignItems: 'center', gap: 9, padding: 11, cursor: 'pointer' }}>
          <input type="checkbox" checked={programTerpilih.includes(p)} onChange={(e) => ubahProgramAset(p, e.target.checked)} />
          <span><b>{p}</b><small className="m" style={{ display: 'block' }}>{p === 'FFC' ? 'Free Food Car' : 'Beras Untuk Yatim Dhuafa'}</small></span>
        </label>)}
      </div>
      <div className="m" style={{ marginBottom: 8 }}>Satu aset tetap tercatat satu kali. Jumlah bantuan dan RAB ditetapkan terpisah pada setiap Jadwal Aksi sesuai program yang dipilih.</div>
      {inp('cluster', 'Jenis lembaga (cluster)')}{inp('nama', 'Nama pondok / panti / lokasi')}{inp('kota', 'Kota / Kabupaten')}
      <label>Alamat lengkap<textarea rows={3} value={f.alamat ?? ''} onChange={set('alamat')} /></label>
      {inp('jumlah_pm', 'Jumlah santri & pengurus (penerima manfaat)', 'number')}{inp('pimpinan', 'Pimpinan pondok / panti')}{inp('kg_beras_per_hari', 'Konsumsi beras (kg / hari)', 'number')}
      <h3 style={{ margin: '16px 0 0' }}>Status &amp; lokasi</h3>
      {inp('tahun_aset', 'Tahun perolehan aset (tahun aset didapatkan)', 'number')}{inp('tahun_pembaruan', 'Tahun pembaruan aset (terakhir diperbarui)', 'number')}
      <label>Status data<select value={f.status || ''} onChange={set('status')}><option value="">-</option><option value="terbaru">Terbaru</option><option value="perlu_update">Perlu update</option></select></label>
      <label>Link Google Maps<input value={f.lokasi_maps ?? ''} onChange={(e) => { const c = parseCoords(e.target.value); setF({ ...f, lokasi_maps: e.target.value, ...(c ? { latitude: c.lat, longitude: c.lng, titik_perkiraan: false } : {}) }) }} placeholder="tempel link Google Maps" /></label>
      <div className="grid">
        <label>Latitude<input type="number" step="any" value={f.latitude ?? ''} onChange={(e) => setF({ ...f, latitude: e.target.value, titik_perkiraan: false })} /></label>
        <label>Longitude<input type="number" step="any" value={f.longitude ?? ''} onChange={(e) => setF({ ...f, longitude: e.target.value, titik_perkiraan: false })} /></label>
      </div>
      <div className="f"><button type="button" className="sec" onClick={gps}>📍 Ambil titik lokasi saya</button>{f.titik_perkiraan && <span className="m">Titik perkiraan otomatis - periksa di peta lalu simpan</span>}</div>
      <PetaEmbed lat={f.latitude} lng={f.longitude} q={`${f.nama || ''} ${f.kota || ''}`} />
      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={!!f.sudah_implementasi} onChange={(e) => setF({ ...f, sudah_implementasi: e.target.checked })} /> Sudah terimplementasi</label>
      {inp('implementasi_terakhir', 'Implementasi terakhir', 'date')}
      <label>Kenapa harus dibantu? (story / biografi)<textarea rows={5} value={f.story ?? ''} onChange={set('story')} /></label>
      <label>Rekomendasi / keterangan tambahan (mis. program Ramadhan)<textarea rows={3} value={f.rekomendasi ?? ''} onChange={set('rekomendasi')} /></label>
      <label>Kondisi aset (bangunan, fasilitas, keadaan lembaga)<textarea rows={2} maxLength={3000} value={f.kondisi ?? ''} onChange={set('kondisi')} /></label>
      <label>Kebutuhan (yang diperlukan aset ini)<textarea rows={2} maxLength={3000} value={f.kebutuhan ?? ''} onChange={set('kebutuhan')} /></label>
      <label>Kategori santri / keterangan<textarea rows={2} value={f.keterangan ?? ''} onChange={set('keterangan')} /></label>
      <label>Link dokumentasi (Google Drive / lainnya)<input value={f.link_dokumentasi ?? ''} onChange={set('link_dokumentasi')} placeholder="https://drive.google.com/…" inputMode="url" /></label>
      {/^https?:\/\//i.test(f.link_dokumentasi || '') && <div className="m"><a href={f.link_dokumentasi} target="_blank" rel="noreferrer">Buka link dokumentasi ↗</a></div>}
      {f.id && <DokumenSantriAset asetId={f.id} dokumen={f.dokumen_santri || []} onChange={(dokumen) => { setF((x) => ({ ...x, dokumen_santri: dokumen })); onDokumenChanged?.() }} compact />}
      {tugasTerkait.length > 0 && (<><label>To-do terkait aset ini</label>{tugasTerkait.map((t) => <div className="row" key={t.id}>☑ {t.judul} <span className="m">- {STATUS_TUGAS[t.status]}{t.tenggat ? `, tenggat ${t.tenggat}` : ''}</span></div>)}</>)}
      <label>Foto (maks. 10)</label>
      <div className="thumbs">
        {f.foto_urls.map((u, i) => (
          <div className="thumb" key={u}><img src={u} alt={`foto ${i + 1}`} />
            <button type="button" onClick={() => setF({ ...f, foto_urls: f.foto_urls.filter((x) => x !== u) })} aria-label="Hapus foto">×</button></div>))}
      </div>
      {f.foto_urls.length < 10 && <input type="file" accept="image/*" multiple onChange={tambahFoto} disabled={busy} style={{ marginTop: 8 }} />}
      {err && <div className="err" style={{ marginTop: 8 }}>{err}</div>}
      <div className="f"><button disabled={busy} onClick={() => simpan()}>{busy ? 'Memproses…' : 'Simpan'}</button><button className="sec" disabled={busy} onClick={close}>Batal</button></div>
      {f.id && (
        <div className="f">
          <TombolUnduh label="⬇ Profil (Word)" onRun={() => unduhDocx(profilAset(f))} />
          <TombolUnduh label="⬇ Paket ZIP (untuk Google Drive)" onRun={() => unduhPaket(profilAset(f))} />
          {onHapus && <button type="button" className="sec" style={{ color: '#d14343' }} disabled={busy} onClick={() => onHapus(a)}>🗑 Hapus aset</button>}
        </div>
      )}
    </div></div>
  )
}
