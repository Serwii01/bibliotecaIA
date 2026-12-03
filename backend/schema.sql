-- Ejecutar una vez en el editor SQL de Supabase.
create table if not exists public.biblioteca_customers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  stripe_customer text not null unique
);

create table if not exists public.biblioteca_checkout (
  user_id uuid primary key references public.biblioteca_customers(user_id) on delete cascade,
  attempt_id uuid not null,
  expires_at timestamptz not null
);

alter table public.biblioteca_customers enable row level security;
alter table public.biblioteca_checkout enable row level security;
revoke all on public.biblioteca_customers, public.biblioteca_checkout from anon, authenticated;
grant select, insert on public.biblioteca_customers to service_role;
grant select, insert, update on public.biblioteca_checkout to service_role;

-- Dos peticiones solapadas reciben la misma clave de Stripe y la misma caducidad.
create or replace function public.biblioteca_reserve_checkout(account_id uuid)
returns table (attempt_id uuid, expires_epoch bigint)
language sql
set search_path = ''
as $$
  insert into public.biblioteca_checkout as reservation (user_id, attempt_id, expires_at)
  values (account_id, gen_random_uuid(), date_trunc('second', now()) + interval '2 hours')
  on conflict (user_id) do update
  set attempt_id = case when reservation.expires_at <= now() then excluded.attempt_id else reservation.attempt_id end,
      expires_at = case when reservation.expires_at <= now() then excluded.expires_at else reservation.expires_at end
  returning reservation.attempt_id, extract(epoch from reservation.expires_at)::bigint;
$$;

revoke all on function public.biblioteca_reserve_checkout(uuid) from public, anon, authenticated;
grant execute on function public.biblioteca_reserve_checkout(uuid) to service_role;
