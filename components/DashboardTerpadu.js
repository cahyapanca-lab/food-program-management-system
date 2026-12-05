'use client'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { fmt, sum, count, iso, porsiOf, kgOf, statusAksi, STATUS_LABEL, TAHUN, RENTANG_MINGGU, hariKeMinggu, LABEL_MINGGU, mapsLink } from '@/lib/util'
import { STATUS_TUGAS, URUT_STATUS } from '@/lib/tugas'
import { rp, tglPendek, tren } from '@/lib/dashboard'
import { kolomNominalLPD } from '@/lib/lpd'
import Bars from '@/components/Bars'
import Donut from '@/components/Donut'
import PetaSemua from '@/components/PetaSemua'
import KartuRingkasan from '@/components/KartuRingkasan'
import DetailInfografis from '@/components/DetailInfografis'

// Dashboard bersama PIC dan Leaders. Leaders tetap read-only; seluruh detail berasal
// dari RPC khusus atau data yang sudah disiapkan oleh dashboard.
export default function DashboardTerpadu({ mode = 'leader', jenis, onJenis, off, onOff, per, d, err, aset, jadwal, errSumber, unduh, operasional }) {
  const pic = mode === 'pic'
  const tautan = (href, teks) => (pic ? <Link href={href}>{teks}</Link> : null)
  const siap = Array.isArray(aset) && Array.isArray(jadwal)
  const A = aset || [], J = jadwal || [], O = operasional || {}
  const [detail, setDetail] = useState(null)

  const hari = iso(new Date())
  const jadBulan = J.filter((j) => (j.tanggal || '').startsWith(hari.slice(0, 7)))
  const mendatang = J.filter((j) => statusAksi(j) === 'terjadwal' && j.tanggal >= hari).sort((x, y) => x.tanggal.localeCompare(y.tanggal)).slice(0, 5)
  const baru = A.filter((a) => a.tahun_aset === TAHUN || a.dari_pengajuan)
  const terbaru = [...baru].sort((x, y) => Number(y.id) - Number(x.id)).slice(0, 6)
  const titik = A.filter((a) => a.latitude != null && a.longitude != null)
  const periodeJadwal = J.filter((j) => j.tanggal && j.tanggal >= per.mulai && j.tanggal <= per.akhir)
  const as = d?.aset, a = d?.aksi
  const tugas = Array.isArray(O.tugas) ? O.tugas : []
  const alat = Array.isArray(O.alat) ? O.alat : []
  const mitraRows = Array.isArray(O.kolaborasi) ? O.kolaborasi : (d?.mitra_daftar || [])
  const danaRows = Array.isArray(O.dana) ? O.dana : []
  const mitraPeriode = mitraRows.filter((x) => x.tanggal >= per.mulai && x.tanggal <= per.akhir)
  const danaPeriode = danaRows.filter((x) => x.tanggal >= per.mulai && x.tanggal <= per.akhir)

  const ringkasAsset = (x) => ({
    title: x.nama || 'Aset tanpa nama',
    meta: [x.kota, x.cluster, x.program].filter(Boolean).join(' · '),
    note: `PM profil ${fmt(x.jumlah_pm)}${x.pic ? ` · PIC ${x.pic}` : ''}${x.sudah_implementasi ? ' · Sudah implementasi' : ''}`,
    href: x.latitude != null && x.longitude != null ? mapsLink(x.latitude, x.longitude) : (x.link_dokumentasi || undefined),
  })
  const ringkasJadwal = (j) => ({
    id: j.id,
    title: j.lokasi || 'Lokasi belum diisi',
    meta: `${tglPendek(j.tanggal)} · ${j.program || '-'} · ${j.kota || '-'}`,
    note: `${STATUS_LABEL[statusAksi(j)] || statusAksi(j)} · ${fmt(j.jumlah_pm)} PM · ${j.jumlah_bantuan ? `${fmt(j.jumlah_bantuan)} ${j.satuan || ''}` : 'bantuan belum diisi'}`,
  })
  const ringkasTugas = (t) => ({ title: t.judul, meta: `${STATUS_TUGAS[t.status] || t.status} · ${t.prioritas || 'Prioritas normal'}`, note: `${t.pj || t.penanggung_jawab || 'Tanpa PJ'}${t.tenggat ? ` · Tenggat ${tglPendek(t.tenggat)}` : ''}${t.deskripsi ? ` · ${t.deskripsi}` : ''}` })
  const ringkasAlat = (x) => ({ title: x.nama, meta: [x.kategori, x.lokasi].filter(Boolean).join(' · '), note: `Baik ${fmt(x.baik ?? x.jumlah_baik)} · Rusak ${fmt(x.rusak ?? x.jumlah_rusak)} · Hilang ${fmt(x.hilang ?? x.jumlah_hilang)}${x.tanggal ? ` · Diperiksa ${tglPendek(x.tanggal)}` : ' · Belum dicek'}` })
  const ringkasMitra = (x) => ({ title: x.mitra || 'Mitra', meta: `${x.jenis || 'Kolaborasi'}${x.program ? ` · ${x.program}` : ''}${x.tanggal ? ` · ${tglPendek(x.tanggal)}` : ''}`, note: `${x.deskripsi || x.uraian || 'Kontribusi mitra'}${x.nilai ? ` · ${rp(x.nilai)}` : ''}` })
  const ringkasDana = (x) => ({ title: x.uraian || x.kategori || 'Penggunaan dana', meta: `${x.kategori || 'Lainnya'}${x.program ? ` · ${x.program}` : ''}${x.tanggal ? ` · ${tglPendek(x.tanggal)}` : ''}`, note: x.sumber || 'Transaksi penggunaan dana', value: rp(x.jumlah) })

  function bukaDetail(title, rows, subtitle = '', summary = '') {
    setDetail({ title, rows: rows || [], subtitle, summary })
  }

  function detailKartu(key) {
    if (key === 'total-aset') return bukaDetail('Total aset', A.map(ringkasAsset), 'Seluruh aset yang tersedia pada Data Aset.', `${fmt(A.length)} aset terdaftar`)
    if (key === 'penerima-manfaat') return bukaDetail('Penerima manfaat pada profil aset', A.map(ringkasAsset), 'Angka ini merupakan jumlah penerima manfaat yang tercatat pada profil aset, bukan penjumlahan penerima unik.', `${fmt(as?.pm ?? sum(A, 'jumlah_pm'))} penerima manfaat tercatat`)
    if (key === 'aset-baru') return bukaDetail(`Aset baru ${TAHUN}`, baru.map(ringkasAsset), 'Aset yang dibuat pada periode tahun berjalan atau berasal dari usulan.', `${fmt(baru.length)} aset baru`)
    if (key === 'aksi-bulan') return bukaDetail('Aksi bulan ini', jadBulan.map(ringkasJadwal), 'Seluruh jadwal pada bulan berjalan.', `${fmt(jadBulan.length)} jadwal`)
    if (key === 'aset-implementasi') return bukaDetail('Aset sudah terimplementasi', A.filter((x) => x.sudah_implementasi).map(ringkasAsset), 'Daftar aset yang ditandai sudah memiliki implementasi.', `${fmt(as?.implementasi ?? A.filter((x) => x.sudah_implementasi).length)} aset`)
    if (key === 'aksi-terlaksana') return bukaDetail('Aksi terlaksana bulan ini', jadBulan.filter((j) => statusAksi(j) === 'terlaksana').map(ringkasJadwal), 'Aksi pada bulan berjalan yang berstatus Terlaksana.', `${fmt(jadBulan.filter((j) => statusAksi(j) === 'terlaksana').length)} aksi`)
  }

  function detailTren(label) {
    const records = periodeJadwal.filter((j) => {
      const t = new Date(`${j.tanggal}T00:00:00`)
      if (jenis === 'mingguan') {
        const start = new Date(`${per.mulai}T00:00:00`)
        return Math.floor((t - start) / 86400000) === LABEL_MINGGU.indexOf(label)
      }
      if (jenis === 'bulanan') return `Minggu ${Math.min(5, Math.ceil(t.getDate() / 7))}` === label
      return t.toLocaleDateString('id-ID', { month: 'short' }) === label
    })
    bukaDetail(`Tren aksi · ${label}`, records.map(ringkasJadwal), `Rincian jadwal dalam periode ${per.label}.`, `${fmt(records.length)} aksi`)
  }
  function detailKota(kota) {
    const records = periodeJadwal.filter((j) => (j.kota || '-') === kota)
    bukaDetail(`Aksi per kota · ${kota}`, records.map(ringkasJadwal), `Jadwal pada ${per.label}.`, `${fmt(records.length)} aksi`)
  }

  const kpi = d ? [
    ['Aksi terlaksana', `${a.terlaksana} / ${a.total}`, 'aksi-terlaksana'],
    ['Aksi terkendala', a.terkendala, 'aksi-terkendala'],
    ['Total porsi (FFC)', fmt(a.porsi), 'total-porsi'],
    ['Beras (kg, BUYD)', fmt(a.kg), 'total-kg'],
    ['Dana digunakan', rp(d.dana.total), 'dana-digunakan'],
    ['Mitra terlibat', d.mitra.unik, 'mitra-terlibat'],
  ] : []
  const rowsByTask = (status) => tugas.filter((t) => t.status === status)
  const tasksLate = tugas.filter((t) => t.status !== 'selesai' && t.tenggat && t.tenggat < hari)

  function detailKpi(key) {
    if (key === 'aksi-terlaksana') return bukaDetail('Aksi terlaksana', periodeJadwal.filter((j) => statusAksi(j) === 'terlaksana').map(ringkasJadwal), per.label, `${a?.terlaksana || 0} aksi terlaksana dari ${a?.total || 0}`)
    if (key === 'aksi-terkendala') return bukaDetail('Aksi terkendala', periodeJadwal.filter((j) => ['terlambat','ditunda','dibatalkan','bermasalah'].includes(statusAksi(j))).map(ringkasJadwal), per.label, `${a?.terkendala || 0} aksi perlu perhatian`)
    if (key === 'total-porsi') return bukaDetail('Total porsi FFC', periodeJadwal.filter((j) => /porsi/i.test(j.satuan || '')).map(ringkasJadwal), per.label, `${fmt(a?.porsi)} porsi`)
    if (key === 'total-kg') return bukaDetail('Distribusi beras BUYD', periodeJadwal.filter((j) => /kg/i.test(j.satuan || '')).map(ringkasJadwal), per.label, `${fmt(a?.kg)} kg beras`)
    if (key === 'dana-digunakan') return bukaDetail('Penggunaan dana', danaPeriode.map(ringkasDana), per.label, `${rp(d?.dana.total)} · ${d?.dana.transaksi || 0} transaksi`)
    if (key === 'mitra-terlibat') return bukaDetail('Mitra terlibat', mitraPeriode.map(ringkasMitra), per.label, `${d?.mitra.unik || 0} mitra unik · nilai kontribusi ${rp(d?.mitra.nilai)}`)
  }

  return (
    <>
      <div className="card">
        <div className="f dashboard-period" style={{ margin: 0 }}>
          <select value={jenis} onChange={(e) => onJenis(e.target.value)} aria-label="Jenis periode">
            <option value="mingguan">Mingguan ({RENTANG_MINGGU})</option><option value="bulanan">Bulanan</option>
            <option value="semester">Per 6 bulan</option><option value="tahunan">Tahunan</option>
          </select>
          <button className="sec" onClick={() => onOff((o) => o - 1)} aria-label="Periode sebelumnya">◀</button>
          <b className="dashboard-period-label">{per.label}</b>
          <button className="sec" onClick={() => onOff((o) => o + 1)} aria-label="Periode berikutnya">▶</button>
          {off !== 0 && <button className="sec" onClick={() => onOff(0)}>Periode ini</button>}
        </div>
        {unduh && <div className="f" style={{ margin: '12px 0 0' }}><span className="m">Unduh laporan periode ini:</span>{unduh}</div>}
      </div>
      {errSumber && <div className="err card">{errSumber}</div>}

      <div className="sect"><h2>Ringkasan program</h2></div>
      {siap ? (
        <KartuRingkasan totalAset={as ? as.total : A.length} pm={as ? as.pm : sum(A, 'jumlah_pm')} asetBaru={baru.length}
          asetImpl={as ? as.implementasi : A.filter((x) => x.sudah_implementasi).length} aksiBulan={jadBulan.length}
          aksiTerlaksana={jadBulan.filter((j) => statusAksi(j) === 'terlaksana').length} onDetail={detailKartu} />
      ) : <div className="card m">Memuat…</div>}

      <div className="sect"><h2>Ringkasan periode · {per.label}</h2><span className="m">Klik angka atau grafik untuk melihat rincian</span></div>
      {err && <div className="err card">{err}</div>}
      {!d && !err && <div className="card m">Memuat…</div>}
      {d && (
        <>
          <div className="grid" style={{ marginTop: 8 }}>
            {kpi.map(([n, v, key]) => <button type="button" className="card kpi kpi-click" key={n} style={{ marginTop: 0 }} onClick={() => detailKpi(key)}><b>{v}</b><span>{n}</span><small className="kpi-hint">Lihat rincian ↗</small></button>)}
          </div>
          <div className="grid2">
            <div className="card"><h3>Tren aksi</h3><Bars data={tren(jenis, per.mulai, d.per_tanggal)} onSelect={detailTren} /></div>
            <div className="card"><h3>Aksi per kota (8 teratas)</h3><Bars data={d.per_kota} onSelect={detailKota} /></div>
          </div>
        </>
      )}

      <div className="sect"><h2>Aktivitas</h2></div>
      <div className="grid2" style={{ marginTop: 8 }}>
        <div className="card">
          <div className="f" style={{ justifyContent: 'space-between', margin: 0 }}><h3 style={{ margin: 0 }}>☑ To-do</h3>{tautan('/pic/tugas', 'Buka papan')}</div>
          {d ? (
            <>
              <div className="grid" style={{ marginTop: 10, gridTemplateColumns: 'repeat(2,1fr)' }}>
                {URUT_STATUS.map((s) => (
                  <button type="button" className="card kpi kpi-click" style={{ marginTop: 0, padding: 10 }} key={s} onClick={() => bukaDetail(`To-do · ${STATUS_TUGAS[s]}`, rowsByTask(s).map(ringkasTugas).length ? rowsByTask(s).map(ringkasTugas) : (s === 'menunggu' ? (d.tugas_terlambat || []).map(ringkasTugas) : []), `Status ${STATUS_TUGAS[s]}.`, `${d.tugas[s]} tugas`)}>
                    <b style={{ fontSize: 22 }}>{d.tugas[s]}</b><span>{STATUS_TUGAS[s]}{s === 'selesai' ? ' (periode ini)' : ''}</span><small className="kpi-hint">Detail ↗</small>
                  </button>))}
              </div>
              <button type="button" className="dash-inline-link" onClick={() => bukaDetail('To-do terlambat', (tasksLate.length ? tasksLate : d.tugas_terlambat || []).map(ringkasTugas), 'Tugas yang melewati tenggat dan belum selesai.', `${d.tugas.terlambat} tugas terlambat`)}>{d.tugas.terlambat} to-do terlambat · lihat detail ↗</button>
            </>
          ) : <div className="m" style={{ marginTop: 8 }}>Memuat…</div>}
        </div>
        <div className="card">
          <div className="f" style={{ justifyContent: 'space-between', margin: 0 }}><h3 style={{ margin: 0 }}>🗓 Aksi mendatang</h3>{tautan('/pic/jadwal', 'Buka kalender')}</div>
          <div className="m">Bulan ini: {jadBulan.length} aksi · {fmt(porsiOf(jadBulan))} porsi · {fmt(kgOf(jadBulan))} kg beras · {fmt(sum(jadBulan, 'jumlah_pm'))} penerima manfaat</div>
          {siap && mendatang.length === 0 && <div className="m" style={{ marginTop: 8 }}>Tidak ada aksi mendatang.</div>}
          {mendatang.map((j) => {
            const t = new Date(`${j.tanggal}T00:00:00`)
            return (
              <button type="button" className="acard acard-click" key={j.id} style={{ marginTop: 10, width: '100%', color: 'var(--t)', textAlign: 'left' }} onClick={() => bukaDetail(`Jadwal aksi · ${j.lokasi}`, [ringkasJadwal(j)], 'Detail kegiatan yang akan datang.') }>
                <span className="dbadge"><b>{t.getDate()}</b><small>{t.toLocaleDateString('id-ID', { month: 'short' })}</small></span>
                <span><b>{j.lokasi}</b> <span className={`tag ${j.program}`}>{j.program}</span><span className="m" style={{ display: 'block' }}>{j.kota}{j.jumlah_bantuan ? ` · ${j.jumlah_bantuan} ${j.satuan || ''}` : ''}</span></span>
                <span className="sp"/><span aria-hidden="true">↗</span>
              </button>)
          })}
        </div>
      </div>

      {d && (
        <>
          <div className="sect"><h2>Perlu perhatian</h2></div>
          <div className="grid2" style={{ marginTop: 8 }}>
            <div className="card">
              <h3>Aksi terkendala ({d.kendala.length})</h3>
              {d.kendala.length === 0 && <div className="ok">✅ Tidak ada kendala pada periode ini.</div>}
              {d.kendala.map((k, i) => (
                <button type="button" className="dash-list-button" key={i} onClick={() => bukaDetail(`Kendala · ${k.lokasi}`, [{ title: k.lokasi, meta: `${tglPendek(k.tanggal)} · ${k.kota || '-'}`, note: `${STATUS_LABEL[k.status] || k.status}${k.kategori ? ` · ${k.kategori}` : ''}${k.alasan ? ` — ${k.alasan}` : ''}` }])}>
                  <b>{k.lokasi}</b> <span className="m">{tglPendek(k.tanggal)}{k.kota ? ` · ${k.kota}` : ''}</span>
                  <span className="m">{STATUS_LABEL[k.status] || k.status}{k.kategori ? ` · ${k.kategori}` : ''}{k.alasan ? ` - ${k.alasan}` : ''}</span><span className="dash-list-arrow">↗</span>
                </button>
              ))}
            </div>
            <div className="card">
              <h3>To-do terlambat ({d.tugas.terlambat})</h3>
              {d.tugas_terlambat.length === 0 && <div className="ok">✅ Tidak ada to-do terlambat.</div>}
              {d.tugas_terlambat.map((t, i) => (
                <button type="button" className="dash-list-button" key={i} onClick={() => bukaDetail(`To-do terlambat · ${t.judul}`, [ringkasTugas(t)])}><b>{t.judul}</b><span className="m">{t.pj || 'Tanpa PJ'} · tenggat {tglPendek(t.tenggat)}</span><span className="dash-list-arrow">↗</span></button>
              ))}
              <div className="m" style={{ marginTop: 8 }}>Sedang dikerjakan {d.tugas.proses} · menunggu {d.tugas.menunggu} · selesai pada periode {d.tugas.selesai}</div>
            </div>
            <div className="card">
              <div className="f" style={{ justifyContent: 'space-between', margin: 0 }}><h3 style={{ margin: 0 }}>Stok alat ({d.alat.perhatian} perlu perhatian)</h3>{tautan('/pic/opname', 'Buka stok')}</div>
              <button type="button" className="dash-inline-link" onClick={() => bukaDetail('Seluruh stok alat', alat.map(ringkasAlat), 'Data stok dengan pemeriksaan terakhir.', `${alat.length} jenis alat`)}>Lihat seluruh stok alat ↗</button>
              {d.alat_perhatian.length === 0 && <div className="ok" style={{ marginTop: 8 }}>✅ Semua alat yang dicek dalam kondisi aman.</div>}
              {d.alat_perhatian.map((x, i) => (
                <button type="button" className="dash-list-button" key={i} onClick={() => bukaDetail(`Stok alat · ${x.nama}`, [ringkasAlat(x)])}><b>{x.nama}</b><span className="m">Baik {x.baik} · rusak {x.rusak} · hilang {x.hilang}{x.standar != null ? ` · standar ${x.standar}` : ''}</span><span className="dash-list-arrow">↗</span></button>
              ))}
              {d.alat.belum_dicek > 0 && <button type="button" className="dash-inline-link" onClick={() => bukaDetail('Alat belum dicek', alat.filter((x) => !x.tanggal).map(ringkasAlat))}>{d.alat.belum_dicek} alat belum pernah dicek · detail ↗</button>}
            </div>
          </div>

          <div className="sect"><h2>Mitra &amp; dana</h2>{tautan('/pic/mitra-dana', 'Kelola mitra & dana')}</div>
          <div className="grid2" style={{ marginTop: 8 }}>
            <div className="card">
              <h3>Kolaborasi mitra ({d.mitra.jumlah})</h3>
              <button type="button" className="dash-inline-link" onClick={() => bukaDetail('Kolaborasi mitra', mitraPeriode.map(ringkasMitra), per.label, `Nilai kontribusi ${rp(d.mitra.nilai)}`)}>Nilai kontribusi: <b>{rp(d.mitra.nilai)}</b> · lihat detail ↗</button>
              {d.mitra_daftar.length === 0 && <div className="m">Belum ada kolaborasi pada periode ini.</div>}
              {d.mitra_daftar.map((m, i) => <button type="button" className="dash-list-button compact" key={i} onClick={() => bukaDetail(`Mitra · ${m.mitra}`, [ringkasMitra(m)])}><b>{m.mitra}</b><span className="m">{m.jenis || ''}{m.nilai ? ` · ${rp(m.nilai)}` : ''}</span><span className="dash-list-arrow">↗</span></button>)}
            </div>
            <div className="card">
              <h3>Dana per kategori (Rp)</h3>
              <Bars data={d.dana_kategori.map(([k, n]) => [k, Number(n)])} onSelect={(k, v) => {
                const rows = danaPeriode.filter((x) => (x.kategori || 'Lainnya') === k)
                bukaDetail(`Penggunaan dana · ${k}`, rows.map(ringkasDana), per.label, rp(v))
              }} />
              <button type="button" className="dash-inline-link" onClick={() => bukaDetail('Semua transaksi penggunaan dana', danaPeriode.map(ringkasDana), per.label, `${d.dana.transaksi} transaksi · total ${rp(d.dana.total)}`)}>{d.dana.transaksi} transaksi · total {rp(d.dana.total)} · lihat semua ↗</button>
            </div>
          </div>
        </>
      )}

      <div className="sect"><h2>Peta sebaran aset</h2>{tautan('/pic/aset', 'Kelola data aset')}</div>
      <div className="card" style={{ marginTop: 8 }}>
        {siap ? (
          <>
            <PetaSemua height={340} items={titik.map((x) => ({ id: x.id, lat: x.latitude, lng: x.longitude, title: x.nama, program: x.program, sub: `${x.kota || ''}${x.jumlah_pm ? ' - ' + x.jumlah_pm + ' PM' : ''}` }))} />
            <button type="button" className="dash-inline-link" onClick={() => bukaDetail('Aset dengan titik lokasi', titik.map(ringkasAsset), 'Daftar aset yang memiliki koordinat lokasi.', `${titik.length} dari ${A.length} aset`)}>{titik.length} dari {A.length} aset punya titik lokasi · lihat detail ↗</button>
            <div className="m" style={{ marginTop: 8 }}>{as ? `${as.ffc} FFC · ${as.buyd} BUYD · ${as.implementasi} sudah implementasi · ${as.baru} aset baru pada periode ini` : ''}</div>
          </>
        ) : <div className="m">Memuat…</div>}
      </div>

      <div className="sect"><h2>Aset baru {TAHUN}</h2></div>
      {siap && (
        <>
          <div className="grid2" style={{ marginTop: 8 }}>
            <div className="card"><h3>Baru vs lama</h3><Donut a={baru.length} b={A.length - baru.length} labelA="Aset baru" labelB="Aset lama" onSelect={(l) => l === 'Aset baru' ? detailKartu('aset-baru') : bukaDetail('Aset lama', A.filter((x) => !baru.some((b) => b.id === x.id)).map(ringkasAsset), 'Aset yang tidak termasuk kategori aset baru tahun berjalan.', `${A.length - baru.length} aset lama`)} /></div>
            <div className="card"><h3>Per program</h3><Bars data={count(baru, (x) => x.program || 'Belum dikategorikan')} onSelect={(program) => bukaDetail(`Aset baru · ${program}`, baru.filter((x) => (x.program || 'Belum dikategorikan') === program).map(ringkasAsset))} /></div>
            <div className="card"><h3>Per kota (6 teratas)</h3><Bars data={count(baru, (x) => x.kota).slice(0, 6)} onSelect={(kota) => bukaDetail(`Aset baru · ${kota}`, baru.filter((x) => (x.kota || '-') === kota).map(ringkasAsset))} /></div>
          </div>
          <div className="card">
            <h3>Aset terbaru</h3>
            {terbaru.length === 0 && <div className="m">Belum ada aset baru.</div>}
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))' }}>
              {terbaru.map((x) => (
                <button type="button" className="acard acard-click" key={x.id} onClick={() => bukaDetail(`Profil aset · ${x.nama}`, [ringkasAsset(x), { title: 'Alamat', note: x.alamat || '-' }, { title: 'Kondisi', note: x.kondisi || '-' }, { title: 'Kebutuhan', note: x.kebutuhan || '-' }, { title: 'Story', note: x.story || '-' }])}>
                  {x.foto_urls?.[0] ? <img src={x.foto_urls[0]} alt={x.nama} /> : <span className="ph">🏠</span>}
                  <span><b>{x.nama}</b><span className="m" style={{ display: 'block' }}>{x.kota || '-'} {x.program && <span className={`tag ${x.program}`}>{x.program}</span>}</span></span><span className="sp"/><span>↗</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
      <DetailInfografis detail={detail} onClose={() => setDetail(null)} />
    </>
  )
}
