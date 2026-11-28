'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { rencanaSinkron, terapkanSinkron, rencanaAset, terapkanAset, sinkronOtomatisAktif, setSinkronOtomatis } from '@/lib/sinkron'

// Sinkronisasi Jadwal Aksi <-> Data Aset <-> Story Aset.
//  1. Jadwal: nama lokasi, kota, titik peta, link maps, penerima manfaat (hanya aksi belum terlaksana), dan penghubung ke aset.
//  2. Aset: penanda "sudah implementasi" dan "implementasi terakhir" disamakan dengan aksi Terlaksana + catatan manual.
// Otomatis = hanya yang pasti (nama persis sama). Manual = juga nama yang mirip, dengan pratinjau.
export default function SinkronAset({ jadwal, aset, impl = [], reload }) {
  const [auto, setAuto] = useState(true)
  const [info, setInfo] = useState('')
  const [pratinjau, setPratinjau] = useState(null)
  const [busy, setBusy] = useState(false)
  const terakhir = useRef('')
  const siap = jadwal.length > 0 && aset.length > 0
  const pastiJ = useMemo(() => (siap ? rencanaSinkron(jadwal, aset, false) : []), [jadwal, aset, siap])
  const longgarJ = useMemo(() => (siap ? rencanaSinkron(jadwal, aset, true) : []), [jadwal, aset, siap])
  const rencanaA = useMemo(() => (siap ? rencanaAset(aset, jadwal, impl) : []), [aset, jadwal, impl, siap])
  useEffect(() => { setAuto(sinkronOtomatisAktif()) }, [])

  async function jalankan(j, a) {
    setBusy(true)
    const [rj, ra] = await Promise.all([j.length ? terapkanSinkron(j) : { ok: 0 }, a.length ? terapkanAset(a) : { ok: 0 }])
    setBusy(false)
    const galat = rj.galat || ra.galat
    reload?.()
    return { jadwal: rj.ok, aset: ra.ok, galat }
  }
  useEffect(() => {
    if (!auto || busy || (!pastiJ.length && !rencanaA.length)) return
    const sig = pastiJ.map((r) => r.j.id + JSON.stringify(r.patch)).join('|') + '#' + rencanaA.map((r) => r.aset.id + JSON.stringify(r.patch)).join('|')
    if (sig === terakhir.current) return // cegah pengulangan bila gagal
    terakhir.current = sig
    jalankan(pastiJ, rencanaA).then((h) => setInfo(h.galat ? `Sinkron otomatis gagal sebagian: ${h.galat}` : `🔄 Otomatis disinkronkan: ${h.jadwal} jadwal, ${h.aset} aset.`))
  }, [auto, pastiJ, rencanaA, busy]) // eslint-disable-line react-hooks/exhaustive-deps

  const total = Math.max(longgarJ.length, pastiJ.length) + rencanaA.length
  async function terapkan() {
    const h = await jalankan(pratinjau.j, pratinjau.a)
    setPratinjau(null)
    setInfo(h.galat ? `Sebagian gagal: ${h.galat}` : `✅ Disinkronkan: ${h.jadwal} jadwal, ${h.aset} aset. Story Aset ikut diperbarui.`)
  }
  return (
    <div className="f" style={{ margin: '0 0 10px' }}>
      <button type="button" className="sec" disabled={busy} onClick={() => { setInfo(''); total ? setPratinjau({ j: longgarJ, a: rencanaA }) : setInfo('✅ Jadwal, data aset, dan Story Aset sudah sinkron.') }}>
        🔄 Sinkronkan semua{total > 0 && <span className="badge">{total}</span>}
      </button>
      <label style={{ display: 'flex', gap: 6, alignItems: 'center', margin: 0, color: 'var(--t)' }}>
        <input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.target.checked); setSinkronOtomatis(e.target.checked); terakhir.current = '' }} /> Otomatis
      </label>
      {info && <span className="m">{info}</span>}
      {pratinjau && (
        <div className="modal" onClick={() => !busy && setPratinjau(null)}><div onClick={(e) => e.stopPropagation()}>
          <h2>Sinkronkan semua data?</h2>
          <div className="m">{pratinjau.j.length} jadwal dan {pratinjau.a.length} aset akan disesuaikan. Aksi yang sudah terlaksana tidak diubah angkanya; program dan satuan tidak diubah.</div>
          <div className="scy" style={{ maxHeight: 320, marginTop: 10 }}>
            {pratinjau.j.map((r) => (
              <div className="rel" key={`j${r.j.id}`} style={{ padding: '8px 10px' }}>
                <b>🗓 {r.j.tanggal}</b> · {r.aset.nama}<div className="m">{r.ringkas.join(' · ')}</div>
              </div>
            ))}
            {pratinjau.a.map((r) => (
              <div className="rel" key={`a${r.aset.id}`} style={{ padding: '8px 10px' }}>
                <b>🏠 {r.aset.nama}</b><div className="m">{r.ringkas.join(' · ')}</div>
              </div>
            ))}
          </div>
          <div className="f"><button type="button" disabled={busy} onClick={terapkan}>{busy ? 'Menyinkronkan…' : 'Terapkan'}</button><button type="button" className="sec" disabled={busy} onClick={() => setPratinjau(null)}>Batal</button></div>
        </div></div>
      )}
    </div>
  )
}
