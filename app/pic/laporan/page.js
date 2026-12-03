'use client'
import { useEffect, useMemo, useState } from 'react'
import { useTable } from '@/lib/useTable'
import { supabase } from '@/lib/supabase'
import { iso, fmt, hariKeMinggu, RENTANG_MINGGU } from '@/lib/util'
import { buatRekap, hitungRekap, excelRekapLengkap } from '@/lib/rekap'
import { excelJadwal } from '@/lib/ekspor'
import TombolUnduh from '@/components/TombolUnduh'
import LaporanMitraDana from '@/components/LaporanMitraDana'
import LaporanDokumentasi from '@/components/LaporanDokumentasi'
import LaporanKegiatan from '@/components/LaporanKegiatan'
import LaporanEmail from '@/components/LaporanEmail'
import Bars from '@/components/Bars'

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const fmtTgl = (d) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })

export default function LaporanPage() {
  const { rows: jadwal, error } = useTable('jadwal_aksi', { order: 'tanggal' })
  const { rows: aset } = useTable('aset')
  const { rows: pengajuan } = useTable('pengajuan')
  const { rows: tugas } = useTable('tugas')
  const { rows: kolaborasi } = useTable('kolaborasi', { order: 'tanggal' })
  const { rows: dana } = useTable('penggunaan_dana', { order: 'tanggal' })
  const { rows: alat } = useTable('alat')
  const { rows: opname } = useTable('opname', { order: 'tanggal' })
  const { rows: impl, error: implError } = useTable('implementasi_aset', { order: 'tanggal' })
  const now = new Date()
  const [jenis, setJenis] = useState('mingguan')
  const [tgl, setTgl] = useState(iso(now))
  const [bln, setBln] = useState(now.getMonth())
  const [thn, setThn] = useState(now.getFullYear())
  const [pilihKeg, setPilihKeg] = useState(new Set())
  const [sem, setSem] = useState(now.getMonth() < 6 ? 0 : 1)
  const [kendalaManual, setKendalaManual] = useState('')
  const [picId, setPicId] = useState(null)
  const [catatanLoading, setCatatanLoading] = useState(true)
  const [catatanSaving, setCatatanSaving] = useState(false)
  const [catatanStatus, setCatatanStatus] = useState('')
  const tahunOptions = useMemo(() => {
    const opsi = new Set([now.getFullYear() - 2, now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1])
    const tambahTahun = (nilai) => {
      const tahun = Number(String(nilai || '').slice(0, 4))
      if (Number.isInteger(tahun) && tahun >= 2000 && tahun <= 2100) opsi.add(tahun)
    }
    impl.forEach((x) => tambahTahun(x.tanggal))
    jadwal.forEach((x) => tambahTahun(x.tanggal))
    aset.forEach((x) => { tambahTahun(x.tahun_aset); tambahTahun(x.dibuat_pada) })
    return [...opsi].sort((a, b) => a - b)
  }, [impl, jadwal, aset, now.getFullYear()])

  const periode = useMemo(() => {
    if (jenis === 'mingguan') {
      const [y, m, d] = (tgl || iso(now)).split('-').map(Number)
      const dt = new Date(y, m - 1, d)
      const s = new Date(y, m - 1, d - hariKeMinggu(dt.getDay()))
      const e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6)
      return { mulai: iso(s), akhir: iso(e), label: `${fmtTgl(s)} - ${fmtTgl(e)}` }
    }
    if (jenis === 'semester') return { mulai: iso(new Date(thn, sem * 6, 1)), akhir: iso(new Date(thn, sem * 6 + 6, 0)), label: `Semester ${sem + 1} ${thn} (${BULAN[sem * 6]} - ${BULAN[sem * 6 + 5]})` }
    if (jenis === 'tahunan') return { mulai: iso(new Date(thn, 0, 1)), akhir: iso(new Date(thn, 12, 0)), label: `Tahun ${thn}` }
    return { mulai: iso(new Date(thn, bln, 1)), akhir: iso(new Date(thn, bln + 1, 0)), label: `${BULAN[bln]} ${thn}` }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jenis, tgl, bln, thn, sem])

  // Catatan manual disimpan terpisah per akun PIC dan periode laporan.
  // Dengan begitu, catatan tidak perlu dikaitkan dengan satu jadwal aksi tertentu.
  useEffect(() => {
    let aktif = true
    async function muatCatatan() {
      setCatatanLoading(true)
      setCatatanStatus('')
      setKendalaManual('')
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (!aktif) return
      if (authError || !authData?.user?.id) {
        setPicId(null)
        setKendalaManual('')
        setCatatanStatus('Sesi login tidak ditemukan. Silakan masuk kembali.')
        setCatatanLoading(false)
        return
      }
      const uid = authData.user.id
      setPicId(uid)
      const { data, error: loadError } = await supabase
        .from('laporan_pic_catatan')
        .select('kendala_lainnya')
        .eq('pic_id', uid)
        .eq('jenis_periode', jenis)
        .eq('periode_mulai', periode.mulai)
        .eq('periode_akhir', periode.akhir)
        .maybeSingle()
      if (!aktif) return
      if (loadError) {
        setCatatanStatus(/laporan_pic_catatan|permission|schema cache|relation/i.test(loadError.message)
          ? 'Catatan manual belum dapat dibaca. Jalankan file migrasi_v19.sql di Supabase > SQL Editor.'
          : `Gagal memuat catatan: ${loadError.message}`)
      } else {
        setKendalaManual(data?.kendala_lainnya || '')
      }
      setCatatanLoading(false)
    }
    muatCatatan()
    return () => { aktif = false }
  }, [jenis, periode.mulai, periode.akhir])

  async function simpanCatatan() {
    if (!picId) {
      setCatatanStatus('Sesi login tidak ditemukan. Silakan masuk kembali.')
      return
    }
    setCatatanSaving(true)
    setCatatanStatus('')
    try {
      const { error: saveError } = await supabase.from('laporan_pic_catatan').upsert({
        pic_id: picId,
        jenis_periode: jenis,
        periode_mulai: periode.mulai,
        periode_akhir: periode.akhir,
        kendala_lainnya: kendalaManual.trim(),
        updated_at: new Date().toISOString(),
      }, { onConflict: 'pic_id,jenis_periode,periode_mulai,periode_akhir' })
      if (saveError) {
        setCatatanStatus(/laporan_pic_catatan|permission|schema cache|relation/i.test(saveError.message)
          ? 'Belum tersimpan. Jalankan file migrasi_v19.sql di Supabase > SQL Editor, lalu muat ulang halaman.'
          : `Gagal menyimpan: ${saveError.message}`)
      } else {
        setCatatanStatus('Catatan berhasil disimpan untuk periode ini.')
      }
    } catch (e) {
      setCatatanStatus(`Gagal menyimpan catatan: ${e?.message || 'Terjadi kesalahan.'}`)
    } finally {
      setCatatanSaving(false)
    }
  }

  const st = hitungRekap({ jenis, ...periode, jadwal, aset, pengajuan, tugas, impl })
  const kpiLain = [['Aksi terkendala', st.kendala.length], ['FFC', st.ffc.length], ['BUYD', st.buyd.length], ['Total beras (kg)', fmt(st.kg)],
    ['Aset baru (periode)', st.asetBaru.length], ['Total aset', st.totalAset], ['To-do selesai', st.tugasStat.selesai], ['To-do terlambat', st.tugasStat.terlambat]]
  const nProg = Math.max(1, st.ffc.length + st.buyd.length)
  const data = { jenis, ...periode, jadwal, aset, pengajuan, tugas, impl, kolaborasi, dana, alat, opname, kendalaManual, kegiatan: st.aksi.filter((j) => pilihKeg.has(j.id)) }

  return (
    <>
      <header className="report-heading">
        <div><h1>Laporan &amp; Rekap</h1><div className="m">Pantau capaian program dan susun laporan sesuai periode.</div></div>
        <span className="report-period-pill">{periode.label}</span>
      </header>
      {error && <div className="err">{error}</div>}
      {implError && <div className="err">Riwayat Data Aset belum dapat dimuat: {implError}. Periksa akses tabel implementasi_aset dan migrasi_v13.sql.</div>}
      <div className="card report-card">
        <div className="report-filter-title"><b>Periode laporan</b><span className="m">Pilih rentang waktu untuk memperbarui seluruh rekap.</span></div>
        <div className="f report-filter-row" style={{ margin: 0 }}>
          <select value={jenis} onChange={(e) => setJenis(e.target.value)} aria-label="Jenis laporan">
            <option value="mingguan">Mingguan ({RENTANG_MINGGU})</option><option value="bulanan">Bulanan</option><option value="semester">Per 6 bulan</option><option value="tahunan">Tahunan</option>
          </select>
          {jenis === 'mingguan' ? (
            <input type="date" value={tgl} onChange={(e) => setTgl(e.target.value)} aria-label="Tanggal dalam minggu yang dipilih" />
          ) : (
            <>
              {jenis === 'bulanan' && <select value={bln} onChange={(e) => setBln(Number(e.target.value))}>{BULAN.map((b, i) => <option key={b} value={i}>{b}</option>)}</select>}
              {jenis === 'semester' && <select value={sem} onChange={(e) => setSem(Number(e.target.value))}><option value={0}>Semester 1 (Jan-Jun)</option><option value={1}>Semester 2 (Jul-Des)</option></select>}
              <select value={thn} onChange={(e) => setThn(Number(e.target.value))}>{tahunOptions.map((y) => <option key={y}>{y}</option>)}</select>
            </>
          )}
        </div>

        <div className="hero report-hero">
          <div className="hg">
            <div><b>{st.terlaksana}<small style={{ fontSize: 14, opacity: .85 }}> / {st.aksi.length}</small></b><span>Aksi terlaksana</span></div>
            <div><b>{fmt(st.porsi)}</b><span>Porsi tersalurkan</span></div>
            <div><b>{fmt(st.pm)}</b><span>Penerima manfaat</span></div>
            <div><b>{st.relawan.length}</b><span>Relawan terlibat</span></div>
          </div>
          <div className="split" title={`FFC ${st.ffc.length} · BUYD ${st.buyd.length}`}>
            <i style={{ width: `${(st.ffc.length / nProg) * 100}%`, background: '#fff' }} /><i style={{ width: `${(st.buyd.length / nProg) * 100}%`, background: '#ffd89a' }} />
          </div>
          <span>■ FFC {st.ffc.length} &nbsp; <span style={{ color: '#ffd89a' }}>■</span> BUYD {st.buyd.length}</span>
        </div>
        <details className="m"><summary style={{ cursor: 'pointer' }}>Angka lainnya</summary>
          <div className="grid" style={{ marginTop: 8 }}>{kpiLain.map(([n, v]) => <div className="card kpi" key={n}><b>{v}</b><span>{n}</span></div>)}</div>
        </details>

        <section className="card report-asset-recap" aria-labelledby="report-asset-recap-title">
          <div className="report-filter-title">
            <b id="report-asset-recap-title">Rekap Aktivitas Data Aset</b>
            <span className="m">Dihitung dari riwayat implementasi (manual/impor lama) dan Jadwal Aksi berstatus terlaksana yang terhubung ke aset, berdasarkan tanggal kegiatan.</span>
          </div>
          <div className="grid" style={{ marginTop: 8 }}>
            <div className="card kpi"><b>{fmt(st.rekapAset.jumlahRiwayat)}</b><span>Aktivitas aset</span></div>
            <div className="card kpi"><b>{fmt(st.rekapAset.jumlahAsetTerlibat)}</b><span>Aset yang memiliki riwayat</span></div>
            <div className="card kpi"><b>{fmt(st.rekapAset.totalPm)}</b><span>Akumulasi penerima manfaat</span></div>
          </div>
          <div className="report-asset-trend-head">
            <b>{jenis === 'tahunan' ? `Tren Januari–Desember ${thn}` : jenis === 'semester' ? `Tren 6 bulan · ${periode.label}` : jenis === 'bulanan' ? `Tren mingguan · ${periode.label}` : `Tren harian · ${periode.label}`}</b>
            <span className="m">Bulan tanpa riwayat tetap ditampilkan sebagai 0.</span>
          </div>
          <Bars data={st.rekapAset.tren} />
          {st.rekapAset.jumlahRiwayat === 0 && <div className="m report-asset-empty">Belum ada aktivitas aset bertanggal pada periode ini. Pastikan riwayat dan data lama sudah tercatat pada Data Aset.</div>}
          <div className="report-asset-units">
            <b>Aktivitas per program</b>
            <div className="f" style={{ marginBottom: 8 }}>
              {st.rekapAset.perProgram.map(([program, total]) => <span className="report-asset-unit" key={program}>{program}: {fmt(total)}</span>)}
            </div>
            {st.rekapAset.bantuanPerSatuan.length > 0 && <>
              <b>Total bantuan berdasarkan satuan</b>
              <div className="f" style={{ marginBottom: 0 }}>
                {st.rekapAset.bantuanPerSatuan.map(([satuan, total]) => <span className="report-asset-unit" key={satuan}>{fmt(total)} {satuan}</span>)}
              </div>
            </>}
          </div>
          <div className="m report-asset-foot">Sumber: Riwayat Implementasi Aset dan Jadwal Aksi terlaksana yang terhubung ke aset. Arsip data lama tanpa tanggal tetap tersimpan, tetapi tidak masuk grafik kalender.</div>
        </section>

        <section className="card report-manual-note" aria-labelledby="report-manual-note-title">
          <div className="report-manual-note-head">
            <div>
              <h2 id="report-manual-note-title">Kendala Lainnya (Catatan Manual PIC)</h2>
              <p className="m">Tulis kendala umum atau kondisi lapangan yang belum tercatat pada rincian kegiatan. Kolom ini berada langsung di halaman Laporan PIC dan disimpan untuk periode yang dipilih.</p>
            </div>
            <span className="report-manual-period">{periode.label}</span>
          </div>
          <label htmlFor="kendala-manual-pic">Tuliskan kendala lainnya</label>
          <textarea
            id="kendala-manual-pic"
            rows={5}
            maxLength={5000}
            value={kendalaManual}
            onChange={(e) => { setKendalaManual(e.target.value); setCatatanStatus('Ada perubahan yang belum disimpan.') }}
            disabled={catatanLoading || !picId}
            placeholder="Tuliskan kendala lain yang dialami selama periode ini. Contoh: keterbatasan personel, perubahan kondisi lapangan, koordinasi dengan pihak terkait, hambatan distribusi, atau hal lain yang perlu diketahui manajemen."
          />
          <div className="report-manual-foot">
            <span className="m">{kendalaManual.length}/5000 karakter · Tersimpan terpisah untuk setiap periode laporan.</span>
            <button type="button" onClick={simpanCatatan} disabled={catatanLoading || catatanSaving || !picId}>
              {catatanLoading ? 'Memuat…' : catatanSaving ? 'Menyimpan…' : 'Simpan catatan'}
            </button>
          </div>
          {catatanStatus && <div className={catatanStatus.includes('berhasil') ? 'report-manual-success' : 'report-manual-status'} role="status">{catatanStatus}</div>}
        </section>

        <div className="report-export">
          <div><b>Ekspor laporan</b><div className="m">Unduh untuk presentasi, pengolahan data, atau pengiriman.</div></div>
          <div className="f report-export-actions" style={{ marginTop: 0 }}>
          <TombolUnduh className="" label="⬇ PowerPoint" onRun={() => buatRekap(data)} />
          <details className="menu-o"><summary><span className="btn-line" style={{ cursor: 'pointer' }}>⬇ Excel ▾</span></summary>
            <div className="pop">
              <TombolUnduh label="Excel lengkap" onRun={() => excelRekapLengkap(data)} />
              <TombolUnduh label="Daftar aksi saja" onRun={() => excelJadwal(st.aksi, `Aksi_${jenis}_${periode.mulai}.xlsx`)} />
            </div>
          </details>
          <LaporanEmail st={st} jenis={jenis} label={periode.label} kendalaManual={kendalaManual} />
          </div>
        </div>
        <div className="m report-note">PowerPoint mencakup ringkasan, tren aksi, rekap riwayat Data Aset, kendala kegiatan, catatan manual PIC, relawan, tindak lanjut, aset, mitra, dana, stok alat, dan dokumentasi yang dipilih.</div>
      </div>

      <details className="lipat" open>
        <summary><span>📸 Dokumentasi kegiatan <span className="m">({pilihKeg.size} dipilih)</span></span></summary>
        <div className="isi"><LaporanKegiatan aksi={st.aksi} label={periode.label} pilih={pilihKeg} setPilih={setPilihKeg} /></div>
      </details>
      <details className="lipat">
        <summary><span>🏠 Dokumentasi per aset</span></summary>
        <div className="isi"><LaporanDokumentasi aset={aset} jadwal={jadwal} impl={impl} mulai={periode.mulai} akhir={periode.akhir} label={periode.label} /></div>
      </details>
      <details className="lipat">
        <summary><span>🤝 Mitra &amp; dana</span></summary>
        <div className="isi"><LaporanMitraDana mulai={periode.mulai} akhir={periode.akhir} label={periode.label} /></div>
      </details>
    </>
  )
}
