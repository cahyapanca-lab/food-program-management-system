-- =====================================================================
-- FPMS v30 - IMPOR SEMUA DATA LAMA KE DATA ASET
-- Prasyarat: migrasi_v7.sql (norm_teks), migrasi_v8.sql (is_admin),
--            dan migrasi_v13.sql (implementasi_aset) sudah dijalankan.
-- Aman dijalankan ulang. Tidak menghapus atau menimpa data lama.
--
-- Setiap baris file lama akan:
-- 1) ditautkan ke aset yang sudah ada (nama + kota sama persis), atau
-- 2) membuat aset baru bila belum ada;
-- 3) menyimpan seluruh kolom asli Excel di aset_data_lama.data_asli;
-- 4) menambahkan riwayat implementasi bila tanggal valid.
-- Baris tanpa tanggal tetap disimpan di arsip Data Aset.
-- =====================================================================

create table if not exists public.aset_data_lama (
  id bigint generated always as identity primary key,
  aset_id bigint not null references public.aset(id) on delete cascade,
  nama_file text not null default '',
  nomor_baris integer,
  tanggal_data date,
  data_asli jsonb not null default '{}'::jsonb,
  fingerprint text not null,
  dibuat_pada timestamptz not null default now(),
  constraint aset_data_lama_fingerprint_uniq unique (fingerprint),
  constraint aset_data_lama_data_object check (jsonb_typeof(data_asli) = 'object')
);

create index if not exists aset_data_lama_aset_tanggal_idx
  on public.aset_data_lama (aset_id, tanggal_data desc, id desc);

alter table public.aset_data_lama enable row level security;
drop policy if exists admin_aset_data_lama on public.aset_data_lama;
create policy admin_aset_data_lama on public.aset_data_lama
  for all to authenticated using (is_admin()) with check (is_admin());

grant select, insert, update, delete on public.aset_data_lama to authenticated;
grant usage, select on sequence public.aset_data_lama_id_seq to authenticated;

create or replace function public.impor_semua_data_lama(
  p_nama_file text,
  p_rows jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item jsonb;
  v_raw jsonb;
  v_nama text;
  v_kota text;
  v_program text;
  v_pm integer;
  v_bantuan numeric;
  v_satuan text;
  v_pelaksana text;
  v_relawan text;
  v_dana text;
  v_keterangan text;
  v_link text;
  v_tanggal date;
  v_aset_id bigint;
  v_arsip_id bigint;
  v_fingerprint text;
  v_created integer := 0;
  v_matched integer := 0;
  v_archived integer := 0;
  v_history integer := 0;
  v_duplicates integer := 0;
  v_without_date integer := 0;
  v_inserted integer;
  v_file text := left(coalesce(p_nama_file, 'Impor data lama'), 240);
begin
  if coalesce(is_admin(), false) is not true then raise exception 'tidak diizinkan'; end if;
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'Format data impor harus berupa daftar baris'; end if;
  if jsonb_array_length(p_rows) = 0 then raise exception 'Tidak ada baris yang akan diimpor'; end if;
  if jsonb_array_length(p_rows) > 5000 then raise exception 'Maksimal 5.000 baris per satu kali impor'; end if;
  if to_regclass('public.implementasi_aset') is null then
    raise exception 'Tabel implementasi_aset belum tersedia. Jalankan migrasi_v13.sql terlebih dahulu.';
  end if;

  for v_item in select value from jsonb_array_elements(p_rows)
  loop
    v_raw := coalesce(v_item -> 'data_asli', '{}'::jsonb);
    v_nama := nullif(btrim(v_item ->> 'nama'), '');
    v_kota := nullif(btrim(v_item ->> 'kota'), '');
    if v_nama is null then raise exception 'Baris % tidak memiliki nama aset', coalesce(v_item ->> 'nomor_baris', '?'); end if;

    v_program := upper(nullif(btrim(v_item ->> 'program'), ''));
    if v_program not in ('FFC', 'BUYD') then v_program := null; end if;
    v_pm := nullif(v_item ->> 'jumlah_pm', '')::integer;
    v_bantuan := nullif(v_item ->> 'jumlah_bantuan', '')::numeric;
    v_satuan := left(nullif(btrim(v_item ->> 'satuan'), ''), 30);
    v_pelaksana := left(nullif(btrim(v_item ->> 'pelaksana'), ''), 200);
    v_relawan := left(nullif(btrim(v_item ->> 'relawan'), ''), 500);
    v_dana := left(nullif(btrim(v_item ->> 'sumber_dana'), ''), 200);
    v_keterangan := left(nullif(btrim(v_item ->> 'keterangan'), ''), 3000);
    v_link := left(nullif(btrim(v_item ->> 'link_dokumentasi'), ''), 1000);
    if v_link is not null and v_link !~* '^https?://' then v_link := null; end if;
    v_tanggal := nullif(v_item ->> 'tanggal_iso', '')::date;

    -- Cari hanya berdasarkan nama + kota yang sama setelah normalisasi.
    -- Tidak menggunakan pencocokan fuzzy agar dua lembaga berbeda tidak tergabung.
    v_aset_id := null;
    if v_kota is null then
      -- Dahulukan aset dengan kota kosong. Jika belum ada, hubungkan ke nama
      -- yang unik saja agar tidak salah menautkan lembaga berbeda.
      select id into v_aset_id
        from public.aset
        where norm_teks(nama) = norm_teks(v_nama)
          and norm_teks(coalesce(kota, '')) = ''
        order by id limit 1;
      if v_aset_id is null then
        select min(id) into v_aset_id
          from public.aset
          where norm_teks(nama) = norm_teks(v_nama)
          having count(*) = 1;
      end if;
    else
      select id into v_aset_id
        from public.aset
        where norm_teks(nama) = norm_teks(v_nama)
          and norm_teks(coalesce(kota, '')) = norm_teks(v_kota)
        order by id limit 1;
    end if;

    if v_aset_id is null then
      insert into public.aset (nama, kota, program, jumlah_pm, status)
      values (v_nama, v_kota, v_program, v_pm, 'perlu_update')
      returning id into v_aset_id;
      v_created := v_created + 1;
    else
      -- Lengkapi hanya nilai kosong agar data profil yang sudah dikurasi tidak tertimpa.
      update public.aset
      set kota = coalesce(kota, v_kota),
          program = coalesce(program, v_program),
          jumlah_pm = coalesce(jumlah_pm, v_pm)
      where id = v_aset_id;
      v_matched := v_matched + 1;
    end if;

    -- Simpan seluruh kolom sumber secara utuh, termasuk kolom yang tidak punya
    -- padanan di tabel aset saat ini. Fingerprint mencegah impor berulang.
    v_fingerprint := md5(v_raw::text);
    v_arsip_id := null;
    insert into public.aset_data_lama (aset_id, nama_file, nomor_baris, tanggal_data, data_asli, fingerprint)
    values (v_aset_id, v_file, nullif(v_item ->> 'nomor_baris', '')::integer, v_tanggal, v_raw, v_fingerprint)
    on conflict (fingerprint) do nothing
    returning id into v_arsip_id;

    if v_arsip_id is null then
      v_duplicates := v_duplicates + 1;
    else
      v_archived := v_archived + 1;
      if v_tanggal is null then
        v_without_date := v_without_date + 1;
      else
        -- Masukkan aktivitas ke riwayat implementasi agar tetap muncul pada
        -- Story Aset dan rekap. Data asli lengkap tetap ada di tabel arsip.
        insert into public.implementasi_aset (
          aset_id, tanggal, program, jumlah_pm, jumlah_bantuan, satuan,
          pelaksana, relawan, sumber_dana, keterangan, link_dokumentasi
        )
        select v_aset_id, v_tanggal, v_program, v_pm, v_bantuan, v_satuan,
          v_pelaksana, v_relawan, v_dana, v_keterangan, v_link
        where not exists (
          select 1 from public.implementasi_aset x
          where x.aset_id = v_aset_id
            and x.tanggal = v_tanggal
            and x.program is not distinct from v_program
            and x.jumlah_pm is not distinct from v_pm
            and x.jumlah_bantuan is not distinct from v_bantuan
            and x.satuan is not distinct from v_satuan
            and x.pelaksana is not distinct from v_pelaksana
            and x.relawan is not distinct from v_relawan
            and x.sumber_dana is not distinct from v_dana
            and x.keterangan is not distinct from v_keterangan
            and x.link_dokumentasi is not distinct from v_link
        );
        get diagnostics v_inserted = row_count;
        v_history := v_history + v_inserted;
        update public.aset
          set sudah_implementasi = true,
              implementasi_terakhir = greatest(coalesce(implementasi_terakhir, v_tanggal), v_tanggal)
          where id = v_aset_id;
      end if;
    end if;
  end loop;

  return jsonb_build_object(
    'total_baris', jsonb_array_length(p_rows),
    'aset_dibuat', v_created,
    'aset_ditemukan', v_matched,
    'arsip_disimpan', v_archived,
    'riwayat_ditambahkan', v_history,
    'baris_tanpa_tanggal', v_without_date,
    'baris_duplikat', v_duplicates
  );
end;
$$;

revoke all on function public.impor_semua_data_lama(text, jsonb) from public, anon;
grant execute on function public.impor_semua_data_lama(text, jsonb) to authenticated;

comment on table public.aset_data_lama is
  'Arsip baris asli dari proses migrasi data lama, ditautkan ke aset agar semua kolom sumber tetap dapat dibuka dari detail Data Aset.';

-- Verifikasi
select
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'aset_data_lama') as tabel_arsip_tersedia,
  (select count(*) from pg_proc where proname = 'impor_semua_data_lama') as fungsi_impor_tersedia;
