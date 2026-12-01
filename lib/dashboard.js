'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { fmt, iso, hariKeMinggu, LABEL_MINGGU } from '@/lib/util'

// Bagian yang dipakai bersama oleh dashboard PIC dan dashboard leaders.
export const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
export const BLN = BULAN.map((b) => b.slice(0, 3))
export const fmtTgl = (d) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
export const rp = (n) => 'Rp ' + fmt(n)
export const tglPendek = (s) => new Date(`${s}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })
export const NAMA_JENIS = { mingguan: 'Mingguan', bulanan: 'Bulanan', semester: 'Per 6 Bulan', tahunan: 'Tahunan' }

export function periodeDari(jenis, off) {
  const now = new Date()
  if (jenis === 'mingguan') {
    const s = new Date(now.getFullYear(), now.getMonth(), now.getDate() - hariKeMinggu(now.getDay()) + off * 7)
    const e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6)
    return { mulai: iso(s), akhir: iso(e), label: `${fmtTgl(s)} - ${fmtTgl(e)}` }
  }
  if (jenis === 'bulanan') {
    const d = new Date(now.getFullYear(), now.getMonth() + off, 1)
    return { mulai: iso(d), akhir: iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)), label: `${BULAN[d.getMonth()]} ${d.getFullYear()}` }
  }
  if (jenis === 'semester') {
    const idx = now.getFullYear() * 2 + (now.getMonth() < 6 ? 0 : 1) + off
    const y = Math.floor(idx / 2), h = idx % 2
    return { mulai: iso(new Date(y, h * 6, 1)), akhir: iso(new Date(y, h * 6 + 6, 0)), label: `Semester ${h + 1} ${y}` }
  }
  const y = now.getFullYear() + off
  return { mulai: iso(new Date(y, 0, 1)), akhir: iso(new Date(y, 12, 0)), label: `Tahun ${y}` }
}

// tren aksi: mingguan per hari, bulanan per minggu, semester/tahunan per bulan
export function tren(jenis, mulai, perTanggal) {
  const m = Object.fromEntries((perTanggal || []).map(([t, n]) => [t, n]))
  if (jenis === 'mingguan') {
    return LABEL_MINGGU.map((l, i) => { const [y, mo, d] = mulai.split('-').map(Number); return [l, m[iso(new Date(y, mo - 1, d + i))] || 0] })
  }
  if (jenis === 'bulanan') {
    const v = [0, 0, 0, 0, 0]
    Object.entries(m).forEach(([t, n]) => { v[Math.min(5, Math.ceil(Number(t.slice(8, 10)) / 7)) - 1] += n })
    return v.map((n, i) => [`Minggu ${i + 1}`, n])
  }
  const m0 = Number(mulai.slice(5, 7)) - 1
  const v = Array(jenis === 'tahunan' ? 12 : 6).fill(0)
  Object.entries(m).forEach(([t, n]) => { v[Number(t.slice(5, 7)) - 1 - m0] += n })
  return v.map((n, i) => [BLN[m0 + i], n])
}

// Ringkasan satu periode dari database (fungsi data_leader). Bisa dipanggil PIC maupun leaders; hanya membaca.
export function useDataPeriode(per) {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let batal = false
    const muat = async () => {
      const { data, error } = await supabase.rpc('data_leader', { p_mulai: per.mulai, p_akhir: per.akhir })
      if (batal) return
      if (error) setErr(error.message.includes('data_leader') ? 'Fungsi data_leader belum ada di Supabase. Jalankan migrasi_v9.sql.' : error.message)
      else { setErr(''); setD(data) }
    }
    setD(null); muat()
    const t = setInterval(muat, 60000)
    return () => { batal = true; clearInterval(t) }
  }, [per.mulai, per.akhir])
  return { d, err }
}
