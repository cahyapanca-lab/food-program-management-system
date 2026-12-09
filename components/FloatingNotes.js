'use client'
import { useMemo, useState, useEffect } from 'react'
import { useTable } from '@/lib/useTable'
import { nilaiItem, rupiah } from '@/lib/rab'

const fmtQty = (n) => new Intl.NumberFormat('id-ID',{maximumFractionDigits:2}).format(Number(n)||0)
const WA = 'https://wa.me/?text='
const makePayment = (program) => program === 'BUYD'
  ? { type:'vendor_sr', name:'Indrawati', bank:'BCA', account:'8692238906', note:'Konfirmasi GA' }
  : { type:'vendor_sr', name:'Eka Febriansyah', bank:'Dana', account:'081392142708', note:'Konfirmasi GA' }

export default function FloatingNotes() {
  const { rows: rabDocs } = useTable('rab_dokumen', { order:'dibuat_pada', asc:false })
  const { rows: rabItems } = useTable('rab_item', { order:'urutan' })
  const { rows: jadwal } = useTable('jadwal_aksi', { order:'tanggal' })
  const [open,setOpen] = useState(false)
  const [tab,setTab] = useState('notes')
  const [notes,setNotes] = useState('')
  const [rabId,setRabId] = useState('')
  const [jenis,setJenis] = useState('bantuan')
  const [itemId,setItemId] = useState('')
  const [drafts,setDrafts] = useState([])
  const [expandedDraftId,setExpandedDraftId] = useState('')
  const [statusMsg,setStatusMsg] = useState('')
  const [cashTo,setCashTo] = useState('')
  const [tanggal,setTanggal] = useState(new Date().toISOString().slice(0,10))

  useEffect(()=>{ try{setNotes(localStorage.getItem('fpms-floating-notes')||'')}catch{} },[])
  useEffect(()=>{ try{localStorage.setItem('fpms-floating-notes',notes)}catch{} },[notes])

  const docs = useMemo(()=>rabDocs.filter(d=>d.status!=='arsip'),[rabDocs])
  const activeDoc = docs.find(d=>String(d.id)===String(rabId))||null
  const items = useMemo(()=>rabItems.filter(x=>String(x.rab_id)===String(rabId)),[rabItems,rabId])
  const available = items.filter(x=>jenis==='bantuan'?x.jenis==='implementasi':x.jenis==='operasional')
  const chosen = available.find(x=>String(x.id)===String(itemId))||null
  const jadwalFor = (item) => jadwal.find(j=>String(j.id)===String(item?.jadwal_id))
  const titleFor = (item) => item?.uraian || jadwalFor(item)?.lokasi || activeDoc?.lokasi || 'Lokasi kegiatan'
  useEffect(()=>{if(!docs.length){setRabId('');return}if(!docs.some(d=>String(d.id)===String(rabId)))setRabId(String(docs[0].id))},[docs,rabId])
  useEffect(()=>{setItemId('')},[rabId,jenis])

  function addDraft(){
    if(!activeDoc||!chosen){setStatusMsg('Pilih dokumen RAB dan satu rincian terlebih dahulu.');return}
    const program=activeDoc.program
    const qty=(Number(chosen.qty)||0)*(Number(chosen.frekuensi)||1)
    const linkedSchedule=jadwalFor(chosen)
    const isJejaring=String(linkedSchedule?.pelaksana||'').trim().toLowerCase()==='jejaring'
    const payment=jenis==='operasional'
      ? {type:'cash',name:cashTo,bank:'',account:'',note:''}
      : isJejaring
        ? {type:'jejaring',name:linkedSchedule?.jejaring||'',bank:'',account:'',note:'Sesuai pelaksana Jejaring pada RAB'}
        : makePayment(program)
    const newDraft={id:`${Date.now()}-${Math.random().toString(36).slice(2,7)}`,program,jenis,docTitle:activeDoc.judul,docLocation:activeDoc.lokasi||'',itemId:chosen.id,title:chosen.uraian||titleFor(chosen),place:jenis==='operasional'?'':(jadwalFor(chosen)?.lokasi||activeDoc.lokasi||chosen.uraian||''),qty,unit:chosen.satuan|| (program==='BUYD'?'kg':'porsi'),price:Number(chosen.harga_satuan)||0,total:nilaiItem(chosen),payment}
    setDrafts(old=>[...old,newDraft])
    setExpandedDraftId(newDraft.id)
    setStatusMsg(isJejaring ? 'Rincian dari RAB dengan pelaksana Jejaring otomatis diarahkan ke Jejaring. Detail penerima bisa dilengkapi atau diubah.' : 'Rincian ditambahkan. Atur tujuan pembayaran untuk setiap pengajuan.')
    setItemId('')
  }
  function patchDraft(id,patch){setDrafts(old=>old.map(x=>x.id===id?{...x,...patch}:x))}
  function patchPayment(id,patch){setDrafts(old=>old.map(x=>x.id===id?{...x,payment:{...x.payment,...patch}}:x))}
  function removeDraft(id){setDrafts(old=>old.filter(x=>x.id!==id))}
  const total = drafts.reduce((s,x)=>s+(Number(x.total)||0),0)

  function formatLine(x,index){
    if(x.jenis==='operasional'){
      const p=x.payment
      return `${index+1}. ${x.title} > ${fmtQty(x.qty)} ${x.unit} @${rupiah(x.price)} = ${rupiah(x.total)}${p.name? ` Tunai ke: ${p.name}`:''}`
    }
    const isBuyd=x.program==='BUYD'
    const intro=isBuyd?'Beras BUYD':'Catering FFC'
    const qtyUnit=isBuyd?'kg':'porsi'
    const p=x.payment||{}
    let routing=''
    const paymentDetail = [p.bank, p.account].filter(Boolean).join(': ')
    if(p.type==='vendor_sr'){
      routing=`konfirmasi GA, (TF ke ${isBuyd ? paymentDetail : `an : ${p.name}${p.bank ? `, ${p.bank}`:''}${p.account ? ` : ${p.account}`:''}`}${isBuyd ? ` An : ${p.name}`:''})${p.note ? ` · ${p.note}`:''}`
    }else{
      const dest=p.type==='jejaring'?'Jejaring':'Vendor lain'
      routing=`TF ke ${dest} ${p.name||'Nama belum diisi'}${p.bank? `, ${p.bank}`:''}${p.account? `: ${p.account}`:''}${p.note? `, ${p.note}`:''}`
    }
    return `${index+1}. ${intro} ${x.place||x.title} > ${fmtQty(x.qty)} ${qtyUnit} @${rupiah(x.price)} = Rp ${new Intl.NumberFormat('id-ID').format(x.total)} ${routing}`
  }
  const tanggalLabel = tanggal ? new Date(tanggal+'T00:00:00').toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'}) : 'Tanggal belum diisi'
  const message = `List Pengajuan ${tanggalLabel} :\n` + drafts.map(formatLine).join('\n')
  function sendWA(){
    if(!drafts.length){setStatusMsg('Tambahkan minimal satu pengajuan.');return}
    const incomplete=drafts.find(x=>x.payment?.type!=='vendor_sr'&&!x.payment?.name?.trim())
    if(incomplete){setStatusMsg('Lengkapi nama penerima pada setiap pengajuan Jejaring/Vendor lain.');return}
    window.open(WA+encodeURIComponent(message),'_blank','noopener,noreferrer')
  }
  async function copyMessage(){
    if(!drafts.length){setStatusMsg('Tambahkan minimal satu pengajuan.');return}
    try{await navigator.clipboard.writeText(message);setStatusMsg('Rekap pengajuan berhasil disalin.')}catch{setStatusMsg('Gagal menyalin. Coba kirim melalui WhatsApp.')}
  }

  return <div className="fpms-float-notes">
    {!open?<button type="button" className="fpms-notes-launch" onClick={()=>setOpen(true)} aria-label="Buka catatan dan pengajuan">✎<span>Notes</span></button>:
    <section className="fpms-notes-panel" aria-label="Catatan dan pengajuan">
      <header className="fpms-notes-head"><div><b>Catatan & Pengajuan</b><small>FPMS · catatan tersimpan di perangkat</small></div><div className="fpms-notes-head-actions"><button type="button" onClick={()=>setOpen(false)} aria-label="Minimalkan">—</button><button type="button" onClick={()=>{setOpen(false);setTab('notes')}} aria-label="Tutup">×</button></div></header>
      <div className="fpms-notes-tabs"><button type="button" className={tab==='notes'?'active':''} onClick={()=>setTab('notes')}>Notes</button><button type="button" className={tab==='request'?'active':''} onClick={()=>setTab('request')}>Pengajuan WhatsApp</button></div>
      {tab==='notes'?<div className="fpms-notes-body"><label>Catatan pribadi / pengingat</label><textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={10} placeholder="Tulis catatan, kebutuhan, atau pengingat di sini…"/><p>Catatan tersimpan otomatis pada browser/perangkat ini dan tidak mengubah RAB.</p><button type="button" className="primary" onClick={()=>setTab('request')}>Buat pengajuan dari RAB →</button></div>:
      <div className="fpms-notes-body">
        <label>Tanggal rekap</label><input type="date" value={tanggal} onChange={e=>setTanggal(e.target.value)}/>
        <label>Pilih RAB</label><select value={rabId} onChange={e=>setRabId(e.target.value)}><option value="">Pilih dokumen RAB…</option>{docs.map(d=><option key={d.id} value={d.id}>{d.program} · {d.judul}</option>)}</select>
        {activeDoc&&<div className="fpms-rab-summary"><b>{activeDoc.program} · {activeDoc.status}</b><span>{activeDoc.judul} · {activeDoc.lokasi||'Lokasi belum diisi'}</span><small>Rincian dan nominal bersumber dari RAB terpilih. Setiap baris dapat memiliki tujuan pembayaran berbeda.</small></div>}
        <div className="fpms-notes-choice"><button type="button" className={jenis==='bantuan'?'active':''} onClick={()=>setJenis('bantuan')}>BUYD / FFC</button><button type="button" className={jenis==='operasional'?'active':''} onClick={()=>setJenis('operasional')}>Operasional</button></div>
        <label>{jenis==='bantuan'?'Pilih rincian implementasi':'Pilih rincian operasional'}</label>
        <select value={itemId} onChange={e=>setItemId(e.target.value)}><option value="">Pilih rincian RAB…</option>{available.map(x=><option key={x.id} value={x.id}>{x.uraian} · {rupiah(nilaiItem(x))}</option>)}</select>
        {chosen&&<div className="fpms-rab-summary"><b>{chosen.uraian}</b><span>{fmtQty((Number(chosen.qty)||0)*(Number(chosen.frekuensi)||1))} {chosen.satuan||''} × {rupiah(chosen.harga_satuan)} = {rupiah(nilaiItem(chosen))}</span></div>}
        {jenis==='operasional'&&<><label>Cash ke (nama penerima)</label><input value={cashTo} onChange={e=>setCashTo(e.target.value)} placeholder="Nama penerima cash"/></>}
        <button type="button" className="primary" onClick={addDraft}>+ Tambahkan ke daftar pengajuan</button>
        <div className="fpms-select-list">
          <div className="fpms-select-list-head"><b>Daftar pengajuan WhatsApp</b><small>{drafts.length} item · Total {rupiah(total)}</small></div>
          {!drafts.length&&<p style={{padding:10}}>Belum ada pengajuan. Tambahkan rincian dari RAB di atas.</p>}
          {drafts.map((x,i)=><div className="fpms-wa-draft" key={x.id}>
            <div className="fpms-wa-draft-title"><b>{i+1}. {x.program==='BUYD'?'Beras BUYD':x.program==='FFC'?'Catering FFC':'Operasional'}</b><button type="button" onClick={()=>removeDraft(x.id)}>Hapus</button></div>
            <div className="fpms-wa-draft-quick"><b>{x.place||x.title}</b><span>{fmtQty(x.qty)} {x.program==='BUYD'?'kg':x.program==='FFC'?'porsi':x.unit} · {rupiah(x.total)}</span><small>{x.payment.type==='vendor_sr'?'Vendor SR · Konfirmasi GA':x.payment.type==='jejaring'?'Jejaring':x.payment.type==='vendor_lain'?'Vendor lain':'Tunai'}</small></div>
            <details className="fpms-draft-edit" open={expandedDraftId===x.id} onToggle={e=>{if(e.currentTarget.open)setExpandedDraftId(x.id);else if(expandedDraftId===x.id)setExpandedDraftId('')}}>
              <summary>{expandedDraftId===x.id?'Tutup pengaturan':'Edit lokasi & pembayaran'}</summary>
            <label>Nama lokasi / pesantren / panti</label><input value={x.place||x.title} onChange={e=>patchDraft(x.id,{place:e.target.value})}/>
            <div className="fpms-rab-summary"><span>{fmtQty(x.qty)} {x.program==='BUYD'?'kg':x.program==='FFC'?'porsi':x.unit} @ {rupiah(x.price)} = <b>{rupiah(x.total)}</b></span><small>Sumber: {x.docTitle} · item RAB: {x.title}</small></div>
            {x.jenis==='operasional'?<><label>Cash ke</label><input value={x.payment.name||''} onChange={e=>patchPayment(x.id,{name:e.target.value})}/></>:
            <>
              <label>Tujuan pembayaran untuk pengajuan ini</label>
              <select value={x.payment.type} onChange={e=>patchPayment(x.id,{...makePayment(x.program),type:e.target.value,name:e.target.value==='vendor_sr'?makePayment(x.program).name:'',bank:e.target.value==='vendor_sr'?makePayment(x.program).bank:'',account:e.target.value==='vendor_sr'?makePayment(x.program).account:''})}>
                <option value="vendor_sr">Vendor SR (konfirmasi GA)</option><option value="jejaring">Jejaring</option><option value="vendor_lain">Vendor lain</option>
              </select>
              <><div className="fpms-rab-summary"><b>{x.payment.type==='vendor_sr'?'Detail transfer Vendor SR · dapat disesuaikan':x.payment.type==='jejaring'?'Detail transfer Jejaring':'Detail transfer Vendor lain'}</b><small>{x.payment.type==='vendor_sr'?'Data awal mengikuti program, tetapi dapat diedit untuk pengajuan ini.':''}</small></div><label>Nama penerima / atas nama</label><input value={x.payment.name||''} onChange={e=>patchPayment(x.id,{name:e.target.value})} placeholder="Nama penerima"/><label>Bank / dompet digital</label><input value={x.payment.bank||''} onChange={e=>patchPayment(x.id,{bank:e.target.value})} placeholder="Nama bank / Dana"/><label>Nomor rekening / nomor tujuan</label><input value={x.payment.account||''} onChange={e=>patchPayment(x.id,{account:e.target.value})} placeholder="Nomor rekening atau nomor tujuan"/><label>Catatan / konfirmasi pembayaran</label><input value={x.payment.note||''} onChange={e=>patchPayment(x.id,{note:e.target.value})} placeholder="Contoh: konfirmasi GA (opsional)"/></>
            </>}
              </details>
          </div>)}
        </div>
        {drafts.length>0&&<><label>Preview pesan WhatsApp</label><textarea rows={Math.min(12,Math.max(5,drafts.length*2))} readOnly value={message}/><div className="fpms-rab-summary"><b>Total keseluruhan: {rupiah(total)}</b><small>Setiap pengajuan memiliki tujuan pembayaran masing-masing. Nominal sumber mengikuti RAB.</small></div><div className="fpms-wa-actions"><button type="button" className="primary" onClick={sendWA}>Kirim rekap via WhatsApp ↗</button><button type="button" onClick={copyMessage}>Salin format</button></div></>}
        {statusMsg&&<p className="fpms-notes-status" role="status">{statusMsg}</p>}
        <p className="fpms-notes-foot">Format tetap berupa daftar bernomor seperti contoh WhatsApp. Periksa kembali lokasi, nominal, dan penerima sebelum mengirim. Membuka WhatsApp tidak otomatis mengirim pesan.</p>
      </div>}
    </section>}
  </div>
}
