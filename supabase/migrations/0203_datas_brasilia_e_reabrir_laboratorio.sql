-- 0203 — Estoque e compras no dia de Brasília, funções internas fechadas para
-- quem não entrou e revisão dos custos de laboratório que pode ser reaberta
-- (auditoria de 29/12/2026, o que sobrou das três rodadas).
--
-- O que esta migration faz:
--
--   1. Datas. O banco usa a hora de Londres (UTC) e vira o dia às 21h de
--      Brasília. Depois das 21h, uma entrada, uma aprovação de compra ou a
--      abertura de um frasco ficava com a data do dia seguinte, e um lote que
--      vence hoje já aparecia vencido. É o mesmo ajuste que a 0198 fez nas
--      propostas, agora em 17 funções, 7 visões e 5 datas padrão de tabela.
--      A reserva de equipamento também passa a ser comparada pelo dia de
--      Brasília (reservar_equipamento_planejamento e dar_baixa_plano).
--   2. Acesso. Nove funções SECURITY DEFINER ainda podiam ser chamadas por
--      quem não entrou no app (anon). Nenhuma entregava dado: ou são de gatilho
--      ou recusam sem usuário. Sobra só aprovar_orcamento_publico, que é a
--      aprovação do cliente pelo link.
--   3. reabrir_revisao_custos_laboratorio: o par da função que já existe para
--      os custos de projeto (0139). "Marcar revisado" não tinha volta.
--      Com proposta aprovada, só reabre junto da reformulação já aberta nos
--      custos de projeto; a proposta emitida guarda o que foi ao cliente e não
--      muda.
--
-- Nenhum dado é alterado e nada é apagado. O texto das funções e das visões só
-- muda nas datas; dono, permissões, comentários e security_invoker continuam.
-- A migration para sem mudar nada se algo não estiver como esperado.
--
-- Para voltar:
--   funções: replace(pg_get_functiondef(oid), 'kontrol_private.hoje_brasilia()', 'current_date')
--   visões:  replace(pg_get_viewdef(oid), '((now() AT TIME ZONE ''America/Sao_Paulo''::text))::date', 'CURRENT_DATE'),
--            recriando com as mesmas reloptions
--   datas padrão: alter table ... alter column ... set default current_date
--   acesso:  grant execute ... to public
--   drop function public.reabrir_revisao_custos_laboratorio(bigint, text);

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $$
begin
  if to_regprocedure('kontrol_private.hoje_brasilia()') is null
     or to_regprocedure('kontrol_private.exigir_permissao(text)') is null
     or to_regprocedure('public.reabrir_revisao_custos_projeto(bigint, text)') is null then
    raise exception '0203: requer as migrations 0139, 0151 e 0176';
  end if;
end $$;

-- ---- 1a. Funções -------------------------------------------------------------
do $$
declare
  v_item record;
  v_funcao regprocedure;
  v_antes record;
  v_definicao text;
  v_vezes integer;
begin
  for v_item in
    select * from (values
      ('public.abrir_embalagem(bigint, integer, uuid, text)', 1),
      ('public.abrir_embalagem_por_leitura(bigint, text, uuid)', 2),
      ('public.aceitar_lote(bigint, text, text)', 1),
      ('public.baixa_manual_embalagens(bigint, integer, integer, uuid, text)', 2),
      ('public.baixa_manual_lote(bigint, numeric, text, uuid)', 4),
      ('public.dar_baixa_plano(bigint)', 4),
      ('public.gerar_reposicao_automatica()', 8),
      ('public.registrar_entrada_manual_embalagens(bigint, integer, uuid, date, numeric, text, text, text)', 1),
      ('public.registrar_etapa_pedido_interno(bigint, text, text, text, text, jsonb)', 1),
      ('public.registrar_modalidade_pedido_interno(bigint, text, text, text, text, text)', 1),
      ('public.reservar_plano(bigint, jsonb)', 1),
      ('public.salvar_demanda_com_grupos(bigint, jsonb, jsonb, jsonb)', 1),
      ('public.transicionar_pedido_compra(bigint, text, text, date)', 1),
      ('kontrol_private.aprovar_compra_ligada()', 1),
      ('kontrol_private.criar_lote_recebido(bigint, jsonb, text, date, text, text, text)', 1),
      ('kontrol_private.liberar_reservas_de_lotes_vencidos()', 1),
      ('kontrol_private.verificar_backups()', 2)
    ) as f(assinatura, vezes)
  loop
    v_funcao := to_regprocedure(v_item.assinatura);
    if v_funcao is null then
      raise exception '0203: função não encontrada: %', v_item.assinatura;
    end if;
    select proowner, prosecdef, proacl::text as acl, proconfig::text as config
      into v_antes from pg_proc where oid = v_funcao;

    v_definicao := pg_get_functiondef(v_funcao);
    v_vezes := (select count(*) from regexp_matches(v_definicao, '\mcurrent_date\M', 'gi'));
    if v_vezes <> v_item.vezes then
      raise exception '0203: esperava % current_date em %, achei %', v_item.vezes, v_item.assinatura, v_vezes;
    end if;
    execute regexp_replace(v_definicao, '\mcurrent_date\M', 'kontrol_private.hoje_brasilia()', 'gi');

    if (select (proowner, prosecdef, proacl::text, proconfig::text) from pg_proc where oid = v_funcao)
       is distinct from (v_antes.proowner, v_antes.prosecdef, v_antes.acl, v_antes.config) then
      raise exception '0203: % mudou mais do que a data', v_item.assinatura;
    end if;
  end loop;
end $$;

-- A reserva guarda dia e hora; o plano, só o dia. O dia da reserva é o de Brasília.
do $$
declare
  v_item record;
  v_definicao text;
begin
  for v_item in
    select * from (values
      ('public.reservar_equipamento_planejamento(bigint, bigint, timestamptz, timestamptz, text, text)', 'p_data_inicio::date'),
      ('public.reservar_equipamento_planejamento(bigint, bigint, timestamptz, timestamptz, text, text)', 'p_data_fim::date'),
      ('public.dar_baixa_plano(bigint)', 'er.data_inicio::date'),
      ('public.dar_baixa_plano(bigint)', 'er.data_fim::date')
    ) as f(assinatura, trecho)
  loop
    if to_regprocedure(v_item.assinatura) is null then
      raise exception '0203: função não encontrada: %', v_item.assinatura;
    end if;
    v_definicao := pg_get_functiondef(to_regprocedure(v_item.assinatura));
    if (length(v_definicao) - length(replace(v_definicao, v_item.trecho, ''))) <> length(v_item.trecho) then
      raise exception '0203: esperava um "%" em %', v_item.trecho, v_item.assinatura;
    end if;
    execute replace(v_definicao, v_item.trecho,
      '(' || split_part(v_item.trecho, '::', 1) || ' at time zone ''America/Sao_Paulo'')::date');
  end loop;
end $$;

-- ---- 1b. Visões ----------------------------------------------------------------
-- A conta vai escrita na própria visão, sem chamar função: quem consulta não
-- precisa de permissão nova e a leitura continua rápida. CREATE OR REPLACE
-- VIEW apaga as opções que não forem repetidas, e sem security_invoker a visão
-- passaria por cima das permissões: por isso elas são lidas antes e conferidas depois.
do $$
declare
  v_nome text;
  v_visao regclass;
  v_antes record;
  v_definicao text;
begin
  foreach v_nome in array array[
    'public.v_dashboard_executivo',
    'public.v_custo_estoque_vigente',
    'public.v_estoque_saldo',
    'public.v_estoque_disponivel_unidade',
    'public.v_previsao_suprimentos',
    'public.v_alertas_estoque',
    'kontrol_private.v_compras_atrasadas'
  ] loop
    v_visao := to_regclass(v_nome);
    if v_visao is null then
      raise exception '0203: visão não encontrada: %', v_nome;
    end if;
    select relowner, relacl::text as acl, reloptions into v_antes from pg_class where oid = v_visao;
    v_definicao := pg_get_viewdef(v_visao);
    if v_definicao !~ '\mCURRENT_DATE\M' then
      raise exception '0203: % não usa CURRENT_DATE', v_nome;
    end if;
    execute format('create or replace view %s %s as %s', v_visao,
      case when v_antes.reloptions is null then '' else 'with (' || array_to_string(v_antes.reloptions, ', ') || ')' end,
      regexp_replace(v_definicao, '\mCURRENT_DATE\M', '((now() at time zone ''America/Sao_Paulo'')::date)', 'g'));

    if (select (relowner, relacl::text, reloptions) from pg_class where oid = v_visao)
       is distinct from (v_antes.relowner, v_antes.acl, v_antes.reloptions)
       or pg_get_viewdef(v_visao) ~ '\mCURRENT_DATE\M' then
      raise exception '0203: % mudou mais do que a data', v_nome;
    end if;
  end loop;
end $$;

-- ---- 1c. Datas preenchidas sozinhas ----------------------------------------------
alter table public.lotes_estoque      alter column data_entrada     set default ((now() at time zone 'America/Sao_Paulo')::date);
alter table public.pedidos_compra     alter column data_solicitacao set default ((now() at time zone 'America/Sao_Paulo')::date);
alter table public.orcamentos         alter column data_orcamento   set default ((now() at time zone 'America/Sao_Paulo')::date);
alter table public.orcamento_projetos alter column data_orcamento   set default ((now() at time zone 'America/Sao_Paulo')::date);
alter table public.demandas_propostas alter column data_solicitacao set default ((now() at time zone 'America/Sao_Paulo')::date);

-- ---- 2. Funções internas fechadas para quem não entrou -----------------------------
-- As de gatilho não precisam de permissão para disparar. As outras quatro são
-- usadas por quem entrou (políticas e telas) e continuam liberadas para ele.
revoke all on function
  public.current_papel(),
  public.papel_minimo(text),
  public.fn_exige_papel(text),
  public.registrar_modalidade_pedido_interno(bigint, text, text, text, text, text)
  from public, anon;
grant execute on function
  public.current_papel(),
  public.papel_minimo(text),
  public.fn_exige_papel(text),
  public.registrar_modalidade_pedido_interno(bigint, text, text, text, text, text)
  to authenticated, service_role;

revoke all on function
  public.fn_auditoria(),
  public.fn_log_equipamento_status_change(),
  public.fn_novo_perfil(),
  public.fn_validar_equipamentos_na_baixa_plano(),
  public.validar_versao_link_orcamento()
  from public, anon;

-- ---- 3. Reabrir a revisão dos custos de laboratório ----------------------------------
create function public.reabrir_revisao_custos_laboratorio(
  p_orcamento_id bigint,
  p_motivo text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_email text := nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'email';
  v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
  v_orcamento record;
  v_demanda bigint;
  v_aprovada_id bigint;
  v_aprovada text;
  v_operacional text;
begin
  perform kontrol_private.exigir_permissao('orcamentos.emitir');

  select o.demanda_id into v_demanda from public.orcamentos o where o.id = p_orcamento_id;
  if not found then
    raise exception 'Orçamento não encontrado.' using errcode = 'P0002';
  end if;
  -- Mesma ordem de travas da emissão: proposta, depois módulo.
  if v_demanda is not null then
    perform 1 from public.demandas_propostas where id = v_demanda for update;
  end if;
  select o.status, o.status_operacional into v_orcamento
    from public.orcamentos o where o.id = p_orcamento_id for update;

  if v_orcamento.status = 'cancelado' or v_orcamento.status_operacional = 'cancelado' then
    raise exception 'Orçamento cancelado não volta para edição.' using errcode = '22023';
  end if;
  -- Orçamento antigo, de antes das propostas: a tela não tem como revisar de novo.
  if v_demanda is null then
    raise exception 'Este orçamento é antigo e não tem proposta ligada. Crie um orçamento novo para mudar os valores.' using errcode = '22023';
  end if;
  if v_orcamento.status = 'rascunho' and v_orcamento.status_operacional is distinct from 'revisado' then
    raise exception 'Os custos de laboratório já estão em edição.' using errcode = '22023';
  end if;

  select v.id, v.numero into v_aprovada_id, v_aprovada
    from public.orcamento_final_versoes v
   where v.demanda_id = v_demanda and v.status in ('aprovado', 'convertido_projeto')
   order by v.versao desc
   limit 1;
  if v_aprovada_id is not null
     and not exists (select 1 from public.orcamento_projetos p
                      where p.demanda_id = v_demanda
                        and coalesce(p.status, '') <> 'cancelado'
                        and p.reformulacao_de_versao_id = v_aprovada_id) then
    raise exception 'A proposta % está aprovada. Reabra antes os custos de projeto como reformulação ou cancele a aprovação.', v_aprovada
      using errcode = '22023';
  end if;

  v_operacional := case when exists (select 1 from public.orcamento_itens i where i.orcamento_id = p_orcamento_id)
                        then 'preenchido' else 'pendente' end;
  perform set_config('app.orcamento_transicao', 'permitida', true);
  update public.orcamentos
     set status = 'rascunho',
         status_operacional = v_operacional,
         status_operacional_atualizado_em = now()
   where id = p_orcamento_id;

  insert into public.eventos_status (entidade, entidade_id, de_status, para_status, usuario, observacao)
  values ('orcamento', p_orcamento_id, v_orcamento.status, 'rascunho', v_email,
          coalesce('Revisão dos custos de laboratório reaberta: ' || v_motivo, 'Revisão dos custos de laboratório reaberta.'));

  return jsonb_build_object(
    'status_origem', v_orcamento.status,
    'status_operacional', v_operacional,
    'reformulacao', v_aprovada_id is not null,
    'versao_aprovada', v_aprovada
  );
end $$;

comment on function public.reabrir_revisao_custos_laboratorio(bigint, text) is
  'Volta os custos de laboratório para edição (0203). Com proposta aprovada, só quando a reformulação já foi aberta nos custos de projeto. A proposta emitida não muda.';

revoke all on function public.reabrir_revisao_custos_laboratorio(bigint, text) from public, anon, authenticated, service_role;
grant execute on function public.reabrir_revisao_custos_laboratorio(bigint, text) to authenticated;

notify pgrst, 'reload schema';

commit;
