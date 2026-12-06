-- FPMS v45: DIAGNOSTIK AKUN TERPISAH (READ ONLY)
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
