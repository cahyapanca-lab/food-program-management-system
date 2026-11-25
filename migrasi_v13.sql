-- =====================================================================
-- migrasi_v13.sql - RIWAYAT IMPLEMENTASI ASET
-- Jalankan SEKALI di Supabase > SQL Editor (aman diulang). Tidak mengubah atau menghapus data lama.
-- Prasyarat: migrasi_v9.sql (is_admin / is_leader) dan migrasi_v10.sql sudah dijalankan.
--  * Tabel implementasi_aset: catatan implementasi per aset yang diinput PIC secara manual
--    (termasuk bulan/tahun sebelumnya), lengkap dengan tanggal, rincian, foto, dan link dokumentasi.
--  * Riwayat lengkap di aplikasi = catatan manual ini + aksi berstatus Terlaksana di Jadwal Aksi
--    yang terhubung ke aset (lewat aset_id, atau nama lokasi yang sama persis dengan nama aset).
--  * Leaders hanya bisa MELIHAT lewat fungsi leader_implementasi() (tabel mentah tetap terkunci).
-- =====================================================================
create table if not exists implementasi_aset (
  id bigint generated always as identity primary key,
  aset_id bigint not null references aset(id) on delete cascade,
  tanggal date not null,
  program text check (program is null or program in ('FFC', 'BUYD')),
  jumlah_pm int check (jumlah_pm is null or jumlah_pm >= 0),
  jumlah_bantuan numeric check (jumlah_bantuan is null or jumlah_bantuan >= 0),
  satuan text check (char_length(satuan) <= 30),
  pelaksana text check (char_length(pelaksana) <= 200),
  relawan text check (char_length(relawan) <= 500),
  sumber_dana text check (char_length(sumber_dana) <= 200),
  keterangan text check (char_length(keterangan) <= 3000),
  foto_urls text[] not null default '{}' check (coalesce(array_length(foto_urls, 1), 0) <= 10),
  link_dokumentasi text check (link_dokumentasi is null or (char_length(link_dokumentasi) <= 1000 and link_dokumentasi ~* '^https?://')),
  dibuat_pada timestamptz not null default now()
);
create index if not exists implementasi_aset_aset_idx on implementasi_aset (aset_id, tanggal desc);

alter table implementasi_aset enable row level security;
drop policy if exists admin_implementasi on implementasi_aset;
create policy admin_implementasi on implementasi_aset for all to authenticated using (is_admin()) with check (is_admin());
drop policy if exists tutup_leader on implementasi_aset;
create policy tutup_leader on implementasi_aset as restrictive for all to authenticated
  using (not public.is_leader()) with check (not public.is_leader());

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'implementasi_aset') then
    alter publication supabase_realtime add table implementasi_aset;
  end if;
end $$;

create or replace function leader_implementasi() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'tidak diizinkan'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.tanggal desc, x.id desc) from (
    select id, aset_id, tanggal, program, jumlah_pm, jumlah_bantuan, satuan, pelaksana, relawan, sumber_dana,
           keterangan, foto_urls, link_dokumentasi
    from implementasi_aset order by tanggal desc, id desc limit 5000) x), '[]'::jsonb);
end $$;
revoke all on function leader_implementasi() from public, anon;
grant execute on function leader_implementasi() to authenticated;

-- HASIL: tabel_ada harus 1; terkunci_leaders harus 1
select (select count(*) from information_schema.tables where table_name = 'implementasi_aset') as tabel_ada,
       (select count(*) from pg_policies where tablename = 'implementasi_aset' and policyname = 'tutup_leader') as terkunci_leaders,
       (select count(*) from implementasi_aset) as catatan_manual;
