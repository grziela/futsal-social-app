-- Futsal Social | schema inicial para Supabase
-- Execute uma única vez no SQL Editor do projeto Supabase.

create extension if not exists pgcrypto;

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete restrict,
  full_name text not null,
  role text not null check (role in ('admin','coach')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.athletes (
  id text primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 3 and 100),
  birth date,
  gender text not null check (gender in ('Masculino','Feminino')),
  category text not null check (category in ('Sub-10','Sub-12','Sub-14','Sub-16','Sub-18','Adulto')),
  guardian text not null default '',
  phone text not null default '',
  position text not null default '',
  strengths text not null default '',
  difficulties text not null default '',
  support text not null default '',
  notes text not null default '',
  status text not null default 'Ativo' check (status in ('Ativo','Inativo')),
  created_at_ms bigint not null default (extract(epoch from now())*1000)::bigint,
  updated_at_ms bigint not null default (extract(epoch from now())*1000)::bigint
);
create index if not exists athletes_org_category_idx on public.athletes(org_id, category, gender);
create index if not exists athletes_org_name_idx on public.athletes(org_id, name);

create table if not exists public.attendance_sessions (
  id text primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  training_date date not null,
  category text not null check (category ~ '^(Sub-(10|12|14|16|18)|Adulto) (Masculino|Feminino)$'),
  marks jsonb not null default '[]'::jsonb check (jsonb_typeof(marks) = 'array'),
  created_at_ms bigint not null default (extract(epoch from now())*1000)::bigint,
  unique(org_id, training_date, category)
);
create index if not exists attendance_org_date_idx on public.attendance_sessions(org_id, training_date desc);

create or replace function public.is_org_member(target_org uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles p where p.id=auth.uid() and p.org_id=target_org and p.active=true); $$;

create or replace function public.is_org_admin(target_org uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles p where p.id=auth.uid() and p.org_id=target_org and p.active=true and p.role='admin'); $$;

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.athletes enable row level security;
alter table public.attendance_sessions enable row level security;

-- Usuário só enxerga o próprio perfil; funções SECURITY DEFINER consultam perfis para RLS.
drop policy if exists "profile read self" on public.profiles;
create policy "profile read self" on public.profiles for select to authenticated using (id=auth.uid());

drop policy if exists "organization read member" on public.organizations;
create policy "organization read member" on public.organizations for select to authenticated using (public.is_org_member(id));

-- Todos os membros ativos da organização podem consultar e cadastrar/editar.
-- Exclusão fica restrita a administradores.
drop policy if exists "athletes select member" on public.athletes;
create policy "athletes select member" on public.athletes for select to authenticated using (public.is_org_member(org_id));
drop policy if exists "athletes insert member" on public.athletes;
create policy "athletes insert member" on public.athletes for insert to authenticated with check (public.is_org_member(org_id));
drop policy if exists "athletes update member" on public.athletes;
create policy "athletes update member" on public.athletes for update to authenticated using (public.is_org_member(org_id)) with check (public.is_org_member(org_id));
drop policy if exists "athletes delete admin" on public.athletes;
create policy "athletes delete admin" on public.athletes for delete to authenticated using (public.is_org_admin(org_id));

drop policy if exists "attendance select member" on public.attendance_sessions;
create policy "attendance select member" on public.attendance_sessions for select to authenticated using (public.is_org_member(org_id));
drop policy if exists "attendance insert member" on public.attendance_sessions;
create policy "attendance insert member" on public.attendance_sessions for insert to authenticated with check (public.is_org_member(org_id));
drop policy if exists "attendance update member" on public.attendance_sessions;
create policy "attendance update member" on public.attendance_sessions for update to authenticated using (public.is_org_member(org_id)) with check (public.is_org_member(org_id));
drop policy if exists "attendance delete admin" on public.attendance_sessions;
create policy "attendance delete admin" on public.attendance_sessions for delete to authenticated using (public.is_org_admin(org_id));

-- Habilita os eventos das tabelas no canal Realtime (se ainda não estiverem publicados).
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='athletes') then
    alter publication supabase_realtime add table public.athletes;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='attendance_sessions') then
    alter publication supabase_realtime add table public.attendance_sessions;
  end if;
end $$;

-- Privilégios SQL explícitos: permissões continuam limitadas pelas policies RLS.
revoke all on public.organizations, public.profiles, public.athletes, public.attendance_sessions from anon;
grant select on public.organizations, public.profiles, public.athletes, public.attendance_sessions to authenticated;
grant insert, update, delete on public.athletes, public.attendance_sessions to authenticated;
revoke all on function public.is_org_member(uuid) from public;
revoke all on function public.is_org_admin(uuid) from public;
grant execute on function public.is_org_member(uuid) to authenticated;
grant execute on function public.is_org_admin(uuid) to authenticated;

-- Inclui a linha antiga no payload de eventos DELETE do Realtime.
alter table public.athletes replica identity full;
alter table public.attendance_sessions replica identity full;

-- IMPORTANTE: não crie policies permissivas para anon. O frontend usa apenas a chave publishable/anon.
