-- =====================================================================
-- FPMS v29 - Catatan kendala manual pada halaman Laporan PIC
-- Jalankan satu kali di Supabase > SQL Editor > New query.
-- Tidak mengubah jadwal_aksi dan tidak menghapus data yang sudah ada.
-- Aman dijalankan ulang.
-- =====================================================================

create table if not exists public.laporan_pic_catatan (
  pic_id uuid not null references auth.users(id) on delete cascade,
  jenis_periode text not null check (jenis_periode in ('mingguan', 'bulanan', 'semester', 'tahunan')),
  periode_mulai date not null,
  periode_akhir date not null,
  kendala_lainnya text not null default '',
  updated_at timestamptz not null default now(),
  constraint laporan_pic_catatan_pk primary key (pic_id, jenis_periode, periode_mulai, periode_akhir),
  constraint laporan_pic_catatan_rentang_check check (periode_akhir >= periode_mulai),
  constraint laporan_pic_catatan_panjang_check check (char_length(kendala_lainnya) <= 5000)
);

alter table public.laporan_pic_catatan enable row level security;

drop policy if exists laporan_pic_catatan_select_own on public.laporan_pic_catatan;
create policy laporan_pic_catatan_select_own
  on public.laporan_pic_catatan for select to authenticated
  using (pic_id = auth.uid());

drop policy if exists laporan_pic_catatan_insert_own on public.laporan_pic_catatan;
create policy laporan_pic_catatan_insert_own
  on public.laporan_pic_catatan for insert to authenticated
  with check (pic_id = auth.uid());

drop policy if exists laporan_pic_catatan_update_own on public.laporan_pic_catatan;
create policy laporan_pic_catatan_update_own
  on public.laporan_pic_catatan for update to authenticated
  using (pic_id = auth.uid())
  with check (pic_id = auth.uid());

drop policy if exists laporan_pic_catatan_delete_own on public.laporan_pic_catatan;
create policy laporan_pic_catatan_delete_own
  on public.laporan_pic_catatan for delete to authenticated
  using (pic_id = auth.uid());

grant select, insert, update, delete on public.laporan_pic_catatan to authenticated;

-- Verifikasi bahwa tabel dan kolom sudah tersedia.
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'laporan_pic_catatan'
order by ordinal_position;
