-- =====================================================================
-- migrasi_v18.sql - DASHBOARD LEADERS SELARAS DENGAN PIC (HANYA LIHAT)
-- Jalankan SEKALI di Supabase > SQL Editor (aman diulang). Prasyarat: migrasi_v9 (peran leaders) sampai v16 sudah dijalankan.
-- Menambah fungsi baca-saja agar leaders bisa melihat Mitra & Dana, Stok Alat, To-do, dan mengunduh laporan.
-- Tabel aslinya TETAP terkunci dari akun leaders; leaders hanya menerima salinan kolom tertentu lewat fungsi ini
-- (tanpa deskripsi to-do internal). Tidak ada fungsi untuk menulis, mengubah, atau menghapus.
-- =====================================================================
create or replace function leader_kolaborasi() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'tidak diizinkan'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.tanggal desc, x.id desc) from (
    select id, tanggal, mitra, jenis, program, nilai, deskripsi from kolaborasi order by tanggal desc, id desc limit 5000) x), '[]'::jsonb);
end $$;

create or replace function leader_dana() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'tidak diizinkan'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.tanggal desc, x.id desc) from (
    select id, tanggal, sumber, kategori, program, jumlah, uraian from penggunaan_dana order by tanggal desc, id desc limit 5000) x), '[]'::jsonb);
end $$;

create or replace function leader_alat() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'tidak diizinkan'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.nama, x.id) from (
    select id, nama, kategori, satuan, lokasi, jumlah_standar, catatan from alat order by nama, id limit 3000) x), '[]'::jsonb);
end $$;

create or replace function leader_opname() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'tidak diizinkan'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.tanggal desc, x.id desc) from (
    select id, alat_id, tanggal, periode, jumlah_baik, jumlah_rusak, jumlah_hilang, petugas, catatan from opname order by tanggal desc, id desc limit 8000) x), '[]'::jsonb);
end $$;

create or replace function leader_tugas() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'tidak diizinkan'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.id desc) from (
    select id, judul, status, prioritas, tenggat, penanggung_jawab, aset_id, jadwal_id, selesai_pada, dibuat_pada from tugas order by id desc limit 3000) x), '[]'::jsonb);
end $$;

revoke all on function leader_kolaborasi(), leader_dana(), leader_alat(), leader_opname(), leader_tugas() from public, anon;
grant execute on function leader_kolaborasi(), leader_dana(), leader_alat(), leader_opname(), leader_tugas() to authenticated;

-- HASIL: harus 5
select count(*) as fungsi_baru from pg_proc where proname in ('leader_kolaborasi', 'leader_dana', 'leader_alat', 'leader_opname', 'leader_tugas');
