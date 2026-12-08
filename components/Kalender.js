'use client'
import { iso } from '@/lib/util'

const HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
const warnEv = (e) => ['terlambat', 'ditunda', 'dibatalkan', 'bermasalah'].includes(e.status_aksi)

// kalender bulanan ala Notion. month = Date tanggal 1 pada bulan yang tampil
export default function Kalender({ events = [], month, onMonth, onDay, onEvent, onReschedule }) {
  const start = new Date(month.getFullYear(), month.getMonth(), 1 - ((month.getDay() + 6) % 7))
  const days = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
  const rows = days[35].getMonth() === month.getMonth() ? 6 : 5
  const today = iso(new Date())
  const by = {}
  events.forEach((e) => { (by[e.tanggal] = by[e.tanggal] || []).push(e) })
  const judul = month.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
  const geser = (n) => onMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))

  return (
    <div>
      <div className="f" style={{ justifyContent: 'space-between', margin: '0 0 8px' }}>
        <h2 style={{ margin: 0, textTransform: 'capitalize' }}>{judul}</h2>
        <div className="f" style={{ margin: 0 }}>
          <button className="sec" onClick={() => geser(-1)} aria-label="Bulan sebelumnya">‹</button>
          <button className="sec" onClick={() => { const d = new Date(); onMonth(new Date(d.getFullYear(), d.getMonth(), 1)) }}>Hari ini</button>
          <button className="sec" onClick={() => geser(1)} aria-label="Bulan berikutnya">›</button>
        </div>
      </div>
      <div className="cal">
        {HARI.map((h) => <div key={h} className="ch">{h}</div>)}
        {days.slice(0, rows * 7).map((d) => {
          const k = iso(d)
          return (
            <div key={k}
              className={`cd${d.getMonth() !== month.getMonth() ? ' out' : ''}${k === today ? ' today' : ''}${onDay ? ' click' : ''}`}
              onDragOver={(ev) => { if (onReschedule) { ev.preventDefault(); ev.currentTarget.classList.add('drag-over') } }}
              onDragLeave={(ev) => ev.currentTarget.classList.remove('drag-over')}
              onDrop={(ev) => { ev.preventDefault(); ev.currentTarget.classList.remove('drag-over'); const id = ev.dataTransfer.getData('text/plain'); const item = events.find((x) => String(x.id) === id && x.tipe !== 'tugas'); if (item && item.tanggal !== k && onReschedule) onReschedule(item, k) }}
              onClick={() => onDay && onDay(k)}>
              <div className="dn">{d.getDate()}</div>
              {(by[k] || []).slice(0, 3).map((e) => (
                <div key={e.id} className={`ev ${e.program}${e.selesai ? ' done' : ''}${warnEv(e) ? ' warn' : ''}`} title={onReschedule && e.tipe !== 'tugas' && !['terlaksana', 'dibatalkan'].includes(String(e.status_aksi || '').toLowerCase()) ? `${e.lokasi} · Seret ke tanggal lain untuk reschedule` : e.lokasi}
                  draggable={!!onReschedule && e.tipe !== 'tugas' && !['terlaksana', 'dibatalkan'].includes(String(e.status_aksi || '').toLowerCase())}
                  onDragStart={(ev) => { ev.dataTransfer.setData('text/plain', String(e.id)); ev.dataTransfer.effectAllowed = 'move' }}
                  onClick={(ev) => { ev.stopPropagation(); onEvent && onEvent(e) }}>
                  {warnEv(e) ? '⚠ ' : ''}{e.lokasi}
                </div>
              ))}
              {(by[k] || []).length > 3 && <div className="more">+{(by[k] || []).length - 3} lagi</div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
