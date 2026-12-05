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
  const { rows: tugas } = useTable('tugas', { order: 'tenggat' })
  const { rows: alat } = useTable('alat', { order: 'nama' })
  const { rows: opname } = useTable('opname', { order: 'tanggal', asc: false })
  const { rows: kolaborasi } = useTable('kolaborasi', { order: 'tanggal', asc: false })
  const { rows: penggunaanDana } = useTable('penggunaan_dana', { order: 'tanggal', asc: false })
  const [jenis, setJenis] = useState('bulanan')
  const [off, setOff] = useState(0)
  const per = useMemo(() => periodeDari(jenis, off), [jenis, off])
  const { d, err } = useDataPeriode(per)
  const komBaru = kom.filter((k) => k.status === 'baru').length
  const menunggu = pgj.filter((p) => p.status === 'baru').length
  const operasional = useMemo(() => {
    const latest = new Map()
    opname.forEach((o) => { if (!latest.has(o.alat_id)) latest.set(o.alat_id, o) })
    return {
      tugas,
      alat: alat.map((x) => {
        const o = latest.get(x.id)
        return { id: x.id, nama: x.nama, kategori: x.kategori, satuan: x.satuan, lokasi: x.lokasi, standar: x.jumlah_standar,
          tanggal: o?.tanggal || null, baik: o?.jumlah_baik ?? null, rusak: o?.jumlah_rusak ?? null, hilang: o?.jumlah_hilang ?? null, petugas: o?.petugas || null, catatan: o?.catatan || null }
      }),
      kolaborasi,
      dana: penggunaanDana,
    }
  }, [tugas, alat, opname, kolaborasi, penggunaanDana])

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
        per={per} d={d} err={err} aset={aset} jadwal={jad} operasional={operasional} />
    </>
  )
}
