-- Só para bancos criados ANTES desta mudança. Quem rodar o completo.sql atual não precisa deste arquivo.
-- Supabase → SQL Editor → New query → colar tudo → Run. Não apaga contatos nem artigos e pode ser executado mais de uma vez.

-- ---------- Verificação em duas etapas ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()))
    -- Quem ativou a verificação em duas etapas só entra depois de informar o código.
    and (
      coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
      or not exists (select 1 from auth.mfa_factors where user_id = (select auth.uid()) and status = 'verified')
    )
$$;

-- ---------- Limite de envios (contra robôs) ----------
-- Por visitante e no total, a cada hora. Acima disso o banco responde 429 e o site oferece o WhatsApp.
-- O IP não é guardado: só um código gerado a partir dele, apagado no primeiro envio depois de 1 hora.
create table if not exists public.envios_recentes (
  tabela text not null,
  origem text,
  criado_em timestamptz not null default now()
);
create index if not exists envios_recentes_busca on public.envios_recentes (tabela, criado_em);
alter table public.envios_recentes enable row level security;
revoke all on public.envios_recentes from anon, authenticated;

create or replace function public.limitar_envios() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  por_origem constant int := tg_argv[0]::int;
  no_total constant int := tg_argv[1]::int;
  cabecalhos json := nullif(current_setting('request.headers', true), '')::json;
  ip inet;
  codigo text;
begin
  begin
    ip := btrim(coalesce(cabecalhos ->> 'cf-connecting-ip', split_part(cabecalhos ->> 'x-forwarded-for', ',', 1)))::inet;
    -- Uma mesma conexão IPv6 pode trocar de endereço à vontade dentro do bloco /64.
    if family(ip) = 6 then ip := network(set_masklen(ip, 64)); end if;
    codigo := encode(sha256(convert_to('fisconti:' || ip::text, 'UTF8')), 'hex');
  exception when others then
    codigo := null; -- sem IP válido, vale só o limite total
  end;

  perform pg_advisory_xact_lock(hashtext('envios:' || tg_table_name)); -- envios simultâneos não furam a contagem
  delete from public.envios_recentes where criado_em < now() - interval '1 hour';
  if (select count(*) from public.envios_recentes where tabela = tg_table_name) >= no_total
    or (codigo is not null and (select count(*) from public.envios_recentes where tabela = tg_table_name and origem = codigo) >= por_origem)
  then
    raise exception 'Muitos envios. Tente mais tarde.' using errcode = 'PT429';
  end if;
  insert into public.envios_recentes (tabela, origem) values (tg_table_name, codigo);
  return new;
end
$$;
revoke all on function public.limitar_envios() from public, anon, authenticated;

drop trigger if exists limitar_leads on public.leads;
create trigger limitar_leads before insert on public.leads for each row execute function public.limitar_envios('5', '100');
drop trigger if exists limitar_cliques on public.oferta_cliques;
create trigger limitar_cliques before insert on public.oferta_cliques for each row execute function public.limitar_envios('30', '2000');

select 'Segurança reforçada!' as resultado;
