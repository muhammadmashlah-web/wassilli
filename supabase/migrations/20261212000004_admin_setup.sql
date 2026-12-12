-- One-time admin activation (applied to the live project on 2026-12-12).
-- The invited admin chooses their own password with a setup code; the code is
-- stored only as a sha256 hash in admin_setup_codes and works once.
create table public.admin_setup_codes (
  email text primary key,
  code_hash text not null,
  expires_at timestamptz not null,
  used_at timestamptz
);
alter table public.admin_setup_codes enable row level security;
-- complete_admin_setup(email, code, password): see the live database for the
-- full body; it creates/updates the auth user, confirms the email, and grants
-- owner + admin + courier roles. claim_first_owner() is disabled (returns false).
-- Rate-limit rows older than an hour are ignored by create_guest_order instead
-- of being deleted inside the function.
