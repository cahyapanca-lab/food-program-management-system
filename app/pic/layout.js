'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { useTable } from '@/lib/useTable'
import { iso } from '@/lib/util'
import BelAdmin from '@/components/BelAdmin'
import { IkonRumah } from '@/components/Ikon'
import BottomNav from '@/components/BottomNav'
import FloatingNotes from '@/components/FloatingNotes'

function Login() {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  async function masuk(e) {
    e.preventDefault()
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw })
    if (error) setErr('Email atau kata sandi salah')
  }
  return (
    <div className="wrap" style={{ maxWidth: 400 }}>
      <Link href="/" className="btn-line" style={{ marginBottom: 14 }}>← Halaman awal</Link>
      <Link href="/" className="brand-t brand-lockup login-brand" aria-label="FPMS — halaman utama">
        <img className="brand-mark-image" src="/icon.svg" alt="" width="38" height="38" aria-hidden="true" />
        <span className="brand-copy"><strong>FPMS</strong><small>Food Program Management System</small></span>
      </Link>
      <h1>PIC Program Pangan</h1>
      <form className="card" onSubmit={masuk}>
        <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
        <label>Kata sandi<input type="password" required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" /></label>
        <div className="f"><button style={{ width: '100%' }}>Masuk</button></div>
        {err && <div className="err">{err}</div>}
      </form>
    </div>
  )
}

function Nav({ showLeaders = false }) {
  const path = usePathname()
  const { rows: pengajuan } = useTable('pengajuan', { order: 'id' })
  const { rows: tugas } = useTable('tugas', { order: 'id' })
  const { rows: jadwal } = useTable('jadwal_aksi', { order: 'tanggal' })
  const { rows: komentar } = useTable('komentar_leader', { order: 'id' })
  const kBaru = komentar.filter((k) => k.status === 'baru').length
  const baru = pengajuan.filter((p) => p.status === 'baru').length
  const telat = tugas.filter((t) => t.status !== 'selesai' && t.tenggat && t.tenggat < iso(new Date())).length
  const items = [
    ['/pic', 'Dashboard'], ['/pic/aset', 'Data Aset'], ['/pic/pengajuan', 'Usulan Aset'],
    ['/pic/rekomendasi', 'Rekomendasi Kegiatan'], ['/pic/jadwal', 'Jadwal Aksi'], ['/pic/rab', 'RAB'], ['/pic/lpd', 'LPD'],
    ['/pic/mitra-dana', 'Mitra & Dana'], ['/pic/opname', 'Stok Alat'], ['/pic/tugas', 'To-do'],
    ['/pic/relawan', 'Relawan'], ['/pic/komentar', 'Komentar'], ['/pic/laporan', 'Laporan'],
    ...(showLeaders ? [['/leaders', 'Dashboard Leaders']] : []),
  ]
  const lencana = (href) => (
    <>
      {href === '/pic/pengajuan' && baru > 0 && <span className="badge">{baru}</span>}
      {href === '/pic/tugas' && telat > 0 && <span className="badge">{telat}</span>}
      {href === '/pic/komentar' && kBaru > 0 && <span className="badge">{kBaru}</span>}
    </>
  )

  return (
    <nav className="nav float-nav" aria-label="Navigasi PIC">
      <Link href="/" className="ib nav-home" aria-label="Halaman awal" title="Halaman awal"><IkonRumah /></Link>
      <div className="tabs-scroll" aria-label="Menu utama PIC">
        {items.map(([href, nama]) => (
          <Link key={href} href={href} className={`tab${path === href ? ' on' : ''}`} aria-current={path === href ? 'page' : undefined}>
            {nama}{lencana(href)}
          </Link>
        ))}
      </div>
      <BelAdmin jadwal={jadwal} tugas={tugas} pengajuan={pengajuan} />
      <button className="sec keluar-desk" onClick={() => supabase.auth.signOut()}>Keluar</button>
    </nav>
  )
}

export default function AdminLayout({ children }) {
  const [ses, setSes] = useState(undefined)
  useEffect(() => {
    document.body.classList.add('tema-pic')
    return () => document.body.classList.remove('tema-pic')
  }, [])
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSes(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSes(s))
    return () => data.subscription.unsubscribe()
  }, [])
  const uid = ses?.user?.id
  const [akses, setAkses] = useState(undefined)
  useEffect(() => {
    if (!uid) { setAkses(undefined); return }
    let batal = false
    supabase.rpc('profil_akses').then(({ data, error }) => {
      if (batal) return
      if (error) setAkses({ error: error.message, leader: false, pic: false })
      else setAkses(data || { leader: false, pic: false })
    })
    return () => { batal = true }
  }, [uid])
  if (ses === undefined) return <div className="wrap">Memuat…</div>
  if (!ses) return <Login />
  if (akses === undefined) return <div className="wrap">Memuat…</div>
  if (akses.error) return (
    <div className="wrap" style={{ maxWidth: 560 }}>
      <div className="card">
        <h2>Konfigurasi akses belum tersedia</h2>
        <p className="m">FPMS belum dapat memverifikasi hak akses akun ini. Periksa koneksi Supabase atau hubungi administrator FPMS.</p>
        <button className="sec" onClick={() => supabase.auth.signOut()}>Keluar</button>
      </div>
    </div>
  )
  if (akses.leader && !akses.pic) return (
    <div className="wrap" style={{ maxWidth: 440 }}>
      <div className="card">
        <h2>Akun leaders</h2>
        <div className="m">Akun ini memiliki akses Dashboard Leaders (hanya melihat dan berkomentar), belum memiliki akses PIC.</div>
        <div className="m" style={{ marginTop: 6 }}>Masuk sebagai {ses.user?.email}</div>
        <div className="f"><Link href="/leaders"><button>Buka dashboard leaders</button></Link><button className="sec" onClick={() => supabase.auth.signOut()}>Keluar</button></div>
      </div>
    </div>
  )
  if (!akses.pic) return (
    <div className="wrap" style={{ maxWidth: 520 }}>
      <div className="card">
        <h2>Akses PIC tidak tersedia</h2>
        <p className="m">Akun ini belum memiliki izin untuk membuka Dashboard PIC. Hubungi administrator FPMS.</p>
        <button className="sec" onClick={() => supabase.auth.signOut()}>Keluar</button>
      </div>
    </div>
  )
  return (
    <div className="pic-shell">
      <Nav showLeaders={akses.leader} />
      <div className="wrap">{children}</div>
      <FloatingNotes />
      <BottomNav
        activeKey={undefined}
        primary={[
          { key: 'dashboard', href: '/pic', label: 'Home', icon: 'home' },
          { key: 'aset', href: '/pic/aset', label: 'Aset', icon: 'aset' },
          { key: 'jadwal', href: '/pic/jadwal', label: 'Jadwal', icon: 'jadwal' },
          { key: 'laporan', href: '/pic/laporan', label: 'Laporan', icon: 'laporan' },
        ]}
        more={[
          { key: 'pengajuan', href: '/pic/pengajuan', label: 'Usulan Aset', icon: 'usulan' },
          { key: 'rekomendasi', href: '/pic/rekomendasi', label: 'Rekomendasi Kegiatan', icon: 'rekomendasi' },
          { key: 'rab', href: '/pic/rab', label: 'RAB', icon: 'rab' },
          { key: 'lpd', href: '/pic/lpd', label: 'LPD', icon: 'lpd' },
          { key: 'mitra', href: '/pic/mitra-dana', label: 'Mitra & Dana', icon: 'mitra' },
          { key: 'stok', href: '/pic/opname', label: 'Stok Alat', icon: 'stok' },
          { key: 'todo', href: '/pic/tugas', label: 'To-do', icon: 'todo' },
          { key: 'relawan', href: '/pic/relawan', label: 'Relawan', icon: 'relawan' },
          { key: 'komentar', href: '/pic/komentar', label: 'Komentar', icon: 'komentar' },
          ...(akses.leader ? [{ key: 'leaders', href: '/leaders', label: 'Dashboard Leaders', icon: 'operasional' }] : []),
        ]}
        onLogout={() => supabase.auth.signOut()}
      />
    </div>
  )
}
