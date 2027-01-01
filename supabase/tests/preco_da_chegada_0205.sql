-- Executar apenas em banco descartavel, como owner de migrations, com psql -v ON_ERROR_STOP=1.
-- 0205: a chegada da compra atualiza o preço do cadastro do insumo.
--   * o preço informado na chegada vale para o lote, para o livro e para o cadastro;
--   * embalagem com conteúdo diferente do cadastro: a conta é por unidade;
--   * sem preço informado, a chegada é registrada e o cadastro não muda;
--   * repetir a mesma chegada não mexe de novo no cadastro;
--   * desfazer a chegada devolve o preço de antes, se ele ainda for o daquela chegada;
--   * a leitura por código segue a mesma regra;
--   * quem não registra chegada não muda preço por aqui.
-- Tudo e revertido no ROLLBACK final.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

create function pg_temp.preco(p_insumo bigint) returns text language sql as $$
  select trim_scale(round(custo_unitario, 6))::text || ' / ' || coalesce(trim_scale(custo_total_embalagem)::text, '-')
    from public.insumos where id = p_insumo
$$;
create function pg_temp.confere(p_caso text, p_obtido text, p_esperado text) returns void language plpgsql as $$
begin
  if p_obtido is distinct from p_esperado then
    raise exception '0205 %: esperado "%", obtido "%"', p_caso, p_esperado, p_obtido;
  end if;
end $$;

-- ---- Preparo: quem recebe (coordenador), quem não recebe e uma compra com cinco itens
do $$
declare
  v_uid uuid := md5('kontrol-0205-coordenador')::uuid;
  v_fora uuid := md5('kontrol-0205-fora')::uuid;
  v_gel bigint; v_volume bigint; v_sem bigint; v_leitura bigint;
  v_ped bigint;
begin
  insert into auth.users(instance_id, id, aud, role, email, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated',
          'ts-0205-coordenador@example.invalid', now(), now()),
         ('00000000-0000-0000-0000-000000000000', v_fora, 'authenticated', 'authenticated',
          'ts-0205-fora@example.invalid', now(), now());
  update public.perfis set papel = 'coordenador', suspenso = false, senha_provisoria = false where id = v_uid;
  update public.perfis set papel = 'laboratorio', suspenso = false, senha_provisoria = false,
         permissoes = '{"compras.receber": false}'::jsonb where id = v_fora;

  -- contado em frascos de 500 g, R$ 1.000 cada (R$ 2 por g)
  insert into public.insumos (especificacao, unidade, quantidade_embalagem, fator_conversao, custo_unitario, custo_total_embalagem, data_aquisicao, tipo_embalagem)
  values ('TS-0205 Agarose 500 g', 'g', 500, 1, 2, 1000, date '2026-01-15', 'frasco') returning id into v_gel;
  -- ainda controlado por volume (lote antigo com saldo): 1 L a R$ 100
  insert into public.insumos (especificacao, unidade, quantidade_embalagem, fator_conversao, custo_unitario, custo_total_embalagem)
  values ('TS-0205 Etanol 1 L', 'mL', 1000, 1, 0.1, 100) returning id into v_volume;
  insert into public.lotes_estoque (insumo_id, codigo_lote, quantidade_inicial, quantidade_atual, status)
  values (v_volume, 'TS-0205-ANTIGO', 500, 500, 'aceito');
  -- sem o tamanho da embalagem no cadastro: não dá para saber o preço por unidade
  insert into public.insumos (especificacao, unidade, fator_conversao, custo_unitario)
  values ('TS-0205 Sem embalagem', 'un', 1, 7) returning id into v_sem;
  insert into public.insumos (especificacao, unidade, quantidade_embalagem, fator_conversao, custo_unitario, custo_total_embalagem)
  values ('TS-0205 Leitura 10 un', 'un', 10, 1, 5, 50) returning id into v_leitura;

  insert into public.pedidos_compra (status, solicitante) values ('enviado', 'ts-0205') returning id into v_ped;
  insert into public.pedidos_compra_itens (pedido_id, insumo_id, quantidade, custo_unitario_estimado, quantidade_em)
  values (v_ped, v_gel, 6, 1000, 'embalagem'),
         (v_ped, v_volume, 2000, 0.1, 'unidade'),
         (v_ped, v_sem, 3, 7, 'embalagem'),
         (v_ped, v_leitura, 4, 50, 'embalagem');
  perform set_config('t0205.ped', v_ped::text, true);
  perform set_config('t0205.gel', v_gel::text, true);
  perform set_config('t0205.volume', v_volume::text, true);
  perform set_config('t0205.sem', v_sem::text, true);
  perform set_config('t0205.leitura', v_leitura::text, true);
end $$;

-- ---- 1. Quem não registra chegada não passa
set local role authenticated;
select set_config('request.jwt.claim.sub', md5('kontrol-0205-fora')::uuid::text, true);
select set_config('request.jwt.claims',
  json_build_object('sub', md5('kontrol-0205-fora')::uuid, 'email', 'ts-0205-fora@example.invalid', 'role', 'authenticated')::text, true);
do $$
declare
  v_ped bigint := current_setting('t0205.ped')::bigint;
  v_item bigint := (select id from public.pedidos_compra_itens
                     where pedido_id = v_ped and insumo_id = current_setting('t0205.gel')::bigint);
begin
  begin
    perform public.receber_item_com_preco(v_ped, coalesce(v_item, 0), gen_random_uuid(), 1, null, 'TS-0205-X', null, null, null, 9999);
    raise exception '0205: quem não registra chegada conseguiu receber';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---- 2. Quem recebe
select set_config('request.jwt.claim.sub', md5('kontrol-0205-coordenador')::uuid::text, true);
select set_config('request.jwt.claims',
  json_build_object('sub', md5('kontrol-0205-coordenador')::uuid, 'email', 'ts-0205-coordenador@example.invalid', 'role', 'authenticated')::text, true);
do $$
declare
  v_ped bigint := current_setting('t0205.ped')::bigint;
  v_gel bigint := current_setting('t0205.gel')::bigint;
  v_volume bigint := current_setting('t0205.volume')::bigint;
  v_sem bigint := current_setting('t0205.sem')::bigint;
  v_leitura bigint := current_setting('t0205.leitura')::bigint;
  v_item bigint;
  v_op uuid := gen_random_uuid();
  v_op_leitura uuid := gen_random_uuid();
  r jsonb;
  v_l1 bigint; v_l2 bigint; v_l3 bigint; v_l4 bigint;
  l public.lotes_estoque%rowtype;
begin
  select id into v_item from public.pedidos_compra_itens where pedido_id = v_ped and insumo_id = v_gel;

  -- 2a. preço novo: vale para o lote, o livro, a movimentação e o cadastro
  r := public.receber_item_com_preco(v_ped, v_item, v_op, 1, null, 'TS-0205-1', null, null, null, 1200);
  v_l1 := (r->>'lote_id')::bigint;
  perform pg_temp.confere('preço novo no cadastro', pg_temp.preco(v_gel), '2.4 / 1200');
  perform pg_temp.confere('data de aquisição', (select data_aquisicao::text from public.insumos where id = v_gel),
                          kontrol_private.hoje_brasilia()::text);
  select * into l from public.lotes_estoque where id = v_l1;
  perform pg_temp.confere('preço no lote', trim_scale(l.custo_unitario)::text, '1200');
  perform pg_temp.confere('preço no livro', (select trim_scale(custo_unitario)::text from public.pedidos_compra_item_recebimentos where lote_id = v_l1), '1200');
  perform pg_temp.confere('preço na movimentação', (select trim_scale(custo_unitario)::text from public.estoque_movimentacoes where lote_id = v_l1 and tipo = 'entrada'), '1200');
  perform pg_temp.confere('resposta', concat_ws('|', r->>'cadastro_atualizado', r->'anterior'->>'custo_total_embalagem', r->'novo'->>'custo_total_embalagem'), 'true|1000|1200');
  perform pg_temp.confere('a compra continua com o preço aprovado', (select trim_scale(custo_unitario_estimado)::text from public.pedidos_compra_itens where id = v_item), '1000');

  -- 2b. repetir a mesma chegada devolve o mesmo lote e não mexe de novo no cadastro
  update public.insumos set custo_unitario = 2.6, custo_total_embalagem = 1300 where id = v_gel;
  r := public.receber_item_com_preco(v_ped, v_item, v_op, 1, null, 'TS-0205-1', null, null, null, 1200);
  perform pg_temp.confere('repetição, mesmo lote', r->>'lote_id', v_l1::text);
  perform pg_temp.confere('repetição, cadastro parado', pg_temp.preco(v_gel), '2.6 / 1300');
  begin
    perform public.receber_item_com_preco(v_ped, v_item, v_op, 1, null, 'TS-0205-1', null, null, null, 1500);
    raise exception '0205: repetição com outro preço foi aceita';
  exception when unique_violation then null;
  end;
  update public.insumos set custo_unitario = 2.4, custo_total_embalagem = 1200 where id = v_gel;

  -- 2c. frasco de 250 g a 700: R$ 2,80 por g; o frasco de 500 g do cadastro passa a 1.400
  r := public.receber_item_com_preco(v_ped, v_item, gen_random_uuid(), 1, null, 'TS-0205-2', null, 250, null, 700);
  v_l2 := (r->>'lote_id')::bigint;
  perform pg_temp.confere('conteúdo diferente', pg_temp.preco(v_gel), '2.8 / 1400');

  -- 2d. sem preço: chegada registrada com o preço da compra, cadastro parado
  r := public.receber_item_com_preco(v_ped, v_item, gen_random_uuid(), 1, null, 'TS-0205-3', null, null, null, null);
  v_l3 := (r->>'lote_id')::bigint;
  perform pg_temp.confere('sem preço, cadastro parado', pg_temp.preco(v_gel), '2.8 / 1400');
  perform pg_temp.confere('sem preço, lote com o da compra', (select trim_scale(custo_unitario)::text from public.lotes_estoque where id = v_l3), '1000');
  perform pg_temp.confere('sem preço, resposta', r->>'cadastro_atualizado', 'false');

  -- 2e. preço zero ou negativo é recusado e nada é registrado
  begin
    perform public.receber_item_com_preco(v_ped, v_item, gen_random_uuid(), 1, null, 'TS-0205-Z', null, null, null, 0);
    raise exception '0205: preço zero foi aceito';
  exception when invalid_parameter_value then null;
  end;
  perform pg_temp.confere('preço zero não recebe', (select trim_scale(quantidade_recebida)::text from public.pedidos_compra_itens where id = v_item), '3');

  -- 2f. desfazer a chegada do meio não mexe no preço atual; desfazer a última volta ao de antes da do meio
  r := public.receber_item_com_preco(v_ped, v_item, gen_random_uuid(), 1, null, 'TS-0205-4', null, null, null, 1500);
  v_l4 := (r->>'lote_id')::bigint;
  perform pg_temp.confere('quarta chegada', pg_temp.preco(v_gel), '3 / 1500');
  perform public.estornar_recebimento_do_lote(v_l2, 'teste 0205');
  perform pg_temp.confere('estorno do meio', pg_temp.preco(v_gel), '3 / 1500');
  perform public.estornar_recebimento_do_lote(v_l4, 'teste 0205');
  perform pg_temp.confere('estorno da última', pg_temp.preco(v_gel), '2.4 / 1200');

  -- 2g. preço mudado à mão depois da chegada fica como a pessoa deixou
  update public.insumos set custo_unitario = 2.5, custo_total_embalagem = 1250 where id = v_gel;
  perform public.estornar_recebimento_do_lote(v_l1, 'teste 0205');
  perform pg_temp.confere('mudado à mão', pg_temp.preco(v_gel), '2.5 / 1250');

  -- 2h. estorno da única chegada devolve preço e data
  update public.insumos set custo_unitario = 2, custo_total_embalagem = 1000, data_aquisicao = date '2026-01-15' where id = v_gel;
  r := public.receber_item_com_preco(v_ped, v_item, gen_random_uuid(), 1, null, 'TS-0205-5', null, null, null, 1100);
  -- salvar o cadastro sem mudar nada só refaz a divisão: continua sendo o preço da chegada
  update public.insumos set custo_unitario = 2.2000000000000002 where id = v_gel;
  perform public.estornar_recebimento_do_lote((r->>'lote_id')::bigint, 'teste 0205');
  perform pg_temp.confere('estorno devolve o preço', pg_temp.preco(v_gel), '2 / 1000');
  perform pg_temp.confere('estorno devolve a data', (select data_aquisicao::text from public.insumos where id = v_gel), '2026-01-15');

  -- 3. insumo por volume, comprado em mL: o preço é por mL
  select id into v_item from public.pedidos_compra_itens where pedido_id = v_ped and insumo_id = v_volume;
  r := public.receber_item_com_preco(v_ped, v_item, gen_random_uuid(), 2000, null, 'TS-0205-V', null, null, null, 0.125);
  perform pg_temp.confere('por volume', pg_temp.preco(v_volume), '0.125 / 125');

  -- 4. sem o tamanho da embalagem: o lote leva o preço, o cadastro não muda e a resposta diz por quê
  select id into v_item from public.pedidos_compra_itens where pedido_id = v_ped and insumo_id = v_sem;
  r := public.receber_item_com_preco(v_ped, v_item, gen_random_uuid(), 1, null, 'TS-0205-S', null, null, null, 9);
  perform pg_temp.confere('sem tamanho, cadastro parado', pg_temp.preco(v_sem), '7 / -');
  perform pg_temp.confere('sem tamanho, lote', (select trim_scale(custo_unitario)::text from public.lotes_estoque where id = (r->>'lote_id')::bigint), '9');
  perform pg_temp.confere('sem tamanho, resposta', concat_ws('|', r->>'cadastro_atualizado', r->>'motivo'), 'false|sem_conteudo');

  -- 5. leitura por código de barras: mesma regra, e desfazer a leitura devolve o preço
  select id into v_item from public.pedidos_compra_itens where pedido_id = v_ped and insumo_id = v_leitura;
  r := public.registrar_recebimento_por_leitura_com_preco(v_leitura, v_ped, v_item, 1, null, null, 'TS0205COD', v_op_leitura, 62);
  perform pg_temp.confere('leitura', pg_temp.preco(v_leitura), '6.2 / 62');
  perform pg_temp.confere('leitura, resposta', concat_ws('|', r->>'insumo_id', r->'preco'->>'cadastro_atualizado'), v_leitura::text || '|true');
  perform public.desfazer_leitura_estoque(v_op_leitura);
  perform pg_temp.confere('leitura desfeita', pg_temp.preco(v_leitura), '5 / 50');
end $$;

-- ---- 6. As funções de dentro não são chamadas direto
do $$
begin
  if has_function_privilege('anon', 'public.receber_item_com_preco(bigint,bigint,uuid,numeric,date,text,text,numeric,bigint,numeric)', 'execute')
     or has_function_privilege('anon', 'public.registrar_recebimento_por_leitura_com_preco(bigint,bigint,bigint,integer,date,bigint,text,uuid,numeric)', 'execute')
     or has_function_privilege('authenticated', 'kontrol_private.aplicar_preco_da_chegada(bigint,numeric)', 'execute') then
    raise exception '0205: função aberta para quem não deveria';
  end if;
end $$;
reset role;

rollback;
\echo 'OK 0205: preço da chegada no cadastro, repetição, conteúdo diferente, estorno e leitura'
