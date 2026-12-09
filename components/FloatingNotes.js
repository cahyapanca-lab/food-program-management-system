'use client'
import { useMemo, useState, useEffect } from 'react'
import { useTable } from '@/lib/useTable'
import { nilaiItem, rupiah } from '@/lib/rab'

const fmtQty = (n) => new Intl.NumberFormat('id-ID',{maximumFractionDigits:2}).format(Number(n)||0)
const unitProgram = (program) => program === 'BUYD' ? 'kg beras' : 'porsi'
const WA = 'https://wa.me/?text='

export default function FloatingNotes() {
  const { rows: rabDocs } = useTable('rab_dokumen', { order: 'dibuat_pada', asc: false })
  const { rows: rabItems } = useTable('rab_item', { order: 'urutan' })
  const { rows: jadwal } = useTable('jadwal_aksi', { order: 'tanggal' })
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState('notes')
  const [notes, setNotes] = useState('')
  const [rabId, setRabId] = useState('')
  const [jenis, setJenis] = useState('bantuan')
  const [selected, setSelected] = useState([])
  const [vendor, setVendor] = useState('vendor_sr')
  const [manualVendor, setManualVendor] = useState('')
  const [cashTo, setCashTo] = useState('')
  const [lokasi, setLokasi] = useState('')
  const [customTitle, setCustomTitle] = useState('')
  const [statusMsg, setStatusMsg] = useState('')

  useEffect(() => {
    try { setNotes(localStorage.getItem('fpms-floating-notes') || '') } catch {}
  }, [])
  useEffect(() => {
    try { localStorage.setItem('fpms-floating-notes', notes) } catch {}
  }, [notes])

  const docs = useMemo(() => rabDocs.filter(d => d.status !== 'arsip'), [rabDocs])
  const activeDoc = docs.find(d => String(d.id) === String(rabId)) || null
  const items = useMemo(() => rabItems.filter(x => String(x.rab_id) === String(rabId)), [rabItems, rabId])
  const impl = items.filter(x => x.jenis === 'implementasi')
  const ops = items.filter(x => x.jenis === 'operasional')
  const available = jenis === 'bantuan' ? impl : ops
  const selectedItems = available.filter(x => selected.includes(String(x.id)))
  const totalSelected = selectedItems.reduce((s,x)=>s+nilaiItem(x),0)

  useEffect(() => {
    if (!docs.length) { setRabId(''); return }
    if (!docs.some(d => String(d.id) === String(rabId))) setRabId(String(docs[0].id))
  }, [docs, rabId])
  useEffect(() => { setSelected([]); setStatusMsg('') }, [rabId, jenis])

  const jadwalFor = (item) => jadwal.find(j => String(j.id) === String(item.jadwal_id))
  const titleFor = (item) => {
    const j = jadwalFor(item)
    return item.uraian || j?.lokasi || 'Kegiatan'
  }
  const qtyFor = (item) => (Number(item.qty)||0) * (Number(item.frekuensi)||1)
  const priceFor = (item) => Number(item.harga_satuan)||0

  function buatPesan() {
    if (!activeDoc) return ''
    if (!selectedItems.length) { setStatusMsg('Pilih minimal satu rincian dari RAB.'); return '' }
    const program = activeDoc.program
    const header = jenis === 'bantuan'
      ? (program === 'BUYD' ? 'Pengajuan BUYD : Beras BUYD' : 'FFC: Catering FFC')
      : 'Pengajuan Operasional'
    const lines = selectedItems.map((x) => {
      const qty = qtyFor(x), price = priceFor(x), total = nilaiItem(x)
      if (jenis === 'operasional') return `• ${x.uraian} | ${fmtQty(x.qty)} ${x.satuan || 'unit'} x frekuensi ${fmtQty(x.frekuensi || 1)} x ${rupiah(price)} = ${rupiah(total)}${x.keterangan ? ' | '+x.keterangan : ''}`
      const place = program === 'BUYD' ? (customTitle.trim() || titleFor(x)) : (lokasi.trim() || x.kota || titleFor(x))
      return `• ${program === 'BUYD' ? 'Beras BUYD' : 'Catering FFC'} ${place} | ${fmtQty(qty)} ${unitProgram(program)} x ${rupiah(price)} = ${rupiah(total)}`
    })
    let routing = ''
    if (jenis === 'operasional') {
      if (!cashTo.trim()) { setStatusMsg('Isi nama penerima cash terlebih dahulu.'); return '' }
      routing = `\n\nMetode: Cash\nCash ke: ${cashTo.trim()}`
    } else if (vendor === 'vendor_sr') {
      routing = program === 'BUYD'
        ? '\n\nKirim ke: Vendor SR (konfirmasi GA)\nTransfer ke BCA: 8692238906\nA.n. Indrawati'
        : '\n\nKirim ke: Vendor SR (konfirmasi GA)\nTransfer ke: Eka Febriansyah\nDana: 081392142708'
    } else {
      if (!manualVendor.trim()) { setStatusMsg('Isi nama jejaring atau vendor tujuan.'); return '' }
      routing = `\n\nKirim ke: ${vendor === 'jejaring' ? 'Jejaring' : 'Vendor lain'}\nNama / tujuan: ${manualVendor.trim()}`
    }
    setStatusMsg('')
    return `${header}\nProgram: ${program}\nRAB: ${activeDoc.judul}\nLokasi: ${activeDoc.lokasi || '-'}\n\n${lines.join('\n')}\n\nTotal pengajuan: ${rupiah(totalSelected)}${routing}`
  }

  function kirimWA() {
    const msg = buatPesan()
    if (!msg) return
    window.open(WA + encodeURIComponent(msg), '_blank', 'noopener,noreferrer')
  }
  async function salinPesan() {
    const msg = buatPesan()
    if (!msg) return
    try { await navigator.clipboard.writeText(msg); setStatusMsg('Format pengajuan berhasil disalin.') }
    catch { setStatusMsg('Gagal menyalin. Coba gunakan tombol WhatsApp.') }
  }

  return (
    <div className="fpms-float-notes">
      {!open ? (
        <button type="button" className="fpms-notes-launch" onClick={() => setOpen(true)} aria-label="Buka catatan dan pengajuan">✎<span>Notes</span></button>
      ) : (
        <section className="fpms-notes-panel" aria-label="Catatan dan pengajuan">
          <header className="fpms-notes-head">
            <div><b>Catatan & Pengajuan</b><small>FPMS · tersimpan di perangkat ini</small></div>
            <div className="fpms-notes-head-actions">
              <button type="button" onClick={() => setOpen(false)} aria-label="Minimalkan">—</button>
              <button type="button" onClick={() => {setOpen(false);setTab('notes')}} aria-label="Tutup">×</button>
            </div>
          </header>
          <div className="fpms-notes-tabs">
            <button type="button" className={tab==='notes'?'active':''} onClick={()=>setTab('notes')}>Notes</button>
            <button type="button" className={tab==='request'?'active':''} onClick={()=>setTab('request')}>Pengajuan WhatsApp</button>
          </div>
          {tab === 'notes' ? (
            <div className="fpms-notes-body">
              <label>Catatan pribadi / pengingat</label>
              <textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={10} placeholder="Tulis catatan, kebutuhan, atau pengingat di sini…"/>
              <p>Catatan tersimpan otomatis pada browser/perangkat ini, tidak masuk ke RAB atau database bersama.</p>
              <button type="button" className="primary" onClick={()=>setTab('request')}>Buat pengajuan dari RAB →</button>
            </div>
          ) : (
            <div className="fpms-notes-body">
              <label>Pilih RAB</label>
              <select value={rabId} onChange={e=>setRabId(e.target.value)}>
                <option value="">Pilih dokumen RAB…</option>
                {docs.map(d=><option key={d.id} value={d.id}>{d.program} · {d.judul} · {d.status}</option>)}
              </select>
              {activeDoc && <div className="fpms-rab-summary"><b>{activeDoc.program} · {activeDoc.status}</b><span>{activeDoc.lokasi || 'Lokasi belum diisi'}</span><small>Rincian otomatis mengikuti item RAB terpilih. Total dokumen: {rupiah(items.reduce((s,x)=>s+nilaiItem(x),0))}</small></div>}
              <div className="fpms-notes-choice">
                <button type="button" className={jenis==='bantuan'?'active':''} onClick={()=>setJenis('bantuan')}>Bantuan implementasi</button>
                <button type="button" className={jenis==='operasional'?'active':''} onClick={()=>setJenis('operasional')}>Operasional</button>
              </div>
              {activeDoc && (
                <>
                  <div className="fpms-select-list">
                    <div className="fpms-select-list-head"><b>{jenis==='bantuan'?'Rincian bantuan implementasi':'Rincian operasional'}</b><small>{selectedItems.length} dipilih · {rupiah(totalSelected)}</small></div>
                    {available.map(x=><label className="fpms-rab-row" key={x.id}>
                      <input type="checkbox" checked={selected.includes(String(x.id))} onChange={e=>setSelected(old=>e.target.checked?[...old,String(x.id)]:old.filter(id=>id!==String(x.id)))}/>
                      <span><b>{x.uraian}</b><small>{fmtQty(x.qty)} {x.satuan || ''} × {fmtQty(x.frekuensi || 1)} × {rupiah(x.harga_satuan)} = {rupiah(nilaiItem(x))}</small></span>
                    </label>)}
                    {!available.length && <p>Belum ada rincian pada bagian ini di RAB terpilih.</p>}
                  </div>
                  {jenis==='bantuan' ? (
                    <>
                      {activeDoc.program==='BUYD' ? <label>Nama pesantren / panti (opsional, jika ingin mengganti uraian RAB)<input value={customTitle} onChange={e=>setCustomTitle(e.target.value)} placeholder="Nama pesantren / panti"/></label>
                      : <label>Lokasi FFC (opsional, jika ingin mengganti lokasi RAB)<input value={lokasi} onChange={e=>setLokasi(e.target.value)} placeholder="Nama lokasi FFC"/></label>}
                      <label>Kirim ke</label>
                      <select value={vendor} onChange={e=>setVendor(e.target.value)}>
                        <option value="vendor_sr">Opsi 1 · Vendor SR (konfirmasi GA)</option>
                        <option value="jejaring">Opsi 2 · Jejaring</option>
                        <option value="vendor_lain">Opsi 3 · Vendor lain</option>
                      </select>
                      {vendor!=='vendor_sr' && <label>Nama jejaring / vendor<input value={manualVendor} onChange={e=>setManualVendor(e.target.value)} placeholder="Isi nama tujuan"/></label>}
                      {vendor==='vendor_sr' && <div className="fpms-rab-summary"><b>Detail tujuan transfer</b><span>{activeDoc.program==='BUYD'?'BCA · 8692238906 · Indrawati':'Eka Febriansyah · Dana 081392142708'}</span><small>Pengajuan hanya menyiapkan pesan. Konfirmasi detail pembayaran dengan GA sebelum transaksi.</small></div>}
                    </>
                  ) : (
                    <label>Cash ke (nama penerima)<input value={cashTo} onChange={e=>setCashTo(e.target.value)} placeholder="Nama penerima cash"/></label>
                  )}
                  <div className="fpms-wa-actions">
                    <button type="button" className="primary" onClick={kirimWA}>Kirim via WhatsApp ↗</button>
                    <button type="button" onClick={salinPesan}>Salin format</button>
                  </div>
                  {statusMsg && <p className="fpms-notes-status" role="status">{statusMsg}</p>}
                  <p className="fpms-notes-foot">Nominal dihitung dari qty × frekuensi × harga satuan pada RAB. Periksa kembali rincian dan penerima sebelum mengirim.</p>
                </>
              )}
              {!activeDoc && <p>Pilih dokumen RAB untuk memuat rincian bantuan dan operasional.</p>}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
