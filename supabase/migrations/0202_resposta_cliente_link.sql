-- 0202: resposta do cliente pelo link da proposta (29/12/2026)
--
-- Pelo link, o cliente só podia aprovar. Quem queria mudar alguma coisa ou
-- recusar tinha de procurar a pessoa por fora, e a proposta ficava "enviada"
-- sem ninguém saber. Agora ele pede ajuste ou recusa na própria página.
--
--   orcamento_respostas_cliente    tabela nova: o que o cliente respondeu
--   responder_orcamento_publico()  grava a resposta e avisa a equipe
--   ler_orcamento_publico()        devolve também a última resposta do link
--
-- A situação da proposta não muda sozinha: a página não tem login, então quem
-- registra "Recusada" ou emite a nova versão continua sendo a equipe, e o
-- cliente que mudar de ideia ainda pode aprovar.
--
-- Só cria e lê: nenhum dado existente é alterado.
--
-- Para voltar: recriar ler_orcamento_publico sem a chave 'resposta' (corpo da
-- 0135 com a data de Brasília da 0198) e remover a função nova. A tabela pode
-- ficar: sem a função, ninguém grava nela.

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $$
begin
  if to_regprocedure('kontrol_private.hoje_brasilia()') is null then
    raise exception '0202: falta kontrol_private.hoje_brasilia() (0176)';
  end if;
  if to_regprocedure('public.ler_orcamento_publico(text)') is null
     or (select prosrc from pg_proc where oid = 'public.ler_orcamento_publico(text)'::regprocedure)
        not like '%kontrol_private.hoje_brasilia()%' then
    raise exception '0202: ler_orcamento_publico não é a da 0198';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. O que o cliente respondeu
-- ---------------------------------------------------------------------------
create table if not exists public.orcamento_respostas_cliente (
  id                         bigint generated always as identity primary key,
  orcamento_final_versao_id  bigint not null references public.orcamento_final_versoes(id) on delete cascade,
  -- sem chave estrangeira: a resposta continua na proposta se o link for apagado
  link_id                    bigint not null,
  tipo                       text not null check (tipo in ('ajuste', 'recusa')),
  nome                       text not null check (char_length(nome) between 1 and 120),
  mensagem                   text check (char_length(mensagem) between 1 and 2000),
  respondido_em              timestamptz not null default now(),
  constraint orcamento_respostas_cliente_ajuste_diz_o_que check (tipo <> 'ajuste' or mensagem is not null)
);

comment on table public.orcamento_respostas_cliente is
  '0202: pedido de ajuste ou recusa que o cliente mandou pelo link da proposta. Gravada só por responder_orcamento_publico.';

create index if not exists orcamento_respostas_cliente_versao_idx
  on public.orcamento_respostas_cliente (orcamento_final_versao_id, id desc);

alter table public.orcamento_respostas_cliente enable row level security;
revoke all on public.orcamento_respostas_cliente from public, anon, authenticated;
grant select on public.orcamento_respostas_cliente to authenticated;

-- lê a resposta quem lê a proposta
drop policy if exists orcamento_respostas_cliente_le on public.orcamento_respostas_cliente;
create policy orcamento_respostas_cliente_le on public.orcamento_respostas_cliente
  for select to authenticated
  using (exists (select 1 from public.orcamento_final_versoes v
                  where v.id = orcamento_final_versao_id));

-- ---------------------------------------------------------------------------
-- 2. Responder pelo link
-- ---------------------------------------------------------------------------
create or replace function public.responder_orcamento_publico(
  p_token text,
  p_tipo text,
  p_nome text,
  p_mensagem text default null
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'extensions'
as $function$
declare
  c_limite constant integer := 10;
  v_hash text := encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
  v_nome text := left(nullif(btrim(p_nome), ''), 120);
  v_mensagem text := left(nullif(btrim(p_mensagem), ''), 2000);
  v_link record;
  v_ultima record;
  v_quantas integer;
  v_id bigint;
  v_titulo text;
  v_demanda_id bigint;
begin
  if p_tipo is null or p_tipo not in ('ajuste', 'recusa') then
    raise exception 'Resposta desconhecida.' using errcode = '22023';
  end if;
  if v_nome is null then
    return jsonb_build_object('registrada', false, 'motivo', 'sem_nome');
  end if;
  if p_tipo = 'ajuste' and v_mensagem is null then
    return jsonb_build_object('registrada', false, 'motivo', 'sem_mensagem');
  end if;

  -- trava a proposta primeiro, na mesma ordem de aprovar_orcamento_publico;
  -- com isso dois cliques seguidos viram uma resposta só
  select v.demanda_id into v_demanda_id
    from public.orcamento_projeto_links l
    join public.orcamento_final_versoes v on v.id = l.orcamento_final_versao_id
   where l.token_hash = v_hash;
  if not found then
    return jsonb_build_object('registrada', false, 'motivo', 'indisponivel');
  end if;
  perform 1 from public.demandas_propostas where id = v_demanda_id for update;

  select l.id, l.aprovado_em, l.criado_por,
         v.id as versao_id, v.demanda_id, v.versao, v.numero, v.status, v.valido_ate
    into v_link
    from public.orcamento_projeto_links l
    join public.orcamento_final_versoes v on v.id = l.orcamento_final_versao_id
   where l.token_hash = v_hash
     and not l.revogado
     and (l.expira_em is null or l.expira_em > now())
   for update of l;
  if not found then
    return jsonb_build_object('registrada', false, 'motivo', 'indisponivel');
  end if;
  if v_link.aprovado_em is not null or v_link.status in ('aprovado', 'convertido_projeto') then
    return jsonb_build_object('registrada', false, 'motivo', 'ja_aprovada');
  end if;
  -- proposta vencida ainda aceita pedido de ajuste: é como o cliente pede uma nova
  if v_link.status not in ('emitido', 'enviado', 'alterado_reenviado')
     and not (v_link.status = 'vencido' and p_tipo = 'ajuste') then
    return jsonb_build_object('registrada', false, 'motivo', 'indisponivel');
  end if;
  if exists (select 1 from public.orcamento_final_versoes
              where demanda_id = v_link.demanda_id and versao > v_link.versao
                and status in ('emitido', 'enviado', 'alterado_reenviado', 'aprovado', 'convertido_projeto')) then
    return jsonb_build_object('registrada', false, 'motivo', 'versao_nova');
  end if;

  select tipo, nome, mensagem into v_ultima
    from public.orcamento_respostas_cliente
   where link_id = v_link.id
   order by id desc
   limit 1;
  if found and v_ultima.tipo = p_tipo and v_ultima.nome = v_nome
     and v_ultima.mensagem is not distinct from v_mensagem then
    return jsonb_build_object('registrada', true, 'repetida', true, 'versao_id', v_link.versao_id);
  end if;
  select count(*) into v_quantas from public.orcamento_respostas_cliente where link_id = v_link.id;
  if v_quantas >= c_limite then
    return jsonb_build_object('registrada', false, 'motivo', 'limite');
  end if;

  insert into public.orcamento_respostas_cliente (orcamento_final_versao_id, link_id, tipo, nome, mensagem)
  values (v_link.versao_id, v_link.id, p_tipo, v_nome, v_mensagem)
  returning id into v_id;

  insert into public.eventos_status
    (entidade, entidade_id, de_status, para_status, usuario, observacao)
  values
    ('orcamento_final', v_link.versao_id, v_link.status, v_link.status, v_nome,
     case p_tipo when 'ajuste' then 'Cliente pediu ajuste pelo link' else 'Cliente recusou pelo link' end
       || coalesce(': ' || v_mensagem, '') || case when v_mensagem is null then '.' else '' end);

  -- quem mandou o link e a coordenação ficam sabendo; o aviso que falhar não
  -- desfaz a resposta do cliente
  v_titulo := case p_tipo when 'ajuste' then 'Cliente pediu ajuste na proposta ' else 'Cliente recusou a proposta ' end || v_link.numero;
  begin
    insert into public.notificacoes
      (tipo, titulo, corpo, entidade_tipo, entidade_id, papel_destino, dedupe_key)
    values
      ('sistema', v_titulo, v_nome || coalesce(': ' || v_mensagem, ' respondeu pelo link, sem comentário.'),
       'orcamento_final', v_link.versao_id, 'coordenador', 'resposta_link_' || v_id)
    on conflict do nothing;
    if v_link.criado_por is not null
       and exists (select 1 from public.perfis
                    where id = v_link.criado_por and papel <> 'admin' and not coalesce(suspenso, false)
                      -- o aviso acima já chega a quem é coordenação ou está acima dela
                      and not coalesce(kontrol_private.nivel_papel(papel) >= kontrol_private.nivel_papel('coordenador'), false)) then
      insert into public.notificacoes
        (tipo, titulo, corpo, entidade_tipo, entidade_id, usuario_destino, dedupe_key)
      values
        ('sistema', v_titulo, v_nome || coalesce(': ' || v_mensagem, ' respondeu pelo link, sem comentário.'),
         'orcamento_final', v_link.versao_id, v_link.criado_por, 'resposta_link_' || v_id || '_autor')
      on conflict do nothing;
    end if;
  exception when others then
    raise warning '0202: aviso da resposta do cliente nao registrado: %', sqlerrm;
  end;

  return jsonb_build_object('registrada', true, 'repetida', false, 'versao_id', v_link.versao_id);
end
$function$;

comment on function public.responder_orcamento_publico(text, text, text, text) is
  '0202: pedido de ajuste ou recusa do cliente pelo link. Não muda a situação da proposta. Só o servidor do app chama.';

revoke all on function public.responder_orcamento_publico(text, text, text, text) from public, anon, authenticated;
grant execute on function public.responder_orcamento_publico(text, text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 3. A página do link mostra o que o cliente já respondeu
--    (corpo da 0135 com a data de Brasília da 0198, mais 'resposta')
-- ---------------------------------------------------------------------------
create or replace function public.ler_orcamento_publico(p_token text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'pg_catalog', 'public', 'extensions'
as $function$
declare
  v_payload jsonb;
begin
  select jsonb_build_object(
           'snapshot', v.snapshot,
           'orcamento', v.snapshot,
           'versao', jsonb_build_object(
             'id', v.id,
             'numero', v.numero,
             'versao', v.versao,
             'status', v.status,
             'valido_ate', v.valido_ate,
             'total_final', v.total_final,
             'textos_proposta', v.textos_proposta
           ),
           'vencida', v.status = 'vencido' or (v.valido_ate is not null and v.valido_ate < kontrol_private.hoje_brasilia()),
           'aprovado_em', l.aprovado_em,
           'aprovado_por', l.aprovado_por,
           'resposta', (select jsonb_build_object('tipo', r.tipo, 'nome', r.nome, 'mensagem', r.mensagem, 'em', r.respondido_em)
                          from public.orcamento_respostas_cliente r
                         where r.link_id = l.id
                         order by r.id desc
                         limit 1)
         )
    into v_payload
    from public.orcamento_projeto_links l
    join public.orcamento_final_versoes v
      on v.id = l.orcamento_final_versao_id
    left join public.orcamento_projetos p
      on p.id = l.orcamento_projeto_id
     and p.demanda_id = v.demanda_id
   where l.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and not l.revogado
     and (l.expira_em is null or l.expira_em > now())
     and (l.orcamento_projeto_id is null or (p.id is not null and p.status not in ('recusado', 'cancelado')))
     -- a recusada só continua à vista de quem a recusou por este link
     and (v.status in ('emitido', 'enviado', 'alterado_reenviado', 'aprovado', 'vencido')
          or (v.status = 'recusado' and exists (
                select 1 from public.orcamento_respostas_cliente r where r.link_id = l.id and r.tipo = 'recusa')))
   limit 1;

  return v_payload;
end
$function$;

-- Mesmos grants da 0132: leitura do link só pelo servidor do app.
revoke all on function public.ler_orcamento_publico(text) from public, anon, authenticated;
grant execute on function public.ler_orcamento_publico(text) to service_role;

notify pgrst, 'reload schema';

commit;
