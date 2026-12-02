'use client'
import Link from 'next/link'
import { fmt, sum, count, iso, porsiOf, kgOf, statusAksi, STATUS_LABEL, TAHUN, RENTANG_MINGGU } from '@/lib/util'
import { STATUS_TUGAS, URUT_STATUS } from '@/lib/tugas'
import { rp, tglPendek, tren } from '@/lib/dashboard'
import { LABEL_TAHAP } from '@/lib/checklist'
import Bars from '@/components/Bars'
import Donut from '@/components/Donut'
import PetaSemua from '@/components/PetaSemua'
import KartuRingkasan from '@/components/KartuRingkasan'

// Isi dashboard yang sama untuk PIC (mode="pic") dan leaders (mode="leader").
// Hanya menampilkan data. Tautan ke halaman kelola hanya muncul di mode PIC; leaders tidak punya tombol ubah apa pun.
//  d      : ringkasan periode dari data_leader (null saat dimuat)
//  aset   : daftar aset (null saat dimuat); jadwal : daftar jadwal aksi (null saat dimuat)
//  unduh  : tombol tambahan di kartu periode (dipakai leaders untuk unduh PPT / Excel)
export default function DashboardTerpadu({ mode = 'leader', jenis, onJenis, off, onOff, per, d, err, aset, jadwal, errSumber, unduh }) {
  const pic = mode === 'pic'
  const tautan = (href, teks) => (pic ? <Link href={href}>{teks}</Link> : null)
  const siap = Array.isArray(aset) && Array.isArray(jadwal)
  const A = aset || [], J = jadwal || []

  const hari = iso(new Date())
  const jadBulan = J.filter((j) => (j.tanggal || '').startsWith(hari.slice(0, 7)))
  const mendatang = J.filter((j) => statusAksi(j) === 'terjadwal' && j.tanggal >= hari).sort((x, y) => x.tanggal.localeCompare(y.tanggal)).slice(0, 5)
  const baru = A.filter((a) => a.tahun_aset === TAHUN || a.dari_pengajuan)
  const terbaru = [...baru].sort((x, y) => y.id - x.id).slice(0, 6)
  const titik = A.filter((a) => a.latitude != null && a.longitude != null)

  const bottleneck = J.filter((j) => (j.tanggal || '') >= per.mulai && (j.tanggal || '') <= per.akhir && (String(j.bottleneck || '').trim() || j.bottleneck_tahap)).sort((x, y) => y.tanggal.localeCompare(x.tanggal))
  const as = d?.aset, a = d?.aksi
  const kpi = d ? [
    ['Aksi terlaksana', `${a.terlaksana} / ${a.total}`], ['Aksi terkendala', a.terkendala, a.terkendala ? 'var(--r)' : undefined],
    ['Total porsi (FFC)', fmt(a.porsi)], ['Beras (kg, BUYD)', fmt(a.kg)], ['Dana digunakan', rp(d.dana.total)], ['Mitra terlibat', d.mitra.unik],
  ] : []

  return (
    <>
      <div className="card">
        <div className="f" style={{ margin: 0 }}>
          <select value={jenis} onChange={(e) => onJenis(e.target.value)} aria-label="Jenis periode">
            <option value="mingguan">Mingguan ({RENTANG_MINGGU})</option><option value="bulanan">Bulanan</option>
            <option value="semester">Per 6 bulan</option><option value="tahunan">Tahunan</option>
          </select>
          <button className="sec" onClick={() => onOff((o) => o - 1)} aria-label="Periode sebelumnya">◀</button>
          <b style={{ flex: '1 1 auto', textAlign: 'center' }}>{per.label}</b>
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
          aksiTerlaksana={jadBulan.filter((j) => statusAksi(j) === 'terlaksana').length} />
      ) : <div className="card m">Memuat…</div>}

      <div className="sect"><h2>Ringkasan periode · {per.label}</h2></div>
      {err && <div className="err card">{err}</div>}
      {!d && !err && <div className="card m">Memuat…</div>}
      {d && (
        <>
          <div className="grid" style={{ marginTop: 8 }}>
            {kpi.map(([n, v, w]) => <div className="card kpi" key={n} style={{ marginTop: 0 }}><b style={w ? { color: w } : undefined}>{v}</b><span>{n}</span></div>)}
          </div>
          <div className="grid2">
            <div className="card"><h3>Tren aksi</h3><Bars data={tren(jenis, per.mulai, d.per_tanggal)} /></div>
            <div className="card"><h3>Aksi per kota (8 teratas)</h3><Bars data={d.per_kota} /></div>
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
                  <div className="card kpi" style={{ marginTop: 0, padding: 10 }} key={s}>
                    <b style={{ fontSize: 22 }}>{d.tugas[s]}</b><span>{STATUS_TUGAS[s]}{s === 'selesai' ? ' (periode ini)' : ''}</span>
                  </div>))}
              </div>
              <div className="m" style={{ marginTop: 8 }}>{d.tugas.terlambat} to-do terlambat</div>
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
              <div className="acard" key={j.id} style={{ marginTop: 10 }}>
                <div className="dbadge"><b>{t.getDate()}</b><small>{t.toLocaleDateString('id-ID', { month: 'short' })}</small></div>
                <div><b>{j.lokasi}</b> <span className={`tag ${j.program}`}>{j.program}</span>
                  <div className="m">{j.kota}{j.jumlah_bantuan ? ` · ${j.jumlah_bantuan} ${j.satuan || ''}` : ''}</div></div>
              </div>)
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
                <div className="row" key={i} style={{ display: 'block' }}>
                  <b>{k.lokasi}</b> <span className="m">{tglPendek(k.tanggal)}{k.kota ? ` · ${k.kota}` : ''}</span>
                  <div className="m">{STATUS_LABEL[k.status] || k.status}{k.kategori ? ` · ${k.kategori}` : ''}{k.alasan ? ` - ${k.alasan}` : ''}</div>
                </div>
              ))}
            </div>
            <div className="card">
              <h3>To-do terlambat ({d.tugas.terlambat})</h3>
              {d.tugas_terlambat.length === 0 && <div className="ok">✅ Tidak ada to-do terlambat.</div>}
              {d.tugas_terlambat.map((t, i) => (
                <div className="row" key={i} style={{ display: 'block' }}><b>{t.judul}</b><div className="m">{t.pj || 'Tanpa PJ'} · tenggat {tglPendek(t.tenggat)}</div></div>
              ))}
              <div className="m" style={{ marginTop: 8 }}>Sedang dikerjakan {d.tugas.proses} · menunggu {d.tugas.menunggu} · selesai pada periode {d.tugas.selesai}</div>
            </div>
            <div className="card">
              <h3>Bottleneck &amp; kendala lainnya ({bottleneck.length})</h3>
              {bottleneck.length === 0 && <div className="ok">✅ Tidak ada bottleneck tercatat pada periode ini.</div>}
              {bottleneck.slice(0, 6).map((j) => (
                <div className="row" key={j.id} style={{ display: 'block' }}>
                  <b>{j.lokasi}</b> <span className="m">{tglPendek(j.tanggal)}{j.kota ? ` · ${j.kota}` : ''}</span>
                  <div className="m">{j.bottleneck_tahap ? `Tahap ${LABEL_TAHAP[j.bottleneck_tahap] || 'lainnya'}` : ''}{j.bottleneck_tahap && j.bottleneck ? ' - ' : ''}{j.bottleneck}</div>
                </div>
              ))}
              {bottleneck.length > 6 && <div className="m" style={{ marginTop: 8 }}>+{bottleneck.length - 6} lainnya (lihat laporan)</div>}
            </div>
            <div className="card">
              <div className="f" style={{ justifyContent: 'space-between', margin: 0 }}><h3 style={{ margin: 0 }}>Stok alat ({d.alat.perhatian} perlu perhatian)</h3>{tautan('/pic/opname', 'Buka stok')}</div>
              {d.alat_perhatian.length === 0 && <div className="ok" style={{ marginTop: 8 }}>✅ Semua alat yang dicek dalam kondisi aman.</div>}
              {d.alat_perhatian.map((x, i) => (
                <div className="row" key={i} style={{ display: 'block' }}><b>{x.nama}</b><div className="m">Baik {x.baik} · rusak {x.rusak} · hilang {x.hilang}{x.standar != null ? ` · standar ${x.standar}` : ''}</div></div>
              ))}
              {d.alat.belum_dicek > 0 && <div className="m" style={{ marginTop: 8 }}>{d.alat.belum_dicek} alat belum pernah dicek</div>}
            </div>
          </div>

          <div className="sect"><h2>Mitra &amp; dana</h2>{tautan('/pic/mitra-dana', 'Kelola mitra & dana')}</div>
          <div className="grid2" style={{ marginTop: 8 }}>
            <div className="card">
              <h3>Kolaborasi mitra ({d.mitra.jumlah})</h3>
              <div className="m">Nilai kontribusi: <b>{rp(d.mitra.nilai)}</b></div>
              {d.mitra_daftar.length === 0 && <div className="m">Belum ada kolaborasi pada periode ini.</div>}
              {d.mitra_daftar.map((m, i) => <div className="row" key={i}><b>{m.mitra}</b>&nbsp;<span className="m">{m.jenis || ''}{m.nilai ? ` · ${rp(m.nilai)}` : ''}</span></div>)}
            </div>
            <div className="card">
              <h3>Dana per kategori (Rp)</h3>
              <Bars data={d.dana_kategori.map(([k, n]) => [k, Number(n)])} />
              <div className="m" style={{ marginTop: 8 }}>{d.dana.transaksi} transaksi · total {rp(d.dana.total)}</div>
            </div>
          </div>
        </>
      )}

      <div className="sect"><h2>Peta sebaran aset</h2>{tautan('/pic/aset', 'Kelola data aset')}</div>
      <div className="card" style={{ marginTop: 8 }}>
        {siap ? (
          <>
            <PetaSemua height={340} items={titik.map((x) => ({ id: x.id, lat: x.latitude, lng: x.longitude, title: x.nama, program: x.program, sub: `${x.kota || ''}${x.jumlah_pm ? ' - ' + x.jumlah_pm + ' PM' : ''}` }))} />
            <div className="m" style={{ marginTop: 8 }}>
              {titik.length} dari {A.length} aset punya titik lokasi
              {as ? ` · ${as.ffc} FFC · ${as.buyd} BUYD · ${as.implementasi} sudah implementasi · ${as.baru} aset baru pada periode ini` : ''}
            </div>
          </>
        ) : <div className="m">Memuat…</div>}
      </div>

      <div className="sect"><h2>Aset baru {TAHUN}</h2></div>
      {siap && (
        <>
          <div className="grid2" style={{ marginTop: 8 }}>
            <div className="card"><h3>Baru vs lama</h3><Donut a={baru.length} b={A.length - baru.length} labelA="Aset baru" labelB="Aset lama" /></div>
            <div className="card"><h3>Per program</h3><Bars data={count(baru, (x) => x.program || 'Belum dikategorikan')} /></div>
            <div className="card"><h3>Per kota (6 teratas)</h3><Bars data={count(baru, (x) => x.kota).slice(0, 6)} /></div>
          </div>
          <div className="card">
            <h3>Aset terbaru</h3>
            {terbaru.length === 0 && <div className="m">Belum ada aset baru.</div>}
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))' }}>
              {terbaru.map((x) => (
                <div className="acard" key={x.id}>
                  {x.foto_urls?.[0] ? <img src={x.foto_urls[0]} alt={x.nama} /> : <div className="ph">🏠</div>}
                  <div>
                    <b>{x.nama}</b>
                    <div className="m">{x.kota || '-'} {x.program && <span className={`tag ${x.program}`}>{x.program}</span>}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  )
}
