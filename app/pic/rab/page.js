'use client'
import Link from 'next/link'
import GoogleSheetsConnect from '@/components/GoogleSheetsConnect'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useTable } from '@/lib/useTable'
import { fmt } from '@/lib/util'
import { eksporRABExcel } from '@/lib/rabExport'
import { hariTanggal, nilaiItem, rentangBulan, rupiah, templateRABDefault } from '@/lib/rab'

const bulanSaatIni = () => {
  const n = new Date()
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`
}
const awalOperasional = (kategori = 'Operasional lainnya') => ({
  data_tambahan: {}, jenis: 'operasional', uraian: kategori, kota: '', tanggal: '', qty: 1, frekuensi: 1,
  satuan: kategori === 'BBM' ? 'liter' : kategori === 'Tol' ? 'kendaraan/perjalanan' : 'paket',
  harga_satuan: 0, keterangan: '', metode_estimasi: 'manual',
  parameter: { jarak_km: 0, kendaraan: 1, perjalanan: 1, efisiensi_km_liter: 10, harga_bbm: 0, tarif_tol: 0 },
})
const angka = (v) => Number(v || 0)
const bulanNama = (ym) => {
  if (!ym) return ''
  const [y,m] = ym.split('-').map(Number)
  return new Date(y,m-1,1).toLocaleDateString('id-ID',{month:'long',year:'numeric'})
}

export default function RABPage() {
  const { rows: jadwal, reload: reloadJadwal, error: errJadwal } = useTable('jadwal_aksi', { order: 'tanggal' })
  const { rows: dokumen, reload: reloadDokumen, error: errDokumen } = useTable('rab_dokumen', { order: 'dibuat_pada', asc: false })
  const { rows: items, reload: reloadItems, error: errItems } = useTable('rab_item', { order: 'urutan' })
  const { rows: templates, reload: reloadTemplates, error: errTemplates } = useTable('dokumen_template', { order: 'tahun_berlaku', asc: false })
  const { rows: dokumenLPD } = useTable('lpd_dokumen', { order: 'dibuat_pada', asc: false })
  const { rows: penerimaan, reload: reloadPenerimaan, error: errPenerimaan } = useTable('rab_penerimaan_dana', { order: 'tanggal_masuk', asc: false })
  const { rows: penggunaan } = useTable('penggunaan_dana', { order: 'tanggal', asc: false })
  const [program, setProgram] = useState('FFC')
  const [bulan, setBulan] = useState(bulanSaatIni)
  const [selectedId, setSelectedId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [header, setHeader] = useState({})
  const [editor, setEditor] = useState(null)
  const [draft, setDraft] = useState(null)
  const [receipt, setReceipt] = useState({ tanggal_masuk: new Date().toISOString().slice(0,10), nominal: '', sumber_dana: '', keterangan: '' })
  const [receiptBusy, setReceiptBusy] = useState(false)

  const aktif = useMemo(() => dokumen.find((d) => String(d.id) === String(selectedId)) || null, [dokumen, selectedId])
  const itemsAktif = useMemo(() => items.filter((x) => String(x.rab_id) === String(selectedId)).sort((a,b) => a.jenis.localeCompare(b.jenis) || String(a.tanggal || '').localeCompare(String(b.tanggal || '')) || a.urutan - b.urutan || a.id - b.id), [items, selectedId])
  const itemImpl = itemsAktif.filter((x) => x.jenis === 'implementasi')
  const itemOps = itemsAktif.filter((x) => x.jenis === 'operasional')
  const totalImpl = itemImpl.reduce((s,x) => s + nilaiItem(x), 0)
  const totalPM = itemImpl.reduce((s,x) => s + (Number(x.jumlah_pm) || 0), 0)
  const totalOps = itemOps.reduce((s,x) => s + nilaiItem(x), 0)
  const total = totalImpl + totalOps
  const belumHarga = itemImpl.filter((x) => !Number(x.harga_satuan)).length
  const periode = rentangBulan(bulan)
  const jadwalCocok = jadwal.filter((j) => j.program === program && j.tanggal >= periode.mulai && j.tanggal <= periode.akhir && j.status_aksi !== 'dibatalkan')
  const dokumenProgram = dokumen.filter((d) => d.program === program).sort((a,b) => String(b.periode_mulai).localeCompare(String(a.periode_mulai)) || b.id - a.id)
  const templateAktif = templates.find((t) => t.jenis_dokumen === 'RAB' && t.program === program && Number(t.tahun_berlaku) === Number(bulan.slice(0,4)) && t.aktif)
  const terkunci = aktif?.status === 'final'
  const totalMasuk = penerimaan.filter((x) => String(x.rab_id) === String(selectedId)).reduce((n,x) => n + Number(x.nominal || 0), 0)
  const totalAktualTerpakai = penggunaan.filter((x) => String(x.rab_id) === String(selectedId)).reduce((n,x) => n + Number(x.jumlah || 0), 0)
  const sisaKas = totalMasuk - totalAktualTerpakai
  const biayaBelumTertaut = penggunaan.filter((x) => !x.rab_id && String(x.program || '').toUpperCase() === String(aktif?.program || '').toUpperCase() && x.tanggal >= (aktif?.periode_mulai || '9999-12-31') && x.tanggal <= (aktif?.periode_akhir || '0001-01-01')).length

  async function simpanPenerimaan(e) {
    e.preventDefault()
    if (!aktif || !receipt.nominal || Number(receipt.nominal) <= 0) return setError('Nominal dana masuk harus lebih dari nol.')
    setReceiptBusy(true); setError(''); setInfo('')
    const { error: saveError } = await supabase.from('rab_penerimaan_dana').insert({ rab_id: aktif.id, tanggal_masuk: receipt.tanggal_masuk, nominal: Number(receipt.nominal), sumber_dana: receipt.sumber_dana.trim() || null, keterangan: receipt.keterangan.trim() || null })
    setReceiptBusy(false)
    if (saveError) return setError(saveError.message)
    setReceipt({ tanggal_masuk: new Date().toISOString().slice(0,10), nominal: '', sumber_dana: '', keterangan: '' })
    await reloadPenerimaan(); setInfo('Dana masuk berhasil dicatat pada RAB ini.')
  }

  async function hapusPenerimaan(row) {
    if (!confirm('Hapus catatan dana masuk ini? Tindakan ini mengubah saldo aktual RAB.')) return
    const { error: deleteError } = await supabase.from('rab_penerimaan_dana').delete().eq('id', row.id)
    if (deleteError) return setError(deleteError.message)
    await reloadPenerimaan(); setInfo('Catatan dana masuk dihapus.')
  }

  useEffect(() => {
    if (!aktif) { setHeader({}); return }
    setHeader({ judul: aktif.judul || '', lokasi: aktif.lokasi || '', sumber_dana: aktif.sumber_dana || '', nilai_spt: aktif.nilai_spt ?? '', catatan: aktif.catatan || '', status: aktif.status || 'draft', data_tambahan: aktif.data_tambahan || {} })
    setProgram(aktif.program)
    setBulan(String(aktif.periode_mulai || '').slice(0,7) || bulanSaatIni())
  }, [selectedId, aktif?.id])

  useEffect(() => {
    if (!editor) { setDraft(null); return }
    setDraft({ ...editor, parameter: { ...(editor.parameter || {}) } })
  }, [editor])

  async function buatRAB() {
    setError(''); setInfo('')
    if (!jadwalCocok.length) return setError(`Tidak ada jadwal ${program} pada ${periode.nama}. Tambahkan Jadwal Aksi terlebih dahulu.`)
    const existingAny = dokumen.find((d) => d.program === program && d.periode_mulai === periode.mulai && d.periode_akhir === periode.akhir)
    if (existingAny?.status === 'final') return setError("RAB periode ini sudah final. Buka dokumen tersebut dari Daftar RAB, lalu gunakan tombol 'Buat revisi' agar perubahan tetap memiliki riwayat.")
    const existing = existingAny
    setBusy(true)
    try {
      if (existing) {
        const { data, error: syncErr } = await supabase.rpc('rab_sinkron_jadwal', { p_rab_id: existing.id })
        if (syncErr) throw syncErr
        setSelectedId(existing.id)
        await Promise.all([reloadDokumen(), reloadItems()])
        setInfo(`RAB yang sudah ada dibuka. ${data?.disinkronkan || 0} jadwal ditambahkan atau diperbarui.`)
        return
      }
      const [tahun] = bulan.split('-')
      const template = templateAktif || templateRABDefault(program, Number(tahun))
      const lokasi = [...new Set(jadwalCocok.map((j) => j.kota).filter(Boolean))].join(' - ')
      const sumber = [...new Set(jadwalCocok.map((j) => j.sumber_dana).filter(Boolean))].join('; ')
      const { data: baru, error: insertErr } = await supabase.from('rab_dokumen').insert({
        program, judul: `RAB ${program} ${periode.nama}`, lokasi, sumber_dana: sumber,
        periode_mulai: periode.mulai, periode_akhir: periode.akhir,
        template_id: template.id || null, template_nama: template.nama,
        template_versi: template.versi, template_snapshot: template.struktur || {}, status: 'draft',
      }).select('*').single()
      if (insertErr) throw insertErr
      const { data, error: syncErr } = await supabase.rpc('rab_sinkron_jadwal', { p_rab_id: baru.id })
      if (syncErr) throw syncErr
      setSelectedId(baru.id)
      await Promise.all([reloadDokumen(), reloadItems(), reloadJadwal()])
      setInfo(`RAB ${program} berhasil dibuat dan ${data?.disinkronkan || 0} jadwal disinkronkan.`)
    } catch (e) {
      setError(/rab_dokumen|rab_item|dokumen_template|rab_sinkron_jadwal|schema cache|does not exist/i.test(e.message || '')
        ? `Fitur RAB belum aktif atau migrasi belum lengkap. Jalankan migrasi_v22.sql di Supabase SQL Editor. Detail: ${e.message}`
        : e.message || 'Gagal membuat RAB.')
    } finally { setBusy(false) }
  }

  async function buatRevisi() {
    if (!aktif || !terkunci) return
    if (!confirm(`Buat revisi ${Number(aktif.revisi || 1) + 1} dari RAB final ini? Revisi sebelumnya tetap tersimpan sebagai arsip.`)) return
    setBusy(true); setError(''); setInfo('')
    try {
      const nomorRevisi = Number(aktif.revisi || 1) + 1
      const judulDasar = String(aktif.judul || `RAB ${aktif.program}`).replace(/\s*\(Revisi \d+\)$/i, '')
      const { data: revisi, error: eHeader } = await supabase.from('rab_dokumen').insert({
        program: aktif.program, judul: `${judulDasar} (Revisi ${nomorRevisi})`,
        lokasi: aktif.lokasi || null, sumber_dana: aktif.sumber_dana || null,
        periode_mulai: aktif.periode_mulai, periode_akhir: aktif.periode_akhir,
        nilai_spt: aktif.nilai_spt ?? null, status: 'draft', revisi: nomorRevisi, versi_dari: aktif.id,
        template_id: aktif.template_id || null, template_nama: aktif.template_nama || null,
        template_versi: aktif.template_versi || null, template_snapshot: aktif.template_snapshot || {},
        data_tambahan: aktif.data_tambahan || {}, catatan: aktif.catatan || null,
      }).select('*').single()
      if (eHeader) throw eHeader

      if (itemsAktif.length) {
        const salinan = itemsAktif.map(({ id, rab_id, dibuat_pada, diperbarui_pada, ...item }) => ({ ...item, rab_id: revisi.id }))
        const { error: eItems } = await supabase.from('rab_item').insert(salinan)
        if (eItems) {
          await supabase.from('rab_dokumen').delete().eq('id', revisi.id)
          throw eItems
        }
      }
      // Refresh linked implementation rows from today's Jadwal Aksi values.
      const { error: eSync } = await supabase.rpc('rab_sinkron_jadwal', { p_rab_id: revisi.id })
      if (eSync) throw eSync
      setSelectedId(revisi.id)
      await Promise.all([reloadDokumen(), reloadItems(), reloadJadwal()])
      setInfo(`Revisi ${nomorRevisi} dibuat. Dokumen final sebelumnya tetap tersimpan dan tidak berubah.`)
    } catch (e) {
      setError(e.message || 'Gagal membuat revisi RAB.')
    } finally { setBusy(false) }
  }

  async function hapusRAB(d) {
    if (!d || busy) return
    const lpdTerkait = dokumenLPD.filter((x) => String(x.rab_id) === String(d.id)).length
    const revisiTerkait = dokumen.filter((x) => String(x.versi_dari) === String(d.id)).length
    const statusLabel = String(d.status || 'draft').toUpperCase()
    const pesan = `Hapus ${d.judul} (Revisi ${d.revisi || 1}, ${statusLabel}) secara permanen?\n\nSeluruh rincian RAB, LPD yang terhubung, dan seluruh revisi turunannya akan ikut dihapus. Jadwal Aksi tetap ada, tetapi tautan rincian anggarannya akan hilang. Master Data Aset dan Riwayat Implementasi Aset tidak akan diubah. ${lpdTerkait ? `${lpdTerkait} LPD yang terhubung langsung terdeteksi.` : ''}${revisiTerkait ? `${revisiTerkait} revisi turunan terdeteksi.` : ''}\n\nTindakan ini tidak dapat dibatalkan.`
    if (!confirm(pesan)) return
    setBusy(true); setError(''); setInfo('')
    try {
      const { data, error: e } = await supabase.rpc('fpms_hapus_rab_dokumen', { p_rab_id: Number(d.id) })
      if (e) {
        setError(/fpms_hapus_rab_dokumen|function.*does not exist|schema cache/i.test(e.message || '')
          ? `Fitur hapus RAB belum aktif. Pastikan migrasi_v26 sudah diterapkan di Supabase Production. Detail: ${e.message}`
          : `RAB belum terhapus: ${e.message}`)
        return
      }
      if (!data?.deleted) {
        setError('Supabase tidak mengonfirmasi penghapusan RAB. Muat ulang daftar dan coba kembali.')
        return
      }
      if (String(selectedId) === String(d.id)) setSelectedId(null)
      await Promise.all([reloadDokumen(), reloadItems(), reloadJadwal()])
      setInfo(`RAB ${d.judul} berhasil dihapus. Rincian RAB, ${data.lpd_documents_deleted || 0} dokumen LPD, dan seluruh revisi turunannya ikut dihapus. Jadwal Aksi dan Data Aset tetap aman.`)
    } catch (e) {
      setError(`RAB belum terhapus: ${e?.message || 'Koneksi ke database gagal.'}`)
    } finally { setBusy(false) }
  }

  async function sinkronJadwal() {
    if (!aktif) return
    setBusy(true); setError(''); setInfo('')
    const { data, error: e } = await supabase.rpc('rab_sinkron_jadwal', { p_rab_id: aktif.id })
    setBusy(false)
    if (e) return setError(e.message)
    await Promise.all([reloadItems(), reloadJadwal(), reloadDokumen()])
    setInfo(`${data?.disinkronkan || 0} jadwal ditambahkan atau diperbarui. Perubahan Jadwal Aksi yang sudah terhubung akan tersinkron otomatis.`)
  }

  async function simpanHeader() {
    if (!aktif || !header.judul?.trim()) return setError('Judul RAB wajib diisi.')
    setBusy(true); setError(''); setInfo('')
    const { error: e } = await supabase.from('rab_dokumen').update({
      judul: header.judul.trim(), lokasi: header.lokasi || null, sumber_dana: header.sumber_dana || null,
      nilai_spt: header.nilai_spt === '' ? null : Number(header.nilai_spt), catatan: header.catatan || null,
      status: header.status || 'draft', data_tambahan: header.data_tambahan || {}, diperbarui_pada: new Date().toISOString(),
    }).eq('id', aktif.id)
    setBusy(false)
    if (e) return setError(e.message)
    await reloadDokumen(); setInfo('Informasi utama RAB tersimpan.')
  }

  function editItem(item) { setError(''); setEditor(item) }
  function tambahOperasional(kategori) { setError(''); setEditor(awalOperasional(kategori)) }

  const setDraftField = (key, value) => setDraft((d) => ({ ...d, [key]: value }))
  const setDraftExtra = (key, value) => setDraft((d) => ({ ...d, data_tambahan: { ...(d.data_tambahan || {}), [key]: value } }))
  const setHeaderExtra = (key, value) => setHeader((d) => ({ ...d, data_tambahan: { ...(d.data_tambahan || {}), [key]: value } }))
  const setParam = (key, value) => setDraft((d) => ({ ...d, parameter: { ...(d.parameter || {}), [key]: value } }))
  const estimasi = useMemo(() => {
    if (!draft || draft.jenis !== 'operasional') return { qty: 0, freq: 1, unit: '', price: 0, total: 0 }
    const p = draft.parameter || {}
    let qty = angka(draft.qty), price = angka(draft.harga_satuan), freq = angka(draft.frekuensi) || 1, unit = draft.satuan || 'paket'
    if (draft.metode_estimasi === 'estimasi_bbm') {
      const jarak = angka(p.jarak_km), kendaraan = angka(p.kendaraan) || 1, perjalanan = angka(p.perjalanan) || 1, efisiensi = angka(p.efisiensi_km_liter) || 1
      qty = (jarak * kendaraan * perjalanan) / efisiensi; price = angka(p.harga_bbm); freq = 1; unit = 'liter'
    } else if (draft.metode_estimasi === 'estimasi_tol') {
      const kendaraan = angka(p.kendaraan) || 1, perjalanan = angka(p.perjalanan) || 1
      qty = kendaraan * perjalanan; price = angka(p.tarif_tol); freq = 1; unit = 'kendaraan/perjalanan'
    }
    return { qty, freq, unit, price, total: qty * freq * price }
  }, [draft])

  async function simpanItem() {
    if (!aktif || !draft || !draft.uraian?.trim()) return setError('Uraian item wajib diisi.')
    let row
    if (draft.jenis === 'implementasi') {
      row = {
        uraian: draft.uraian.trim(), kota: draft.kota || null, tanggal: draft.tanggal || null,
        qty: angka(draft.qty), jumlah_pm: draft.jumlah_pm === '' || draft.jumlah_pm == null ? null : Math.max(0, Math.round(angka(draft.jumlah_pm))),
        frekuensi: angka(draft.frekuensi) || 1, satuan: draft.satuan || null,
        harga_satuan: angka(draft.harga_satuan), keterangan: draft.keterangan || null,
        hari: draft.tanggal ? hariTanggal(draft.tanggal) : null, data_tambahan: draft.data_tambahan || {},
      }
    } else {
      row = {
        uraian: draft.uraian.trim(), kota: draft.kota || null, tanggal: draft.tanggal || null,
        qty: estimasi.qty, frekuensi: estimasi.freq, satuan: estimasi.unit,
        harga_satuan: estimasi.price, keterangan: draft.keterangan || null,
        hari: draft.tanggal ? hariTanggal(draft.tanggal) : null,
        metode_estimasi: draft.metode_estimasi || 'manual', parameter: draft.parameter || {}, data_tambahan: draft.data_tambahan || {},
      }
    }
    setBusy(true); setError('')
    const r = draft.id
      ? await supabase.from('rab_item').update({ ...row, diperbarui_pada: new Date().toISOString() }).eq('id', draft.id)
      : await supabase.from('rab_item').insert({ rab_id: aktif.id, jenis: 'operasional', ...row, urutan: itemOps.length + 1 })
    setBusy(false)
    if (r.error) return setError(r.error.message)
    setEditor(null)
    await Promise.all([reloadItems(), reloadJadwal(), reloadDokumen()])
    setInfo(draft.jenis === 'implementasi' ? 'Rincian RAB tersimpan dan Jadwal Aksi terkait sudah diperbarui.' : 'Biaya operasional tersimpan.')
  }

  async function hapusItem(item) {
    const msg = item.jenis === 'implementasi'
      ? 'Hapus rincian ini dari RAB? Jadwal Aksi aslinya tetap tersimpan dan tidak ikut dihapus.'
      : 'Hapus biaya operasional ini?'
    if (!confirm(msg)) return
    const { error: e } = await supabase.from('rab_item').delete().eq('id', item.id)
    if (e) return setError(e.message)
    await reloadItems(); setInfo('Item dihapus dari RAB.')
  }

  async function ekspor() {
    if (!aktif) return
    setBusy(true); setError('')
    try { await eksporRABExcel(aktif, itemsAktif); setInfo('File RAB berhasil disiapkan.') }
    catch (e) { setError(`Gagal mengekspor RAB: ${e.message || e}`) }
    finally { setBusy(false) }
  }

  async function setFinal() {
    if (!aktif) return
    if (belumHarga > 0 && !confirm(`${belumHarga} kegiatan belum memiliki harga satuan atau masih bernilai Rp0. Tetap finalkan RAB?`)) return
    if (aktif.butuh_tinjau && !confirm('RAB memiliki tanggal kegiatan di luar periode dokumen. Tetap tandai final?')) return
    if (!confirm('Tandai RAB ini sebagai FINAL? Pengeditan akan dikunci. Untuk perubahan berikutnya, buat revisi baru.')) return
    const { error: e } = await supabase.from('rab_dokumen').update({ status: 'final', diperbarui_pada: new Date().toISOString() }).eq('id', aktif.id)
    if (e) return setError(e.message)
    await reloadDokumen(); setInfo('RAB ditandai final dan terkunci.')
  }

  return (
    <>
      <div className="report-heading">
        <div><h1>RAB &amp; Perencanaan Anggaran</h1><div className="m">Susun anggaran dari Jadwal Aksi, pisahkan FFC dan BUYD, serta jaga sinkronisasi perubahan.</div></div>
        <div className="f" style={{marginTop:0}}><span className="report-period-pill">FPMS · Budget Planning</span><Link href="/pic/lpd" className="btn-line">Buka LPD →</Link></div>
      </div>
      <div className="card" style={{ marginBottom: 14 }}>
        <GoogleSheetsConnect />
      </div>
      {(errDokumen || errItems || errTemplates) && <div className="err card">{[errDokumen,errItems,errTemplates].filter(Boolean).join(' · ')}. Pastikan migrasi_v22.sql sudah dijalankan.</div>}
      {errJadwal && <div className="err card">Data Jadwal Aksi: {errJadwal}</div>}

      <div className="card">
        <div className="f" style={{marginTop:0}}>
          <button type="button" className={program === 'FFC' ? '' : 'sec'} onClick={() => { setProgram('FFC'); setSelectedId(null); setError(''); setInfo('') }}>RAB FFC</button>
          <button type="button" className={program === 'BUYD' ? '' : 'sec'} onClick={() => { setProgram('BUYD'); setSelectedId(null); setError(''); setInfo('') }}>RAB BUYD</button>
        </div>
        <div className="grid2" style={{marginTop:8}}>
          <div>
            <label>Periode RAB</label>
            <input type="month" value={bulan} onChange={(e) => { setBulan(e.target.value); setSelectedId(null); setError(''); setInfo('') }} />
            <div className="m" style={{marginTop:5}}>Jadwal {program} ditemukan pada {bulanNama(bulan)}: <b>{jadwalCocok.length} kegiatan</b>.</div>
          </div>
          <div>
            <label>Template dokumen</label>
            <div className="card" style={{margin:0,padding:11}}>
              <b>{templateAktif?.nama || `RAB ${program} ${bulan.slice(0,4)} · format bawaan`}</b>
              <div className="m">Versi {templateAktif?.versi || '1.0'} · tahun berlaku {bulan.slice(0,4)}</div>
              <div className="m" style={{marginTop:5}}>Template disimpan sebagai snapshot pada setiap dokumen agar perubahan format tahun depan tidak mengubah RAB lama.</div>
            </div>
          </div>
        </div>
        <div className="f"><button type="button" disabled={busy || !bulan} onClick={buatRAB}>{busy ? 'Memproses…' : '＋ Susun RAB otomatis dari Jadwal'}</button></div>
        <div className="m">Hanya jadwal dengan program dan tanggal sesuai periode yang dimasukkan. Jadwal berstatus Dibatalkan tidak diikutkan.</div>
      </div>

      <div className="sect"><h2>Daftar RAB {program}</h2><span className="m">{dokumenProgram.length} dokumen</span></div>
      <div className="card">
        {dokumenProgram.length === 0 && <div className="m">Belum ada RAB {program}. Pilih periode lalu susun dari Jadwal Aksi.</div>}
        <div className="grid" style={{gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))'}}>
          {dokumenProgram.map((d) => (
            <div className="card" key={d.id} style={{ borderColor: String(d.id) === String(selectedId) ? 'var(--a)' : undefined, padding: 12 }}>
              <button type="button" className="sec" style={{textAlign:'left',whiteSpace:'normal',display:'block',width:'100%',padding:0,border:0,background:'transparent'}} onClick={() => {setSelectedId(d.id);setError('');setInfo('')}}>
                <b style={{display:'block'}}>{d.judul}</b>
                <span className="m" style={{display:'block'}}>{d.periode_mulai} – {d.periode_akhir}</span>
                <span className="m" style={{display:'block'}}>Revisi {d.revisi || 1} · Template {d.template_versi || '1.0'} · {d.status}</span>
              </button>
              <div className="f" style={{ justifyContent:'flex-end', marginTop:8 }}>
                <button type="button" className="red" disabled={busy} onClick={() => hapusRAB(d)}>Hapus RAB</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {aktif && (
        <>
          <div className="sect"><div><h2>{aktif.judul}</h2><span className={`tag ${aktif.program}`}>{aktif.program}</span></div><button type="button" className="red" disabled={busy} onClick={() => hapusRAB(aktif)}>Hapus RAB / Revisi</button></div>
          <div className="card"><GoogleSheetsConnect rabId={aktif.id} rabTitle={aktif.judul} /></div>
          {terkunci && <div className="card" style={{borderColor:'var(--a)',background:'var(--a2)'}}><b>Dokumen final · terkunci</b><div className="m">RAB final ini menjadi arsip yang tidak berubah. Untuk mengubah anggaran atau mengikuti perubahan Jadwal Aksi terbaru, gunakan tombol Buat revisi.</div></div>}
          {aktif.butuh_tinjau && <div className="card" style={{borderColor:'var(--o)',background:'var(--a2)'}}><b>Perlu ditinjau</b><div className="m">Ada jadwal yang tanggalnya berada di luar periode RAB. Periksa kembali periode dokumen atau tanggal kegiatannya sebelum difinalkan.</div></div>}
          <div className="card">
            <div className="f" style={{justifyContent:'space-between',marginTop:0}}><b>Informasi RAB</b><span className="m">Template: {aktif.template_nama || 'Format bawaan'} · v{aktif.template_versi || '1.0'}</span></div>
            <div className="grid2">
              <div><label>Judul kegiatan</label><input value={header.judul || ''} disabled={terkunci} onChange={(e) => setHeader({...header,judul:e.target.value})}/></div>
              <div><label>Lokasi</label><input value={header.lokasi || ''} disabled={terkunci} onChange={(e) => setHeader({...header,lokasi:e.target.value})}/></div>
              <div><label>Sumber dana / SPT</label><input value={header.sumber_dana || ''} disabled={terkunci} onChange={(e) => setHeader({...header,sumber_dana:e.target.value})}/></div>
              <div><label>Nilai pagu / SPT (Rp)</label><input type="number" min="0" value={header.nilai_spt ?? ''} disabled={terkunci} onChange={(e) => setHeader({...header,nilai_spt:e.target.value})}/></div>
              {(aktif.template_snapshot?.field_header || []).map((field) => <div key={field.key}><label>{field.label || field.key}</label>{field.type === 'textarea' ? <textarea rows={2} disabled={terkunci} value={header.data_tambahan?.[field.key] || ''} onChange={(e) => setHeaderExtra(field.key,e.target.value)}/> : <input type={field.type || 'text'} disabled={terkunci} value={header.data_tambahan?.[field.key] || ''} onChange={(e) => setHeaderExtra(field.key,e.target.value)}/>}</div>)}
            </div>
            <label>Catatan dokumen</label><textarea rows={2} value={header.catatan || ''} disabled={terkunci} onChange={(e) => setHeader({...header,catatan:e.target.value})}/>
            <div className="f"><button type="button" disabled={busy || terkunci} onClick={simpanHeader}>Simpan informasi</button><button type="button" className="sec" disabled={busy || terkunci} onClick={sinkronJadwal}>↻ Sinkronkan jadwal terbaru</button><button type="button" className="sec" disabled={busy} onClick={ekspor}>⬇ Ekspor Excel</button>{!terkunci && <button type="button" className="sec" disabled={busy} onClick={setFinal}>Tandai final</button>}{terkunci && <button type="button" disabled={busy} onClick={buatRevisi}>＋ Buat revisi</button>}</div>
            <div className="m">Perubahan pada rincian implementasi RAB akan memperbarui Jadwal Aksi. Perubahan tanggal, lokasi, jumlah, satuan, dan data harga RAB dari Jadwal Aksi juga akan memperbarui dokumen ini.</div>
          </div>

          <section className="card" style={{ marginTop:12, borderColor:"var(--a)" }}>
            <div className="f" style={{justifyContent:"space-between",marginTop:0}}><div><h2 style={{marginBottom:2}}>Monitoring dana aktual</h2><div className="m">Penerimaan dan pengeluaran yang ditautkan langsung ke RAB ini. Terpisah dari estimasi 95% / 5%.</div></div><span className="tag">Kas aktual</span></div>
            <div className="grid" style={{gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:10}}>
              <div className="card kpi"><b>{rupiah(totalMasuk)}</b><span>Total dana masuk</span></div>
              <div className="card kpi"><b>{rupiah(totalAktualTerpakai)}</b><span>Pengeluaran tertaut</span></div>
              <div className="card kpi"><b style={{color:sisaKas < 0 ? "var(--r)" : "var(--a)"}}>{rupiah(sisaKas)}</b><span>Sisa dana aktual</span></div>
            </div>
            <form onSubmit={simpanPenerimaan} className="card" style={{margin:"10px 0",padding:12}}>
              <b>＋ Catat dana masuk</b><div className="grid2">
                <label>Tanggal masuk<input type="date" required value={receipt.tanggal_masuk} onChange={(e)=>setReceipt({...receipt,tanggal_masuk:e.target.value})}/></label>
                <label>Nominal (Rp)<input type="number" min="1" step="any" required value={receipt.nominal} onChange={(e)=>setReceipt({...receipt,nominal:e.target.value})}/></label>
                <label>Sumber dana<input value={receipt.sumber_dana} onChange={(e)=>setReceipt({...receipt,sumber_dana:e.target.value})} placeholder="Donatur / mitra / internal"/></label>
                <label>Keterangan<input value={receipt.keterangan} onChange={(e)=>setReceipt({...receipt,keterangan:e.target.value})} placeholder="Nomor bukti / catatan"/></label>
              </div><button disabled={receiptBusy || terkunci}>{receiptBusy ? "Menyimpan…" : "Simpan dana masuk"}</button><div className="m">Penerimaan dapat dicatat beberapa kali. Hindari memasukkan bukti penerimaan yang sama dua kali.</div>
            </form>
            {errPenerimaan && <div className="err">{errPenerimaan}</div>}
            {biayaBelumTertaut > 0 && <div className="card" style={{borderColor:"var(--o)",margin:"8px 0"}}><b>Perlu ditautkan: {biayaBelumTertaut} transaksi</b><div className="m">Transaksi penggunaan dana pada program dan periode ini belum dikaitkan ke RAB. Transaksi tersebut tidak dihitung agar tidak salah alokasi. Tautkan melalui menu Mitra &amp; Dana.</div></div>}
            <div className="sc"><table><thead><tr><th>Tanggal masuk</th><th>Sumber</th><th>Keterangan</th><th>Nominal</th><th/></tr></thead><tbody>
              {penerimaan.filter((x)=>String(x.rab_id)===String(selectedId)).map((x)=><tr key={x.id}><td>{x.tanggal_masuk}</td><td>{x.sumber_dana || "-"}</td><td>{x.keterangan || "-"}</td><td><b>{rupiah(x.nominal)}</b></td><td><button type="button" className="sec" onClick={()=>hapusPenerimaan(x)}>Hapus</button></td></tr>)}
              {!penerimaan.some((x)=>String(x.rab_id)===String(selectedId)) && <tr><td colSpan="5" className="m">Belum ada dana masuk dicatat untuk RAB ini.</td></tr>}
            </tbody></table></div>
          </section>
          <div className="grid" style={{marginTop:12}}>
            <div className="card kpi"><b>{itemImpl.length}</b><span>Lokasi / kegiatan</span></div>
            <div className="card kpi"><b>{fmt(totalPM)}</b><span>Total penerima manfaat (akumulasi)</span></div>
            <div className="card kpi"><b>{rupiah(totalImpl)}</b><span>Total bantuan implementasi</span></div>
            <div className="card kpi"><b>{rupiah(totalOps)}</b><span>Total operasional</span></div>
            <div className="card kpi"><b>{rupiah(total)}</b><span>Total RAB</span></div>
          </div>
          <div className="card">
            <div className="f" style={{justifyContent:'space-between',marginTop:0}}><div><h2 style={{marginBottom:2}}>A. Bantuan Implementasi</h2><div className="m">Diambil dari jadwal aksi {aktif.program} pada periode dokumen.</div></div><span className="m">{itemImpl.length} baris</span></div>
            {belumHarga > 0 && <div className="m" style={{color:'var(--o-text)',margin:'8px 0'}}>⚠ {belumHarga} kegiatan belum memiliki harga satuan. Lengkapi sebelum RAB difinalkan.</div>}
            <div className="sc"><table><thead><tr><th>Uraian</th><th>Tanggal</th><th>Qty</th><th>Penerima manfaat</th><th>Frek</th><th>Satuan</th><th>Harga satuan</th><th>Jumlah</th><th>Keterangan</th><th>Aksi</th></tr></thead><tbody>
              {itemImpl.map((x) => <tr key={x.id}><td><b>{x.uraian}</b><div className="m">{x.kota || ''}{x.jadwal_id ? ` · Jadwal #${x.jadwal_id}` : ' · tanpa tautan jadwal'}</div></td><td>{x.tanggal || '-'}</td><td>{fmt(x.qty)}</td><td>{x.jumlah_pm == null ? '-' : fmt(x.jumlah_pm)}</td><td>{fmt(x.frekuensi)}</td><td>{x.satuan || '-'}</td><td>{rupiah(x.harga_satuan)}</td><td><b>{rupiah(nilaiItem(x))}</b></td><td>{x.keterangan || '-'}</td><td><button type="button" className="sec" disabled={terkunci} onClick={() => editItem(x)}>Edit</button> <button type="button" className="sec" disabled={terkunci} onClick={() => hapusItem(x)}>Lepas</button></td></tr>)}
              {itemImpl.length === 0 && <tr><td colSpan="10" className="m">Belum ada rincian kegiatan. Gunakan tombol sinkronkan jadwal terbaru.</td></tr>}
            </tbody></table></div>
            <div className="f" style={{justifyContent:'flex-end'}}><b>Subtotal implementasi: {rupiah(totalImpl)}</b></div>
          </div>

          <div className="card">
            <div className="f" style={{justifyContent:'space-between',marginTop:0}}><div><h2 style={{marginBottom:2}}>B. Operasional</h2><div className="m">BBM, tol, parkir, konsumsi relawan, dan kebutuhan pendukung lainnya.</div></div><span className="m">{itemOps.length} baris</span></div>
            <div className="f">
              <button type="button" disabled={terkunci} onClick={() => tambahOperasional('BBM')}>＋ BBM</button>
              <button type="button" className="sec" disabled={terkunci} onClick={() => tambahOperasional('Tol')}>＋ Tol</button>
              <button type="button" className="sec" disabled={terkunci} onClick={() => tambahOperasional('Parkir')}>＋ Parkir</button>
              <button type="button" className="sec" disabled={terkunci} onClick={() => tambahOperasional('Konsumsi relawan')}>＋ Konsumsi relawan</button>
              <button type="button" className="sec" disabled={terkunci} onClick={() => tambahOperasional('Operasional lainnya')}>＋ Operasional lainnya</button>
            </div>
            <div className="sc"><table><thead><tr><th>Uraian</th><th>Metode</th><th>Qty</th><th>Frek</th><th>Satuan</th><th>Harga satuan</th><th>Jumlah</th><th>Aksi</th></tr></thead><tbody>
              {itemOps.map((x) => <tr key={x.id}><td><b>{x.uraian}</b><div className="m">{x.keterangan || ''}</div></td><td>{x.metode_estimasi === 'estimasi_bbm' ? 'Estimasi BBM' : x.metode_estimasi === 'estimasi_tol' ? 'Estimasi tol' : x.metode_estimasi === 'estimasi_parameter' ? 'Estimasi parameter' : 'Manual'}</td><td>{fmt(x.qty)}</td><td>{fmt(x.frekuensi)}</td><td>{x.satuan || '-'}</td><td>{rupiah(x.harga_satuan)}</td><td><b>{rupiah(nilaiItem(x))}</b></td><td><button type="button" className="sec" disabled={terkunci} onClick={() => editItem(x)}>Edit</button> <button type="button" className="sec" disabled={terkunci} onClick={() => hapusItem(x)}>Hapus</button></td></tr>)}
              {itemOps.length === 0 && <tr><td colSpan="8" className="m">Belum ada biaya operasional. Tambahkan manual atau gunakan perkiraan BBM / tol.</td></tr>}
            </tbody></table></div>
            <div className="f" style={{justifyContent:'flex-end'}}><b>Subtotal operasional: {rupiah(totalOps)}</b></div>
          </div>

          <div className="card" style={{borderColor:'var(--a)'}}>
            <div className="grid2" style={{marginTop:0}}>
              <div><div className="m">Total bantuan implementasi</div><h2>{rupiah(totalImpl)}</h2></div>
              <div><div className="m">Total operasional</div><h2>{rupiah(totalOps)}</h2></div>
              <div><div className="m">TOTAL RENCANA ANGGARAN</div><div style={{fontSize:25,fontWeight:800,color:'var(--a)'}}>{rupiah(total)}</div></div>
              <div><div className="m">Sisa pagu / SPT</div><div style={{fontSize:22,fontWeight:800,color:header.nilai_spt !== '' && Number(header.nilai_spt) < total ? 'var(--r)' : 'var(--a)'}}>{header.nilai_spt === '' || header.nilai_spt == null ? 'Belum diisi' : rupiah(Number(header.nilai_spt) - total)}</div></div>
            </div>
          </div>
        </>
      )}
      {error && <div className="err card">{error}</div>}
      {info && <div className="card ok">{info}</div>}

      {editor && draft && (
        <div className="modal" onClick={() => !busy && setEditor(null)}><div style={{maxWidth:650}} onClick={(e) => e.stopPropagation()}>
          <h2>{draft.id ? 'Edit rincian RAB' : `Tambah operasional · ${draft.uraian}`}</h2>
          {draft.jenis === 'implementasi' ? (
            <div className="m">Perubahan pada bagian ini akan langsung memperbarui Jadwal Aksi yang terhubung.</div>
          ) : (
            <>
              <label>Jenis perhitungan</label>
              <select value={draft.metode_estimasi || 'manual'} onChange={(e) => setDraftField('metode_estimasi',e.target.value)}>
                <option value="manual">Manual</option><option value="estimasi_bbm">Perkiraan otomatis BBM (berdasarkan jarak dan konsumsi)</option><option value="estimasi_tol">Perkiraan otomatis tol (berdasarkan tarif per perjalanan)</option>
              </select>
              <div className="m" style={{marginTop:5}}>Perkiraan dihitung dari asumsi yang dimasukkan PIC, bukan tarif tol atau jarak real-time dari peta.</div>
            </>
          )}
          <label>Uraian<input value={draft.uraian || ''} onChange={(e) => setDraftField('uraian',e.target.value)}/></label>
          {draft.jenis === 'implementasi' ? (
            <>
              <div className="grid2"><div><label>Kota</label><input value={draft.kota || ''} onChange={(e) => setDraftField('kota',e.target.value)}/></div><div><label>Tanggal</label><input type="date" value={draft.tanggal || ''} onChange={(e) => setDraftField('tanggal',e.target.value)}/></div></div>
              <div className="grid2"><div><label>Qty bantuan</label><input type="number" min="0" step="any" value={draft.qty ?? 0} onChange={(e) => setDraftField('qty',e.target.value)}/></div><div><label>Jumlah penerima manfaat</label><input type="number" min="0" step="1" value={draft.jumlah_pm ?? ''} onChange={(e) => setDraftField('jumlah_pm',e.target.value)} /></div><div><label>Frekuensi</label><input type="number" min="0.01" step="any" value={draft.frekuensi ?? 1} onChange={(e) => setDraftField('frekuensi',e.target.value)}/></div></div>
              <div className="grid2"><div><label>Satuan</label><input value={draft.satuan || ''} onChange={(e) => setDraftField('satuan',e.target.value)}/></div><div><label>Harga satuan (Rp)</label><input type="number" min="0" value={draft.harga_satuan ?? 0} onChange={(e) => setDraftField('harga_satuan',e.target.value)}/></div></div>
            </>
          ) : draft.metode_estimasi === 'estimasi_bbm' ? (
            <div className="grid2">
              <div><label>Jarak tempuh (km, PP / rute yang direncanakan)</label><input type="number" min="0" value={draft.parameter?.jarak_km ?? 0} onChange={(e) => setParam('jarak_km',e.target.value)}/></div>
              <div><label>Jumlah kendaraan</label><input type="number" min="1" value={draft.parameter?.kendaraan ?? 1} onChange={(e) => setParam('kendaraan',e.target.value)}/></div>
              <div><label>Jumlah perjalanan</label><input type="number" min="1" value={draft.parameter?.perjalanan ?? 1} onChange={(e) => setParam('perjalanan',e.target.value)}/></div>
              <div><label>Konsumsi kendaraan (km/liter)</label><input type="number" min="1" value={draft.parameter?.efisiensi_km_liter ?? 10} onChange={(e) => setParam('efisiensi_km_liter',e.target.value)}/></div>
              <div><label>Harga BBM per liter (Rp)</label><input type="number" min="0" value={draft.parameter?.harga_bbm ?? 0} onChange={(e) => setParam('harga_bbm',e.target.value)}/></div>
            </div>
          ) : draft.metode_estimasi === 'estimasi_tol' ? (
            <div className="grid2">
              <div><label>Estimasi tol per kendaraan / perjalanan (Rp)</label><input type="number" min="0" value={draft.parameter?.tarif_tol ?? 0} onChange={(e) => setParam('tarif_tol',e.target.value)}/></div>
              <div><label>Jumlah kendaraan</label><input type="number" min="1" value={draft.parameter?.kendaraan ?? 1} onChange={(e) => setParam('kendaraan',e.target.value)}/></div>
              <div><label>Jumlah perjalanan</label><input type="number" min="1" value={draft.parameter?.perjalanan ?? 1} onChange={(e) => setParam('perjalanan',e.target.value)}/></div>
            </div>
          ) : (
            <div className="grid2">
              <div><label>Qty</label><input type="number" min="0" step="any" value={draft.qty ?? 1} onChange={(e) => setDraftField('qty',e.target.value)}/></div>
              <div><label>Frekuensi</label><input type="number" min="0.01" step="any" value={draft.frekuensi ?? 1} onChange={(e) => setDraftField('frekuensi',e.target.value)}/></div>
              <div><label>Satuan</label><input value={draft.satuan || ''} onChange={(e) => setDraftField('satuan',e.target.value)}/></div>
              <div><label>Harga satuan (Rp)</label><input type="number" min="0" value={draft.harga_satuan ?? 0} onChange={(e) => setDraftField('harga_satuan',e.target.value)}/></div>
            </div>
          )}
          {draft.jenis === 'operasional' && <div className="card" style={{margin:'10px 0',background:'var(--a2)'}}><b>Perkiraan biaya: {rupiah(estimasi.total)}</b><div className="m">Qty {fmt(estimasi.qty)} {estimasi.unit} × frekuensi {fmt(estimasi.freq)} × {rupiah(estimasi.price)}</div></div>}
          {(aktif.template_snapshot?.field_item || []).map((field) => <label key={field.key}>{field.label || field.key}{field.type === 'textarea' ? <textarea rows={2} disabled={terkunci} value={draft.data_tambahan?.[field.key] || ''} onChange={(e) => setDraftExtra(field.key,e.target.value)}/> : <input type={field.type || 'text'} disabled={terkunci} value={draft.data_tambahan?.[field.key] || ''} onChange={(e) => setDraftExtra(field.key,e.target.value)}/>}</label>)}
          <label>Keterangan{draft.jenis === 'implementasi' && draft.uraian ? ' / menu / rincian bantuan' : ''}<textarea rows={2} value={draft.keterangan || ''} onChange={(e) => setDraftField('keterangan',e.target.value)}/></label>
          {draft.jenis === 'operasional' && <label>Tanggal biaya (opsional)<input type="date" value={draft.tanggal || ''} onChange={(e) => setDraftField('tanggal',e.target.value)}/></label>}
          <div className="f"><button type="button" disabled={busy} onClick={simpanItem}>{busy ? 'Menyimpan…' : 'Simpan item'}</button><button type="button" className="sec" disabled={busy} onClick={() => setEditor(null)}>Batal</button></div>
        </div></div>
      )}
    </>
  )
}
