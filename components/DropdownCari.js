'use client'
import { useEffect } from 'react'

const MIN_OPSI = 8 // dropdown dengan opsi lebih sedikit tetap memakai pilihan bawaan browser

// Mengubah SEMUA dropdown (<select>) yang opsinya banyak menjadi dropdown yang bisa diketik untuk mencari.
// Dipasang sekali di layout; tidak perlu mengubah tiap form. Memilih opsi memicu event "change" biasa, jadi form lama tetap bekerja.
export default function DropdownCari() {
  useEffect(() => {
    let panel = null
    let sel = null
    const setNilai = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set

    function tutup(kembali = true) {
      if (!panel) return
      panel.remove(); panel = null
      document.removeEventListener('mousedown', luar, true)
      window.removeEventListener('resize', tutupResize)
      document.removeEventListener('scroll', gulir, true)
      if (kembali && sel) sel.focus({ preventScroll: true })
      sel = null
    }
    const luar = (e) => { if (panel && !panel.contains(e.target) && e.target !== sel) tutup(false) }
    const tutupResize = () => tutup(false)
    const gulir = (e) => { if (panel && !panel.contains(e.target)) tutup(false) }

    function buka(s) {
      tutup(false)
      sel = s
      const opsi = [...s.options].map((o, i) => ({ i, v: o.value, t: (o.textContent || '').trim() || '-', off: o.disabled }))
      panel = document.createElement('div')
      panel.className = 'ddc'
      panel.setAttribute('role', 'listbox')
      const input = document.createElement('input')
      input.type = 'search'; input.placeholder = `Ketik untuk mencari (${opsi.length} pilihan)…`; input.autocomplete = 'off'
      input.setAttribute('aria-label', 'Cari pilihan')
      const ul = document.createElement('ul')
      panel.append(input, ul)
      document.body.appendChild(panel)

      let tampil = []
      let aktif = 0
      const gambar = () => {
        const kata = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
        tampil = opsi.filter((o) => !o.off && kata.every((k) => o.t.toLowerCase().includes(k)))
        aktif = Math.max(0, tampil.findIndex((o) => o.i === s.selectedIndex && !kata.length))
        ul.textContent = ''
        tampil.slice(0, 200).forEach((o, n) => {
          const li = document.createElement('li')
          li.textContent = o.t
          li.setAttribute('role', 'option')
          if (o.i === s.selectedIndex) li.className = 'cur'
          if (n === aktif) li.classList.add('on')
          li.addEventListener('mousedown', (e) => { e.preventDefault(); pilih(o) })
          ul.appendChild(li)
        })
        if (!tampil.length) { const li = document.createElement('li'); li.className = 'kosong'; li.textContent = 'Tidak ada yang cocok'; ul.appendChild(li) }
        else if (tampil.length > 200) { const li = document.createElement('li'); li.className = 'kosong'; li.textContent = `…dan ${tampil.length - 200} lagi. Ketik lebih banyak untuk mempersempit.`; ul.appendChild(li) }
        sorot()
      }
      const sorot = () => {
        [...ul.children].forEach((li, n) => li.classList.toggle('on', n === aktif && !li.classList.contains('kosong')))
        ul.children[aktif]?.scrollIntoView({ block: 'nearest' })
      }
      const pilih = (o) => {
        setNilai.call(s, o.v)
        s.dispatchEvent(new Event('input', { bubbles: true }))
        s.dispatchEvent(new Event('change', { bubbles: true }))
        tutup()
      }
      input.addEventListener('input', gambar)
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); tutup() }
        else if (e.key === 'ArrowDown') { e.preventDefault(); aktif = Math.min(aktif + 1, Math.min(tampil.length, 200) - 1); sorot() }
        else if (e.key === 'ArrowUp') { e.preventDefault(); aktif = Math.max(aktif - 1, 0); sorot() }
        else if (e.key === 'Enter') { e.preventDefault(); if (tampil[aktif]) pilih(tampil[aktif]) }
        else if (e.key === 'Tab') tutup(false)
      })

      // posisi: di bawah dropdown, atau di atas bila ruang bawah sempit
      const r = s.getBoundingClientRect()
      const lebar = Math.min(Math.max(r.width, 260), window.innerWidth - 16)
      const kiri = Math.min(Math.max(8, r.left), window.innerWidth - lebar - 8)
      const bawah = window.innerHeight - r.bottom
      panel.style.width = `${lebar}px`
      panel.style.left = `${kiri}px`
      if (bawah < 280 && r.top > bawah) { panel.style.bottom = `${window.innerHeight - r.top + 4}px`; ul.style.maxHeight = `${Math.min(260, r.top - 70)}px` }
      else { panel.style.top = `${r.bottom + 4}px`; ul.style.maxHeight = `${Math.min(260, Math.max(120, bawah - 70))}px` }
      gambar()
      input.focus()
      document.addEventListener('mousedown', luar, true)
      window.addEventListener('resize', tutupResize)
      document.addEventListener('scroll', gulir, true)
    }

    const bisa = (s) => s && s.tagName === 'SELECT' && !s.disabled && !s.multiple && s.options.length >= MIN_OPSI
    const onMouseDown = (e) => { const s = e.target.closest?.('select'); if (e.button === 0 && bisa(s)) { e.preventDefault(); s.focus({ preventScroll: true }); buka(s) } }
    const onKey = (e) => {
      const s = e.target
      if (bisa(s) && !panel && [' ', 'Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); buka(s) }
    }
    // layar sentuh: ketuk tanpa menggeser
    let sentuh = null
    const onTS = (e) => { const t = e.touches[0]; sentuh = { x: t.clientX, y: t.clientY, gerak: false } }
    const onTM = (e) => { if (sentuh) { const t = e.touches[0]; if (Math.abs(t.clientX - sentuh.x) + Math.abs(t.clientY - sentuh.y) > 8) sentuh.gerak = true } }
    const onTE = (e) => {
      const s = e.target.closest?.('select')
      if (sentuh && !sentuh.gerak && bisa(s)) { e.preventDefault(); buka(s) }
      sentuh = null
    }
    document.addEventListener('mousedown', onMouseDown, true)
    document.addEventListener('keydown', onKey, true)
    document.addEventListener('touchstart', onTS, { passive: true, capture: true })
    document.addEventListener('touchmove', onTM, { passive: true, capture: true })
    document.addEventListener('touchend', onTE, { passive: false, capture: true })
    return () => {
      tutup(false)
      document.removeEventListener('mousedown', onMouseDown, true)
      document.removeEventListener('keydown', onKey, true)
      document.removeEventListener('touchstart', onTS, true)
      document.removeEventListener('touchmove', onTM, true)
      document.removeEventListener('touchend', onTE, true)
    }
  }, [])
  return null
}
