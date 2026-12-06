-- FPMS: tautan Google Sheets per dokumen RAB.
-- Jalankan sekali di Supabase SQL Editor sebelum memakai tombol Buat/Buka Google Sheets RAB.

create table if not exists public.rab_google_sheet_documents (
  rab_id bigint primary key references public.rab_dokumen(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete restrict,
  google_spreadsheet_id text not null unique,
  spreadsheet_url text not null,
  google_email text not null,
  google_domain_shared boolean not null default false,
  sharing_warning text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.rab_google_sheet_documents enable row level security;
revoke all on public.rab_google_sheet_documents from anon, authenticated;

create index if not exists rab_google_sheet_documents_created_by_idx
  on public.rab_google_sheet_documents(created_by);

-- 1 = legacy two-tab layout; 2 = official one-sheet SOP layout.
alter table public.rab_google_sheet_documents
  add column if not exists template_version integer not null default 1;
