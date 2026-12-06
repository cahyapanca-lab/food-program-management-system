-- =====================================================================
-- FPMS v45: PISAHKAN AKUN LEADERS DAN PIC
-- Leaders : programleaders@sekolahrelawan.org
-- PIC     : programpic@sekolahrelawan.org
-- Legacy  : program@sekolahrelawan.org (dicabut dari role setelah dinonaktifkan)
--
-- Prasyarat:
-- 1. Kedua akun baru sudah dibuat di Supabase Authentication > Users.
-- 2. Akun legacy program@ sudah di-BAN / dinonaktifkan di Authentication.
-- 3. Migrasi FPMS v44 (termasuk public.pic_access dan public.profil_akses) sudah berhasil.
--
-- SQL ini TIDAK membuat password atau akun Auth. SQL menata pendaftaran role
-- dan membatasi RPC Dashboard Leaders khusus untuk akun Leaders.
-- =====================================================================

begin;

do $$
declare
  v_missing text[];
  v_legacy_active boolean;
  v_expected text[] := array[
    'data_leader',
    'leader_aset',
    'leader_jadwal',
    'leader_pengajuan',
    'leader_implementasi',
    'leader_rekomendasi_kegiatan',
    'leader_operasional_detail',
    'leader_keuangan_detail'
  ];
  v_name text;
  v_oid oid;
  v_def text;
  v_new text;
  v_count integer := 0;
begin
  if to_regclass('public.leaders') is null then
    raise exception 'Tabel public.leaders belum tersedia. Pastikan migrasi v9 sudah berhasil.';
  end if;
  if to_regclass('public.pic_access') is null then
    raise exception 'Tabel public.pic_access belum tersedia. Jalankan migrasi v44 terlebih dahulu.';
  end if;
  if to_regprocedure('public.is_leader()') is null then
    raise exception 'Fungsi public.is_leader() belum tersedia. Pastikan migrasi v9 sudah berhasil.';
  end if;

  -- Pastikan kedua user Auth sudah dibuat sebelum mengubah daftar role.
  select array_agg(x.email order by x.email)
    into v_missing
  from (values
    ('programleaders@sekolahrelawan.org'::text),
    ('programpic@sekolahrelawan.org'::text)
  ) as x(email)
  where not exists (
    select 1 from auth.users u where lower(u.email) = x.email
  );
  if coalesce(cardinality(v_missing), 0) > 0 then
    raise exception 'Akun Auth belum dibuat untuk: %. Buat kedua user melalui Supabase > Authentication > Users, lalu jalankan ulang SQL ini.', array_to_string(v_missing, ', ');
  end if;

  -- Akun lama tidak boleh tetap aktif: setiap akun non-Leaders otomatis menjadi PIC.
  select exists (
    select 1 from auth.users u
    where lower(u.email) = 'program@sekolahrelawan.org'
      and (u.banned_until is null or u.banned_until <= now())
  ) into v_legacy_active;
  if v_legacy_active then
    raise exception 'Akun lama program@sekolahrelawan.org masih aktif. Ban/nonaktifkan dahulu melalui Supabase > Authentication > Users agar akun lama tidak otomatis mendapat akses PIC.';
  end if;

  -- Daftar RPC baca Dashboard Leaders yang harus diperketat.
  foreach v_name in array v_expected loop
    if v_name in ('data_leader','leader_operasional_detail','leader_keuangan_detail') then
      -- Fungsi dengan argumen tanggal.
      select p.oid into v_oid
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = v_name
        and pg_get_function_identity_arguments(p.oid) = 'p_mulai date, p_akhir date'
      limit 1;
    else
      select p.oid into v_oid
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = v_name
        and pg_get_function_identity_arguments(p.oid) = ''
      limit 1;
    end if;
    if v_oid is null then
      raise exception 'RPC public.% belum ditemukan. Pastikan migrasi Dashboard Leaders sebelumnya sudah lengkap.', v_name;
    end if;
    v_def := pg_get_functiondef(v_oid);
    if position('not public.is_leader()' in lower(v_def)) > 0 then
      -- Sudah dilindungi; aman dijalankan ulang.
      continue;
    end if;
    v_new := regexp_replace(
      v_def,
      'if[[:space:]]+auth\.uid\(\)[[:space:]]+is[[:space:]]+null[[:space:]]+then',
      'if auth.uid() is null or not public.is_leader() then',
      'gi'
    );
    if v_new = v_def then
      raise exception 'Pola pemeriksaan login pada RPC public.% tidak dikenali. Tidak ada perubahan role yang di-commit.', v_name;
    end if;
    execute v_new;
    v_count := v_count + 1;
  end loop;
end
$$;

-- Bersihkan entri legacy dan pastikan kedua akun baru hanya memiliki role masing-masing.
delete from public.pic_access
where lower(email) in (
  'program@sekolahrelawan.org',
  'programleaders@sekolahrelawan.org',
  'programpic@sekolahrelawan.org'
);

delete from public.leaders
where lower(email) in (
  'program@sekolahrelawan.org',
  'programpic@sekolahrelawan.org'
);

-- Leaders-only: masuk tabel leaders, tidak masuk pic_access.
insert into public.leaders (email, nama)
values ('programleaders@sekolahrelawan.org', 'Program Leaders')
on conflict (email) do update set nama = excluded.nama;

-- PIC-only: tidak masuk tabel leaders. Dalam model v44, akun authenticated
-- yang bukan Leaders otomatis memperoleh role PIC melalui profil_akses().
-- Tidak perlu memasukkannya ke pic_access karena tabel itu khusus override
-- akses PIC tambahan bagi akun yang juga Leaders.

commit;

-- =====================================================================
-- VERIFIKASI: expected Leaders=true/PIC=false untuk akun Leaders;
-- expected Leaders=false/PIC=true untuk akun PIC.
-- legacy account harus tidak aktif (atau sudah tidak ada di Auth).
-- =====================================================================
select
  x.email,
  exists(select 1 from auth.users u where lower(u.email) = x.email) as akun_auth_ada,
  (select u.email_confirmed_at is not null from auth.users u where lower(u.email) = x.email limit 1) as email_terkonfirmasi,
  exists(select 1 from public.leaders l where lower(l.email) = x.email) as role_leaders,
  (not exists(select 1 from public.leaders l where lower(l.email) = x.email)) as role_pic_menurut_model_v44,
  exists(select 1 from public.pic_access p where lower(p.email) = x.email) as pic_access_override
from (values
  ('programleaders@sekolahrelawan.org'::text),
  ('programpic@sekolahrelawan.org'::text)
) as x(email)
order by x.email;

select
  'program@sekolahrelawan.org'::text as akun_lama,
  exists(select 1 from public.leaders where lower(email) = 'program@sekolahrelawan.org') as masih_di_leaders,
  exists(select 1 from public.pic_access where lower(email) = 'program@sekolahrelawan.org') as masih_di_pic_access,
  exists(select 1 from auth.users where lower(email) = 'program@sekolahrelawan.org') as masih_di_auth,
  exists(select 1 from auth.users where lower(email) = 'program@sekolahrelawan.org' and (banned_until is null or banned_until <= now())) as akun_lama_masih_aktif;
