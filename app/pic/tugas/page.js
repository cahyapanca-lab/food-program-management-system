'use client'
import { useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useTable } from '@/lib/useTable'
import { iso } from '@/lib/util'
import { STATUS_TUGAS, URUT_STATUS, PRIORITAS, terlambatTugas } from '@/lib/tugas'
import TugasForm from '@/components/TugasForm'
import MultiSelectFilter from '@/components/MultiSelectFilter'

export default function TugasPage() {
  const { rows, reload, error } = useTable('tugas', { order: 'urutan' })
  const { rows: aset } = useTable('aset')
  const { rows: jadwal } = useTable('jadwal_aksi', { order: 'tanggal' })
  const [edit, setEdit] = useState(null)
  const [q, setQ] = useState('')
  const [fpj, setFpj] = useState([])
  const [fpr, setFpr] = useState([])
  const [over, setOver] = useState('')
  const [urut, setUrut] = useState('manual')
  const [telatSaja, setTelatSaja] = useState(false)
  const [sembunyiSelesai, setSembunyiSelesai] = useState(false)
  const [info, setInfo] = useState('')
  const [mobileStatus, setMobileStatus] = useState('todo')
  const hari = iso(new Date())

  const pj = useMemo(() => [...new Set(rows.map((t) => t.penanggung_jawab).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id')), [rows])
  const namaAset = useMemo(() => new Map(aset.map((a) => [a.id, a.nama])), [aset])
  const aksi = useMemo(() => new Map(jadwal.map((j) => [j.id, j])), [jadwal])
  const list = rows.filter((t) =>
    (!q || `${t.judul} ${t.deskripsi || ''} ${t.penanggung_jawab || ''}`.toLowerCase().includes(q.toLowerCase())) &&
    (!fpj.length || fpj.includes(t.penanggung_jawab)) && (!fpr.length || fpr.includes(t.prioritas)) && (!telatSaja || terlambatTugas(t, hari)))
    .sort((a, b) => (urut === 'tenggat' ? (a.tenggat || '9999').localeCompare(b.tenggat || '9999')
      : urut === 'prioritas' ? ['tinggi', 'sedang', 'rendah'].indexOf(a.prioritas) - ['tinggi', 'sedang', 'rendah'].indexOf(b.prioritas)
      : urut === 'terbaru' ? String(b.dibuat_pada).localeCompare(String(a.dibuat_pada)) : 0))
  const nSelesai = rows.filter((t) => t.status === 'selesai').length
  const kolomTampil = sembunyiSelesai ? URUT_STATUS.filter((x) => x !== 'selesai') : URUT_STATUS

  async function pindah(t, status) {
    if (t.status === status) return
    const { error } = await supabase.from('tugas').update({ status, urutan: Date.now(), selesai_pada: status === 'selesai' ? new Date().toISOString() : null }).eq('id', t.id)
    if (error) alert(error.message)
    reload()
  }
  // hari sejak ditandai selesai (bila tidak ada catatan waktunya, dianggap sudah lama)
  const umurSelesai = (t) => (t.selesai_pada ? (Date.now() - new Date(t.selesai_pada).getTime()) / 86400000 : 9999)
  async function bersihkan(hariMin) {
    const target = rows.filter((t) => t.status === 'selesai' && umurSelesai(t) >= hariMin)
    if (!target.length) return setInfo(hariMin ? `Tidak ada to-do selesai yang lebih dari ${hariMin} hari.` : 'Tidak ada to-do yang selesai.')
    if (!confirm(`Hapus ${target.length} to-do yang sudah selesai${hariMin ? ` (lebih dari ${hariMin} hari)` : ''}? Tidak bisa dikembalikan.`)) return
    const { error } = await supabase.from('tugas').delete().in('id', target.map((t) => t.id))
    setInfo(error ? `Gagal: ${error.message}` : `🧹 ${target.length} to-do selesai dibersihkan.`)
    reload()
  }
  async function duplikat(t) {
    const { id, dibuat_pada, selesai_pada, tahap, ...sisa } = t // tahap checklist tidak ikut disalin
    const { error } = await supabase.from('tugas').insert({ ...sisa, judul: `${t.judul} (salinan)`.slice(0, 200), status: 'todo', urutan: Date.now() })
    setInfo(error ? `Gagal: ${error.message}` : 'To-do diduplikasi.')
    reload()
  }
  async function hapusSatu(t) {
    if (!confirm(`Hapus to-do "${t.judul}"?`)) return
    const { error } = await supabase.from('tugas').delete().eq('id', t.id)
    if (error) setInfo(`Gagal: ${error.message}`)
    reload()
  }
  function lepas(e, status) {
    e.preventDefault()
    setOver('')
    const t = rows.find((x) => x.id === Number(e.dataTransfer.getData('text/plain')))
    if (t) pindah(t, status)
  }

  return (
    <>
      <h1>To-do</h1>
      <div className="todo-intro">Kelola pekerjaan dalam papan Kanban. Geser antar kolom di HP atau pindahkan kartu dengan tombol panah. Terhubung ke Laporan, Jadwal Aksi, dan pengingat Dashboard.</div>
      {error && <div className="err">{error}</div>}
      <div className="card">
        <div className="f" style={{ margin: 0 }}>
          <input placeholder="Cari to-do" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
          <MultiSelectFilter label="Penanggung jawab" allLabel="Semua penanggung jawab" options={pj.map((v) => [v, v])} value={fpj} onChange={setFpj} />
          <MultiSelectFilter label="Prioritas" allLabel="Semua prioritas" options={Object.entries(PRIORITAS).map(([value, label]) => [value, label])} value={fpr} onChange={setFpr} align="end" />
          <button onClick={() => setEdit({})}>+ To-do</button>
          <details className="menu-o"><summary><span className="btn-line" style={{ cursor: 'pointer' }}>⚙ Opsi ▾</span></summary>
            <div className="pop">
              <div className="m" style={{ padding: '4px 10px' }}>Urutkan kartu</div>
              {[['manual', 'Urutan manual'], ['tenggat', 'Tenggat terdekat'], ['prioritas', 'Prioritas tertinggi'], ['terbaru', 'Terbaru dibuat']].map(([v, l]) => <button type="button" key={v} onClick={() => setUrut(v)}>{urut === v ? '●' : '○'} {l}</button>)}
              <hr />
              <label><input type="checkbox" checked={telatSaja} onChange={(e) => setTelatSaja(e.target.checked)} /> Hanya yang terlambat</label>
              <label><input type="checkbox" checked={sembunyiSelesai} onChange={(e) => setSembunyiSelesai(e.target.checked)} /> Sembunyikan kolom Selesai</label>
              <hr />
              <div className="m" style={{ padding: '4px 10px' }}>🧹 Bersihkan to-do selesai ({nSelesai})</div>
              <button type="button" disabled={!nSelesai} onClick={() => bersihkan(7)}>Yang lebih dari 7 hari</button>
              <button type="button" disabled={!nSelesai} onClick={() => bersihkan(30)}>Yang lebih dari 30 hari</button>
              <button type="button" disabled={!nSelesai} onClick={() => bersihkan(0)} style={{ color: 'var(--r)' }}>Semua yang selesai</button>
            </div>
          </details>
        </div>
        {info && <div className="m" style={{ marginTop: 8 }}>{info}</div>}
      </div>

      <div className="todo-board-head">
        <div><h2>Papan kerja</h2><p>Alur pekerjaan tim</p></div>
        <div className="todo-board-stats">
          {URUT_STATUS.map((st) => <span key={st}><b>{list.filter((t) => t.status === st).length}</b> {STATUS_TUGAS[st]}</span>)}
        </div>
      </div>
      <nav className="todo-mobile-status" aria-label="Pilih kolom tugas">
        {kolomTampil.map((st) => <button type="button" key={st} className={mobileStatus === st ? 'active' : ''} onClick={() => setMobileStatus(st)}>
          <span>{STATUS_TUGAS[st]}</span><b>{list.filter((t) => t.status === st).length}</b>
        </button>)}
      </nav>
      <div className="kanban todo-kanban" aria-label="Papan status to-do">
        {kolomTampil.map((st) => {
          const idx = URUT_STATUS.indexOf(st)
          const kolom = list.filter((t) => t.status === st)
          return (
            <div key={st} className={`kcol${over === st ? ' over' : ''}${mobileStatus === st ? ' mobile-active' : ' mobile-inactive'}`}
              onDragOver={(e) => { e.preventDefault(); setOver(st) }} onDragLeave={() => setOver('')} onDrop={(e) => lepas(e, st)}>
              <h3><span>{STATUS_TUGAS[st]}</span><span className="m">{st === 'selesai' && kolom.length > 0 ? <button type="button" className="sec" style={{ padding: '2px 10px', fontSize: 12 }} onClick={() => bersihkan(0)}>🧹 Bersihkan</button> : null} {kolom.length}</span></h3>
              {kolom.map((t) => {
                const telat = terlambatTugas(t, hari)
                const a = t.jadwal_id ? aksi.get(t.jadwal_id) : null
                return (
                  <div key={t.id} className={`kcard${telat ? ' telat' : ''}`} draggable
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', String(t.id))} onClick={() => setEdit(t)}>
                    <span className={`pri ${t.prioritas}`}>{PRIORITAS[t.prioritas]}</span>{' '}
                    {t.tampil_di_jadwal && <span title="Tampil di kalender jadwal aksi">📅</span>}
                    <div style={{ fontWeight: 600, marginTop: 4 }}>{t.judul}</div>
                    <div className="meta">
                      {t.tenggat && <span style={{ color: telat ? 'var(--r)' : undefined, fontWeight: telat ? 700 : 400 }}>⏰ {new Date(t.tenggat).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}{telat ? ' (terlambat)' : ''}</span>}
                      {t.penanggung_jawab && <span>👤 {t.penanggung_jawab}</span>}
                      {t.aset_id && namaAset.get(t.aset_id) && <span>🏠 {namaAset.get(t.aset_id)}</span>}
                      {a && <span>🗓 {a.lokasi}</span>}
                    </div>
                    <div className="mv" onClick={(e) => e.stopPropagation()}>
                      <details className="menu-o"><summary aria-label="Opsi to-do" style={{ padding: '0 8px', fontWeight: 700 }}>⋯</summary>
                        <div className="pop" style={{ minWidth: 170 }}>
                          {t.status !== 'selesai' && <button type="button" onClick={() => pindah(t, 'selesai')}>✅ Tandai selesai</button>}
                          {t.status === 'selesai' && <button type="button" onClick={() => pindah(t, 'todo')}>↩ Buka kembali</button>}
                          <button type="button" onClick={() => setEdit(t)}>✏ Edit</button>
                          <button type="button" onClick={() => duplikat(t)}>⧉ Duplikat</button>
                          <button type="button" style={{ color: 'var(--r)' }} onClick={() => hapusSatu(t)}>🗑 Hapus</button>
                        </div>
                      </details>
                      <button type="button" disabled={idx === 0} onClick={() => pindah(t, URUT_STATUS[idx - 1])} aria-label="Pindah ke kolom sebelumnya">‹</button>
                      <button type="button" disabled={idx === URUT_STATUS.length - 1} onClick={() => pindah(t, URUT_STATUS[idx + 1])} aria-label="Pindah ke kolom berikutnya">›</button>
                    </div>
                  </div>)
              })}
              {kolom.length === 0 && <div className="m" style={{ padding: 6 }}>Kosong</div>}
            </div>)
        })}
      </div>
      {edit && <TugasForm t={edit} aset={aset} jadwal={jadwal} pj={pj} close={() => setEdit(null)} reload={reload} />}
    </>
  )
}
