-- =====================================================================
-- migrasi_v18.sql - kolom catatan kendala tambahan untuk laporan PIC
-- Aman dijalankan ulang. Tidak mengubah atau menghapus data lama.
-- Jalankan sekali (atau ulang bila perlu) di Supabase > SQL Editor.
-- =====================================================================

alter table public.jadwal_aksi
  add column if not exists kendala_lainnya text;

comment on column public.jadwal_aksi.kendala_lainnya is
  'Catatan kendala tambahan yang ditulis manual oleh PIC; ditampilkan pada rekap laporan.';

select column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'jadwal_aksi'
  and column_name = 'kendala_lainnya';
