# FPMS - Program Pangan Sekolah Relawan (BUYD & FFC)

Next.js 15 + Supabase + Vercel. Tanpa TypeScript.

Halaman:
- `/relawan` (publik): form usulan aset BUYD/FFC (5 foto kamera + titik lokasi Google Maps) dan kalender jadwal aksi.
- `/pic` (login): Dashboard (infografis aset baru otomatis), `/pic/aset` (edit, cari, urutkan, chat WhatsApp PIC),
  `/pic/pengajuan` = menu **Usulan Aset** (setujui/tolak), `/pic/jadwal` (kalender + info per bulan).

## Pasang dari nol
1. Supabase: proyek baru > SQL Editor > jalankan `schema.sql`.
   Table Editor > `aset` > Insert > Import CSV > `data/aset_import.csv`, lalu jalankan sekali:
   `update aset set dibuat_pada = '2025-01-01';`
   Impor `data/jadwal_ffc_siap_upload.csv` dan `data/jadwal_buyd_siap_upload.csv` ke tabel `jadwal_aksi`.
   Authentication > Users > Add user (akun PIC, Auto Confirm), lalu matikan "Allow new users to sign up".
   Project Settings > API: catat Project URL dan anon/publishable key.
2. GitHub: KOSONGKAN repo lama (hapus semua file, termasuk tsconfig.json dan next-env.d.ts) atau buat repo baru,
   lalu unggah seluruh isi folder ini.
3. Vercel: import repo > Environment Variables `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` > Deploy.
4. (Opsional) Salinan ke Google Sheet: ikuti petunjuk di `apps-script.gs`, isi `NEXT_PUBLIC_SHEETS_WEBHOOK` di Vercel, Redeploy.

## Peta
- Peta banyak titik memakai Leaflet + OpenStreetMap: gratis, tanpa API key, tanpa akun penagihan.
- Tombol "Buka" ke Google Maps dan pratinjau peta per lokasi memakai tautan/embed Google Maps biasa (gratis, tanpa key).
- Titik lokasi: dari GPS (tombol "Ambil titik lokasi saya"), dari link Google Maps panjang yang ditempel, atau otomatis lewat
  tombol "Lengkapi titik lokasi otomatis" (OpenStreetMap Nominatim, perkiraan, sekitar 1 permintaan per detik).
- Sudah menjalankan schema.sql versi lama? Jalankan `migrasi_peta.sql` sekali.

## Fitur unduhan dan rekap
- Form relawan: keterangan opsional (rekomendasi Ramadhan dll), minimal 5 foto (maks. 10), dan data santri (PDF/Word/gambar, privat).
- PIC > Data Aset dan Usulan Aset: unduh Excel, profil Word, atau paket ZIP (Word + foto + dokumen santri) untuk diunggah manual ke Google Drive.
- PIC > Laporan: unduh rekap aksi mingguan atau bulanan sebagai PowerPoint yang bisa diedit (dengan grafik bawaan PowerPoint) dan Excel.
- Pustaka Excel/Word/ZIP/PPT dimuat dari CDN jsDelivr saat tombol ditekan, jadi perangkat PIC perlu terhubung ke internet.
- Sudah menjalankan schema.sql versi lama? Jalankan `migrasi_v3.sql` sekali.

## Kendala, relawan, dan tangga juara
- Jadwal Aksi punya status pelaksanaan (Terjadwal, Terlaksana, Terlambat, Ditunda, Dibatalkan, Bermasalah), kategori kendala, dan alasan.
  Aksi yang sudah lewat tanggal tapi belum dilaporkan juga otomatis dianggap terkendala di rekap. Tampil di slide "Kendala & Bottleneck" PPT.
- Nama relawan diisi per aksi. Jumlah relawan tampil di PPT; menu Relawan berisi rekap dan alat merapikan ejaan nama.
- Menu Relawan menampilkan infografis relawan yang terlibat (lihat v23). Tangga juara dan ucapan selamat sudah dihapus.
- Excel lengkap (menu Laporan) memuat seluruh data aset, lama dan baru, dengan kolom "Sumber data".
- Sudah menjalankan schema.sql versi lama? Jalankan `migrasi_v4.sql` sekali.

## To-do, pengingat, dan notifikasi
- Menu To-do: papan ala Trello (Akan dikerjakan, Sedang dikerjakan, Menunggu, Selesai). Seret kartu antar kolom; di HP pakai tombol ‹ ›.
  To-do bisa dihubungkan ke aset dan jadwal aksi, dan bisa ditampilkan di kalender Jadwal Aksi (khusus PIC). Rekap mingguan/bulanan memuat slide dan sheet To-do.
- Dashboard PIC: kartu Pengingat (to-do terlambat/jatuh tempo, aksi hari ini sampai H-3, aksi lewat jadwal yang belum dilaporkan, usulan aset menunggu).
- Halaman awal dan halaman relawan: ikon lonceng di kanan atas berisi pengingat aksi 7 hari ke depan (klik item untuk melihat detail jadwal),
  dan langganan kalender `/jadwal.ics` untuk notifikasi otomatis di HP. Ringkasan angka (kartu) hanya ada di dashboard PIC.
- Sudah menjalankan schema.sql versi lama? Jalankan `migrasi_v5.sql` sekali (setelah migrasi_v4.sql).

## Tampilan
- Semua halaman responsif (PC dan HP). PIC: ikon rumah = kembali ke halaman awal, lonceng = pengingat (to-do, aksi, usulan aset).
- Fungsi `statistik_publik` dari migrasi_v5.sql tidak dipakai lagi oleh halaman awal (aman dibiarkan).

## Link dokumentasi aset + dana per program (v19)
- Jalankan `migrasi_v11.sql` sekali (menambah kolom `aset.link_dokumentasi`). Isi di PIC > Data Aset > Edit (kolom "Link dokumentasi"); tampil sebagai kolom "Dokumentasi" di tabel aset, di dashboard leaders (hanya lihat), di profil Word/ZIP, dan di Excel aset.
- Laporan: bagian baru **Dokumentasi aset** (semua aset atau aset baru periode ini, filter program, unduh Excel). Excel lengkap punya kolom "Link dokumentasi". PPT: nama aset baru yang punya link bisa diklik, ditambah slide "Dokumentasi Aset Baru".
- Dana per program: di PIC > Mitra & Dana (tombol Semua/FFC/BUYD/Umum + urut tanggal/jumlah + total per program) dan di Laporan (pilihan program, kartu "Dana per program", sheet Excel "Dana per program", dan ringkasan per program di slide Penggunaan Dana PPT).

## Edit Mitra & Dana (v18)
- PIC › Mitra & Dana: tombol **Edit** di setiap baris Kolaborasi mitra dan Penggunaan dana. Form terisi data itu; ubah lalu **Simpan perubahan** (atau **Batal**). Tidak perlu migrasi SQL. Untuk mengaktifkan edit di Stok Alat, tambahkan prop `bisaEdit` pada `CrudSederhana` di `app/pic/opname/page.js`.

## Istilah "admin" diganti "PIC" (v17)
- Halaman pengelola kini di `/pic` (alamat lama `/admin` otomatis dialihkan). Semua tulisan "admin" di tampilan menjadi "PIC". Nama internal di database (`is_admin()`, policy `admin_*`) sengaja tidak diubah, jadi tidak perlu migrasi SQL.

## Hapus aset (v16)
- PIC › Data Aset: tombol **Hapus** di setiap baris dan **🗑 Hapus aset** di form edit. Ada konfirmasi yang menampilkan jumlah jadwal aksi, to-do, dan usulan aset yang terhubung (data itu tetap ada, hanya terlepas dari aset). Penghapusan permanen; foto dan dokumen di penyimpanan tidak ikut dihapus. Tidak perlu migrasi SQL.

## Dashboard Leaders (v9: hanya lihat + komentar)
- Alamat: `/leaders`. Tombol **Masuk leaders** ada di halaman awal, di samping **Masuk PIC**.
- Leaders (manaf@, rani@, umar@sekolahrelawan.org) hanya bisa MELIHAT ringkasan (aset, aksi, kendala, to-do terlambat, stok alat, mitra, dana, peta) dan MENULIS KOMENTAR. Tidak ada tombol ubah/hapus, dan database menolak perubahan dari akun leaders.
- Tab di dashboard leaders (v10): **Ringkasan**, **Jadwal aksi** (kalender + detail), **Data aset** (cari, filter, tabel/peta, detail + foto), dan **Usulan Aset** (menunggu/disetujui/ditolak). Semuanya hanya dilihat. Nomor telepon dan dokumen santri sengaja tidak ditampilkan. Jalankan `migrasi_v10.sql` sekali setelah `migrasi_v9.sql`.
- PIC membaca dan membalas komentar di menu **Komentar** (lencana jingga = komentar baru) atau lewat tombol di Dashboard PIC.
- Pasang: jalankan `migrasi_v9.sql` sekali di Supabase (prasyarat: `migrasi_v6.sql`). `migrasi_v8.sql` tidak perlu lagi. Lalu buat akun login di Authentication > Users > Add user (Auto Confirm) untuk tiga email di atas.
- Peran ditentukan dari tabel `leaders` (berdasarkan email), bukan dari metadata akun. Akun yang tidak ada di tabel itu adalah PIC.
- Tambah leaders: `insert into leaders (email, nama) values ('email@baru.org', 'Nama');` lalu buat akunnya di Authentication. Cabut akses: `delete from leaders where email = '...';`

## Detail aset (v20)
- Jalankan `migrasi_v12.sql` sekali (menambah kolom organisasi dan alamat pengusul pada aset, ikut tersalin saat usulan aset disetujui).
- PIC > Data Aset: klik nama aset atau tombol **Detail** untuk melihat data selengkap form usulan aset (pengusul, pondok/panti, foto, dokumen santri, lokasi, link dokumentasi). Tombol **Edit aset** di dalam detail (atau tombol Edit di tabel) membuka form edit dengan urutan dan label yang sama seperti form pengajuan. Foto di aset kini maksimal 10.

## Draft otomatis, riwayat implementasi, filter leaders (v21)
- Form `/relawan`: isian, titik lokasi, foto, dan berkas tersimpan otomatis di perangkat (localStorage + IndexedDB) dan dipulihkan saat halaman dibuka lagi; dihapus otomatis setelah usulan terkirim.
- Jalankan `migrasi_v13.sql` sekali. PIC > Data Aset > Detail: bagian **Riwayat implementasi** (jumlah tahun ini, total, per tahun) dan tombol **+ Catat implementasi** untuk input manual (tanggal bulan/tahun sebelumnya, rincian, foto, link dokumentasi; bisa diedit/dihapus). Riwayat = catatan manual + aksi Terlaksana di Jadwal Aksi yang terhubung ke aset.
- Dashboard leaders > Aset: filter kota, cluster, status data, tahun perolehan, implementasi, implementasi tahun ini, dokumentasi, urutan, dan riwayat implementasi per aset (hanya lihat).

## Laporan implementasi wajib (v22)
- Jalankan `migrasi_v14.sql` sekali. Di PIC > Jadwal Aksi, saat status diubah ke **Terlaksana**, muncul bagian **Laporan implementasi** yang wajib diisi: jumlah tersalurkan (terisi otomatis dari jadwal, bisa diubah), relawan yang terlibat, story implementasi, dan dokumentasi (minimal 1 foto atau link). Dijaga di form dan di database.
- Total porsi / kg di laporan dan dashboard PIC memakai jumlah yang tersalurkan bila sudah dilaporkan, jika tidak memakai jumlah di jadwal.
- Laporan tampil di Detail aksi, Riwayat implementasi aset (PIC dan leaders).

## Versi 23: sederhana & interaktif (tanpa migrasi SQL baru)
- **Relawan**: ucapan selamat dan tangga juara dihapus (juga dari slide PPT bulanan). Diganti infografis sederhana di PIC > Relawan: berapa relawan terlibat, berapa kali, dan di aksi apa saja. Pilih periode (bulan / 6 bulan / tahun / semua), lihat **Per relawan** atau **Per aksi**, klik baris untuk melihat rinciannya. Dihitung dari aksi berstatus Terlaksana.
- **Mitra & Dana**: tampilan diringkas. Pilih tab Dana atau Mitra, form muncul lewat tombol **+ Tambah** (atau saat Edit), ada kolom cari, dan tabel bisa digulir atas-bawah dengan judul kolom tetap. Berlaku juga di Stok Alat.
- **Kirim ke WhatsApp**: di Jadwal Aksi, saat status **Terlaksana**, ada kotak "Kirim laporan ke WhatsApp". Isi pesan diambil dari laporan implementasi (tanggal, lokasi, tersalurkan, relawan, story, link/foto dokumentasi). Nomor tujuan bisa diubah kapan saja (format 08xx atau 628xx) dan diingat di browser PIC. Bila "Buka WhatsApp otomatis" dicentang, WhatsApp (wa.me) terbuka sendiri setelah laporan disimpan; tombol **Kirim sekarang** untuk mengirim ulang. Catatan: wa.me hanya bisa ke nomor pribadi, bukan grup, dan WhatsApp tetap meminta tombol Kirim ditekan.
- **Impor data lama**: PIC > Data Aset (atau Story Aset) > **Impor data lama**. Unduh template Excel, isi aksi dari Januari dan seterusnya (atau tempel langsung dari Excel), nama aset dicocokkan otomatis. Baris yang asetnya belum cocok bisa dipilih manual, baris yang sudah tercatat (aset + tanggal sama) dilewati agar tidak dobel. Data masuk ke Riwayat implementasi aset (tabel dari migrasi_v13.sql) dan langsung tampil di Story Aset.
- **Story Aset** (PIC > Story Aset dan Leaders > Story aset): satu halaman berisi story, dokumentasi, tanggal aksi terakhir, dan jumlah aksi 1 bulan / 6 bulan / 1 tahun terakhir untuk setiap aset. Bisa dicari, difilter program, diurutkan, dan "Buka cerita lengkap" menampilkan seluruh perjalanan aksi aset itu.

## Versi 24: dropdown bisa dicari + sinkron jadwal dengan aset (tanpa migrasi SQL baru)
- **Dropdown bisa diketik**: semua dropdown dengan 8 pilihan atau lebih (aset, kota, cluster, nama relawan, dll) otomatis punya kolom cari. Ketik sebagian nama (boleh beberapa kata), panah atas/bawah + Enter untuk memilih, Esc untuk menutup. Dipasang sekali di `app/layout.js` (`components/DropdownCari.js`), jadi form baru otomatis ikut.
- **Sinkron jadwal aksi dengan data aset**: PIC > Jadwal > **🔄 Sinkronkan dengan data aset**. Yang disamakan: nama lokasi, kota, titik peta, link maps, dan jumlah penerima manfaat (hanya aksi yang belum terlaksana). Jadwal yang belum terhubung tetapi namanya sama persis dengan sebuah aset otomatis dihubungkan. Program, satuan, dan angka aksi terlaksana tidak pernah diubah.
  - Manual: tombol menampilkan pratinjau perubahan, lalu **Terapkan**.
  - Otomatis (kotak **Otomatis**, aktif secara bawaan, pilihan diingat di browser): berjalan saat halaman Jadwal dibuka, dan setiap kali data aset disimpan di Data Aset.
- (v24) Semua tabel (Data Aset, Stok Alat, Leaders, Laporan, rekap jadwal bulan, dokumentasi, impor) kini bisa digulir atas-bawah dengan judul kolom tetap; tabel besar setinggi maks. 70% layar.
- (v24) **Sinkronkan semua** (PIC > Jadwal dan PIC > Story Aset): menyamakan jadwal ↔ data aset ↔ Story Aset. Jadwal yang namanya mirip aset (mis. "Al Hasanat" vs "Panti Asuhan Yatim Piatu Al Hasanat") dihubungkan ke aset itu, dan penanda "sudah implementasi" + "implementasi terakhir" di Data Aset disamakan dengan aksi Terlaksana dan catatan manual. Story Aset kini juga mengenali nama mirip (hanya bila hanya satu aset yang cocok; bila kembar dibedakan dengan kota). Otomatis memakai pencocokan nama persis; tombol manual memakai pratinjau dan nama mirip.

## Versi 25: profil aset terpadu, stok alat sederhana, dokumentasi laporan otomatis
- Jalankan `migrasi_v16.sql` sekali (kolom `kondisi` dan `kebutuhan` pada aset, leader_aset ikut mengirimnya, pencegah alat ganda). Tidak ada data yang dihapus atau diubah.
- **Stok Alat**: satu tabel sederhana (cari, filter Perlu perhatian / Belum dicek). Tombol **Update stok** (terisi dari catatan terakhir), **Edit** alat, klik nama alat untuk riwayat stok yang bisa diedit atau dihapus per catatan. **Impor Excel**: baca file, cocokkan kolom, validasi, pratinjau per baris (baru / perbarui / ganda / perlu diperbaiki), baru disimpan. Alat dengan nama + lokasi yang sama diperbarui, bukan digandakan.
- **Data Aset**: Story Aset tidak lagi halaman sendiri. Klik aset untuk membuka **profil aset** (identitas, lokasi, kondisi & kebutuhan, perkembangan dan riwayat aksi, cerita, foto gabungan, dokumen santri, to-do). Filter dan urutan aktivitas (aksi 1 bulan / 6 bulan / 1 tahun, aksi terakhir, punya cerita) dan tombol Sinkronkan ada di Data Aset. Di Leaders, klik baris aset untuk profil yang sama (hanya lihat).
- **Laporan > Dokumentasi aset**: otomatis dari Data Aset + Jadwal Aksi (Terlaksana) + catatan implementasi, dikelompokkan per aset dan kronologis (tanggal, jenis kegiatan, lokasi, foto, cerita). Mengikuti periode laporan, atau pilih Semua riwayat.
- **Laporan > Dokumentasi kegiatan** (tambahan): centang kegiatan terlaksana yang punya foto/link dokumentasi; yang dipilih masuk ke PPT (satu slide per kegiatan: cerita, hingga 3 foto tertanam, link) dan sheet "Dokumentasi kegiatan" di Excel lengkap. Bila foto tidak bisa diunduh browser, slide memuat tautan foto. Tidak ada migrasi SQL tambahan.

## Versi 26: penampil foto, kirim email, halaman lebih ringkas, to-do (tanpa migrasi SQL baru)
- **Penampil foto (lightbox)**: klik foto di mana saja (Story, Laporan, Detail aset, form laporan) untuk melihatnya besar. Tombol ‹ ›, panah keyboard, atau geser di HP untuk foto berikutnya/sebelumnya; deretan miniatur di bawah; Esc/✕ menutup. Di area PIC ada tombol **＋ Jadwal aksi**: pilih jadwal (bisa diketik untuk mencari) lalu **Tambahkan**, foto masuk ke dokumentasi jadwal itu (maks. 10 foto, duplikat dicegah). Dipasang sekali di `app/layout.js`.
- **Laporan > ✉ Kirim ke email**: isi alamat tujuan (boleh banyak, diingat di browser), subjek dan isi ringkasan laporan otomatis terisi dan bisa diedit. Tombol Buka aplikasi email, Gmail (web), atau Salin isi. Lampiran PPT/Excel diunduh lebih dulu lalu dilampirkan manual (browser tidak bisa melampirkan file otomatis).
- **Laporan** dirapikan: kartu ringkasan berwarna (aksi, porsi, penerima manfaat, relawan + bar FFC/BUYD), angka lain dalam lipatan, unduhan ringkas (PPT, menu Excel), dan bagian bawah berupa lipatan (Dokumentasi kegiatan, Dokumentasi per aset, Mitra & dana).
- **Jadwal Aksi**: kartu ringkas (aksi bulan ini, terlaksana, akan datang, perlu tindak lanjut, aksi berikutnya yang bisa diklik). Sinkronisasi dan titik peta dipindah ke menu **⚙ Alat bantu**.
- **Stok Alat**: kartu angka yang juga berfungsi sebagai filter (Semua, Aman, Perlu perhatian, Belum dicek) plus total unit baik/rusak/hilang; Impor dan Excel dipindah ke menu **⋯ Lainnya**.
- **To-do**: menu **⚙ Opsi** (urutkan: manual/tenggat/prioritas/terbaru; hanya yang terlambat; sembunyikan kolom Selesai) dan **🧹 Bersihkan to-do selesai** (yang lebih dari 7 hari, 30 hari, atau semua; ada konfirmasi). Tiap kartu punya menu ⋯: Tandai selesai / Buka kembali, Edit, Duplikat, Hapus.

## Update v27 (usulan aset + jadwalkan dari Data Aset + checklist persiapan)
- Istilah **"pengajuan" diganti "usulan aset"** di semua teks yang tampil (menu, judul, tombol, ekspor Excel/Word, notifikasi, dashboard leaders). Nama teknis (tabel `pengajuan`, alamat `/pic/pengajuan`, kolom `dari_pengajuan`, `nama_pengaju`) sengaja tidak diubah supaya data dan link lama tetap aman.
- PIC > Data Aset: tombol **📅 Jadwalkan** di setiap baris (dan di dalam Detail aset) membuka form jadwal aksi yang sudah terisi dari data aset. Tinggal pilih tanggal.
- **Checklist persiapan aksi**: tiap jadwal aksi bisa punya tahap Susun RAB > Pengajuan dana ke Finance > Konfirmasi ke lokasi aksi > Kesiapan kendaraan (hanya bila pelaksana SR) > Konfirmasi ke jejaring (bila pelaksana jejaring / nama jejaring diisi) > Implementasi > Dokumentasi > Susun LPD. Dibuat otomatis saat jadwal baru disimpan (bisa dimatikan), tampil sebagai daftar centang di form jadwal, dan juga muncul di halaman To-do. Tahap Implementasi dan Dokumentasi tercentang sendiri saat laporan implementasi disimpan. Selisih hari tenggat tiap tahap bisa diubah di `lib/checklist.js` (kolom `off`).
- Jalankan `migrasi_v17.sql` sekali di Supabase SQL Editor (menambah kolom `tugas.tahap`).

## Update v27b (dashboard terpadu + laporan leaders)
- Dashboard PIC (`/pic`) dan dashboard Leaders (`/leaders`, tab Ringkasan) kini memakai komponen yang sama, `components/DashboardTerpadu.js`, sehingga isi dan urutannya sama: ringkasan program, ringkasan periode (pilih mingguan/bulanan/6 bulan/tahunan), tren aksi, to-do, aksi mendatang, perlu perhatian (kendala, to-do terlambat, stok alat), mitra & dana, peta, dan aset baru. Bedanya: PIC punya tautan ke halaman kelola; leaders tetap hanya bisa melihat (tanpa tombol ubah/hapus).
- Kartu To-do kini memakai hitungan dari database (kolom "Selesai" = selesai pada periode yang dipilih).
- Leaders: tombol **Unduh PowerPoint** dan **Unduh Excel** di kartu periode. Isi laporan sama dengan yang tampil di dashboard (tidak ada data tambahan), dengan aksen biru (PIC hijau). Kode: `lib/laporanLeaders.js`. Excel berwarna memakai pustaka ExcelJS dari CDN; bila gagal dimuat, otomatis jadi Excel polos.
- Tema biru leaders dipasang lewat class `tema-leader` di `<body>` (lihat akhir `app/globals.css`).
- Tidak ada migrasi SQL baru untuk pembaruan ini.

## Update v27c (bottleneck + laporan lebih ringkas)
- Form jadwal aksi punya bagian baru **Bottleneck / kendala lainnya**: pilih tahap yang tertahan (mengikuti tahap checklist) dan tulis catatannya. Catatan ini tidak mengubah status aksi. Tampil di Detail aksi, dashboard (kartu "Bottleneck & kendala lainnya" di Perlu perhatian), Excel, dan PPT.
- Jalankan `migrasi_v18.sql` sekali di Supabase SQL Editor (menambah kolom `bottleneck_tahap` dan `bottleneck`, serta memperbarui `leader_jadwal()` agar leaders ikut menerimanya). Sebelum migrasi dijalankan, jadwal tetap bisa disimpan seperti biasa selama kolom bottleneck dikosongkan.
- Laporan leaders dirombak: **PPT** kini 6 slide inti (sampul, ringkasan, kendala & bottleneck, to-do/alat/mitra/dana, daftar aksi, aset & usulan aset) dengan slide lanjutan otomatis bila daftar panjang. **Excel** kini 6 lembar berwarna: Ringkasan (kartu angka + tabel mini), Kendala & Bottleneck (gabungan kendala aksi, bottleneck, to-do terlambat, stok alat), Aksi periode, Mitra & Dana, Data aset, Usulan aset. Semua rincian tetap ada.
- Laporan PIC (halaman Laporan): kolom bottleneck ikut di Excel aksi, ada lembar dan slide Bottleneck baru.

