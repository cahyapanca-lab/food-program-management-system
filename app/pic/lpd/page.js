'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { useTable } from '@/lib/useTable'
import { fmt } from '@/lib/util'
import { eksporLPDExcel } from '@/lib/lpdExport'
import { formatTanggalLPD, kolomNominalLPD, jumlahRincianLPD, nomorLPDBaru, ringkasLPD, templateLPDDefault } from '@/lib/lpd'

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const num = (v) => Number(v || 0)
const money = (v) => `Rp ${fmt(Math.round(num(v)))}`
const initialItem = (kanal, tanggal, columns) => ({
  kanal, tanggal: tanggal || today(), deskripsi: '', rincian: Object.fromEntries(columns.map((c) => [c.key, 0])), data_tambahan: {},
})
const yearOf = (date) => Number(String(date || today()).slice(0, 4))

export default function LPDPage() {
  const { rows: dokumen, reload: reloadDokumen, error: errDokumen } = useTable('lpd_dokumen', { order: 'dibuat_pada', asc: false })
  const { rows: items, reload: reloadItems, error: errItems } = useTable('lpd_item', { order: 'urutan' })
  const { rows: jadwal, reload: reloadJadwal, error: errJadwal } = useTable('jadwal_aksi', { order: 'tanggal', asc: false })
  const { rows: rabDokumen, error: errRab } = useTable('rab_dokumen', { order: 'dibuat_pada', asc: false })
  const { rows: rabItems } = useTable('rab_item', { order: 'urutan' })
  const { rows: templates, reload: reloadTemplates, error: errTemplates } = useTable('dokumen_template', { order: 'tahun_berlaku', asc: false })

  const [programFilter, setProgramFilter] = useState('Semua')
  const [selectedId, setSelectedId] = useState(null)
  const [jadwalBaru, setJadwalBaru] = useState('')
  const [rabBaru, setRabBaru] = useState('')
  const [programBaru, setProgramBaru] = useState('FFC')
  const [header, setHeader] = useState({})
  const [editor, setEditor] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  const aktif = useMemo(() => dokumen.find((d) => String(d.id) === String(selectedId)) || null, [dokumen, selectedId])
  const itemsAktif = useMemo(() => items.filter((x) => String(x.lpd_id) === String(selectedId)).sort((a,b) => String(a.tanggal || '').localeCompare(String(b.tanggal || '')) || a.urutan - b.urutan || a.id - b.id), [items, selectedId])
  const kolom = useMemo(() => kolomNominalLPD(aktif?.template_snapshot || {}), [aktif?.id, aktif?.template_snapshot])
  const bank = useMemo(() => ringkasLPD(itemsAktif, 'bank', kolom), [itemsAktif, kolom])
  const petty = useMemo(() => ringkasLPD(itemsAktif, 'petty_cash', kolom), [itemsAktif, kolom])
  const totalAktual = bank.total + petty.total
  const terkunci = aktif?.status === 'final'
  const filteredDocs = dokumen.filter((d) => programFilter === 'Semua' || d.program === programFilter)
    .sort((a,b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')) || b.id - a.id)
  const rabTerkait = aktif?.rab_id ? rabDokumen.find((r) => String(r.id) === String(aktif.rab_id)) : null
  const rincianRab = rabTerkait ? rabItems.filter((x) => String(x.rab_id) === String(rabTerkait.id)) : []
  const totalRencana = rincianRab.reduce((sum, x) => sum + num(x.qty) * num(x.frekuensi || 1) * num(x.harga_satuan), 0)
  const templateTahun = templates.find((t) => t.jenis_dokumen === 'LPD' && !t.program && Number(t.tahun_berlaku) === yearOf(header.tanggal || aktif?.tanggal) && t.aktif)
  const jadwalTersedia = jadwal.filter((j) => j.status_aksi !== 'dibatalkan').sort((a,b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')))
  const errorDatabase = [errDokumen, errItems, errJadwal, errRab, errTemplates].filter(Boolean).join(' · ')

  useEffect(() => {
    if (!aktif) { setHeader({}); return }
    setHeader({
      no_lpd: aktif.no_lpd || '', kegiatan: aktif.kegiatan || '', divisi: aktif.divisi || 'Program Pangan', tanggal: aktif.tanggal || today(),
      jumlah_pm: aktif.jumlah_pm ?? '', dana_dicairkan_bank: aktif.dana_dicairkan_bank ?? 0, dana_dicairkan_petty_cash: aktif.dana_dicairkan_petty_cash ?? 0,
      tanggal_penerimaan_sisa: aktif.tanggal_penerimaan_sisa || '', metode_penerimaan_sisa: aktif.metode_penerimaan_sisa || '',
      nama_pic: aktif.nama_pic || '', nama_admin: aktif.nama_admin || '', nama_leader: aktif.nama_leader || '',
      nama_finance: aktif.nama_finance || '', nama_penerima_sisa: aktif.nama_penerima_sisa || '', data_tambahan: aktif.data_tambahan || {},
    })
  }, [aktif?.id])

  function setHeaderField(key, value) { setHeader((old) => ({ ...old, [key]: value })) }

  async function buatLPD(jadwalId = null) {
    setError(''); setInfo('')
    const j = jadwalId ? jadwal.find((x) => String(x.id) === String(jadwalId)) : null
    const date = j?.tanggal || today()
    const program = j?.program || (rabBaru ? rabDokumen.find((x) => String(x.id) === String(rabBaru))?.program : programBaru) || programBaru
    if (jadwalId && !j) return setError('Jadwal Aksi yang dipilih tidak ditemukan.')
    if (j) {
      const existing = dokumen.find((d) => String(d.jadwal_id) === String(j.id) && d.status !== 'final')
      if (existing) { setSelectedId(existing.id); return setInfo('LPD draft untuk jadwal ini sudah tersedia. Dokumen tersebut dibuka kembali.') }
      const finalExisting = dokumen.find((d) => String(d.jadwal_id) === String(j.id) && d.status === 'final')
      if (finalExisting) return setError('Jadwal ini sudah memiliki LPD final. Buka LPD tersebut dan gunakan Buat Revisi jika perlu perubahan.')
    }
    const tahun = yearOf(date)
    const template = templates.find((t) => t.jenis_dokumen === 'LPD' && !t.program && Number(t.tahun_berlaku) === tahun && t.aktif) || templateLPDDefault(tahun)
    let rabId = j ? null : (rabBaru ? Number(rabBaru) : null)
    let linkedRabItem = null
    if (j) {
      linkedRabItem = rabItems.filter((x) => String(x.jadwal_id) === String(j.id) && x.jenis === 'implementasi').sort((a,b) => b.id - a.id)[0] || null
      if (linkedRabItem) rabId = linkedRabItem.rab_id
    }
    const rab = rabId ? rabDokumen.find((x) => String(x.id) === String(rabId)) : null
    const jumlahPmRAB = rabId ? rabItems.filter((x) => String(x.rab_id) === String(rabId) && x.jenis === 'implementasi').reduce((sum, x) => sum + (Number(x.jumlah_pm) || 0), 0) : null
    const jumlahPm = j ? (j.jumlah_pm ?? linkedRabItem?.jumlah_pm ?? null) : (jumlahPmRAB > 0 ? jumlahPmRAB : null)
    if (rab && rab.program !== program) return setError('Program RAB harus sama dengan program LPD.')
    const no = nomorLPDBaru(program, date, dokumen)
    setBusy(true)
    try {
      const payload = {
        program, rab_id: rabId, jadwal_id: j?.id || null, no_lpd: no,
        kegiatan: j?.lokasi || j?.kota || rab?.judul || `Kegiatan ${program}`,
        divisi: 'Program Pangan', tanggal: date, status: 'draft', jumlah_pm: jumlahPm,
        dana_dicairkan_bank: 0, dana_dicairkan_petty_cash: 0,
        template_id: template.id || null, template_nama: template.nama, template_versi: template.versi,
        template_snapshot: template.struktur || {}, data_tambahan: {},
      }
      const { data: baru, error: e } = await supabase.from('lpd_dokumen').insert(payload).select('*').single()
      if (e) throw e
      await Promise.all([reloadDokumen(), reloadItems(), reloadTemplates()])
      setSelectedId(baru.id)
      setInfo(`LPD ${program} berhasil dibuat${j ? ' dari Jadwal Aksi' : ''}${rab ? ` dan ditautkan ke ${rab.judul}` : ''}.`)
    } catch (e) {
      setError(e.message || 'Gagal membuat LPD.')
    } finally { setBusy(false) }
  }

  async function simpanHeader() {
    if (!aktif) return
    if (!header.no_lpd?.trim() || !header.kegiatan?.trim() || !header.tanggal) return setError('Nomor LPD, kegiatan, dan tanggal wajib diisi.')
    setBusy(true); setError(''); setInfo('')
    const payload = {
      no_lpd: header.no_lpd.trim(), kegiatan: header.kegiatan.trim(), divisi: header.divisi || null, tanggal: header.tanggal,
      jumlah_pm: header.jumlah_pm === '' || header.jumlah_pm == null ? null : Math.max(0, Math.round(num(header.jumlah_pm))),
      dana_dicairkan_bank: num(header.dana_dicairkan_bank), dana_dicairkan_petty_cash: num(header.dana_dicairkan_petty_cash),
      tanggal_penerimaan_sisa: header.tanggal_penerimaan_sisa || null,
      metode_penerimaan_sisa: header.metode_penerimaan_sisa || null,
      nama_pic: header.nama_pic || null, nama_admin: header.nama_admin || null, nama_leader: header.nama_leader || null,
      nama_finance: header.nama_finance || null, nama_penerima_sisa: header.nama_penerima_sisa || null,
      data_tambahan: header.data_tambahan || {}, diperbarui_pada: new Date().toISOString(),
    }
    const { error: e } = await supabase.from('lpd_dokumen').update(payload).eq('id', aktif.id)
    setBusy(false)
    if (e) return setError(e.message)
    await reloadDokumen(); setInfo('Informasi LPD tersimpan.')
  }

  function tambahTransaksi(kanal) {
    setError(''); setEditor(initialItem(kanal, header.tanggal || aktif?.tanggal, kolom))
  }
  function editTransaksi(item) {
    setError(''); setEditor({ ...item, rincian: { ...(item.rincian || {}) }, data_tambahan: { ...(item.data_tambahan || {}) } })
  }
  function ubahNominal(key, value) {
    setEditor((old) => ({ ...old, rincian: { ...(old.rincian || {}), [key]: value } }))
  }

  async function simpanTransaksi() {
    if (!aktif || terkunci || !editor) return
    if (!editor.deskripsi?.trim()) return setError('Deskripsi transaksi wajib diisi.')
    const rincian = Object.fromEntries(kolom.map((c) => [c.key, Math.max(0, num(editor.rincian?.[c.key]))]))
    const payload = {
      lpd_id: aktif.id, kanal: editor.kanal, tanggal: editor.tanggal || null,
      deskripsi: editor.deskripsi.trim(), rincian, data_tambahan: editor.data_tambahan || {},
      urutan: Number(editor.urutan || itemsAktif.length + 1), diperbarui_pada: new Date().toISOString(),
    }
    setBusy(true); setError('')
    const result = editor.id
      ? await supabase.from('lpd_item').update(payload).eq('id', editor.id)
      : await supabase.from('lpd_item').insert(payload)
    setBusy(false)
    if (result.error) return setError(result.error.message)
    setEditor(null); await reloadItems(); setInfo('Transaksi LPD tersimpan.')
  }

  async function hapusTransaksi(item) {
    if (!aktif || terkunci || !confirm(`Hapus transaksi “${item.deskripsi}”?`)) return
    const { error: e } = await supabase.from('lpd_item').delete().eq('id', item.id)
    if (e) return setError(e.message)
    await reloadItems(); setInfo('Transaksi dihapus.')
  }

  async function finalkan() {
    if (!aktif || terkunci) return
    if (!header.no_lpd?.trim() || !header.kegiatan?.trim()) return setError('Lengkapi nomor LPD dan kegiatan sebelum final.')
    const sisaBank = num(header.dana_dicairkan_bank) - bank.total
    const sisaPetty = num(header.dana_dicairkan_petty_cash) - petty.total
    const negatif = sisaBank < 0 || sisaPetty < 0
    if (negatif && !confirm('Ada pengeluaran yang melebihi dana dicairkan pada salah satu kanal. Tetap finalkan LPD?')) return
    if (!confirm('Finalkan LPD? Dokumen akan terkunci sebagai arsip. Perubahan selanjutnya harus melalui revisi baru.')) return
    setBusy(true); setError('')
    const { error: e } = await supabase.from('lpd_dokumen').update({
      no_lpd: header.no_lpd.trim(), kegiatan: header.kegiatan.trim(), divisi: header.divisi || null, tanggal: header.tanggal,
      jumlah_pm: header.jumlah_pm === '' || header.jumlah_pm == null ? null : Math.max(0, Math.round(num(header.jumlah_pm))),
      dana_dicairkan_bank: num(header.dana_dicairkan_bank), dana_dicairkan_petty_cash: num(header.dana_dicairkan_petty_cash),
      tanggal_penerimaan_sisa: header.tanggal_penerimaan_sisa || null, metode_penerimaan_sisa: header.metode_penerimaan_sisa || null,
      nama_pic: header.nama_pic || null, nama_admin: header.nama_admin || null, nama_leader: header.nama_leader || null,
      nama_finance: header.nama_finance || null, nama_penerima_sisa: header.nama_penerima_sisa || null,
      data_tambahan: header.data_tambahan || {}, status: 'final', diperbarui_pada: new Date().toISOString(),
    }).eq('id', aktif.id)
    setBusy(false)
    if (e) return setError(e.message)
    await reloadDokumen(); setInfo('LPD difinalkan dan dikunci sebagai arsip.')
  }

  async function buatRevisi() {
    if (!aktif || !terkunci) return
    if (!confirm(`Buat revisi ${Number(aktif.revisi || 1) + 1}? Dokumen final sebelumnya tetap disimpan.`)) return
    setBusy(true); setError('')
    try {
      const revision = Number(aktif.revisi || 1) + 1
      const { id, dibuat_pada, diperbarui_pada, dibuat_oleh, ...copy } = aktif
      const { data: baru, error: e } = await supabase.from('lpd_dokumen').insert({
        ...copy, no_lpd: `${aktif.no_lpd}-R${revision}`, status: 'draft', revisi: revision, versi_dari: aktif.id,
        diperbarui_pada: new Date().toISOString(),
      }).select('*').single()
      if (e) throw e
      const copiedItems = itemsAktif.map(({ id: itemId, dibuat_pada: created, diperbarui_pada: updated, ...x }) => ({ ...x, lpd_id: baru.id }))
      if (copiedItems.length) {
        const { error: itemError } = await supabase.from('lpd_item').insert(copiedItems)
        if (itemError) {
          await supabase.from('lpd_dokumen').delete().eq('id', baru.id)
          throw itemError
        }
      }
      await Promise.all([reloadDokumen(), reloadItems()])
      setSelectedId(baru.id); setInfo(`Revisi ${revision} berhasil dibuat.`)
    } catch (e) { setError(e.message || 'Gagal membuat revisi LPD.') }
    finally { setBusy(false) }
  }

  async function ekspor() {
    if (!aktif) return
    setError(''); setInfo('')
    try { await eksporLPDExcel(aktif, itemsAktif); setInfo('File Excel LPD berhasil disiapkan.') }
    catch (e) { setError(`Gagal mengekspor LPD: ${e.message || e}`) }
  }

  return (
    <>
      <div className="sect">
        <div><h1>LPD · Laporan Pemanfaatan Dana</h1><div className="m">Catat realisasi dana melalui Bank dan Petty Cash. Format LPD digunakan bersama untuk FFC dan BUYD.</div></div>
        <Link href="/pic/rab" className="btn-line">← Buka RAB</Link>
      </div>

      <div className="card">
        <div className="f" style={{ justifyContent: 'space-between', marginTop: 0 }}>
          <div><b>Buat LPD</b><div className="m">LPD dapat dibuat dari Jadwal Aksi atau dibuat manual.</div></div>
          <div className="f" style={{ marginTop: 0 }}>
            {['Semua','FFC','BUYD'].map((p) => <button key={p} type="button" className={programFilter === p ? '' : 'sec'} onClick={() => setProgramFilter(p)}>{p}</button>)}
          </div>
        </div>
        <div className="grid2">
          <div>
            <label>Pilih Jadwal Aksi (opsional)
              <select value={jadwalBaru} onChange={(e) => setJadwalBaru(e.target.value)}>
                <option value="">Pilih jadwal yang akan dibuatkan LPD…</option>
                {jadwalTersedia.filter((j) => programFilter === 'Semua' || j.program === programFilter).map((j) => <option key={j.id} value={j.id}>{j.tanggal || 'Tanpa tanggal'} · {j.program} · {j.lokasi || j.kota || `Jadwal #${j.id}`}</option>)}
              </select>
            </label>
            <div className="m">Data kegiatan, program, tanggal, dan tautan RAB akan diambil dari jadwal jika tersedia.</div>
          </div>
          <div className="f" style={{ alignItems: 'end', marginTop: 0 }}>
            <button type="button" disabled={busy || !jadwalBaru} onClick={() => buatLPD(jadwalBaru)}>＋ Buat dari Jadwal</button>
          </div>
        </div>
        <div className="grid2" style={{ marginTop: 10 }}>
          <div>
            <label>Program untuk LPD manual
              <select value={programBaru} onChange={(e) => setProgramBaru(e.target.value)}><option value="FFC">FFC</option><option value="BUYD">BUYD</option></select>
            </label>
          </div>
          <div>
            <label>Hubungkan dengan RAB (opsional)
              <select value={rabBaru} onChange={(e) => setRabBaru(e.target.value)}>
                <option value="">Tidak dihubungkan</option>
                {rabDokumen.map((r) => <option key={r.id} value={r.id}>{r.program} · {r.judul} · {r.status}</option>)}
              </select>
            </label>
          </div>
        </div>
        <div className="f"><button type="button" className="sec" disabled={busy} onClick={() => buatLPD(null)}>＋ Buat LPD manual</button></div>
        <div className="m">Template aktif: {templateTahun?.nama || `LPD Program Pangan ${yearOf(header.tanggal || today())} · template bawaan`}. Setiap dokumen menyimpan snapshot template agar format tahun berikutnya tidak mengubah arsip lama.</div>
      </div>

      <div className="sect"><h2>Daftar LPD</h2><span className="m">{filteredDocs.length} dokumen</span></div>
      <div className="grid2">
        {filteredDocs.map((d) => {
          const rows = items.filter((x) => String(x.lpd_id) === String(d.id))
          const sum = rows.reduce((s,x) => s + Object.values(x.rincian || {}).reduce((a,v) => a + num(v),0), 0)
          return <button type="button" key={d.id} className="card" onClick={() => { setSelectedId(d.id); setEditor(null); setError(''); setInfo('') }} style={{ textAlign: 'left', cursor: 'pointer', borderColor: String(selectedId) === String(d.id) ? 'var(--a)' : undefined, background: String(selectedId) === String(d.id) ? 'var(--a2)' : undefined }}>
            <div className="f" style={{ justifyContent: 'space-between', marginTop: 0 }}><b>{d.no_lpd}</b><span className="badge">{d.status === 'final' ? 'Final' : 'Draft'}</span></div>
            <div>{d.kegiatan}</div>
            <div className="m">{d.program} · {formatTanggalLPD(d.tanggal)} · {d.jumlah_pm == null ? 'PM belum diisi' : `${fmt(d.jumlah_pm)} penerima manfaat`} · {rows.length} transaksi</div>
            <div style={{ fontWeight: 800, marginTop: 7 }}>{money(sum)}</div>
          </button>
        })}
      </div>
      {filteredDocs.length === 0 && <div className="card m">Belum ada LPD untuk filter ini.</div>}

      {aktif && (
        <>
          <div className="sect"><h2>{aktif.no_lpd}</h2><span className="badge">{terkunci ? 'Final · terkunci' : 'Draft'}</span></div>
          {aktif.jadwal_id && <div className="card" style={{ borderColor: 'var(--b)' }}><b>Terhubung dengan Jadwal Aksi #{aktif.jadwal_id}</b><div className="m">Program dan tanggal dokumen berasal dari jadwal saat LPD dibuat. Realisasi LPD dicatat terpisah dan tidak mengubah RAB/Jadwal.</div></div>}
          <div className="card">
            <div className="f" style={{ justifyContent: 'space-between', marginTop: 0 }}><h2 style={{ margin: 0 }}>Informasi LPD</h2><span className="m">Template: {aktif.template_nama || 'Format bawaan'} · v{aktif.template_versi || '1.0'}</span></div>
            <fieldset disabled={terkunci} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
              <div className="grid2">
                <label>No. LPD<input value={header.no_lpd || ''} onChange={(e) => setHeaderField('no_lpd', e.target.value)} /></label>
                <label>Tanggal LPD<input type="date" value={header.tanggal || ''} onChange={(e) => setHeaderField('tanggal', e.target.value)} /></label>
                <label>Kegiatan<input value={header.kegiatan || ''} onChange={(e) => setHeaderField('kegiatan', e.target.value)} /></label>
                <label>Divisi<input value={header.divisi || ''} onChange={(e) => setHeaderField('divisi', e.target.value)} /></label>
                <label>Jumlah penerima manfaat<input type="number" min="0" step="1" value={header.jumlah_pm ?? ''} onChange={(e) => setHeaderField('jumlah_pm', e.target.value)} /></label>
              </div>
              <div className="m" style={{ marginTop: 6 }}>{aktif.jadwal_id ? 'Jumlah penerima manfaat tersinkron ke Jadwal Aksi dan RAB draft. Data Aset menjadi acuan awal untuk jadwal mendatang; angka aktual dari satu kegiatan tidak menimpa profil utama aset.' : 'Jumlah penerima manfaat diambil dari total rincian RAB saat dokumen dibuat, atau dapat diisi manual.'}</div>
              <div className="grid2" style={{ marginTop: 8 }}>
                <label>Program<input value={aktif.program} disabled /></label>
                <label>RAB terkait<input value={rabTerkait ? `${rabTerkait.no_rab || rabTerkait.judul} · ${rabTerkait.status}` : 'Belum dihubungkan'} disabled /></label>
              </div>
              {aktif.template_snapshot?.field_header?.map((field) => <label key={field.key}>{field.label || field.key}<input value={header.data_tambahan?.[field.key] || ''} onChange={(e) => setHeader((x) => ({ ...x, data_tambahan: { ...(x.data_tambahan || {}), [field.key]: e.target.value } }))} /></label>)}
              {!terkunci && <div className="f"><button type="button" disabled={busy} onClick={simpanHeader}>Simpan informasi LPD</button></div>}
            </fieldset>
          </div>

          {rabTerkait && (
            <div className="card" style={{ borderColor: 'var(--b)' }}>
              <div className="f" style={{ justifyContent: 'space-between', marginTop: 0 }}><b>Referensi RAB</b><Link href="/pic/rab" className="btn-line">Buka RAB</Link></div>
              <div className="grid2">
                <div><div className="m">Total Rencana RAB</div><h2>{money(totalRencana)}</h2></div>
                <div><div className="m">Total Realisasi LPD</div><h2>{money(totalAktual)}</h2></div>
                <div><div className="m">Selisih Rencana - Realisasi</div><h2 style={{ color: totalRencana - totalAktual < 0 ? 'var(--r)' : 'var(--a)' }}>{money(totalRencana - totalAktual)}</h2></div>
                <div><div className="m">Status RAB</div><b>{rabTerkait.status}</b></div>
              </div>
              <div className="m">Angka RAB hanya menjadi pembanding. LPD mencatat transaksi aktual dan tidak mengubah angka rencana pada RAB.</div>
            </div>
          )}

          {['bank','petty_cash'].map((kanal) => {
            const data = kanal === 'bank' ? bank : petty
            const label = kanal === 'bank' ? 'BANK' : 'PETTY CASH'
            const advanceKey = kanal === 'bank' ? 'dana_dicairkan_bank' : 'dana_dicairkan_petty_cash'
            const advance = num(header[advanceKey])
            return <div className="card" key={kanal}>
              <div className="f" style={{ justifyContent: 'space-between', marginTop: 0 }}><div><h2 style={{ margin: 0 }}>{label}</h2><div className="m">Catat transaksi berdasarkan sumber pembayaran.</div></div><button type="button" disabled={terkunci} onClick={() => tambahTransaksi(kanal)}>＋ Tambah transaksi</button></div>
              <div className="sc"><table className="rab-grid-table"><thead><tr><th>No.</th><th>Tanggal</th><th>Deskripsi</th>{kolom.map((c) => <th key={c.key}>{c.label}</th>)}{(aktif.template_snapshot?.field_item || []).map((field) => <th key={field.key}>{field.label || field.key}</th>)}<th>Jumlah</th><th>Aksi</th></tr></thead><tbody>
                {data.rows.map((x, i) => <tr key={x.id}><td>{i + 1}</td><td>{x.tanggal || '-'}</td><td>{x.deskripsi}</td>{kolom.map((c) => <td key={c.key} style={{ textAlign: 'right' }}>{money(x.rincian?.[c.key])}</td>)}{(aktif.template_snapshot?.field_item || []).map((field) => <td key={field.key}>{x.data_tambahan?.[field.key] || '-'}</td>)}<td><b>{money(jumlahRincianLPD(x, kolom))}</b></td><td>{!terkunci && <><button type="button" className="sec" onClick={() => editTransaksi(x)}>Edit</button> <button type="button" className="sec" onClick={() => hapusTransaksi(x)}>Hapus</button></>}</td></tr>)}
                {data.rows.length === 0 && <tr><td colSpan={kolom.length + (aktif.template_snapshot?.field_item || []).length + 5} className="m">Belum ada transaksi {label.toLowerCase()}.</td></tr>}
              </tbody></table></div>
              <div className="grid2" style={{ marginTop: 12 }}>
                <div><div className="m">Total pengeluaran {label}</div><h2>{money(data.total)}</h2></div>
                <div><label>Dana dicairkan / uang muka ({label})<input type="number" min="0" value={header[advanceKey] ?? 0} disabled={terkunci} onChange={(e) => setHeaderField(advanceKey, e.target.value)} /></label></div>
                <div><div className="m">Sisa dana {label}</div><h2 style={{ color: advance - data.total < 0 ? 'var(--r)' : 'var(--a)' }}>{money(advance - data.total)}</h2></div>
                <div className="m" style={{ alignSelf: 'end' }}>Sisa dana dihitung otomatis dari dana dicairkan dikurangi total transaksi.</div>
              </div>
            </div>
          })}

          <div className="card">
            <h2>Pengembalian sisa dana dan pengesahan</h2>
            <fieldset disabled={terkunci} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
              <div className="grid2">
                <label>Tanggal penerimaan sisa dana<input type="date" value={header.tanggal_penerimaan_sisa || ''} onChange={(e) => setHeaderField('tanggal_penerimaan_sisa', e.target.value)} /></label>
                <label>Metode penerimaan<select value={header.metode_penerimaan_sisa || ''} onChange={(e) => setHeaderField('metode_penerimaan_sisa', e.target.value)}><option value="">Belum diterima</option><option value="transfer">Transfer</option><option value="tunai">Tunai</option></select></label>
              </div>
              <label>Nama penerima / paraf terima sisa dana<input value={header.nama_penerima_sisa || ''} onChange={(e) => setHeaderField('nama_penerima_sisa', e.target.value)} /></label>
              <div className="grid2">
                <label>PIC Program<input value={header.nama_pic || ''} onChange={(e) => setHeaderField('nama_pic', e.target.value)} /></label>
                <label>Admin<input value={header.nama_admin || ''} onChange={(e) => setHeaderField('nama_admin', e.target.value)} /></label>
                <label>Leader Program<input value={header.nama_leader || ''} onChange={(e) => setHeaderField('nama_leader', e.target.value)} /></label>
                <label>Finance<input value={header.nama_finance || ''} onChange={(e) => setHeaderField('nama_finance', e.target.value)} /></label>
              </div>
              {!terkunci && <div className="f"><button type="button" disabled={busy} onClick={simpanHeader}>Simpan pengesahan</button></div>}
            </fieldset>
          </div>

          <div className="card rab-total">
            <div className="grid2">
              <div><div className="m">Total pengeluaran Bank</div><h2>{money(bank.total)}</h2></div>
              <div><div className="m">Total pengeluaran Petty Cash</div><h2>{money(petty.total)}</h2></div>
              <div><div className="m">TOTAL PENGELUARAN LPD</div><div style={{ fontSize: 25, fontWeight: 800, color: 'var(--a)' }}>{money(totalAktual)}</div></div>
              <div><div className="m">Total dana dicairkan</div><h2>{money(num(header.dana_dicairkan_bank) + num(header.dana_dicairkan_petty_cash))}</h2></div>
            </div>
          </div>

          <div className="f">
            <button type="button" disabled={busy} onClick={ekspor}>↓ Ekspor LPD Excel</button>
            {!terkunci && <button type="button" disabled={busy} className="sec" onClick={finalkan}>Finalkan LPD</button>}
            {terkunci && <button type="button" disabled={busy} onClick={buatRevisi}>Buat revisi</button>}
            {terkunci && <span className="m">Dokumen final terkunci sebagai arsip.</span>}
          </div>
        </>
      )}

      {editor && (
        <div className="modal" onClick={() => !busy && setEditor(null)}><div style={{ maxWidth: 700 }} onClick={(e) => e.stopPropagation()}>
          <h2>{editor.id ? 'Edit transaksi LPD' : `Tambah transaksi · ${editor.kanal === 'bank' ? 'Bank' : 'Petty Cash'}`}</h2>
          <label>Sumber pembayaran<select value={editor.kanal} onChange={(e) => setEditor((x) => ({ ...x, kanal: e.target.value }))}><option value="bank">Bank</option><option value="petty_cash">Petty Cash</option></select></label>
          <div className="grid2">
            <label>Tanggal transaksi<input type="date" value={editor.tanggal || ''} onChange={(e) => setEditor((x) => ({ ...x, tanggal: e.target.value }))} /></label>
            <label>Deskripsi<input value={editor.deskripsi || ''} onChange={(e) => setEditor((x) => ({ ...x, deskripsi: e.target.value }))} placeholder="Contoh: Pembelian bahan makanan / BBM / perlengkapan" /></label>
          </div>
          <h3>Rincian pengeluaran</h3>
          <div className="grid2">
            {kolom.map((c) => <label key={c.key}>{c.label} (Rp)<input type="number" min="0" value={editor.rincian?.[c.key] ?? 0} onChange={(e) => ubahNominal(c.key, e.target.value)} /></label>)}
            {(aktif?.template_snapshot?.field_item || []).map((field) => <label key={field.key}>{field.label || field.key}{field.type === 'textarea' ? <textarea rows={2} value={editor.data_tambahan?.[field.key] || ''} onChange={(e) => setEditor((x) => ({ ...x, data_tambahan: { ...(x.data_tambahan || {}), [field.key]: e.target.value } }))} /> : <input type={field.type || 'text'} value={editor.data_tambahan?.[field.key] || ''} onChange={(e) => setEditor((x) => ({ ...x, data_tambahan: { ...(x.data_tambahan || {}), [field.key]: e.target.value } }))} />}</label>)}
          </div>
          <div className="card" style={{ margin: '12px 0', background: 'var(--a2)' }}><div className="m">Jumlah transaksi</div><h2>{money(jumlahRincianLPD(editor, kolom))}</h2></div>
          <div className="f"><button type="button" disabled={busy} onClick={simpanTransaksi}>{busy ? 'Menyimpan…' : 'Simpan transaksi'}</button><button type="button" className="sec" disabled={busy} onClick={() => setEditor(null)}>Batal</button></div>
        </div></div>
      )}

      {(error || errorDatabase) && <div className="err card">{error || `Ada tabel LPD yang belum tersedia. Jalankan migrasi_v23.sql setelah migrasi_v22.sql. Detail: ${errorDatabase}`}</div>}
      {info && <div className="card ok">{info}</div>}
    </>
  )
}
