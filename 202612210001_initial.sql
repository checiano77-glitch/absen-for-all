-- Absen for all: database schema, role checks, attendance and leave RPCs.
-- Apply this migration to a new Supabase project before deploying the frontend.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  level text not null check (level in ('TK', 'SD', 'SMP', 'SMK')),
  created_at timestamptz not null default now(),
  unique (level, name)
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (length(trim(full_name)) between 2 and 120),
  email text not null unique,
  role text not null check (role in ('admin', 'teacher')),
  school_id uuid references public.schools(id) on delete restrict,
  is_active boolean not null default true,
  must_change_password boolean not null default true,
  created_at timestamptz not null default now(),
  check ((role = 'admin' and school_id is null) or role = 'teacher')
);

create table if not exists public.school_holidays (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  holiday_date date not null,
  label text not null check (length(trim(label)) between 1 and 120),
  created_at timestamptz not null default now(),
  unique (school_id, holiday_date)
);

create table if not exists public.qr_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  token_hash text not null unique,
  issued_by uuid not null references public.profiles(id) on delete restrict,
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  check (expires_at > issued_at)
);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete restrict,
  school_id uuid not null references public.schools(id) on delete restrict,
  attendance_date date not null default ((now() at time zone 'Asia/Jakarta')::date),
  checked_in_at timestamptz not null default now(),
  qr_session_id uuid references public.qr_sessions(id) on delete set null,
  unique (teacher_id, attendance_date)
);

create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete restrict,
  school_id uuid not null references public.schools(id) on delete restrict,
  leave_type text not null check (leave_type in ('Sakit', 'Urusan keluarga', 'Dinas', 'Lainnya')),
  reason text not null check (length(trim(reason)) between 2 and 500),
  start_date date not null,
  end_date date not null,
  school_days integer not null check (school_days > 0),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id) on delete restrict,
  reviewed_at timestamptz,
  admin_note text,
  check (end_date >= start_date),
  check ((status = 'pending' and reviewed_by is null and reviewed_at is null) or status <> 'pending')
);

create index if not exists profiles_school_idx on public.profiles (school_id) where role = 'teacher' and is_active;
create index if not exists attendance_school_date_idx on public.attendance (school_id, attendance_date desc);
create index if not exists attendance_teacher_date_idx on public.attendance (teacher_id, attendance_date desc);
create index if not exists leave_school_date_idx on public.leave_requests (school_id, start_date desc);
create index if not exists leave_teacher_date_idx on public.leave_requests (teacher_id, start_date desc);
create index if not exists qr_sessions_expiry_idx on public.qr_sessions (school_id, expires_at desc);
create unique index if not exists qr_sessions_one_open_per_school_idx on public.qr_sessions (school_id) where revoked_at is null;

create or replace function public.current_profile_role()
returns text
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select p.role from public.profiles p
  where p.id = (select auth.uid()) and p.is_active and not p.must_change_password
$$;

create or replace function public.current_profile_school_id()
returns uuid
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select p.school_id from public.profiles p
  where p.id = (select auth.uid()) and p.is_active and not p.must_change_password
$$;

create or replace function public.is_active_school_admin()
returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin' and p.is_active and not p.must_change_password
  )
$$;

create or replace function public.is_active_teacher()
returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'teacher' and p.is_active and not p.must_change_password and p.school_id is not null
  )
$$;

revoke all on function public.current_profile_role() from public, anon;
revoke all on function public.current_profile_school_id() from public, anon;
revoke all on function public.is_active_school_admin() from public, anon;
revoke all on function public.is_active_teacher() from public, anon;
grant execute on function public.current_profile_role() to authenticated;
grant execute on function public.current_profile_school_id() to authenticated;
grant execute on function public.is_active_school_admin() to authenticated;
grant execute on function public.is_active_teacher() to authenticated;

alter table public.schools enable row level security;
alter table public.profiles enable row level security;
alter table public.school_holidays enable row level security;
alter table public.qr_sessions enable row level security;
alter table public.attendance enable row level security;
alter table public.leave_requests enable row level security;

drop policy if exists schools_read_scope on public.schools;
create policy schools_read_scope on public.schools for select to authenticated
  using (public.is_active_school_admin() or id = (select public.current_profile_school_id()));

drop policy if exists profiles_read_scope on public.profiles;
create policy profiles_read_scope on public.profiles for select to authenticated
  using (public.is_active_school_admin() or id = (select auth.uid()));

drop policy if exists holidays_read_scope on public.school_holidays;
create policy holidays_read_scope on public.school_holidays for select to authenticated
  using (public.is_active_school_admin() or school_id = (select public.current_profile_school_id()));

drop policy if exists attendance_read_scope on public.attendance;
create policy attendance_read_scope on public.attendance for select to authenticated
  using (public.is_active_school_admin() or (teacher_id = (select auth.uid()) and public.is_active_teacher()));

drop policy if exists leave_read_scope on public.leave_requests;
create policy leave_read_scope on public.leave_requests for select to authenticated
  using (public.is_active_school_admin() or (teacher_id = (select auth.uid()) and public.is_active_teacher()));

revoke all on public.schools, public.profiles, public.school_holidays, public.qr_sessions, public.attendance, public.leave_requests from anon, authenticated;
grant select on public.schools, public.profiles, public.school_holidays, public.attendance, public.leave_requests to authenticated;

create or replace function public.issue_school_qr(p_school_id uuid)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_token text;
  v_session_id uuid;
  v_expires_at timestamptz := now() + interval '60 seconds';
begin
  if not public.is_active_school_admin() then
    raise exception using errcode = '42501', message = 'Admin access required.';
  end if;
  if not exists (select 1 from public.schools where id = p_school_id) then
    raise exception using errcode = '22023', message = 'School not found.';
  end if;

  update public.qr_sessions set revoked_at = now()
  where school_id = p_school_id and revoked_at is null;
  delete from public.qr_sessions where expires_at < now() - interval '1 day';

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.qr_sessions (school_id, token_hash, issued_by, expires_at)
  values (p_school_id, encode(extensions.digest(v_token, 'sha256'), 'hex'), (select auth.uid()), v_expires_at)
  returning id into v_session_id;

  return jsonb_build_object('session_id', v_session_id, 'token', v_token, 'expires_at', v_expires_at);
end;
$$;

create or replace function public.check_in_with_qr(p_token text)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_profile public.profiles%rowtype;
  v_qr public.qr_sessions%rowtype;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_attendance public.attendance%rowtype;
begin
  if not public.is_active_teacher() then
    raise exception using errcode = '42501', message = 'Active teacher access required.';
  end if;
  if p_token is null or length(p_token) <> 64 or p_token !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'QR token is invalid.';
  end if;

  select * into v_profile from public.profiles where id = (select auth.uid()) and is_active for update;
  if exists (
    select 1 from public.leave_requests lr
    where lr.teacher_id = v_profile.id and lr.status = 'approved'
      and v_today between lr.start_date and lr.end_date
  ) then
    raise exception using errcode = '23514', message = 'Approved leave already covers today.';
  end if;
  select * into v_qr from public.qr_sessions
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
    and school_id = v_profile.school_id and revoked_at is null and expires_at > now();
  if not found then
    raise exception using errcode = '22023', message = 'QR expired or does not match your school.';
  end if;

  insert into public.attendance (teacher_id, school_id, attendance_date, qr_session_id)
  values (v_profile.id, v_profile.school_id, v_today, v_qr.id)
  on conflict (teacher_id, attendance_date) do nothing
  returning * into v_attendance;

  if v_attendance.id is null then
    raise exception using errcode = '23505', message = 'Attendance has already been recorded today.';
  end if;

  return jsonb_build_object('id', v_attendance.id, 'attendance_date', v_attendance.attendance_date, 'checked_in_at', v_attendance.checked_in_at);
end;
$$;

create or replace function public.submit_leave_request(
  p_leave_type text,
  p_reason text,
  p_start_date date,
  p_end_date date
)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_profile public.profiles%rowtype;
  v_days integer;
  v_request_id uuid;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  if not public.is_active_teacher() then
    raise exception using errcode = '42501', message = 'Active teacher access required.';
  end if;
  if p_leave_type not in ('Sakit', 'Urusan keluarga', 'Dinas', 'Lainnya') then
    raise exception using errcode = '22023', message = 'Leave type is invalid.';
  end if;
  if p_reason is null or length(trim(p_reason)) not between 2 and 500 then
    raise exception using errcode = '22023', message = 'Reason must be 2 to 500 characters.';
  end if;
  if p_start_date is null or p_end_date is null or p_end_date < p_start_date
    or p_start_date < v_today - 30 or p_end_date > v_today + 365 or p_end_date - p_start_date > 365 then
    raise exception using errcode = '22023', message = 'Leave date range is invalid.';
  end if;

  select * into v_profile from public.profiles where id = (select auth.uid()) and is_active for update;
  select count(*)::integer into v_days
  from generate_series(p_start_date, p_end_date, interval '1 day') as days(day)
  where extract(isodow from days.day) between 1 and 5
    and not exists (
      select 1 from public.school_holidays h
      where h.school_id = v_profile.school_id and h.holiday_date = days.day::date
    );
  if v_days < 1 then
    raise exception using errcode = '22023', message = 'The selected range contains no school days.';
  end if;
  if exists (
    select 1 from public.leave_requests lr
    where lr.teacher_id = v_profile.id and lr.status in ('pending', 'approved')
      and lr.start_date <= p_end_date and lr.end_date >= p_start_date
  ) then
    raise exception using errcode = '23505', message = 'Leave dates overlap another open or approved request.';
  end if;

  insert into public.leave_requests (teacher_id, school_id, leave_type, reason, start_date, end_date, school_days)
  values (v_profile.id, v_profile.school_id, p_leave_type, trim(p_reason), p_start_date, p_end_date, v_days)
  returning id into v_request_id;
  return v_request_id;
end;
$$;

create or replace function public.review_leave_request(p_request_id uuid, p_decision text, p_admin_note text default null)
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_request public.leave_requests%rowtype;
begin
  if not public.is_active_school_admin() then
    raise exception using errcode = '42501', message = 'Admin access required.';
  end if;
  if p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception using errcode = '22023', message = 'Decision is invalid.';
  end if;
  if p_admin_note is not null and length(trim(p_admin_note)) > 500 then
    raise exception using errcode = '22023', message = 'Admin note is too long.';
  end if;

  select * into v_request from public.leave_requests where id = p_request_id for update;
  if not found or v_request.status <> 'pending' then
    raise exception using errcode = 'P0002', message = 'Pending request not found.';
  end if;
  perform 1 from public.profiles where id = v_request.teacher_id for update;
  if p_decision = 'approved' and exists (
    select 1 from public.attendance a
    where a.teacher_id = v_request.teacher_id and a.attendance_date between v_request.start_date and v_request.end_date
  ) then
    raise exception using errcode = '23505', message = 'Teacher already has attendance recorded during these dates.';
  end if;

  update public.leave_requests
  set status = p_decision, reviewed_by = (select auth.uid()), reviewed_at = now(), admin_note = nullif(trim(coalesce(p_admin_note, '')), '')
  where id = p_request_id;
end;
$$;

create or replace function public.finish_password_setup()
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  update public.profiles set must_change_password = false
  where id = (select auth.uid()) and is_active and must_change_password;
  if not found then
    raise exception using errcode = '42501', message = 'Password setup is not available for this account.';
  end if;
end;
$$;

revoke all on function public.issue_school_qr(uuid) from public, anon;
revoke all on function public.check_in_with_qr(text) from public, anon;
revoke all on function public.submit_leave_request(text, text, date, date) from public, anon;
revoke all on function public.review_leave_request(uuid, text, text) from public, anon;
revoke all on function public.finish_password_setup() from public, anon;
grant execute on function public.issue_school_qr(uuid) to authenticated;
grant execute on function public.check_in_with_qr(text) to authenticated;
grant execute on function public.submit_leave_request(text, text, date, date) to authenticated;
grant execute on function public.review_leave_request(uuid, text, text) to authenticated;
grant execute on function public.finish_password_setup() to authenticated;

-- Password/account provisioning is server-only through the manage-user Edge Function.
-- The service role is never shipped to the browser.
