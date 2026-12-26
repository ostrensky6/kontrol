-- 0197: Configurações da inteligência artificial (pedido do Antonio, 26/12/2026).
--
-- O administrador escolhe o motor (começa no DeepSeek), guarda uma chave de API
-- por provedor e troca quando quiser, em Governança > Configurações, sem
-- publicar o app de novo. Nasce tudo desligado e sem chave.
--
-- * A chave vai para o Vault do Supabase (criptografada no disco e nos backups).
--   As tabelas daqui guardam só os 4 últimos caracteres e o id do segredo.
--   Só o administrador grava ou apaga; só o servidor do app (service_role) lê.
-- * ia_uso registra cada consulta (quem, função, motor, tokens e custo
--   estimado), sem o conteúdo enviado nem a resposta. Só o servidor grava.
-- * Não há limite de gasto: o quadro de uso só mede (decisão do Antonio).
-- * O privilégio novo "Usar inteligência artificial" (ia.usar) não é marcado em
--   nenhuma função aqui: até o Antonio marcar em Privilégios, só o
--   Administrador usa.
-- * A auditoria registra quem trocou e quando. O valor da chave nunca passa
--   pelas tabelas auditadas.
--
-- Só cria objetos novos; nenhum dado existente muda.
-- Rollback:
--   delete from vault.secrets where id in
--     (select segredo_id from public.ia_provedores where segredo_id is not null);
--   drop function public.ia_chave(text), public.ia_apagar_chave(text),
--     public.ia_salvar_chave(text, text),
--     public.ia_salvar_configuracao(boolean, text, numeric, jsonb, jsonb),
--     kontrol_private.exigir_admin_ia();
--   drop table public.ia_uso, public.ia_funcoes, public.ia_configuracao, public.ia_provedores;

begin;

set local lock_timeout = '5s';
set local statement_timeout = '180s';

create extension if not exists supabase_vault with schema vault;

do $$
begin
  if to_regprocedure('public.current_papel()') is null
     or to_regprocedure('public.fn_auditoria()') is null
     or to_regprocedure('vault.create_secret(text,text,text,uuid)') is null
     or to_regprocedure('vault.update_secret(uuid,text,text,text,uuid)') is null then
    raise exception '0197: requer a migration 0128 e a extensão supabase_vault';
  end if;
end $$;

-- ---- 1. Tabelas ------------------------------------------------------------------------
create table public.ia_provedores (
  provedor text primary key check (provedor in ('deepseek', 'anthropic', 'openai')),
  modelo text not null check (modelo ~ '^[a-z0-9][a-z0-9._-]{1,80}$'),
  segredo_id uuid,
  chave_final text check (chave_final is null or char_length(chave_final) = 4),
  chave_trocada_em timestamptz,
  chave_trocada_por uuid,
  constraint ia_provedores_chave_completa check ((segredo_id is null) = (chave_final is null))
);

create table public.ia_configuracao (
  id smallint primary key default 1 check (id = 1),
  ligada boolean not null default false,
  provedor text not null default 'deepseek' references public.ia_provedores (provedor),
  cotacao_dolar numeric(8, 4) not null default 5.65 check (cotacao_dolar > 0 and cotacao_dolar < 100),
  atualizado_em timestamptz,
  atualizado_por uuid
);

create table public.ia_funcoes (
  funcao text primary key check (funcao in (
    'ler_orcamento', 'cadastrar_insumo', 'textos_termo', 'pedido_texto_livre', 'resumir_projeto')),
  ligada boolean not null default true,
  -- nulo: usa o motor escolhido em ia_configuracao
  provedor text references public.ia_provedores (provedor)
);

create table public.ia_uso (
  id bigint generated always as identity primary key,
  ocorrido_em timestamptz not null default now(),
  usuario_id uuid,
  funcao text not null check (funcao in (
    'teste', 'ler_orcamento', 'cadastrar_insumo', 'textos_termo', 'pedido_texto_livre', 'resumir_projeto')),
  provedor text not null check (char_length(provedor) <= 40),
  modelo text not null check (char_length(modelo) <= 100),
  ok boolean not null,
  -- motivo curto e fixo (chave, saldo, limite…), nunca o texto do provedor
  erro text check (erro is null or char_length(erro) <= 40),
  tokens_entrada integer not null default 0 check (tokens_entrada >= 0),
  tokens_cache integer not null default 0 check (tokens_cache >= 0),
  tokens_saida integer not null default 0 check (tokens_saida >= 0),
  custo_usd numeric(14, 8) not null default 0 check (custo_usd >= 0),
  cotacao_dolar numeric(8, 4) not null check (cotacao_dolar > 0),
  custo_brl numeric generated always as (round(custo_usd * cotacao_dolar, 6)) stored,
  duracao_ms integer check (duracao_ms is null or duracao_ms >= 0)
);

create index ia_uso_ocorrido_idx on public.ia_uso (ocorrido_em desc);

comment on table public.ia_provedores is
  'Motores de IA: modelo escolhido e os 4 últimos caracteres da chave. A chave fica no Vault. 0197.';
comment on column public.ia_provedores.segredo_id is
  'Id do segredo em vault.secrets. O valor só sai por ia_chave(), para service_role.';
comment on table public.ia_configuracao is
  'Uma linha: IA ligada ou não, motor padrão e dólar usado para estimar o gasto em reais. 0197.';
comment on table public.ia_funcoes is
  'Liga e desliga por função e motor próprio da função (nulo = motor padrão). 0197.';
comment on table public.ia_uso is
  'Uma linha por consulta à IA, sem o conteúdo enviado nem a resposta. Gravada só pelo servidor. 0197.';

insert into public.ia_provedores (provedor, modelo) values
  ('deepseek', 'deepseek-flash'),
  ('anthropic', 'claude-opus-5-6'),
  ('openai', 'gpt-6.2-sol');
insert into public.ia_configuracao (id) values (1);
-- "Resumir o projeto" começa desligada (plano de 26/12/2026).
insert into public.ia_funcoes (funcao, ligada) values
  ('ler_orcamento', true),
  ('cadastrar_insumo', true),
  ('textos_termo', true),
  ('pedido_texto_livre', true),
  ('resumir_projeto', false);

-- ---- 2. Acesso: só o administrador lê; ninguém grava direto -----------------------------
alter table public.ia_provedores enable row level security;
alter table public.ia_configuracao enable row level security;
alter table public.ia_funcoes enable row level security;
alter table public.ia_uso enable row level security;

revoke all on public.ia_provedores, public.ia_configuracao, public.ia_funcoes, public.ia_uso
  from public, anon, authenticated, service_role;
grant select on public.ia_provedores, public.ia_configuracao, public.ia_funcoes, public.ia_uso
  to authenticated, service_role;
grant insert on public.ia_uso to service_role;

create policy ia_provedores_admin_le on public.ia_provedores
  for select to authenticated using ((select public.current_papel()) = 'admin');
create policy ia_configuracao_admin_le on public.ia_configuracao
  for select to authenticated using ((select public.current_papel()) = 'admin');
create policy ia_funcoes_admin_le on public.ia_funcoes
  for select to authenticated using ((select public.current_papel()) = 'admin');
create policy ia_uso_admin_le on public.ia_uso
  for select to authenticated using ((select public.current_papel()) = 'admin');

-- ---- 3. Auditoria (as tabelas não têm o valor da chave) ---------------------------------
create trigger aud_ia_provedores after insert or update or delete on public.ia_provedores
  for each row execute function public.fn_auditoria('provedor');
create trigger aud_ia_configuracao after insert or update or delete on public.ia_configuracao
  for each row execute function public.fn_auditoria('id');
create trigger aud_ia_funcoes after insert or update or delete on public.ia_funcoes
  for each row execute function public.fn_auditoria('funcao');

-- ---- 4. Funções ------------------------------------------------------------------------
create function kontrol_private.exigir_admin_ia()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if public.current_papel() is distinct from 'admin' then
    raise exception 'Só o administrador muda as configurações da inteligência artificial.'
      using errcode = '42501';
  end if;
end $function$;

create function public.ia_salvar_chave(p_provedor text, p_chave text)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_chave text := btrim(coalesce(p_chave, ''));
  v_segredo uuid;
begin
  perform kontrol_private.exigir_admin_ia();
  if char_length(v_chave) not between 20 and 400 or v_chave !~ '^[!-~]+$' then
    raise exception 'A chave está incompleta ou tem espaços. Copie de novo no site do provedor.'
      using errcode = '22023';
  end if;

  select segredo_id into v_segredo from public.ia_provedores where provedor = p_provedor for update;
  if not found then
    raise exception 'Motor desconhecido.' using errcode = '22023';
  end if;

  -- segredo apagado por fora do app: cria outro
  if v_segredo is not null and not exists (select 1 from vault.secrets where id = v_segredo) then
    v_segredo := null;
  end if;
  if v_segredo is null then
    delete from vault.secrets where name = 'kontrol_ia_' || p_provedor;
    v_segredo := vault.create_secret(v_chave, 'kontrol_ia_' || p_provedor,
      'Chave de API da inteligência artificial (Kontrol, Configurações).');
  else
    perform vault.update_secret(v_segredo, v_chave);
  end if;

  update public.ia_provedores
     set segredo_id = v_segredo,
         chave_final = right(v_chave, 4),
         chave_trocada_em = now(),
         chave_trocada_por = auth.uid()
   where provedor = p_provedor;
  return right(v_chave, 4);
end $function$;

create function public.ia_apagar_chave(p_provedor text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_segredo uuid;
begin
  perform kontrol_private.exigir_admin_ia();
  select segredo_id into v_segredo from public.ia_provedores where provedor = p_provedor for update;
  if not found then
    raise exception 'Motor desconhecido.' using errcode = '22023';
  end if;
  if v_segredo is null then
    return;
  end if;
  delete from vault.secrets where id = v_segredo;
  update public.ia_provedores
     set segredo_id = null, chave_final = null, chave_trocada_em = now(), chave_trocada_por = auth.uid()
   where provedor = p_provedor;
end $function$;

-- Só o servidor do app, na hora de chamar o provedor.
create function public.ia_chave(p_provedor text)
returns text
language sql
stable
security definer
set search_path = ''
as $function$
  select s.decrypted_secret
    from public.ia_provedores p
    join vault.decrypted_secrets s on s.id = p.segredo_id
   where p.provedor = p_provedor
$function$;

-- Salva a tela inteira de uma vez. p_modelos: {"deepseek": "deepseek-flash"}.
-- p_funcoes: {"ler_orcamento": {"ligada": true, "provedor": null}}.
-- Só grava (e só audita) o que mudou.
create function public.ia_salvar_configuracao(
  p_ligada boolean, p_provedor text, p_cotacao numeric, p_modelos jsonb, p_funcoes jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform kontrol_private.exigir_admin_ia();
  if p_ligada is null
     or not exists (select 1 from public.ia_provedores where provedor = p_provedor) then
    raise exception 'Escolha o motor.' using errcode = '22023';
  end if;
  if p_cotacao is null or p_cotacao <= 0 or p_cotacao >= 100 then
    raise exception 'Informe o dólar em reais, por exemplo 5,65.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_object_keys(coalesce(p_modelos, '{}'::jsonb)) k
              where k not in (select provedor from public.ia_provedores))
     or exists (select 1 from jsonb_object_keys(coalesce(p_funcoes, '{}'::jsonb)) k
                 where k not in (select funcao from public.ia_funcoes)) then
    raise exception 'Motor ou função desconhecida. Recarregue a página e tente de novo.' using errcode = '22023';
  end if;

  update public.ia_provedores p
     set modelo = m.value
    from jsonb_each_text(coalesce(p_modelos, '{}'::jsonb)) m
   where p.provedor = m.key and p.modelo is distinct from m.value;

  update public.ia_funcoes f
     set ligada = coalesce((n.value ->> 'ligada')::boolean, false),
         provedor = nullif(n.value ->> 'provedor', '')
    from jsonb_each(coalesce(p_funcoes, '{}'::jsonb)) n
   where f.funcao = n.key
     and (f.ligada, f.provedor) is distinct from
         (coalesce((n.value ->> 'ligada')::boolean, false), nullif(n.value ->> 'provedor', ''));

  update public.ia_configuracao
     set ligada = p_ligada, provedor = p_provedor, cotacao_dolar = round(p_cotacao, 4),
         atualizado_em = now(), atualizado_por = auth.uid()
   where id = 1
     and (ligada, provedor, cotacao_dolar) is distinct from (p_ligada, p_provedor, round(p_cotacao, 4));
end $function$;

revoke all on function kontrol_private.exigir_admin_ia() from public, anon, authenticated, service_role;
revoke all on function public.ia_salvar_chave(text, text) from public, anon, authenticated, service_role;
revoke all on function public.ia_apagar_chave(text) from public, anon, authenticated, service_role;
revoke all on function public.ia_chave(text) from public, anon, authenticated, service_role;
revoke all on function public.ia_salvar_configuracao(boolean, text, numeric, jsonb, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.ia_salvar_chave(text, text) to authenticated;
grant execute on function public.ia_apagar_chave(text) to authenticated;
grant execute on function public.ia_salvar_configuracao(boolean, text, numeric, jsonb, jsonb) to authenticated;
grant execute on function public.ia_chave(text) to service_role;

comment on function public.ia_salvar_chave(text, text) is
  'Guarda a chave de API do provedor no Vault (só administrador). Devolve os 4 últimos caracteres. 0197.';
comment on function public.ia_chave(text) is
  'Chave de API do provedor, lida do Vault. Só service_role (servidor do app). 0197.';

commit;
