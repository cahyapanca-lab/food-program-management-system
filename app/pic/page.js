'use client'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useTable } from '@/lib/useTable'
import { periodeDari, useDataPeriode } from '@/lib/dashboard'
import DashboardTerpadu from '@/components/DashboardTerpadu'

// Dashboard PIC. Isinya sama dengan dashboard leaders (komponen DashboardTerpadu); bedanya PIC punya tautan ke halaman kelola.
export default function Dashboard() {
  const { rows: aset, error } = useTable('aset')
  const { rows: pgj } = useTable('pengajuan', { order: 'id', asc: false })
  const { rows: jad } = useTable('jadwal_aksi', { order: 'tanggal' })
  const { rows: kom } = useTable('komentar_leader', { order: 'id' })
  const [jenis, setJenis] = useState('bulanan')
  const [off, setOff] = useState(0)
  const per = useMemo(() => periodeDari(jenis, off), [jenis, off])
  const { d, err } = useDataPeriode(per)
  const komBaru = kom.filter((k) => k.status === 'baru').length
  const menunggu = pgj.filter((p) => p.status === 'baru').length

  return (
    <>
      <div className="hero">
        <div>
          <h1>Program Pangan</h1>
          <div>Sekolah Relawan - BUYD &amp; FFC</div>
          <div className="hd">{new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
        </div>
        <div className="f" style={{ margin: 0 }}>
          {menunggu > 0 && <Link href="/pic/pengajuan"><button>🔔 {menunggu} usulan aset baru</button></Link>}
          {komBaru > 0 && <Link href="/pic/komentar"><button>💬 {komBaru} komentar leaders</button></Link>}
        </div>
      </div>
      {error && <div className="err">{error}</div>}

      <DashboardTerpadu mode="pic" jenis={jenis} onJenis={(v) => { setJenis(v); setOff(0) }} off={off} onOff={setOff}
        per={per} d={d} err={err} aset={aset} jadwal={jad} />
    </>
  )
}
