'use client'
import { useEffect } from 'react'

const MIN_OPSI = 8

// Dropdown pencarian global. Menggunakan click (bukan kombinasi mousedown/touchend)
// agar satu ketukan di iOS/Android tidak membuka lalu langsung menutup panel.
export default function DropdownCari() {
  useEffect(() => {
    let panel = null
    let selectAktif = null
    let frame = 0
    const setNilai = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set

    const bisa = (el) => el?.tagName === 'SELECT' && !el.disabled && !el.multiple && el.options.length >= MIN_OPSI

    function posisi() {
      if (!panel || !selectAktif) return
      const r = selectAktif.getBoundingClientRect()
      const vv = window.visualViewport
      const viewportW = vv?.width || document.documentElement.clientWidth || window.innerWidth
      const viewportH = vv?.height || window.innerHeight
      const offsetL = vv?.offsetLeft || 0
      const offsetT = vv?.offsetTop || 0
      const width = Math.max(0, Math.min(Math.max(r.width, 260), viewportW - 16))
      const left = Math.max(offsetL + 8, Math.min(r.left, offsetL + viewportW - width - 8))
      const below = offsetT + viewportH - r.bottom
      const maxList = Math.max(96, Math.min(260, viewportH - 94))
      panel.style.width = `${width}px`
      panel.style.left = `${left}px`
      panel.style.maxHeight = `${Math.max(150, viewportH - 16)}px`
      panel.style.top = ''
      panel.style.bottom = ''
      const estimated = Math.min(350, maxList + 58)
      if (below >= estimated || below >= r.top) {
        panel.style.top = `${Math.min(r.bottom + 5, offsetT + viewportH - estimated - 8)}px`
        panel.style.bottom = 'auto'
      } else {
        panel.style.top = 'auto'
        panel.style.bottom = `${Math.max(8, window.innerHeight - (offsetT + r.top) + 5)}px`
      }
      const list = panel.querySelector('ul')
      if (list) list.style.maxHeight = `${maxList}px`
    }

    function tutup(kembali = false) {
      if (!panel) return
      panel.remove()
      panel = null
      document.removeEventListener('pointerdown', luar, true)
      window.removeEventListener('resize', jadwalkanPosisi)
      window.removeEventListener('scroll', jadwalkanPosisi, true)
      window.visualViewport?.removeEventListener('resize', jadwalkanPosisi)
      window.visualViewport?.removeEventListener('scroll', jadwalkanPosisi)
      if (frame) cancelAnimationFrame(frame)
      frame = 0
      const sebelumnya = selectAktif
      selectAktif = null
      if (kembali && sebelumnya?.isConnected) sebelumnya.focus({ preventScroll: true })
    }

    function jadwalkanPosisi() {
      if (!panel || frame) return
      frame = requestAnimationFrame(() => { frame = 0; posisi() })
    }

    function luar(e) {
      if (!panel || panel.contains(e.target) || e.target === selectAktif) return
      tutup(false)
    }

    function buka(s) {
      if (!bisa(s)) return
      tutup(false)
      selectAktif = s
      const opsi = [...s.options].map((o, i) => ({ i, v: o.value, t: (o.textContent || '').trim() || '-', off: o.disabled }))
      panel = document.createElement('div')
      panel.className = 'ddc'
      panel.setAttribute('role', 'dialog')
      panel.setAttribute('aria-label', 'Cari pilihan dropdown')
      const input = document.createElement('input')
      input.type = 'search'
      input.placeholder = `Ketik untuk mencari (${opsi.length} pilihan)…`
      input.autocomplete = 'off'
      input.setAttribute('aria-label', 'Cari pilihan')
      const ul = document.createElement('ul')
      ul.setAttribute('role', 'listbox')
      panel.append(input, ul)
      document.body.appendChild(panel)

      let tampil = []
      let aktif = 0
      const sorot = () => {
        [...ul.children].forEach((li, n) => li.classList.toggle('on', n === aktif && !li.classList.contains('kosong')))
        ul.children[aktif]?.scrollIntoView({ block: 'nearest' })
      }
      const pilih = (o) => {
        setNilai.call(s, o.v)
        s.dispatchEvent(new Event('input', { bubbles: true }))
        s.dispatchEvent(new Event('change', { bubbles: true }))
        tutup(true)
      }
      const gambar = () => {
        const kata = input.value.trim().toLocaleLowerCase('id').split(/\\s+/).filter(Boolean)
        tampil = opsi.filter((o) => !o.off && kata.every((k) => o.t.toLocaleLowerCase('id').includes(k)))
        const indexTerpilih = tampil.findIndex((o) => o.i === s.selectedIndex)
        aktif = indexTerpilih >= 0 ? indexTerpilih : 0
        ul.textContent = ''
        tampil.slice(0, 200).forEach((o, n) => {
          const li = document.createElement('li')
          li.textContent = o.t
          li.setAttribute('role', 'option')
          li.setAttribute('aria-selected', String(o.i === s.selectedIndex))
          if (o.i === s.selectedIndex) li.classList.add('cur')
          if (n === aktif) li.classList.add('on')
          li.addEventListener('click', () => pilih(o))
          ul.appendChild(li)
        })
        if (!tampil.length) {
          const li = document.createElement('li')
          li.className = 'kosong'
          li.textContent = 'Tidak ada pilihan yang cocok'
          ul.appendChild(li)
        } else if (tampil.length > 200) {
          const li = document.createElement('li')
          li.className = 'kosong'
          li.textContent = `…dan ${tampil.length - 200} lagi. Ketik lebih banyak untuk mempersempit.`
          ul.appendChild(li)
        }
        sorot()
      }
      input.addEventListener('input', gambar)
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); tutup(true) }
        else if (e.key === 'ArrowDown') { e.preventDefault(); aktif = Math.min(aktif + 1, Math.min(tampil.length, 200) - 1); sorot() }
        else if (e.key === 'ArrowUp') { e.preventDefault(); aktif = Math.max(aktif - 1, 0); sorot() }
        else if (e.key === 'Enter') { e.preventDefault(); if (tampil[aktif]) pilih(tampil[aktif]) }
        else if (e.key === 'Tab') tutup(false)
      })

      posisi()
      document.addEventListener('pointerdown', luar, true)
      window.addEventListener('resize', jadwalkanPosisi)
      window.addEventListener('scroll', jadwalkanPosisi, true)
      window.visualViewport?.addEventListener('resize', jadwalkanPosisi)
      window.visualViewport?.addEventListener('scroll', jadwalkanPosisi)
      // Jangan langsung fokus otomatis: di ponsel keyboard virtual menggeser viewport
      // dan dapat membuat dropdown tertutup sebelum pengguna sempat memilih.
      if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) input.focus({ preventScroll: true })
    }

    const onClick = (e) => {
      const s = e.target.closest?.('select')
      if (!bisa(s)) return
      e.preventDefault()
      e.stopPropagation()
      if (panel && selectAktif === s) tutup(false)
      else buka(s)
    }
    const onKey = (e) => {
      const s = e.target
      if (bisa(s) && !panel && [' ', 'Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
        e.preventDefault()
        buka(s)
      }
    }

    document.addEventListener('click', onClick, true)
    document.addEventListener('keydown', onKey, true)
    return () => {
      tutup(false)
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [])
  return null
}
