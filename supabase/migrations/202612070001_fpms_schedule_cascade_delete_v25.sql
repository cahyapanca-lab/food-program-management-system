create or replace function public.lpd_kunci_header_final()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if old.status = 'final' then
    if tg_op = 'DELETE'
       and (current_setting('fpms.allow_schedule_delete', true) = 'on'
         or current_setting('fpms.allow_rab_delete', true) = 'on') then
      return old;
    end if;
    if tg_op = 'UPDATE'
       and current_setting('fpms.allow_pm_backfill', true) = 'on'
       and old.jumlah_pm is null and new.jumlah_pm is not null
       and (to_jsonb(old) - 'jumlah_pm') = (to_jsonb(new) - 'jumlah_pm') then
      return new;
    end if;
    if tg_op = 'UPDATE'
       and current_setting('fpms.allow_schedule_delete', true) = 'on'
       and old.jadwal_id is not null and new.jadwal_id is null
       and (to_jsonb(old) - 'jadwal_id') = (to_jsonb(new) - 'jadwal_id') then
      return new;
    end if;
    if tg_op = 'UPDATE'
       and current_setting('fpms.allow_rab_delete', true) = 'on'
       and old.rab_id is not null and new.rab_id is null
       and (to_jsonb(old) - 'rab_id') = (to_jsonb(new) - 'rab_id') then
      return new;
    end if;
    raise exception 'LPD final terkunci. Buat revisi baru untuk mengubahnya.';
  end if;
  if tg_op = 'DELETE' then return old; else return new; end if;
end
$function$;

create or replace function public.fpms_hapus_jadwal_aksi(p_jadwal_id bigint)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_checklist integer := 0;
  v_todo integer := 0;
  v_lpd integer := 0;
  v_rab_item integer := 0;
  v_rab integer := 0;
  v_deleted integer := 0;
  v_rab_ids bigint[] := '{}'::bigint[];
  v_delete_rab_ids bigint[] := '{}'::bigint[];
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Hanya admin yang dapat menghapus Jadwal Aksi.';
  end if;

  perform 1 from public.jadwal_aksi where id = p_jadwal_id for update;
  if not found then
    raise exception 'Jadwal Aksi tidak ditemukan atau sudah dihapus.';
  end if;

  select coalesce(array_agg(distinct rab_id), '{}'::bigint[])
    into v_rab_ids
  from public.rab_item
  where jadwal_id = p_jadwal_id;

  select count(*) filter (where tahap is not null)::integer,
         count(*) filter (where tahap is null)::integer
    into v_checklist, v_todo
  from public.tugas
  where jadwal_id = p_jadwal_id;

  perform set_config('fpms.allow_schedule_delete', 'on', true);
  with recursive lpd_tree(id) as (
    select id from public.lpd_dokumen where jadwal_id = p_jadwal_id
    union
    select l.id from public.lpd_dokumen l join lpd_tree t on l.versi_dari = t.id
  )
  delete from public.lpd_dokumen where id in (select id from lpd_tree);
  get diagnostics v_lpd = row_count;

  delete from public.rab_item where jadwal_id = p_jadwal_id;
  get diagnostics v_rab_item = row_count;

  with recursive rab_tree(id) as (
    select id from public.rab_dokumen where id = any(v_rab_ids)
    union
    select r.id from public.rab_dokumen r join rab_tree t on r.versi_dari = t.id
  )
  select coalesce(array_agg(rt.id), '{}'::bigint[])
    into v_delete_rab_ids
  from rab_tree rt
  where not exists (select 1 from public.rab_item ri where ri.rab_id = rt.id);

  if cardinality(v_delete_rab_ids) > 0 then
    perform set_config('fpms.allow_rab_delete', 'on', true);
    perform set_config('fpms.allow_schedule_delete', 'on', true);
    with recursive lpd_tree(id) as (
      select id from public.lpd_dokumen where rab_id = any(v_delete_rab_ids)
      union
      select l.id from public.lpd_dokumen l join lpd_tree t on l.versi_dari = t.id
    )
    delete from public.lpd_dokumen where id in (select id from lpd_tree);

    delete from public.rab_dokumen where id = any(v_delete_rab_ids);
    get diagnostics v_rab = row_count;
  end if;

  delete from public.tugas where jadwal_id = p_jadwal_id;
  delete from public.jadwal_aksi where id = p_jadwal_id;
  get diagnostics v_deleted = row_count;

  perform set_config('fpms.allow_schedule_delete', 'off', true);
  perform set_config('fpms.allow_rab_delete', 'off', true);

  if v_deleted = 0 then
    raise exception 'Jadwal Aksi tidak terhapus. Muat ulang halaman dan coba kembali.';
  end if;

  return jsonb_build_object(
    'deleted', v_deleted,
    'checklist_deleted', v_checklist,
    'todo_deleted', v_todo,
    'rab_items_deleted', v_rab_item,
    'rab_documents_deleted', v_rab,
    'lpd_documents_deleted', v_lpd,
    'asset_master_preserved', true,
    'asset_implementation_history_preserved', true
  );
exception when others then
  perform set_config('fpms.allow_schedule_delete', 'off', true);
  perform set_config('fpms.allow_rab_delete', 'off', true);
  raise;
end
$function$;
