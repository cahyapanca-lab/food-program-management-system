'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { LABEL_TAHAP } from '@/lib/checklist'

const tglPendek = (s) =>
  new Date(`${s}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })

export default function KendalaLainnyaForm({ aksi = [], label }) {
  const [pilihId, setPilihId] = useState('')
  const [tahap, setTahap] = useState('')
  const [catatan, setCatatan] = useState('')
  const [simpan, setSimpan] = useState(false)
  const [pesan, setPesan] = useState('')
  const [err, setErr] = useState('')

  const aktif = aksi.find((j) => String(j.id) === String(pilihId)) || aksi[0] || null

  useEffect(() => {
    if (!aksi.length) {
      setPilihId('')
      setTahap('')
      setCatatan('')
      return
    }
    const target = aksi.find((j) => String(j.id) === String(pilihId)) || aksi[0]
    setPilihId(String(target.id))
    setTahap(target.bottleneck_tahap || '')
    setCatatan(target.bottleneck || '')
    setPesan('')
    setErr('')
  }, [aksi, pilihId])

  async function onSubmit(e) {
    e.preventDefault()
    if (!aktif) return
    setSimpan(true)
    setPesan('')
    setErr('')
    const { error } = await supabase
      .from('jadwal_aksi')
      .update({
        bottleneck_tahap: tahap || null,
        bottleneck: catatan.trim() || null,
      })
      .eq('id', aktif.id)
    setSimpan(false)
    if (error) {
      setErr(error.message || 'Gagal menyimpan kendala lainnya')
      return
    }
    setPesan('Kendala lainnya tersimpan dan otomatis masuk ke rekap, Excel, serta PPT.')
  }

  return (
    <div className="card">
      <h2>Kendala lainnya / bottleneck</h2>
      <div className="m">
        Catat hambatan di luar kendala utama aksi pada periode <b>{label}</b> (misalnya koordinasi, cuaca, stok, armada, atau proses persiapan). Menyimpan bagian ini <b>tidak mengubah status aksi</b>.
      </div>

      {!aksi.length ? (
        <div className="m">Belum ada jadwal aksi pada periode ini.</div>
      ) : (
        <form onSubmit={onSubmit} style={{ marginTop: 10 }}>
          <div className="f" style={{ marginTop: 0 }}>
            <label style={{ flex: '2 1 260px', margin: 0 }}>
              Pilih aksi
              <select value={aktif?.id ?? ''} onChange={(e) => setPilihId(e.target.value)}>
                {aksi.map((j) => (
                  <option key={j.id} value={j.id}>
                    {tglPendek(j.tanggal)} · [{j.program}] {j.lokasi}{j.kota ? ` (${j.kota})` : ''}
                    {String(j.bottleneck || '').trim() ? ' • ada catatan' : ''}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ flex: '1 1 200px', margin: 0 }}>
              Tahap persiapan (opsional)
              <select value={tahap} onChange={(e) => setTahap(e.target.value)}>
                <option value="">— Tanpa tahap khusus —</option>
                {Object.entries(LABEL_TAHAP).map(([kode, namaTahap]) => (
                  <option key={kode} value={kode}>{namaTahap}</option>
                ))}
              </select>
            </label>
          </div>

          <label style={{ display: 'block', marginTop: 10 }}>
            Kolom kendala lainnya
            <textarea
              rows={3}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Tuliskan kendala lainnya, hambatan lapangan, atau catatan bottleneck di sini…"
            />
          </label>

          <div className="f" style={{ marginTop: 10 }}>
            <button type="submit" disabled={simpan}>{simpan ? 'Menyimpan…' : 'Simpan kendala lainnya'}</button>
            {catatan.trim() && (
              <button
                type="button"
                className="sec"
                disabled={simpan}
                onClick={() => setCatatan('')}
              >
                Kosongkan catatan
              </button>
            )}
            {pesan && <span className="m" style={{ color: 'var(--ok, #1F7A43)' }}>{pesan}</span>}
            {err && <span className="err">{err}</span>}
          </div>
        </form>
      )}
    </div>
  )
}
