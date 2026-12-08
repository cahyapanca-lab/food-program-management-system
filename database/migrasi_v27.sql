-- FPMS v42 / migrasi_v27
-- Multi-program untuk aset dan jadwal, serta relasi langsung aset pada rincian RAB.
-- Data lama dipertahankan: kolom program tetap menjadi program utama untuk kompatibilitas.

alter table public.aset
  add column if not exists programs text[] not null default '{}';
update public.aset
set programs = array[program]
where coalesce(cardinality(programs), 0) = 0 and program in ('FFC','BUYD');
alter table public.aset drop constraint if exists aset_programs_check;
alter table public.aset add constraint aset_programs_check
  check (cardinality(programs) between 1 and 2 and programs <@ array['FFC','BUYD']::text[]);

alter table public.jadwal_aksi
  add column if not exists programs text[] not null default '{}';
update public.jadwal_aksi
set programs = array[program]
where coalesce(cardinality(programs), 0) = 0 and program in ('FFC','BUYD');
alter table public.jadwal_aksi drop constraint if exists jadwal_aksi_programs_check;
alter table public.jadwal_aksi add constraint jadwal_aksi_programs_check
  check (cardinality(programs) between 1 and 2 and programs <@ array['FFC','BUYD']::text[]);

alter table public.rab_item
  add column if not exists aset_id bigint references public.aset(id) on delete set null;
create index if not exists rab_item_aset_id_idx on public.rab_item(aset_id);
create index if not exists jadwal_aksi_programs_gin_idx on public.jadwal_aksi using gin(programs);

-- Draft RABs are synchronized without dropping asset-linked manual rows.
-- Existing schedule links remain attached when an asset changes program; a schedule
-- can be represented in both program documents by running this function for each.
create or replace function public.rab_sinkron_jadwal(p_rab_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  d public.rab_dokumen;
  v_synced integer := 0;
  v_removed integer := 0;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Hanya admin yang dapat menyusun RAB';
  end if;

  select * into d
  from public.rab_dokumen
  where id = p_rab_id
  for update;

  if not found then raise exception 'Dokumen RAB tidak ditemukan'; end if;
  if d.status = 'final' then
    raise exception 'RAB final terkunci; buat revisi untuk melakukan perubahan';
  end if;

  -- Only cancelled schedule-linked rows are removed. Manual asset-linked rows
  -- and rows retained in a draft RAB are never detached by a program switch.
  delete from public.rab_item i
  using public.jadwal_aksi j
  where i.rab_id = d.id
    and i.jenis = 'implementasi'
    and i.jadwal_id = j.id
    and coalesce(j.status_aksi, 'terjadwal') = 'dibatalkan';
  get diagnostics v_removed = row_count;

  insert into public.rab_item (
    rab_id, jenis, jadwal_id, aset_id, uraian, kota, tanggal, qty, jumlah_pm,
    frekuensi, satuan, harga_satuan, keterangan, hari, urutan
  )
  select
    d.id, 'implementasi', j.id, j.aset_id, j.lokasi, j.kota, j.tanggal,
    coalesce(j.jumlah_bantuan, 0), j.jumlah_pm,
    coalesce(j.rab_frekuensi, 1), j.satuan,
    coalesce(j.rab_harga_satuan, 0), j.rab_keterangan,
    (array['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'])[extract(dow from j.tanggal)::int + 1],
    0
  from public.jadwal_aksi j
  where d.program = any(coalesce(nullif(j.programs, '{}'::text[]), array[j.program]))
    and coalesce(j.status_aksi, 'terjadwal') <> 'dibatalkan'
    and (
      j.tanggal between d.periode_mulai and d.periode_akhir
      or exists (
        select 1 from public.rab_item linked
        where linked.rab_id = d.id
          and linked.jadwal_id = j.id
          and linked.jenis = 'implementasi'
      )
    )
  order by j.tanggal, j.id
  on conflict (rab_id, jadwal_id)
    where jenis = 'implementasi' and jadwal_id is not null
  do update set
    aset_id = excluded.aset_id,
    uraian = excluded.uraian,
    kota = excluded.kota,
    tanggal = excluded.tanggal,
    qty = excluded.qty,
    jumlah_pm = excluded.jumlah_pm,
    frekuensi = excluded.frekuensi,
    satuan = excluded.satuan,
    harga_satuan = excluded.harga_satuan,
    keterangan = excluded.keterangan,
    hari = excluded.hari,
    diperbarui_pada = now()
  where (
    rab_item.aset_id, rab_item.uraian, rab_item.kota, rab_item.tanggal, rab_item.qty,
    rab_item.jumlah_pm, rab_item.frekuensi, rab_item.satuan,
    rab_item.harga_satuan, rab_item.keterangan, rab_item.hari
  ) is distinct from (
    excluded.aset_id, excluded.uraian, excluded.kota, excluded.tanggal, excluded.qty,
    excluded.jumlah_pm, excluded.frekuensi, excluded.satuan,
    excluded.harga_satuan, excluded.keterangan, excluded.hari
  );
  get diagnostics v_synced = row_count;

  update public.rab_dokumen target_rab
  set butuh_tinjau = exists (
    select 1 from public.rab_item i
    where i.rab_id = target_rab.id and i.jenis = 'implementasi'
      and i.tanggal is not null
      and (i.tanggal < target_rab.periode_mulai or i.tanggal > target_rab.periode_akhir)
  ), diperbarui_pada = now()
  where target_rab.id = p_rab_id;

  return jsonb_build_object(
    'disinkronkan', v_synced,
    'jadwal_dibatalkan_dilepas', v_removed
  );
end
$function$;

select
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='aset' and column_name='programs') as aset_multi_program,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='jadwal_aksi' and column_name='programs') as jadwal_multi_program,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='rab_item' and column_name='aset_id') as rab_link_aset,
  to_regprocedure('public.rab_sinkron_jadwal(bigint)') is not null as fungsi_sinkron_tersedia;
