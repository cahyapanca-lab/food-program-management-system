'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { useTable } from '@/lib/useTable'
import { iso } from '@/lib/util'
import BelAdmin from '@/components/BelAdmin'
import { IkonRumah, IkonMenu, IkonTutup } from '@/components/Ikon'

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

function Nav() {
  const path = usePathname()
  const [buka, setBuka] = useState(false)
  useEffect(() => { setBuka(false) }, [path])
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && setBuka(false)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])
  const { rows: pengajuan } = useTable('pengajuan', { order: 'id' })
  const { rows: tugas } = useTable('tugas', { order: 'id' })
  const { rows: jadwal } = useTable('jadwal_aksi', { order: 'tanggal' })
  const { rows: komentar } = useTable('komentar_leader', { order: 'id' })
  const kBaru = komentar.filter((k) => k.status === 'baru').length
  const baru = pengajuan.filter((p) => p.status === 'baru').length
  const telat = tugas.filter((t) => t.status !== 'selesai' && t.tenggat && t.tenggat < iso(new Date())).length
  const items = [['/pic', 'Dashboard'], ['/pic/aset', 'Data Aset'], ['/pic/pengajuan', 'Usulan Aset'], ['/pic/jadwal', 'Jadwal'], ['/pic/rab', 'RAB'], ['/pic/lpd', 'LPD'], ['/pic/mitra-dana', 'Mitra & Dana'], ['/pic/opname', 'Stok Alat'], ['/pic/tugas', 'To-do'], ['/pic/relawan', 'Relawan'], ['/pic/komentar', 'Komentar'], ['/pic/laporan', 'Laporan']]
  const aktif = (items.find(([h]) => h === path) || ['', path === '/pic/impor' ? 'Impor data lama' : 'PIC'])[1]
  const lencana = (href) => (<>{href === '/pic/pengajuan' && baru > 0 && <span className="badge">{baru}</span>}{href === '/pic/tugas' && telat > 0 && <span className="badge">{telat}</span>}{href === '/pic/komentar' && kBaru > 0 && <span className="badge">{kBaru}</span>}</>)
  return (
    <nav className="nav">
      <Link href="/" className="ib" aria-label="Kembali ke halaman awal" title="Halaman awal"><IkonRumah /></Link>
      <span className="menu-judul">{aktif}</span>
      <div className="tabs-scroll">
        {items.map(([href, nama]) => (
          <Link key={href} href={href} className={`tab${path === href ? ' on' : ''}`}>
            {nama}{lencana(href)}
          </Link>
        ))}
      </div>
      <BelAdmin jadwal={jadwal} tugas={tugas} pengajuan={pengajuan} />
      <button type="button" className="ib menu-btn" aria-label={buka ? 'Tutup menu' : 'Buka menu'} aria-expanded={buka} onClick={() => setBuka((v) => !v)}>{buka ? <IkonTutup /> : <IkonMenu />}</button>
      <button className="sec keluar-desk" onClick={() => supabase.auth.signOut()}>Keluar</button>
      {buka && (
        <>
          <div className="menu-back" onClick={() => setBuka(false)} />
          <div className="menu-panel">
            {items.map(([href, nama]) => (
              <Link key={href} href={href} className={path === href ? 'on' : ''} onClick={() => setBuka(false)}><span>{nama}</span>{lencana(href)}</Link>
            ))}
            <button type="button" className="sec" onClick={() => supabase.auth.signOut()}>Keluar</button>
          </div>
        </>
      )}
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
  const [leader, setLeader] = useState(undefined) // undefined = sedang dicek
  useEffect(() => {
    if (!uid) { setLeader(undefined); return }
    let batal = false
    supabase.rpc('profil_leader').then(({ data, error }) => {
      if (!batal) setLeader(!error && data?.leader === true)
    })
    return () => { batal = true }
  }, [uid])
  if (ses === undefined) return <div className="wrap">Memuat…</div>
  if (!ses) return <Login />
  if (leader === undefined) return <div className="wrap">Memuat…</div>
  if (leader) return (
    <div className="wrap" style={{ maxWidth: 440 }}>
      <div className="card">
        <h2>Akun leaders</h2>
        <div className="m">Akun ini khusus untuk dashboard leaders (hanya melihat dan berkomentar).</div>
        <div className="m" style={{ marginTop: 6 }}>Masuk sebagai {ses.user?.email}</div>
        <div className="f"><Link href="/leaders"><button>Buka dashboard leaders</button></Link><button className="sec" onClick={() => supabase.auth.signOut()}>Keluar</button></div>
      </div>
    </div>
  )
  return (<><Nav /><div className="wrap">{children}</div></>)
}
