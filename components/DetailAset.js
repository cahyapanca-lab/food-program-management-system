'use client'
import { Fragment, useState } from 'react'
import PetaEmbed from '@/components/PetaEmbed'
import DokumenSantriAset from '@/components/DokumenSantriAset'
import TombolUnduh from '@/components/TombolUnduh'
import RiwayatImplementasi from '@/components/RiwayatImplementasi'
import { IkonTutup } from '@/components/Ikon'
import { openUrl } from '@/lib/maps'
import { waLink, iso } from '@/lib/util'
import { STATUS_TUGAS } from '@/lib/tugas'
import { profilAset, unduhDocx, unduhPaket } from '@/lib/ekspor'
import { KOSONG, hitungAksi } from '@/lib/riwayat'

const kosong = (v) => v === null || v === undefined || v === ''
const tgl = (s) => (s ? new Date(`${s}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '')
const cerita = (e) => (e.story || e.keterangan || '').trim()
function lalu(s) {
  const d = Math.round((new Date(`${iso(new Date())}T00:00:00`) - new Date(`${s}T00:00:00`)) / 86400000)
  return d <= 0 ? 'hari ini' : d < 31 ? `${d} hari lalu` : d < 365 ? `${Math.floor(d / 30)} bulan lalu` : `${Math.floor(d / 365)} tahun lalu`
}

// Isi profil aset: identitas, lokasi, kondisi & kebutuhan, perkembangan (aksi + riwayat), cerita, foto, dokumen.
// editable=true (PIC): riwayat bisa dicatat/diedit dan dokumen santri tampil. ringkas=true: baris kosong disembunyikan (leaders).
export function ProfilIsi({ a, riwayat = KOSONG, tugas = [], dataLama = [], dataLamaErr = '', editable = false, onRiwayat, onDokumenChanged, riwayatErr, ringkas = false }) {
  const [semuaFoto, setSemuaFoto] = useState(false)
  const wa = editable ? waLink(a.no_hp, `Assalamu'alaikum ${a.pic || ''}, kami dari Program Pangan Sekolah Relawan. Kami ingin berkoordinasi terkait ${a.nama}.`) : null
  const adaTitik = a.latitude != null && a.longitude != null
  const peta = adaTitik ? openUrl({ lat: a.latitude, lng: a.longitude }) : /^https?:/.test(a.lokasi_maps || '') ? a.lokasi_maps : openUrl({ q: `${a.nama} ${a.kota || ''}` })
  const { c1, c6, c12 } = hitungAksi(riwayat.list)
  const terbaruCerita = riwayat.list.find((e) => cerita(e))
  const fotoAksi = riwayat.list.flatMap((e) => e.foto.map((u) => ({ u, t: e.tanggal })))
  const fotoAset = a.foto_urls || []
  const semua = [...fotoAset.map((u) => ({ u, t: '' })), ...fotoAksi]
  const fotoTampil = semuaFoto ? semua : semua.slice(0, 12)
  const id = (k) => `pa-${a.id}-${k}`
  const ke = (k) => document.getElementById(id(k))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const h = { margin: '20px 0 2px', scrollMarginTop: 70 }
  const B = ({ l, children }) => (ringkas && kosong(children) ? null : (
    <div className="row" style={{ display: 'block', padding: '7px 0' }}>
      <div className="m" style={{ fontSize: 12 }}>{l}</div>
      <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{kosong(children) ? <span className="m">-</span> : children}</div>
    </div>
  ))
  const bagian = [['ident', 'Identitas'], ['lokasi', 'Lokasi'], ['kondisi', 'Kondisi & kebutuhan'], ['kembang', 'Perkembangan'], ...(dataLama.length ? [['arsip', 'Data lama']] : []), ['cerita', 'Cerita'], ['foto', 'Foto'], ...(editable ? [['dok', 'Dokumen santri']] : [])]

  return (
    <div>
      <div className="f" style={{ margin: '0 0 4px' }}>
        {bagian.map(([k, l]) => <button key={k} type="button" className="sec" onClick={() => ke(k)} style={{ padding: '4px 10px', fontSize: 12 }}>{l}</button>)}
      </div>

      <h3 id={id('ident')} style={h}>Identitas aset</h3>
      <B l="Nama pengusul / PIC">{a.pic}</B>
      {editable && <B l="No. Telp / WhatsApp">{a.no_hp && (wa ? <a href={wa} target="_blank" rel="noopener noreferrer">{a.no_hp} · Chat WhatsApp</a> : a.no_hp)}</B>}
      {editable && <B l="Nama organisasi">{a.organisasi}</B>}
      {editable && <B l="Alamat pengusul">{a.alamat_pengaju}</B>}
      <B l="Program">{(a.programs?.length ? a.programs : (a.program ? [a.program] : [])).join(" · ") || a.program}</B>
      <B l="Jenis lembaga (cluster)">{a.cluster}</B>
      <B l="Pimpinan pondok / panti">{a.pimpinan}</B>
      <B l="Tahun perolehan / pembaruan aset">{[a.tahun_aset, a.tahun_pembaruan].some(Boolean) ? `${a.tahun_aset || '-'} / ${a.tahun_pembaruan || '-'}` : ''}</B>
      <B l="Link dokumentasi aset">{a.link_dokumentasi && <a href={a.link_dokumentasi} target="_blank" rel="noreferrer">📎 Buka link dokumentasi ↗</a>}</B>

      <h3 id={id('lokasi')} style={h}>Lokasi</h3>
      <B l="Kota / Kabupaten">{a.kota}</B>
      <B l="Alamat lengkap">{a.alamat}</B>
      <div className="m">{adaTitik ? `${Number(a.latitude).toFixed(6)}, ${Number(a.longitude).toFixed(6)}${a.titik_perkiraan ? ' (titik perkiraan)' : ''}` : 'Belum ada titik lokasi'} · <a href={peta} target="_blank" rel="noreferrer">Buka di Google Maps ↗</a></div>
      <PetaEmbed lat={a.latitude} lng={a.longitude} q={`${a.nama || ''} ${a.kota || ''}`} />

      <h3 id={id('kondisi')} style={h}>Kondisi &amp; kebutuhan</h3>
      <B l="Kondisi">{a.kondisi}</B>
      <B l="Kebutuhan">{a.kebutuhan}</B>
      <B l="Status data">{a.status === 'perlu_update' ? 'Perlu update' : a.status === 'terbaru' ? 'Terbaru' : ''}</B>
      <B l="Jumlah santri & pengurus (penerima manfaat)">{a.jumlah_pm}</B>
      <B l="Konsumsi beras (kg / hari)">{a.kg_beras_per_hari}</B>
      <B l="Kategori santri / keterangan">{a.keterangan}</B>
      <B l="Rekomendasi / keterangan tambahan (mis. program Ramadhan)">{a.rekomendasi}</B>

      <h3 id={id('kembang')} style={h}>Perkembangan aset</h3>
      <div style={{ fontSize: 14 }}>
        {riwayat.terakhir ? <>🗓 Aksi terakhir: <b>{tgl(riwayat.terakhir)}</b> <span className="m">({lalu(riwayat.terakhir)})</span></> : <span className="m">🗓 Belum ada aksi tercatat</span>}
      </div>
      <div className="pill3">
        <div><b>{c1}×</b><span>1 bulan terakhir</span></div><div><b>{c6}×</b><span>6 bulan terakhir</span></div><div><b>{c12}×</b><span>1 tahun terakhir</span></div>
      </div>
      <div className="m" style={{ marginBottom: 6 }}>Total {riwayat.total}× aksi · {a.sudah_implementasi ? '✅ Sudah terimplementasi' : 'Belum terimplementasi'}. Diambil otomatis dari Jadwal Aksi (Terlaksana) dan catatan implementasi.</div>
      <RiwayatImplementasi aset={a} riwayat={riwayat} editable={editable} onChanged={onRiwayat} err={riwayatErr ? 'Riwayat manual belum aktif: jalankan migrasi_v13.sql di Supabase.' : ''} />

      {dataLama.length > 0 && (
        <>
          <h3 id={id('arsip')} style={h}>Data dari file lama ({dataLama.length} baris)</h3>
          <div className="m" style={{ marginBottom: 8 }}>Semua kolom asli dari file impor disimpan di sini, termasuk informasi yang belum memiliki kolom khusus pada Data Aset.
          </div>
          {dataLama.map((r) => (
            <details key={r.id} className="card" style={{ margin: '8px 0', padding: 12 }}>
              <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
                {r.tanggal_data ? tgl(r.tanggal_data) : 'Tanggal tidak tersedia'} · {r.nama_file || 'File lama'} · Baris {r.nomor_baris || '-'}
              </summary>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(110px, 0.8fr) minmax(0, 2fr)', gap: '8px 12px', marginTop: 12 }}>
                {Object.entries(r.data_asli || {}).map(([k, v]) => (
                  <Fragment key={k}>
                    <div className="m" style={{ fontSize: 12 }}>{k}</div>
                    <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                      {v === null || v === '' ? <span className="m">-</span> : (/^https?:\/\//i.test(String(v)) ? <a href={String(v)} target="_blank" rel="noreferrer">Buka tautan ↗</a> : String(v))}
                    </div>
                  </Fragment>
                ))}
              </div>
            </details>
          ))}
        </>
      )}
      {dataLamaErr && <div className="m">Arsip data lama belum aktif. Jalankan migrasi_v20.sql di Supabase untuk menampilkan arsip.</div>}

      <h3 id={id('cerita')} style={h}>Cerita aset</h3>
      {a.story ? <div style={{ whiteSpace: 'pre-wrap' }}><div className="m">Tentang aset</div>{a.story}</div> : <div className="m">Belum ada cerita latar belakang aset.</div>}
      {terbaruCerita && <div className="story-q" style={{ WebkitLineClamp: 'unset', marginTop: 10 }}><div className="m" style={{ fontStyle: 'normal' }}>Cerita implementasi terbaru · {tgl(terbaruCerita.tanggal)}</div>“{cerita(terbaruCerita)}”</div>}

      <h3 id={id('foto')} style={h}>Foto &amp; dokumentasi ({semua.length})</h3>
      {semua.length === 0 ? <div className="m">Belum ada foto.</div> : (
        <>
          <div className="thumbs">{fotoTampil.map(({ u, t }, i) => <a key={u + i} href={u} target="_blank" rel="noreferrer" title={t ? tgl(t) : 'Foto profil aset'}><img src={u} alt={`foto ${i + 1}`} loading="lazy" /></a>)}</div>
          {semua.length > 12 && <div className="f"><button type="button" className="sec" onClick={() => setSemuaFoto(!semuaFoto)}>{semuaFoto ? 'Tampilkan lebih sedikit' : `Tampilkan semua (${semua.length})`}</button></div>}
          <div className="m" style={{ fontSize: 11 }}>Foto profil aset digabung dengan foto dokumentasi dari setiap aksi.</div>
        </>
      )}

      {editable && (<>
        <h3 id={id('dok')} style={h}>Data santri (privat, hanya PIC)</h3>
        <DokumenSantriAset asetId={a.id} dokumen={a.dokumen_santri || []} onChange={onDokumenChanged} />
      </>)}

      {tugas.length > 0 && (<>
        <h3 style={h}>To-do terkait aset ini</h3>
        {tugas.map((t) => <div className="row" key={t.id}>☑ {t.judul} <span className="m">- {STATUS_TUGAS[t.status]}{t.tenggat ? `, tenggat ${t.tenggat}` : ''}</span></div>)}
      </>)}
    </div>
  )
}

// Profil aset (PIC): satu tempat untuk seluruh informasi aset. Tombol Edit membuka form edit.
export default function DetailAset({ a, tugas = [], dataLama = [], dataLamaErr = '', tutup, edit, jadwalkan, rekomendasikan, riwayat = KOSONG, riwayatErr, onRiwayat, onDokumenChanged }) {
  return (
    <div className="modal" onClick={tutup}><div className="profil" onClick={(e) => e.stopPropagation()}>
      <div className="f" style={{ justifyContent: 'space-between', alignItems: 'flex-start', margin: 0 }}>
        <div>
          {a.program && <span className={`tag ${a.program}`}>{a.program}</span>} {a.dari_pengajuan && <span className="badge">dari usulan aset</span>}
          <h2 style={{ margin: '6px 0 0' }}>{a.nama}</h2>
          <div className="m">{[a.kota, a.cluster].filter(Boolean).join(' · ')}</div>
        </div>
        <div className="f" style={{ margin: 0 }}>
          {jadwalkan && <button type="button" onClick={jadwalkan}>📅 Jadwalkan</button>}
          {rekomendasikan && <button type="button" className="sec" onClick={rekomendasikan}>🌾 Rekomendasikan kegiatan</button>}
          <button type="button" onClick={edit}>✏️ Edit aset</button>
          <button type="button" className="ib" onClick={tutup} aria-label="Tutup"><IkonTutup /></button>
        </div>
      </div>
      <ProfilIsi a={a} riwayat={riwayat} tugas={tugas} dataLama={dataLama} dataLamaErr={dataLamaErr} editable onRiwayat={onRiwayat} onDokumenChanged={onDokumenChanged} riwayatErr={riwayatErr} />
      <div className="f" style={{ marginTop: 18 }}>
        <TombolUnduh label="⬇ Profil (Word)" onRun={() => unduhDocx(profilAset(a))} />
        <TombolUnduh label="⬇ Paket ZIP (untuk Google Drive)" onRun={() => unduhPaket(profilAset(a))} />
        <button className="sec" onClick={tutup}>Tutup</button>
      </div>
    </div></div>
  )
}
