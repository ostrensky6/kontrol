-- Executar apenas em banco descartavel, como owner de migrations, com psql -v ON_ERROR_STOP=1.
-- 0191: o fechamento da compra é sempre do financeiro (relatório de ajustes da
-- Rafaela de 02/12/2026, ajustes 6 e 7; decisão de Antonio em 03/12/2026).
--   * do "aprovado para compra" em diante (registrar compra feita, direto ou
--     pela instituição; aguardar pagamento; exceção de pagamento; concluir),
--     só o financeiro (função Administrativo ou os responsáveis do
--     administrativo e do pagamento) passa; quem só tem "Aprovar pedidos" (o coordenador do
--     projeto, por exemplo) é recusado, com o nome de quem responde;
--   * na ausência, o Administrador e quem tem "Conduzir a compra inteira";
--   * a regra vale nas duas ordens de aprovação;
--   * a tela recebe quem fecha a compra ("fechamento") nas duas ordens;
--   * registrar a entrega (serviço prestado) continua com quem recebe;
--   * o aviso de "aprovado para compra" fala do botão novo.
-- Tudo e revertido no ROLLBACK final.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

create or replace function kontrol_private.hoje_brasilia() returns date
  language sql stable set search_path = '' as $$ select date '2026-11-05' $$;

create function pg_temp.como(p_rotulo text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', md5('kontrol-0191-' || p_rotulo)::uuid::text, true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', md5('kontrol-0191-' || p_rotulo)::uuid,
                      'email', 'ts-0191-' || p_rotulo || '@example.invalid',
                      'role', 'authenticated')::text, true);
end $$;

create function pg_temp.uid(p_rotulo text) returns uuid language sql as $$
  select md5('kontrol-0191-' || p_rotulo)::uuid
$$;

create function pg_temp.id(p_chave text) returns bigint language sql as $$
  select current_setting('t0191.' || p_chave)::bigint
$$;

create function pg_temp.exigir_erro(p_sql text, p_codigo text, p_trecho text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception '0191: deveria falhar (%): %', p_codigo, p_sql;
exception when others then
  if sqlstate <> p_codigo or sqlerrm not like '%' || p_trecho || '%' then
    raise exception '0191: erro inesperado em "%": % %', p_sql, sqlstate, sqlerrm;
  end if;
end $$;

create function pg_temp.conferir(p_ok boolean, p_texto text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then
    raise exception '0191: %', p_texto;
  end if;
end $$;

create function pg_temp.status(p_chave text) returns text language sql as $$
  select status from public.pedidos_internos where id = pg_temp.id(p_chave)
$$;

-- pedido já na etapa indicada (gravado pelo owner), com um item
create function pg_temp.pedido(p_chave text, p_fluxo int, p_status text, p_natureza text default 'diaria') returns void language plpgsql as $$
declare v_id bigint;
begin
  insert into public.pedidos_internos (titulo, status, solicitante, projeto_id, natureza, objetivo, justificativa, fluxo)
  values ('TS-0191 ' || p_chave, p_status, 'ts-0191-pedinte@example.invalid', pg_temp.id('projeto'),
          p_natureza, 'projeto', 'teste', p_fluxo)
  returning id into v_id;
  insert into public.pedidos_internos_itens (pedido_interno_id, tipo, especificacao, quantidade, unidade)
  values (v_id, 'servico', 'TS-0191 item', 1, 'un');
  perform set_config('t0191.' || p_chave, v_id::text, true);
end $$;

-- as passagens como o app chama (registrar_etapa_pedido_interno)
create function pg_temp.etapa(p_chave text, p_destino text, p_dados jsonb default '{}'::jsonb) returns void language plpgsql as $$
begin
  perform public.registrar_etapa_pedido_interno(pg_temp.id(p_chave), p_destino, 'Teste 0191', 'registrado', null, p_dados);
end $$;

do $$
declare
  v_rotulo text;
  v_projeto bigint;
begin
  -- pedinte: Laboratório; coord: coordena o projeto e tem "Aprovar pedidos";
  -- fin: função Administrativo; conduz: Coordenador com "Conduzir a compra
  -- inteira" (ajuste por pessoa); adm: Administrador
  foreach v_rotulo in array array['pedinte', 'coord', 'fin', 'conduz', 'adm'] loop
    insert into auth.users(instance_id, id, aud, role, email, raw_app_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', pg_temp.uid(v_rotulo), 'authenticated', 'authenticated',
            'ts-0191-' || v_rotulo || '@example.invalid', '{"cadastrado_pelo_admin": true}'::jsonb, now(), now());
    update public.perfis
       set nome = 'TS-0191 ' || v_rotulo,
           papel = case v_rotulo when 'fin' then 'administrativo' when 'adm' then 'admin'
                                 when 'pedinte' then 'laboratorio' else 'coordenador' end,
           suspenso = false, senha_provisoria = false,
           permissoes = case v_rotulo
             when 'coord' then '{"pedido.aprovar": true, "recebimento.registrar": true, "compras.conduzir": false}'::jsonb
             when 'conduz' then '{"pedido.aprovar": true, "compras.conduzir": true}'::jsonb
             else '{}'::jsonb end
     where id = pg_temp.uid(v_rotulo);
  end loop;
  -- ninguém mais responde pelo administrativo neste teste: só a função Administrativo
  update public.responsaveis_compras set usuario_id = null, substituto_id = null;
  update public.perfis set suspenso = true
   where papel = 'administrativo' and id <> pg_temp.uid('fin');

  insert into public.projetos (nome, coordenador_id) values ('TS-0191 projeto', pg_temp.uid('coord')) returning id into v_projeto;
  perform set_config('t0191.projeto', v_projeto::text, true);

  perform pg_temp.pedido('direta', 2, 'aprovado_para_compra');
  perform pg_temp.pedido('instituicao', 2, 'aprovado_para_compra');
  perform pg_temp.pedido('antiga', 1, 'aprovado_para_compra');
  perform pg_temp.pedido('conduz', 2, 'aprovado_para_compra');
  perform pg_temp.pedido('adm', 1, 'aprovado_para_compra');
  perform pg_temp.pedido('excecao', 2, 'compra_fechada', 'servico');
  perform pg_temp.pedido('aviso', 1, 'aguardando_aprovacao_final');
end $$;

-- ---- 1. Quem é o financeiro -------------------------------------------------------------------
select pg_temp.conferir(
  kontrol_private.financeiro_compras() -> 'ids' = jsonb_build_array(pg_temp.uid('fin'))
  and kontrol_private.financeiro_compras() ->> 'nome' = 'TS-0191 fin',
  'o financeiro deveria ser só quem tem a função Administrativo: ' || coalesce(kontrol_private.financeiro_compras()::text, 'null'));

-- a tela recebe quem fecha a compra nas duas ordens
select pg_temp.como('coord');
set local role authenticated;
select pg_temp.conferir(
  (public.aprovadores_pedido_interno(pg_temp.id('antiga')) -> 'fechamento' -> 'ids') ? pg_temp.uid('fin')::text
  and public.aprovadores_pedido_interno(pg_temp.id('antiga')) -> 'coordenador' is not null,
  'a ordem antiga deveria informar quem fecha a compra, sem perder o coordenador');
select pg_temp.conferir(
  (public.aprovadores_pedido_interno(pg_temp.id('direta')) -> 'fechamento' -> 'ids') ? pg_temp.uid('fin')::text
  and (public.aprovadores_pedido_interno(pg_temp.id('direta')) -> 'financeiro' -> 'ids') ? pg_temp.uid('fin')::text,
  'a ordem nova deveria informar quem fecha a compra e continuar informando o financeiro');

-- ---- 2. Quem só aprova pedidos não fecha a compra (nas duas ordens) ---------------------------
select pg_temp.exigir_erro($$select pg_temp.etapa('direta', 'compra_fechada')$$,
  '42501', 'O fechamento da compra é do financeiro (TS-0191 fin)');
select pg_temp.exigir_erro(
  $$select pg_temp.etapa('instituicao', 'encaminhado_instituicao', '{"modalidade_compra": "fundacao", "instituicao_destino": "Funpar"}')$$,
  '42501', 'O fechamento da compra é do financeiro');
select pg_temp.exigir_erro($$select pg_temp.etapa('antiga', 'compra_fechada')$$,
  '42501', 'Conduzir a compra inteira');
select pg_temp.exigir_erro(
  format($$select public.registrar_excecao_pagamento(%s, 'Fornecedor exige sinal de 50%% antes do serviço, acordado')$$, pg_temp.id('excecao')),
  '42501', 'O fechamento da compra é do financeiro');
reset role;
select pg_temp.conferir(pg_temp.status('direta') = 'aprovado_para_compra' and pg_temp.status('antiga') = 'aprovado_para_compra',
  'recusado, o pedido não deveria ter saído do lugar');

-- quem pediu (sem "Aprovar pedidos") continua recusado pela permissão
select pg_temp.como('pedinte');
set local role authenticated;
select pg_temp.exigir_erro($$select pg_temp.etapa('direta', 'compra_fechada')$$, '42501', '');
reset role;

-- ---- 3. O financeiro registra a compra feita, o pagamento e a conclusão -----------------------
select pg_temp.como('fin');
set local role authenticated;
select pg_temp.etapa('direta', 'compra_fechada');
select pg_temp.etapa('instituicao', 'encaminhado_instituicao', '{"modalidade_compra": "fundacao", "instituicao_destino": "Funpar", "protocolo_externo": "TS-0191/26"}');
select pg_temp.etapa('antiga', 'compra_fechada');
select public.registrar_excecao_pagamento(pg_temp.id('excecao'), 'Fornecedor exige sinal de 50% antes do serviço, acordado');
reset role;
select pg_temp.conferir(
  (select status = 'compra_fechada' and modalidade_compra = 'compra_direta' and fechado_em is not null
     from public.pedidos_internos where id = pg_temp.id('direta')),
  'compra feita direto com o fornecedor deveria ficar gravada');
select pg_temp.conferir(
  (select status = 'encaminhado_instituicao' and modalidade_compra = 'fundacao' and instituicao_destino = 'Funpar'
          and protocolo_externo = 'TS-0191/26'
     from public.pedidos_internos where id = pg_temp.id('instituicao')),
  'compra pela instituição deveria guardar a instituição e o protocolo');
select pg_temp.conferir(
  (select excecao_pagamento_por = 'ts-0191-fin@example.invalid' from public.pedidos_internos where id = pg_temp.id('excecao')),
  'a exceção de pagamento deveria ficar no nome do financeiro');

-- o coordenador não leva ao pagamento nem conclui (diária paga antes da viagem: sem pendência de entrega)
select pg_temp.como('coord');
set local role authenticated;
select pg_temp.exigir_erro($$select pg_temp.etapa('direta', 'aguardando_pagamento_nf')$$,
  '42501', 'O fechamento da compra é do financeiro');
reset role;
select pg_temp.como('fin');
set local role authenticated;
select pg_temp.etapa('direta', 'aguardando_pagamento_nf');
reset role;
select pg_temp.como('coord');
set local role authenticated;
select pg_temp.exigir_erro($$select pg_temp.etapa('direta', 'compra_concluida')$$,
  '42501', 'O fechamento da compra é do financeiro');
-- registrar a entrega continua com quem recebe ("Registrar recebimento")
select public.confirmar_entrega_pedido_interno(pg_temp.id('excecao'), 'Serviço prestado em 02/12');
reset role;
select pg_temp.como('fin');
set local role authenticated;
select pg_temp.etapa('direta', 'compra_concluida');
reset role;
select pg_temp.conferir(pg_temp.status('direta') = 'compra_concluida', 'o financeiro deveria concluir a compra');
select pg_temp.conferir(
  (select entrega_confirmada_por = 'ts-0191-coord@example.invalid' from public.pedidos_internos where id = pg_temp.id('excecao')),
  'a entrega confirmada por quem recebe deveria ficar gravada');

-- ---- 4. Na ausência: quem conduz a compra inteira e o Administrador ---------------------------
select pg_temp.como('conduz');
set local role authenticated;
select pg_temp.etapa('conduz', 'compra_fechada');
reset role;
select pg_temp.como('adm');
set local role authenticated;
select pg_temp.etapa('adm', 'encaminhado_instituicao', '{"modalidade_compra": "universidade", "instituicao_destino": "UFPR"}');
reset role;
select pg_temp.conferir(pg_temp.status('conduz') = 'compra_fechada' and pg_temp.status('adm') = 'encaminhado_instituicao',
  'quem conduz a compra inteira e o Administrador deveriam fechar como substitutos');

-- o responsável do pagamento (Cadastros > Responsáveis por etapa) também fecha: é quem paga e conclui
update public.responsaveis_compras set usuario_id = pg_temp.uid('pedinte') where etapa = 'pagamento';
select pg_temp.conferir(
  (kontrol_private.financeiro_compras() -> 'ids') ? pg_temp.uid('pedinte')::text
  and (kontrol_private.financeiro_compras() -> 'ids') ? pg_temp.uid('fin')::text,
  'o responsável do pagamento deveria estar entre quem fecha a compra');
update public.responsaveis_compras set usuario_id = null where etapa = 'pagamento';

-- sem ninguém na função Administrativo, a recusa diz a função
update public.perfis set suspenso = true where id = pg_temp.uid('fin');
select pg_temp.conferir(kontrol_private.financeiro_compras() is null, 'sem Administrativo ativo, não há financeiro');
select pg_temp.como('coord');
set local role authenticated;
select pg_temp.exigir_erro($$select pg_temp.etapa('antiga', 'aguardando_pagamento_nf')$$,
  '42501', 'é do financeiro (função Administrativo)');
reset role;
update public.perfis set suspenso = false where id = pg_temp.uid('fin');

-- ---- 5. O aviso de "aprovado para compra" fala do botão novo ----------------------------------
update public.responsaveis_compras set usuario_id = pg_temp.uid('fin') where etapa = 'administrativo';
select pg_temp.como('adm');
set local role authenticated;
select public.transicionar_pedido_interno(pg_temp.id('aviso'), 'aprovado_para_compra', 'Aprovação final', 'aprovado', null);
reset role;
select pg_temp.conferir(exists (
  select 1 from public.notificacoes n
   where n.entidade_tipo = 'pedido_interno' and n.entidade_id = pg_temp.id('aviso')
     and n.usuario_destino = pg_temp.uid('fin')
     and n.titulo = 'Compra liberada: fazer a compra e registrar no pedido'
     and n.corpo like '%Registrar compra feita%'),
  'o financeiro deveria ser avisado com o texto do botão novo');

rollback;
