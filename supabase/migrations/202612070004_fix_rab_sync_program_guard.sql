-- Correct the program guard variable type in the RAB/Jadwal synchronization trigger.
create or replace function public.rab_sync_item_from_jadwal()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
declare
  v_rab_ids bigint[] := '{}'::bigint[];
  v_rab_id bigint;
  v_conflicting_program text;
  v_count integer := 0;
begin
  if current_setting('fpms.sync_jadwal_from_rab', true) = 'on' then return new; end if;
  if pg_trigger_depth() > 1
     and current_setting('fpms.sync_pm_from_lpd', true) is distinct from 'on'
     and current_setting('fpms.sync_pm_from_asset', true) is distinct from 'on' then return new; end if;

  select coalesce(array_agg(distinct i.rab_id), '{}'::bigint[])
    into v_rab_ids
  from public.rab_item i
  join public.rab_dokumen d on d.id = i.rab_id
  where i.jadwal_id = new.id and i.jenis = 'implementasi' and d.status = 'draft';

  if cardinality(v_rab_ids) > 0 then
    select d.program into v_conflicting_program
    from public.rab_dokumen d
    where d.id = any(v_rab_ids) and d.program <> new.program
    limit 1;
    if v_conflicting_program is not null then
      raise exception 'Jadwal ini sudah terhubung ke RAB dengan program berbeda. Lepaskan atau tinjau hubungan RAB terlebih dahulu.';
    end if;
  end if;

  if coalesce(new.status_aksi, 'terjadwal') = 'dibatalkan' then
    delete from public.rab_item i
    using public.rab_dokumen d
    where i.rab_id = d.id and i.jadwal_id = new.id
      and i.jenis = 'implementasi' and d.status = 'draft';

    update public.rab_dokumen d
    set butuh_tinjau = exists (
      select 1 from public.rab_item i where i.rab_id = d.id
        and i.jenis = 'implementasi' and i.tanggal is not null
        and (i.tanggal < d.periode_mulai or i.tanggal > d.periode_akhir)
    ), diperbarui_pada = now()
    where d.id = any(v_rab_ids) and d.status = 'draft';
    return new;
  end if;

  update public.rab_item i
  set uraian = new.lokasi, kota = new.kota, tanggal = new.tanggal,
      qty = coalesce(new.jumlah_bantuan, 0), jumlah_pm = new.jumlah_pm,
      frekuensi = coalesce(new.rab_frekuensi, 1), satuan = new.satuan,
      harga_satuan = coalesce(new.rab_harga_satuan, 0),
      keterangan = new.rab_keterangan,
      hari = case when new.tanggal is null then null else
        (array['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'])[extract(dow from new.tanggal)::int + 1] end,
      diperbarui_pada = now()
  where i.jadwal_id = new.id and i.jenis = 'implementasi'
    and exists (select 1 from public.rab_dokumen d where d.id = i.rab_id and d.status = 'draft');

  update public.rab_dokumen d
  set butuh_tinjau = exists (
    select 1 from public.rab_item i where i.rab_id = d.id
      and i.jenis = 'implementasi' and i.tanggal is not null
      and (i.tanggal < d.periode_mulai or i.tanggal > d.periode_akhir)
  ), diperbarui_pada = now()
  where d.id = any(v_rab_ids) and d.status = 'draft';

  if coalesce(old.status_aksi, 'terjadwal') = 'dibatalkan'
     and coalesce(new.status_aksi, 'terjadwal') <> 'dibatalkan'
     and new.tanggal is not null then
    select count(*)::integer, min(d.id) into v_count, v_rab_id
    from public.rab_dokumen d
    where d.program = new.program and d.status = 'draft'
      and new.tanggal between d.periode_mulai and d.periode_akhir;

    if v_count = 1 then
      insert into public.rab_item (
        rab_id, jenis, jadwal_id, uraian, kota, tanggal, qty, jumlah_pm,
        frekuensi, satuan, harga_satuan, keterangan, hari, urutan
      ) values (
        v_rab_id, 'implementasi', new.id, new.lokasi, new.kota, new.tanggal,
        coalesce(new.jumlah_bantuan, 0), new.jumlah_pm,
        coalesce(new.rab_frekuensi, 1), new.satuan,
        coalesce(new.rab_harga_satuan, 0), new.rab_keterangan,
        (array['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'])[extract(dow from new.tanggal)::int + 1], 0
      )
      on conflict (rab_id, jadwal_id)
        where jenis = 'implementasi' and jadwal_id is not null
      do update set
        uraian = excluded.uraian, kota = excluded.kota, tanggal = excluded.tanggal,
        qty = excluded.qty, jumlah_pm = excluded.jumlah_pm,
        frekuensi = excluded.frekuensi, satuan = excluded.satuan,
        harga_satuan = excluded.harga_satuan, keterangan = excluded.keterangan,
        hari = excluded.hari, diperbarui_pada = now();
    end if;
  end if;
  return new;
end
$function$;
