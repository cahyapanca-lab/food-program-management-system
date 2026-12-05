-- 2) Jadwal -> RAB: sinkronkan jumlah_pm di rincian implementasi draft.
create or replace function public.rab_sync_item_from_jadwal() returns trigger
language plpgsql set search_path = public as $$
declare v_program text;
begin
  if current_setting('fpms.sync_jadwal_from_rab', true) = 'on' then return new; end if;
  if pg_trigger_depth() > 1
     and current_setting('fpms.sync_pm_from_lpd', true) is distinct from 'on'
     and current_setting('fpms.sync_pm_from_asset', true) is distinct from 'on' then
    return new;
  end if;
  select d.program into v_program
  from public.rab_item i join public.rab_dokumen d on d.id = i.rab_id
  where i.jadwal_id = new.id and i.jenis = 'implementasi' and d.status <> 'final' limit 1;
  if v_program is not null and v_program <> new.program then
    raise exception 'Jadwal ini sudah terhubung ke RAB %. Lepaskan / tinjau RAB terlebih dahulu sebelum mengganti program.', v_program;
  end if;
  update public.rab_item i set
    uraian = new.lokasi,
    kota = new.kota,
    tanggal = new.tanggal,
    qty = coalesce(new.jumlah_bantuan, 0),
    jumlah_pm = new.jumlah_pm,
    frekuensi = coalesce(new.rab_frekuensi, 1),
    satuan = new.satuan,
    harga_satuan = coalesce(new.rab_harga_satuan, 0),
    keterangan = new.rab_keterangan,
    hari = case when new.tanggal is null then null else
      (array['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'])[extract(dow from new.tanggal)::int + 1] end,
    diperbarui_pada = now()
  where i.jadwal_id = new.id and i.jenis = 'implementasi'
    and exists (select 1 from public.rab_dokumen d where d.id = i.rab_id and d.status <> 'final');

  update public.rab_dokumen d set
    butuh_tinjau = exists (select 1 from public.rab_item i where i.rab_id = d.id and i.jenis = 'implementasi' and i.tanggal is not null and (i.tanggal < d.periode_mulai or i.tanggal > d.periode_akhir)),
    diperbarui_pada = now()
  where d.status <> 'final'
    and exists (select 1 from public.rab_item i where i.jadwal_id = new.id and i.rab_id = d.id);
  return new;
end $$;

drop trigger if exists trg_rab_sync_item_from_jadwal on public.jadwal_aksi;
create trigger trg_rab_sync_item_from_jadwal
after update of tanggal, program, kota, lokasi, jumlah_bantuan, jumlah_pm, satuan, rab_frekuensi, rab_harga_satuan, rab_keterangan
on public.jadwal_aksi for each row execute function public.rab_sync_item_from_jadwal();

-- RAB -> Jadwal: jumlah PM yang diedit di rincian RAB memperbarui jadwal.
create or replace function public.rab_sync_jadwal_from_item() returns trigger
language plpgsql set search_path = public as $$
declare v_program text; v_jadwal_updated boolean := false;
begin
  -- Backfill migrasi hanya mengisi metadata PM yang kosong pada item lama.
  -- Jangan teruskan perubahan ini ke Jadwal Aksi atau header RAB, karena item
  -- tersebut bisa berada di RAB FINAL yang memang harus tetap terkunci.
  if current_setting('fpms.allow_pm_backfill', true) = 'on'
     and old.jumlah_pm is null
     and new.jumlah_pm is not null
     and (to_jsonb(old) - 'jumlah_pm') = (to_jsonb(new) - 'jumlah_pm') then
    return new;
  end if;
  if pg_trigger_depth() > 1 then return new; end if;
  if new.jenis <> 'implementasi' or new.jadwal_id is null then return new; end if;
  select program into v_program from public.rab_dokumen where id = new.rab_id;
  perform set_config('fpms.sync_jadwal_from_rab', 'on', true);
  update public.jadwal_aksi set
    tanggal = new.tanggal,
    lokasi = new.uraian,
    kota = new.kota,
    jumlah_bantuan = new.qty,
    jumlah_pm = new.jumlah_pm,
    rab_frekuensi = new.frekuensi,
    satuan = new.satuan,
    rab_harga_satuan = new.harga_satuan,
    rab_keterangan = new.keterangan
  where id = new.jadwal_id and program = v_program;
  v_jadwal_updated := found;
  perform set_config('fpms.sync_jadwal_from_rab', 'off', true);
  if not v_jadwal_updated then raise exception 'Jadwal terhubung tidak ditemukan atau programnya berbeda. Periksa hubungan RAB dan Jadwal Aksi.'; end if;
  update public.rab_dokumen d set
    butuh_tinjau = exists (select 1 from public.rab_item i where i.rab_id = d.id and i.jenis = 'implementasi' and i.tanggal is not null and (i.tanggal < d.periode_mulai or i.tanggal > d.periode_akhir)),
    diperbarui_pada = now()
  where d.id = new.rab_id;
  return new;
end $$;

drop trigger if exists trg_rab_sync_jadwal_from_item on public.rab_item;
create trigger trg_rab_sync_jadwal_from_item
after update of uraian, kota, tanggal, qty, jumlah_pm, frekuensi, satuan, harga_satuan, keterangan
on public.rab_item for each row execute function public.rab_sync_jadwal_from_item();

-- Jadwal baru otomatis ditambahkan ke satu RAB draft yang periode/programnya cocok.
create or replace function public.rab_auto_attach_new_schedule() returns trigger
language plpgsql set search_path = public as $$
declare v_count integer; v_rab_id bigint;
begin
  if pg_trigger_depth() > 1 or new.status_aksi = 'dibatalkan' then return new; end if;
  select count(*)::int, min(id) into v_count, v_rab_id
  from public.rab_dokumen
  where program = new.program and status = 'draft'
    and new.tanggal between periode_mulai and periode_akhir;
  if v_count = 1 then
    insert into public.rab_item (rab_id, jenis, jadwal_id, uraian, kota, tanggal, qty, jumlah_pm, frekuensi, satuan, harga_satuan, keterangan, hari, urutan)
    values (v_rab_id, 'implementasi', new.id, new.lokasi, new.kota, new.tanggal,
      coalesce(new.jumlah_bantuan,0), new.jumlah_pm, coalesce(new.rab_frekuensi,1), new.satuan,
      coalesce(new.rab_harga_satuan,0), new.rab_keterangan,
      (array['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'])[extract(dow from new.tanggal)::int + 1], 0)
    on conflict do nothing;
  end if;
  return new;
end $$;

-- Fungsi sinkronisasi manual RAB diperbarui agar ikut mengambil jumlah PM.
create or replace function public.rab_sinkron_jadwal(p_rab_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.rab_dokumen; v_synced integer := 0;
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Hanya admin yang dapat menyusun RAB'; end if;
  select * into d from public.rab_dokumen where id = p_rab_id;
  if not found then raise exception 'Dokumen RAB tidak ditemukan'; end if;
  if d.status = 'final' then raise exception 'RAB final terkunci; sinkronisasi tidak dapat mengubah dokumen final'; end if;
  insert into public.rab_item (rab_id, jenis, jadwal_id, uraian, kota, tanggal, qty, jumlah_pm, frekuensi, satuan, harga_satuan, keterangan, hari, urutan)
  select d.id, 'implementasi', j.id, j.lokasi, j.kota, j.tanggal,
    coalesce(j.jumlah_bantuan,0), j.jumlah_pm, coalesce(j.rab_frekuensi,1), j.satuan,
    coalesce(j.rab_harga_satuan,0), j.rab_keterangan,
    (array['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'])[extract(dow from j.tanggal)::int + 1], 0
  from public.jadwal_aksi j
  where j.program = d.program and coalesce(j.status_aksi,'terjadwal') <> 'dibatalkan'
    and (j.tanggal between d.periode_mulai and d.periode_akhir or exists (
      select 1 from public.rab_item linked
      where linked.rab_id = d.id and linked.jadwal_id = j.id and linked.jenis = 'implementasi'
    ))
  order by j.tanggal, j.id
  on conflict (rab_id, jadwal_id) where jenis = 'implementasi' and jadwal_id is not null
  do update set
    uraian = excluded.uraian, kota = excluded.kota, tanggal = excluded.tanggal,
    qty = excluded.qty, jumlah_pm = excluded.jumlah_pm, frekuensi = excluded.frekuensi,
    satuan = excluded.satuan, harga_satuan = excluded.harga_satuan,
    keterangan = excluded.keterangan, hari = excluded.hari, diperbarui_pada = now()
  where (rab_item.uraian, rab_item.kota, rab_item.tanggal, rab_item.qty, rab_item.jumlah_pm, rab_item.frekuensi, rab_item.satuan, rab_item.harga_satuan, rab_item.keterangan, rab_item.hari)
    is distinct from (excluded.uraian, excluded.kota, excluded.tanggal, excluded.qty, excluded.jumlah_pm, excluded.frekuensi, excluded.satuan, excluded.harga_satuan, excluded.keterangan, excluded.hari);
  get diagnostics v_synced = row_count;
  update public.rab_dokumen set
    butuh_tinjau = exists (select 1 from public.rab_item i where i.rab_id = d.id and i.jenis = 'implementasi' and i.tanggal is not null and (i.tanggal < d.periode_mulai or i.tanggal > d.periode_akhir)),
    diperbarui_pada = now() where id = d.id;
  return jsonb_build_object('disinkronkan', v_synced);
end $$;
revoke all on function public.rab_sinkron_jadwal(bigint) from public, anon;
grant execute on function public.rab_sinkron_jadwal(bigint) to authenticated;

