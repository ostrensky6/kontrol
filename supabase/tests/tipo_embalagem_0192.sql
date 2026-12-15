-- Executar apenas em banco descartavel, como owner de migrations, com psql -v ON_ERROR_STOP=1.
-- 0192: tipo de embalagem do insumo no lugar do "frasco" fixo.
--   * a coluna existe, aceita vazio e só aceita os tipos da lista;
--   * rotulo_tipo_embalagem devolve o nome da tela, e "embalagem(ns)" sem tipo;
--   * v_estoque_saldo mantém as 20 colunas na ordem, ganha tipo_embalagem no fim,
--     continua security_invoker e escreve o saldo com o nome da embalagem;
--   * quem usa o app (authenticated) lê o saldo; anon não executa a função;
--   * a chegada pela compra recusa fração falando o nome da embalagem e grava
--     esse nome no histórico da compra;
--   * as funções de recebimento continuam com as mesmas proteções.
-- Tudo e revertido no ROLLBACK final.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- ---- 1. coluna, lista fechada e nome para a tela ------------------------------------------------
do $$
declare
  v_uid uuid := md5('kontrol-0192-coordenador')::uuid;
  v_pacote bigint;
  v_sem_tipo bigint;
  v_ped bigint;
  v_colunas text;
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'insumos' and column_name = 'tipo_embalagem'
                    and data_type = 'text' and is_nullable = 'YES') then
    raise exception '0192: insumos.tipo_embalagem ausente ou com tipo errado';
  end if;

  if public.rotulo_tipo_embalagem('pacote') <> 'pacote(s)'
     or public.rotulo_tipo_embalagem('galao') <> 'galão(ões)'
     or public.rotulo_tipo_embalagem(null) <> 'embalagem(ns)'
     or public.rotulo_tipo_embalagem('garrafa') <> 'embalagem(ns)' then
    raise exception '0192: rotulo_tipo_embalagem devolveu texto errado';
  end if;
  -- cada tipo aceito pela coluna tem nome próprio (nenhum cai no neutro por esquecimento)
  if exists (select 1 from unnest(array['frasco', 'pacote', 'caixa', 'kit', 'unidade', 'galao', 'saco',
                                        'rolo', 'tubo', 'ampola', 'fardo', 'cartela', 'lata']) t
              where public.rotulo_tipo_embalagem(t) = 'embalagem(ns)') then
    raise exception '0192: tipo da lista sem nome em rotulo_tipo_embalagem';
  end if;

  insert into auth.users(instance_id, id, aud, role, email, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated',
          'ts-0192-coordenador@example.invalid', now(), now());
  update public.perfis set papel = 'coordenador', suspenso = false, senha_provisoria = false where id = v_uid;

  -- contado em embalagens de 100 mL, com tipo "pacote"
  insert into public.insumos (especificacao, unidade, unidade_consumo, quantidade_embalagem, fator_conversao, custo_unitario, tipo_embalagem)
  values ('TS-0192 Microtubo pacote', 'mL', 'µL', 100, 1000, 5, 'pacote') returning id into v_pacote;
  -- igual, sem tipo informado
  insert into public.insumos (especificacao, unidade, unidade_consumo, quantidade_embalagem, fator_conversao, custo_unitario)
  values ('TS-0192 Tampão sem tipo', 'mL', 'µL', 100, 1000, 5) returning id into v_sem_tipo;
  perform set_config('t0192.pacote', v_pacote::text, true);
  perform set_config('t0192.sem_tipo', v_sem_tipo::text, true);

  begin
    update public.insumos set tipo_embalagem = 'garrafa' where id = v_sem_tipo;
    raise exception '0192: aceitou tipo de embalagem fora da lista';
  exception when check_violation then
    null;
  end;

  -- ---- 2. a view do saldo: mesmas colunas, uma a mais no fim, mesma proteção ---------------------
  select string_agg(attname, ',' order by attnum) into v_colunas
    from pg_attribute where attrelid = 'public.v_estoque_saldo'::regclass and attnum > 0 and not attisdropped;
  if v_colunas <> 'insumo_id,tipo_insumo_id,tipo_insumo,classe_tipo_insumo,nome_item,especificacao,unidade,em_maos,em_quarentena,bloqueado,vencido,reservado,disponivel,ponto_reposicao,estoque_seguranca,lead_time_dias,categoria_compra,modelo_quantidade,unidade_saldo,ativo,tipo_embalagem' then
    raise exception '0192: colunas de v_estoque_saldo mudaram: %', v_colunas;
  end if;
  if exists (select 1 from pg_class
              where oid in ('public.v_estoque_saldo'::regclass, 'public.v_planejamento_compromissos_estoque'::regclass)
                and not coalesce(reloptions, '{}') @> array['security_invoker=true']) then
    raise exception '0192: view perdeu security_invoker';
  end if;
  select string_agg(attname, ',' order by attnum) into v_colunas
    from pg_attribute where attrelid = 'public.v_planejamento_compromissos_estoque'::regclass and attnum > 0 and not attisdropped;
  if v_colunas <> 'planejamento_id,planejamento_nome,projeto_id,projeto_nome,data_inicio_prevista,data_fim_prevista,data_alvo,prioridade,status_operacional,insumo_id,especificacao,unidade,lote_id,quantidade_comprometida,unidade_quantidade' then
    raise exception '0192: colunas de v_planejamento_compromissos_estoque mudaram: %', v_colunas;
  end if;
  if pg_get_viewdef('public.v_planejamento_compromissos_estoque'::regclass) not like '%rotulo_tipo_embalagem(i.tipo_embalagem)%'
     or pg_get_viewdef('public.v_planejamento_compromissos_estoque'::regclass) like '%frasco(s)%'
     or pg_get_viewdef('public.v_estoque_saldo'::regclass) like '%frasco(s)%' then
    raise exception '0192: view ainda escreve "frasco(s)"';
  end if;

  -- ---- 3. proteções das funções -------------------------------------------------------------------
  if has_function_privilege('anon', 'public.rotulo_tipo_embalagem(text)', 'execute')
     or not has_function_privilege('authenticated', 'public.rotulo_tipo_embalagem(text)', 'execute') then
    raise exception '0192: permissão de rotulo_tipo_embalagem errada (anon não executa; authenticated executa)';
  end if;
  if exists (
    select 1 from pg_proc p
     where p.oid in ('kontrol_private.lote_do_recebimento(bigint, numeric, text, numeric, numeric)'::regprocedure,
                     'kontrol_private.receber_item_compra_formal(bigint, bigint, numeric, date, text, text, numeric, bigint)'::regprocedure)
       and (not p.prosecdef or p.proconfig is null
            or p.prosrc like '%frasco(s)%' or p.prosrc like '%em frascos de%' or p.prosrc like '%volume do frasco%')
  ) then
    raise exception '0192: função de recebimento perdeu security definer/search_path ou ainda fala "frasco"';
  end if;
  if (select proconfig from pg_proc where oid = 'kontrol_private.lote_do_recebimento(bigint, numeric, text, numeric, numeric)'::regprocedure)
       <> array['search_path=""']
     or (select provolatile from pg_proc where oid = 'kontrol_private.lote_do_recebimento(bigint, numeric, text, numeric, numeric)'::regprocedure) <> 's'
     or (select proconfig from pg_proc where oid = 'kontrol_private.receber_item_compra_formal(bigint, bigint, numeric, date, text, text, numeric, bigint)'::regprocedure)
       <> array['search_path=public'] then
    raise exception '0192: search_path ou volatilidade das funções de recebimento mudou';
  end if;

  -- compra enviada com um item de cada insumo, em embalagens
  insert into public.pedidos_compra (status, solicitante) values ('enviado', 'ts-0192') returning id into v_ped;
  insert into public.pedidos_compra_itens (pedido_id, insumo_id, quantidade, custo_unitario_estimado)
  values (v_ped, v_pacote, 3, 500), (v_ped, v_sem_tipo, 3, 500);
  -- item antigo, em mL, para o insumo contado em pacotes
  insert into public.pedidos_compra_itens (pedido_id, insumo_id, quantidade, custo_unitario_estimado, quantidade_em)
  values (v_ped, v_pacote, 300, 5, 'unidade');
  perform set_config('t0192.ped', v_ped::text, true);
end $$;

-- ---- 4. quem usa o app lê o saldo com o nome da embalagem e registra a chegada ------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', md5('kontrol-0192-coordenador')::uuid::text, true);
select set_config('request.jwt.claims',
  json_build_object('sub', md5('kontrol-0192-coordenador')::uuid, 'email', 'ts-0192-coordenador@example.invalid',
                    'role', 'authenticated')::text, true);

do $$
declare
  v_ped bigint := current_setting('t0192.ped')::bigint;
  v_pacote bigint := current_setting('t0192.pacote')::bigint;
  v_sem_tipo bigint := current_setting('t0192.sem_tipo')::bigint;
  v_item bigint;
  v_lote bigint;
  v_msg text;
  s record;
begin
  select * into s from public.v_estoque_saldo where insumo_id = v_pacote;
  if s.unidade_saldo is distinct from 'pacote(s) de 100 mL' or s.tipo_embalagem is distinct from 'pacote'
     or s.modelo_quantidade <> 'EMBALAGEM_FECHADA' then
    raise exception '0192: saldo do insumo em pacotes deveria ser "pacote(s) de 100 mL" (obtido %, tipo %)', s.unidade_saldo, s.tipo_embalagem;
  end if;
  select * into s from public.v_estoque_saldo where insumo_id = v_sem_tipo;
  if s.unidade_saldo is distinct from 'embalagem(ns) de 100 mL' or s.tipo_embalagem is not null then
    raise exception '0192: saldo sem tipo deveria ser "embalagem(ns) de 100 mL" (obtido %)', s.unidade_saldo;
  end if;

  -- 2 pacotes chegam: lote de embalagens fechadas, e o histórico da compra fala "pacote(s)"
  select id into v_item from public.pedidos_compra_itens where pedido_id = v_ped and insumo_id = v_pacote and quantidade = 3;
  v_lote := public.receber_item_pedido_compra(v_ped, v_item, gen_random_uuid(), 2, current_date + 300, 'TS-0192-P1', null);
  if (select modelo_quantidade || ' ' || quantidade_atual::text from public.lotes_estoque where id = v_lote) <> 'EMBALAGEM_FECHADA 2' then
    raise exception '0192: chegada de 2 pacotes deveria criar lote de 2 embalagens fechadas';
  end if;
  select observacao into v_msg from public.eventos_status
   where entidade = 'pedido_compra' and entidade_id = v_ped order by id desc limit 1;
  if v_msg is null or v_msg not like '%quantidade 2 pacote(s)%' or v_msg like '%frasco%' then
    raise exception '0192: histórico da chegada deveria falar "pacote(s)" (obtido %)', v_msg;
  end if;
  if (select disponivel from public.v_estoque_saldo where insumo_id = v_pacote) <> 2 then
    raise exception '0192: saldo deveria ter 2 pacotes disponíveis depois da chegada';
  end if;

  -- sem tipo: o histórico fala "embalagem(ns)"; conteúdo diferente na chegada entra no texto
  select id into v_item from public.pedidos_compra_itens where pedido_id = v_ped and insumo_id = v_sem_tipo;
  perform public.receber_item_pedido_compra(v_ped, v_item, gen_random_uuid(), 1, current_date + 300, 'TS-0192-S1', null, 50);
  select observacao into v_msg from public.eventos_status
   where entidade = 'pedido_compra' and entidade_id = v_ped order by id desc limit 1;
  if v_msg is null or v_msg not like '%quantidade 1 embalagem(ns) de 50 (conteúdo informado na chegada)%' then
    raise exception '0192: histórico sem tipo deveria falar "embalagem(ns)" e o conteúdo informado (obtido %)', v_msg;
  end if;

  -- conteúdo zero continua recusado
  begin
    perform public.receber_item_pedido_compra(v_ped, v_item, gen_random_uuid(), 1, current_date + 300, 'TS-0192-S2', null, 0);
    raise exception '0192: conteúdo zero foi aceito';
  exception when invalid_parameter_value then
    get stacked diagnostics v_msg = message_text;
    if v_msg <> 'O conteúdo da embalagem deve ser maior que zero.' then
      raise exception '0192: recusa de conteúdo zero com outro texto: %', v_msg;
    end if;
  end;

  -- 150 mL não fecham um pacote de 100 mL: a recusa fala o nome da embalagem
  select id into v_item from public.pedidos_compra_itens where pedido_id = v_ped and insumo_id = v_pacote and quantidade = 300;
  begin
    perform public.receber_item_pedido_compra(v_ped, v_item, gen_random_uuid(), 150, current_date + 300, 'TS-0192-X', null);
    raise exception '0192: chegada que não fecha pacote foi aceita';
  exception when invalid_parameter_value then
    get stacked diagnostics v_msg = message_text;
    if v_msg <> 'Este insumo é contado em pacote(s) de 100 mL. Receba um número inteiro.' then
      raise exception '0192: recusa de fração com outro texto: %', v_msg;
    end if;
  end;
  -- 200 mL = 2 pacotes: aceito, como antes
  v_lote := public.receber_item_pedido_compra(v_ped, v_item, gen_random_uuid(), 200, current_date + 300, 'TS-0192-P2', null);
  if (select quantidade_atual from public.lotes_estoque where id = v_lote) <> 2 then
    raise exception '0192: 200 mL deveriam virar 2 pacotes';
  end if;

  -- as views que dependem do saldo continuam respondendo
  perform count(*) from public.v_previsao_suprimentos;
  perform count(*) from public.v_estoque_saldo_tipo;
  perform count(*) from public.v_planejamento_compromissos_estoque;
end $$;

reset role;

select '0192_OK' as resultado;
rollback;
