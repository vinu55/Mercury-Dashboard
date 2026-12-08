-- Run once in Supabase SQL Editor after reviewing the existing RLS model.
-- Marine workflow records are already stored in marine_workflows.project_data.
create extension if not exists pgcrypto;

create table if not exists public.marine_vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_person text,
  phone text,
  email text,
  location text,
  capabilities text[] not null default '{}',
  brands text,
  notes text,
  status text not null default 'Active' check (status in ('Active','Inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.marine_vendors enable row level security;
drop policy if exists "Authenticated users can view marine vendors" on public.marine_vendors;
create policy "Authenticated users can view marine vendors" on public.marine_vendors
  for select to authenticated using (true);
drop policy if exists "Authenticated users can manage marine vendors" on public.marine_vendors;
create policy "Authenticated users can manage marine vendors" on public.marine_vendors
  for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

create index if not exists marine_vendors_capabilities_idx on public.marine_vendors using gin (capabilities);
create index if not exists marine_workflows_execution_idx on public.marine_workflows (stage_index) where status = 'Active';

-- Store generated/source project files in the existing mercury-documents bucket.
-- If this bucket is absent, create a private bucket in Storage named mercury-documents.
-- Existing app upload policies must allow authenticated users to access their objects.
