alter table public.enquiries
  add column if not exists advance_status text not null default '',
  add column if not exists advance_details jsonb not null default '{}'::jsonb,
  add column if not exists commercial_status text;

alter table public.enquiries
  drop constraint if exists enquiries_advance_status_check;

alter table public.enquiries
  add constraint enquiries_advance_status_check
  check (advance_status in ('', 'received', 'not_received', 'promised_later'));
