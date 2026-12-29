-- SOMENTE banco descartável local, com psql -v ON_ERROR_STOP=1 -v kontrol_test_local=1.
-- 0201: apagar o histórico de compras, tudo ou um período (pedido do Antonio, 29/12/2026).
--   * só o Administrador vê a prévia, apaga e lê a cópia;
--   * o processo sai inteiro (pedido, compra ligada e compra de pendência) ou não sai;
--   * o que está em andamento só sai quando a tela pede;
--   * lotes, saldo, movimentações, reservas e custos ficam iguais, linha por linha;
--   * tudo o que saiu está na cópia; o que não estava na lista não muda;
--   * ninguém recebe aviso.
-- Tudo termina no ROLLBACK final.
\if :{?kontrol_test_local}
\else
  \echo '0201: falta acknowledgement de banco descartável local.'
  \quit 3
\endif
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

create function pg_temp.uid(p_rotulo text) returns uuid language sql as $$
  select md5('kontrol-0201-' || p_rotulo)::uuid
$$;
create function pg_temp.como(p_rotulo text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', pg_temp.uid(p_rotulo)::text, true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(p_rotulo), 'email', 'ts-0201-' || p_rotulo || '@example.invalid',
                      'role', 'authenticated')::text, true);
end $$;
create function pg_temp.id(p_chave text) returns bigint language sql as $$
  select current_setting('t0201.' || p_chave)::bigint
$$;
create function pg_temp.guardar(p_chave text, p_valor text) returns void language sql as $$
  select set_config('t0201.' || p_chave, p_valor, true)
$$;
create function pg_temp.conferir(p_ok boolean, p_texto text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception '0201: %', p_texto; end if;
end $$;
create function pg_temp.exigir_erro(p_sql text, p_codigo text, p_trecho text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception '0201: deveria falhar (%): %', p_codigo, p_sql;
exception when others then
  if sqlstate <> p_codigo or sqlerrm not like '%' || p_trecho || '%' then
    raise exception '0201: erro inesperado em "%": % %', p_sql, sqlstate, sqlerrm;
  end if;
end $$;
-- a linha da prévia em que o pedido (ou a compra) aparece
create function pg_temp.processo(p_lista text, p_id bigint) returns jsonb language sql as $$
  select p from jsonb_array_elements(public.previa_historico_compras()) p
   where exists (select 1 from jsonb_array_elements(p -> p_lista) x where (x ->> 'id')::bigint = p_id)
$$;
-- retrato do estoque inteiro: tabelas e saldo, linha por linha
create function pg_temp.retrato_estoque() returns text language sql security definer as $$
  select md5(concat_ws('|',
    (select string_agg(t::text, ';' order by t.id) from public.lotes_estoque t),
    (select string_agg(t::text, ';' order by t.id) from public.estoque_movimentacoes t),
    (select string_agg(t::text, ';' order by t.id) from public.reservas_estoque t),
    (select string_agg(t.id || ':' || coalesce(t.custo_unitario::text, ''), ';' order by t.id) from public.insumos t),
    (select string_agg(s::text, ';' order by s.insumo_id) from public.v_estoque_saldo s)))
$$;

-- ---- pessoas, projeto e insumo -------------------------------------------------------------
do $$
declare
  v_rotulo text;
  v_id bigint;
begin
  if inet_server_addr() is not null and inet_server_addr() not in ('127.0.0.1'::inet, '::1'::inet) then
    raise exception '0201: alvo não local';
  end if;
  foreach v_rotulo in array array['admin', 'administrativo', 'laboratorio'] loop
    insert into auth.users(instance_id, id, aud, role, email, raw_app_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', pg_temp.uid(v_rotulo), 'authenticated', 'authenticated',
            'ts-0201-' || v_rotulo || '@example.invalid', '{"cadastrado_pelo_admin": true}'::jsonb, now(), now());
    update public.perfis set papel = v_rotulo, nome = 'TS-0201 ' || v_rotulo, suspenso = false,
           senha_provisoria = false, permissoes = '{"pedido.aprovar": true}'::jsonb
     where id = pg_temp.uid(v_rotulo);
  end loop;
  insert into public.projetos (nome) values ('TS-0201 projeto') returning id into v_id;
  perform pg_temp.guardar('projeto', v_id::text);
  insert into public.insumos (especificacao, unidade, custo_unitario) values ('TS-0201 luva', 'cx', 45) returning id into v_id;
  perform pg_temp.guardar('insumo', v_id::text);
end $$;

-- pedido com um item, um documento, um orçamento, uma aprovação, uma mensagem e a compra ligada
create function pg_temp.pedido_com_compra(p_chave text, p_status text, p_status_compra text, p_quando timestamptz)
returns void language plpgsql as $$
declare
  v_pedido bigint;
  v_item bigint;
  v_compra bigint;
begin
  insert into public.pedidos_compra (status, solicitante, projeto_id, data_solicitacao)
  values (p_status_compra, 'ts-0201-laboratorio@example.invalid', pg_temp.id('projeto'), p_quando::date) returning id into v_compra;
  insert into public.pedidos_internos (titulo, status, solicitante, projeto_id, natureza, objetivo, justificativa, criado_em, pedido_compra_id)
  values ('TS-0201 ' || p_chave, p_status, 'ts-0201-laboratorio@example.invalid', pg_temp.id('projeto'),
          'material_consumo_geral', 'projeto', 'teste', p_quando, v_compra) returning id into v_pedido;
  insert into public.pedidos_internos_itens (pedido_interno_id, tipo, especificacao, quantidade, unidade, insumo_id)
  values (v_pedido, 'material', 'TS-0201 luva', 3, 'cx', pg_temp.id('insumo')) returning id into v_item;
  insert into public.pedidos_compra_itens (pedido_id, insumo_id, quantidade, custo_unitario_estimado, pedido_interno_item_id)
  values (v_compra, pg_temp.id('insumo'), 3, 40, v_item);
  insert into public.pedidos_internos_anexos (pedido_interno_id, tipo, titulo, storage_bucket, storage_path, arquivo_nome)
  values (v_pedido, 'proposta', 'Orçamento', 'pedidos-internos-anexos', 'ts-0201/' || v_pedido || '.pdf', 'orcamento.pdf');
  insert into public.pedidos_internos_cotacoes (pedido_interno_id, fornecedor_nome, valor_total)
  values (v_pedido, 'TS-0201 fornecedor', 120);
  insert into public.pedidos_internos_aprovacoes (pedido_interno_id, etapa, decisao) values (v_pedido, 'teste', 'aprovado');
  insert into public.pedidos_internos_comunicacoes (pedido_interno_id, assunto) values (v_pedido, 'TS-0201');
  insert into public.notificacoes (tipo, titulo, entidade_tipo, entidade_id, dedupe_key)
  values ('sistema', 'TS-0201', 'pedido_interno', v_pedido, 'ts-0201-p-' || v_pedido),
         ('sistema', 'TS-0201', 'pedido_compra', v_compra, 'ts-0201-c-' || v_compra);
  perform pg_temp.guardar(p_chave, v_pedido::text);
  perform pg_temp.guardar(p_chave || '_compra', v_compra::text);
end $$;

select pg_temp.como('admin');
do $$
declare
  v_id bigint;
  v_lote bigint;
  r jsonb;
begin
  -- concluido: chegou em parte, e o que faltou virou outra compra (que foi cancelada)
  perform pg_temp.pedido_com_compra('concluido', 'compra_fechada', 'enviado', '2026-08-10 15:00-03');
  v_lote := public.receber_item_pedido_compra(pg_temp.id('concluido_compra'),
    (select id from public.pedidos_compra_itens where pedido_id = pg_temp.id('concluido_compra')),
    gen_random_uuid(), 2, current_date + 300, 'TS-0201-LOTE', null);
  perform pg_temp.guardar('lote', v_lote::text);
  r := public.encerrar_compra_com_pendencia(pg_temp.id('concluido_compra'), 'nova_compra', 'Faltou no fornecedor');
  select id into v_id from public.pedidos_compra where compra_origem_id = pg_temp.id('concluido_compra');
  perform pg_temp.conferir(v_id is not null, 'a pendência deveria criar outra compra: ' || r::text);
  perform pg_temp.guardar('pendencia', v_id::text);
  perform set_config('app.pedido_compra_transicao', 'permitida', true);
  update public.pedidos_compra set status = 'cancelado' where id = v_id;
  perform set_config('app.pedido_compra_transicao', '', true);

  -- mantido: outro processo com chegada, que fica fora da lista
  perform pg_temp.pedido_com_compra('mantido', 'compra_fechada', 'enviado', '2026-12-20 15:00-03');
  perform public.receber_item_pedido_compra(pg_temp.id('mantido_compra'),
    (select id from public.pedidos_compra_itens where pedido_id = pg_temp.id('mantido_compra')),
    gen_random_uuid(), 3, current_date + 300, 'TS-0201-MANTIDO', null);

  -- andamento: aprovado, sem chegada; e um pedido cuja data em Brasília é 30/09 (01/10 em UTC)
  perform pg_temp.pedido_com_compra('andamento', 'compra_fechada', 'enviado', '2026-09-30 22:30-03');

  -- compra sem pedido, cancelada
  insert into public.pedidos_compra (status, solicitante, data_solicitacao)
  values ('cancelado', 'ts-0201-admin@example.invalid', '2026-07-01') returning id into v_id;
  perform pg_temp.guardar('avulsa', v_id::text);

  insert into public.previsao_equipamentos (nome, situacao, pedido_interno_id)
  values ('TS-0201 pedido', 'pedido', pg_temp.id('andamento')), ('TS-0201 comprado', 'comprado', pg_temp.id('concluido'));
end $$;
-- a compra concluída é o que a tela chama de encerrado
alter table public.pedidos_internos disable trigger user;
update public.pedidos_internos set status = 'compra_concluida' where id in (pg_temp.id('concluido'), pg_temp.id('mantido'));
alter table public.pedidos_internos enable trigger user;

select pg_temp.guardar('estoque', pg_temp.retrato_estoque());
select pg_temp.guardar('mantido_antes', (
  select md5(concat_ws('|', (select t::text from public.pedidos_internos t where t.id = pg_temp.id('mantido')),
    (select string_agg(t::text, ';') from public.pedidos_internos_itens t where t.pedido_interno_id = pg_temp.id('mantido')),
    (select string_agg(t::text, ';') from public.pedidos_compra_itens t where t.pedido_id = pg_temp.id('mantido_compra')),
    (select string_agg(t::text, ';') from public.pedidos_compra_item_recebimentos t where t.pedido_compra_id = pg_temp.id('mantido_compra'))))));

-- ---- 1. Só o Administrador ------------------------------------------------------------------
select pg_temp.conferir(
  not has_function_privilege('anon', 'public.previa_historico_compras()', 'execute')
  and not has_function_privilege('anon', 'public.apagar_historico_compras(bigint[],bigint[],boolean,date,date,text)', 'execute')
  and not has_table_privilege('anon', 'public.compras_limpezas', 'select')
  and not has_table_privilege('authenticated', 'public.compras_limpezas', 'insert')
  and not has_table_privilege('authenticated', 'public.compras_limpezas', 'update')
  and not has_table_privilege('authenticated', 'public.compras_limpezas', 'delete'),
  'função ou tabela aberta demais');
select pg_temp.como('administrativo');
set local role authenticated;
select pg_temp.exigir_erro('select public.previa_historico_compras()', '42501', 'Só o administrador');
select pg_temp.exigir_erro(format('select public.apagar_historico_compras(array[%s]::bigint[], array[%s]::bigint[], true)',
  pg_temp.id('concluido'), pg_temp.id('concluido_compra')), '42501', 'Só o administrador');
reset role;

-- ---- 2. Prévia: o processo inteiro numa linha -----------------------------------------------
select pg_temp.como('admin');
set local role authenticated;
do $$
declare
  p jsonb := pg_temp.processo('pedidos', pg_temp.id('concluido'));
  a jsonb := pg_temp.processo('pedidos', pg_temp.id('andamento'));
  v jsonb := pg_temp.processo('compras', pg_temp.id('avulsa'));
begin
  perform pg_temp.conferir(p ->> 'chave' = 'pedido-' || pg_temp.id('concluido') and p ->> 'data' = '2026-08-10'
    and (p ->> 'encerrado')::boolean and (p ->> 'lotes')::int = 1 and (p ->> 'documentos')::int = 1
    and jsonb_array_length(p -> 'compras') = 2 and p ->> 'projeto' = 'TS-0201 projeto',
    'prévia do concluído: ' || coalesce(p::text, 'null'));
  perform pg_temp.conferir(a ->> 'data' = '2026-09-30' and not (a ->> 'encerrado')::boolean and (a ->> 'lotes')::int = 0,
    'prévia do que está em andamento: ' || coalesce(a::text, 'null'));
  perform pg_temp.conferir(v ->> 'chave' = 'compra-' || pg_temp.id('avulsa') and v -> 'pedidos' = '[]'::jsonb
    and v ->> 'data' = '2026-07-01' and (v ->> 'encerrado')::boolean, 'prévia da compra sem pedido: ' || coalesce(v::text, 'null'));
end $$;

-- ---- 3. Recusas: em andamento sem pedir, processo pela metade, lista vazia ou velha ----------
select pg_temp.exigir_erro(format('select public.apagar_historico_compras(array[%s]::bigint[], array[%s]::bigint[])',
  pg_temp.id('andamento'), pg_temp.id('andamento_compra')), '22023', 'em andamento na lista');
select pg_temp.exigir_erro(format('select public.apagar_historico_compras(array[%s]::bigint[], array[%s]::bigint[], true)',
  pg_temp.id('concluido'), pg_temp.id('concluido_compra')), '22023', 'mudaram desde que a lista foi aberta');
select pg_temp.exigir_erro(format('select public.apagar_historico_compras(null, array[%s]::bigint[], true)',
  pg_temp.id('mantido_compra')), '22023', 'mudaram desde que a lista foi aberta');
select pg_temp.exigir_erro('select public.apagar_historico_compras(null, null, true)', '22023', 'Nada escolhido');
select pg_temp.exigir_erro('select public.apagar_historico_compras(array[-1]::bigint[], null, true)', '22023', 'já foi apagado');
select pg_temp.conferir(not exists (select 1 from public.compras_limpezas), 'recusa não pode deixar registro de limpeza');

-- ---- 4. Apagar o período: o concluído (com a pendência) e a compra avulsa -------------------
do $$
declare r jsonb;
begin
  r := public.apagar_historico_compras(array[pg_temp.id('concluido')],
    array[pg_temp.id('concluido_compra'), pg_temp.id('pendencia'), pg_temp.id('avulsa')],
    false, '2026-07-01', '2026-08-31', '  testes  ');
  perform pg_temp.guardar('limpeza', r ->> 'limpeza_id');
  perform pg_temp.conferir((r ->> 'pedidos')::int = 1 and (r ->> 'compras')::int = 3 and (r ->> 'em_andamento')::int = 0
    and (r ->> 'documentos')::int = 1 and jsonb_array_length(r -> 'lotes') = 1
    and (r #>> '{lotes,0,id}')::bigint = pg_temp.id('lote') and r #>> '{lotes,0,codigo}' = 'TS-0201-LOTE',
    'resumo da limpeza: ' || r::text);
end $$;
reset role;

select pg_temp.conferir(
  not exists (select 1 from public.pedidos_internos where id = pg_temp.id('concluido'))
  and not exists (select 1 from public.pedidos_internos_itens where pedido_interno_id = pg_temp.id('concluido'))
  and not exists (select 1 from public.pedidos_internos_anexos where pedido_interno_id = pg_temp.id('concluido'))
  and not exists (select 1 from public.pedidos_internos_item_recebimentos where pedido_interno_id = pg_temp.id('concluido'))
  and not exists (select 1 from public.pedidos_compra where id in (pg_temp.id('concluido_compra'), pg_temp.id('pendencia'), pg_temp.id('avulsa')))
  and not exists (select 1 from public.pedidos_compra_item_recebimentos where pedido_compra_id = pg_temp.id('concluido_compra'))
  and not exists (select 1 from public.notificacoes where dedupe_key in ('ts-0201-p-' || pg_temp.id('concluido'), 'ts-0201-c-' || pg_temp.id('concluido_compra'))),
  'sobrou parte do processo apagado');
select pg_temp.conferir(pg_temp.retrato_estoque() = current_setting('t0201.estoque'), 'o estoque ou os custos mudaram');
select pg_temp.conferir(exists (select 1 from public.pedidos_internos where id = pg_temp.id('andamento'))
  and current_setting('t0201.mantido_antes') = (
  select md5(concat_ws('|', (select t::text from public.pedidos_internos t where t.id = pg_temp.id('mantido')),
    (select string_agg(t::text, ';') from public.pedidos_internos_itens t where t.pedido_interno_id = pg_temp.id('mantido')),
    (select string_agg(t::text, ';') from public.pedidos_compra_itens t where t.pedido_id = pg_temp.id('mantido_compra')),
    (select string_agg(t::text, ';') from public.pedidos_compra_item_recebimentos t where t.pedido_compra_id = pg_temp.id('mantido_compra'))))),
  'mexeu em processo que não estava na lista');

-- a cópia tem tudo, com quem apagou e o período
do $$
declare l record;
begin
  select * into l from public.compras_limpezas where id = pg_temp.id('limpeza');
  perform pg_temp.conferir(l.usuario_id = pg_temp.uid('admin') and l.usuario = 'ts-0201-admin@example.invalid'
    and l.motivo = 'testes' and l.periodo_de = '2026-07-01' and l.periodo_ate = '2026-08-31' and not l.incluiu_andamento,
    'registro da limpeza: ' || to_jsonb(l)::text);
  perform pg_temp.conferir(
    jsonb_array_length(l.copia -> 'pedidos_internos') = 1 and jsonb_array_length(l.copia -> 'pedidos_internos_itens') = 1
    and jsonb_array_length(l.copia -> 'pedidos_internos_aprovacoes') = 1 and jsonb_array_length(l.copia -> 'pedidos_internos_comunicacoes') = 1
    and jsonb_array_length(l.copia -> 'pedidos_internos_cotacoes') = 1 and jsonb_array_length(l.copia -> 'pedidos_compra') = 3
    and jsonb_array_length(l.copia -> 'pedidos_compra_itens') = 2 and jsonb_array_length(l.copia -> 'pedidos_compra_item_recebimentos') = 1
    and l.copia #>> '{pedidos_internos_anexos,0,storage_path}' = 'ts-0201/' || pg_temp.id('concluido') || '.pdf'
    and (l.copia #>> '{pedidos_compra_item_recebimentos,0,lote_id}')::bigint = pg_temp.id('lote')
    and l.copia #>> array['nomes', 'projetos', pg_temp.id('projeto')::text] = 'TS-0201 projeto'
    and l.copia #>> array['nomes', 'insumos', pg_temp.id('insumo')::text] = 'TS-0201 luva',
    'a cópia está incompleta');
end $$;
select pg_temp.conferir((select count(*) from public.eventos_status
  where para_status = 'excluido' and usuario = 'ts-0201-admin@example.invalid') = 4, 'faltou o registro de cada pedido e compra apagados');
select pg_temp.conferir(not exists (select 1 from public.notificacoes where titulo like '%apagad%' and criado_em >= now()),
  'apagar o histórico não avisa quem pediu');
select pg_temp.conferir((select situacao from public.previsao_equipamentos where nome = 'TS-0201 comprado') = 'comprado',
  'equipamento comprado continua comprado');

-- ---- 5. Em andamento só sai quando a tela pede; "tudo" fica sem período ---------------------
select pg_temp.como('admin');
set local role authenticated;
do $$
declare r jsonb;
begin
  r := public.apagar_historico_compras(array[pg_temp.id('andamento')], array[pg_temp.id('andamento_compra')], true);
  perform pg_temp.conferir((r ->> 'em_andamento')::int = 2 and r -> 'lotes' = '[]'::jsonb, 'resumo do que estava em andamento: ' || r::text);
  perform pg_temp.conferir((select incluiu_andamento and periodo_de is null and periodo_ate is null
    from public.compras_limpezas where id = (r ->> 'limpeza_id')::bigint), 'limpeza de tudo não tem período');
end $$;

-- o lote que ficou agora sai pelo estoque, sem pedir estorno de uma compra que não existe
select public.excluir_lote_estoque(pg_temp.id('lote'), 'material de teste');
reset role;
select pg_temp.conferir((select situacao from public.previsao_equipamentos where nome = 'TS-0201 pedido') = 'previsto',
  'equipamento só pedido volta a previsto');

-- ---- 6. Quem não é Administrador não lê a cópia ----------------------------------------------
select pg_temp.como('administrativo');
set local role authenticated;
select pg_temp.conferir(not exists (select 1 from public.compras_limpezas), 'a cópia só pode ser lida pelo Administrador');
reset role;

select 'apagar_historico_compras_0201: ok' as resultado;
rollback;
