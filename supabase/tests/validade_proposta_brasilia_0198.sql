-- Executar apenas em banco descartável, como owner de migrations, com psql -v ON_ERROR_STOP=1.
-- 0198: a proposta vale até o fim do dia de Brasília. O teste simula o horário
-- do problema (das 21h à meia-noite): o banco já virou o dia, Brasília ainda
-- não. Para isso troca hoje_brasilia() por "ontem do banco" dentro da
-- transação; o ROLLBACK final devolve a função e apaga os dados.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- ---- A. Nenhuma função da proposta olha o relógio de Londres
do $$
declare
  v_fn text;
begin
  for v_fn in
    select p.oid::regprocedure::text
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f'
       and p.proname in ('aprovar_orcamento_publico', 'ler_orcamento_publico', 'transicionar_orcamento_final',
         'atualizar_textos_versao_final', 'vencer_orcamentos_finais', 'emitir_orcamento_final_transacional',
         'duplicar_orcamento_final_transacional')
       and p.prosrc ~* '(\mcurrent_date\M|now\(\)::date|extract\(year from now\(\)\))'
  loop
    raise exception '0198: % ainda usa a data do banco', v_fn;
  end loop;
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prosecdef and p.prosrc like '%kontrol_private.hoje_brasilia()%'
         and p.proname in ('aprovar_orcamento_publico', 'ler_orcamento_publico', 'transicionar_orcamento_final',
           'atualizar_textos_versao_final', 'vencer_orcamentos_finais', 'emitir_orcamento_final_transacional',
           'duplicar_orcamento_final_transacional')) <> 7 then
    raise exception '0198: esperava as sete funções com hoje_brasilia() e SECURITY DEFINER';
  end if;
  -- as permissões continuam as mesmas (0126/0132/0135)
  if not has_function_privilege('anon', 'public.aprovar_orcamento_publico(text, text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.ler_orcamento_publico(text)', 'EXECUTE')
     or not has_function_privilege('service_role', 'public.ler_orcamento_publico(text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.vencer_orcamentos_finais()', 'EXECUTE')
     or has_function_privilege('anon', 'public.atualizar_textos_versao_final(bigint, jsonb)', 'EXECUTE') then
    raise exception '0198: a troca mudou permissão de função da proposta';
  end if;
end $$;

-- ---- Preparo: quem emite e as propostas que vencem "hoje" e "ontem" em Brasília
do $$
declare
  v_coord uuid := md5('kontrol-0198-coordenador')::uuid;
begin
  insert into auth.users(instance_id, id, aud, role, email, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', v_coord, 'authenticated', 'authenticated',
          'ts-0198-coordenador@example.invalid', now(), now());
  update public.perfis set papel = 'coordenador', suspenso = false, permissoes = '{}'::jsonb where id = v_coord;
end $$;

-- 22h de Brasília: o banco já está no dia seguinte
create or replace function kontrol_private.hoje_brasilia()
returns date language sql stable set search_path = '' as $$ select current_date - 1 $$;

create function pg_temp.proposta(p_rotulo text, p_valido_ate date) returns bigint language plpgsql as $$
declare
  v_demanda bigint;
  v_versao bigint;
begin
  insert into public.demandas_propostas (titulo, cliente_nome, status)
  values ('TS-0198 ' || p_rotulo, 'Cliente TS-0198', 'orcada') returning id into v_demanda;
  insert into public.orcamento_final_versoes (demanda_id, versao, numero, status, validade_dias, valido_ate, snapshot)
  values (v_demanda, 1, 'TS-0198-' || p_rotulo || '-v1', 'enviado', 10, p_valido_ate,
          jsonb_build_object('demanda', jsonb_build_object('id', v_demanda), 'orcamentos_analises', '[]'::jsonb, 'orcamentos_projeto', '[]'::jsonb))
  returning id into v_versao;
  insert into public.orcamento_projeto_links (orcamento_final_versao_id, token_hash)
  values (v_versao, encode(extensions.digest('ts-0198-' || p_rotulo, 'sha256'), 'hex'));
  perform set_config('ts0198.' || p_rotulo, v_versao::text, true);
  return v_versao;
end $$;

do $$
begin
  perform pg_temp.proposta('link', current_date - 1);    -- vence hoje em Brasília
  perform pg_temp.proposta('equipe', current_date - 1);
  perform pg_temp.proposta('job', current_date - 1);
  perform pg_temp.proposta('ontem', current_date - 2);   -- venceu ontem em Brasília
end $$;

-- ---- B. Página do link: ainda não venceu às 22h do último dia
set local role service_role;
do $$
begin
  if (public.ler_orcamento_publico('ts-0198-link')->>'vencida')::boolean then
    raise exception '0198: a página do link diz vencida no último dia';
  end if;
  if not (public.ler_orcamento_publico('ts-0198-ontem')->>'vencida')::boolean then
    raise exception '0198: a página do link não mostra a que venceu ontem';
  end if;
end $$;

-- ---- C. O cliente aprova às 22h do último dia; a de ontem continua recusada
set local role anon;
do $$
declare
  v_res jsonb;
begin
  v_res := public.aprovar_orcamento_publico('ts-0198-link', 'Cliente');
  if not (v_res->>'aprovado')::boolean then
    raise exception '0198: o link recusou no último dia: %', v_res;
  end if;
  v_res := public.aprovar_orcamento_publico('ts-0198-ontem', 'Cliente');
  if (v_res->>'aprovado')::boolean or v_res->>'motivo' <> 'vencida' then
    raise exception '0198: o link aceitou proposta vencida: %', v_res;
  end if;
end $$;

-- ---- D. Equipe: edita os textos e aprova no último dia
reset role;
select set_config('request.jwt.claim.sub', md5('kontrol-0198-coordenador')::uuid::text, true);
select set_config('request.jwt.claims',
  json_build_object('sub', md5('kontrol-0198-coordenador')::uuid, 'email', 'ts-0198-coordenador@example.invalid',
                    'role', 'authenticated')::text, true);
set local role authenticated;
do $$
begin
  perform public.atualizar_textos_versao_final(current_setting('ts0198.equipe')::bigint, '{"secoes": []}'::jsonb);
  perform public.transicionar_orcamento_final(current_setting('ts0198.equipe')::bigint, 'aprovado', 'aprovada por telefone');
  begin
    perform public.atualizar_textos_versao_final(current_setting('ts0198.ontem')::bigint, '{"secoes": []}'::jsonb);
    raise exception '0198: textos de proposta vencida editados';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.transicionar_orcamento_final(current_setting('ts0198.ontem')::bigint, 'aprovado', 'tarde');
    raise exception '0198: proposta vencida aprovada pela equipe';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- ---- E. Vencimento automático: só a de ontem
reset role;
do $$
begin
  perform public.vencer_orcamentos_finais();
  if (select status from public.orcamento_final_versoes where id = current_setting('ts0198.job')::bigint) <> 'enviado' then
    raise exception '0198: o vencimento automático venceu a proposta no último dia';
  end if;
  if (select status from public.orcamento_final_versoes where id = current_setting('ts0198.ontem')::bigint) <> 'vencido' then
    raise exception '0198: o vencimento automático deixou a de ontem viva';
  end if;
end $$;

-- ---- F. Emitir e duplicar às 22h: a validade e o ano contam do dia de Brasília
do $$
declare
  v_demanda bigint;
  v_orc bigint;
begin
  insert into public.analises (codigo, nome_simplificado, ativo, ofertavel) values ('TS-0198-A', 'TS 0198 A', true, true);
  insert into public.demandas_propostas (titulo, cliente_nome, status, param_impostos, param_incubacao, param_reserva, param_investimentos, param_lucro)
  values ('TS-0198 emissão', 'Cliente TS-0198', 'em_analise', 10, 2, 3, 4, 15) returning id into v_demanda;
  insert into public.orcamentos (demanda_id, cliente_nome) values (v_demanda, 'Cliente TS-0198') returning id into v_orc;
  perform set_config('ts0198.demanda', v_demanda::text, true);
  perform set_config('ts0198.orc', v_orc::text, true);
end $$;
set local role authenticated;
do $$
declare
  v_demanda bigint := current_setting('ts0198.demanda')::bigint;
  v_orc bigint := current_setting('ts0198.orc')::bigint;
  v_snapshot jsonb;
  v_param jsonb;
  v_v1 jsonb;
  v_v2 jsonb;
  v_ano text := extract(year from current_date - 1)::int::text;
begin
  select jsonb_build_object(
    'demanda', jsonb_build_object('id', d.id, 'titulo', d.titulo, 'param_impostos', d.param_impostos, 'param_lucro', d.param_lucro),
    'orcamentos_analises', jsonb_build_array(jsonb_build_object('id', v_orc,
      'orcamento_itens', jsonb_build_array(jsonb_build_object('id', -1, 'codigo_analise', 'TS-0198-A', 'n_amostras', 5)))),
    'orcamentos_projeto', '[]'::jsonb)
    into v_snapshot from public.demandas_propostas d where d.id = v_demanda;
  v_param := jsonb_build_object('orcamento_laboratorial_id', v_orc, 'metodo_calculo', 'GROSS_UP',
    'subtotal_laboratorio', 1000, 'subtotal_custos', 1000, 'total_parametros', 34, 'total_final', 1515.15,
    'parametros_snapshot', jsonb_build_array(jsonb_build_object('chave', 'impostos', 'percentual', 10)));

  v_v1 := public.emitir_orcamento_final_transacional(v_demanda, 30, 1000, 1515.15, 0, 0, 1515.15, v_snapshot, v_param,
    md5('kontrol-0198-coordenador')::uuid, 'ts-0198-coordenador@example.invalid', md5('ts-0198-op-v1')::uuid);
  if (select valido_ate from public.orcamento_final_versoes where id = (v_v1->>'id')::bigint) <> current_date - 1 + 30 then
    raise exception '0198: a validade da proposta emitida às 22h ganhou um dia';
  end if;
  -- desde a 0204 o número é "106/2026"
  if v_v1->>'numero' not like '%/' || v_ano then
    raise exception '0198: ano do número fora do dia de Brasília: %', v_v1->>'numero';
  end if;

  v_v2 := public.duplicar_orcamento_final_transacional((v_v1->>'id')::bigint, 15, md5('ts-0198-op-dup')::uuid);
  if (select valido_ate from public.orcamento_final_versoes where id = (v_v2->>'id')::bigint) <> current_date - 1 + 15 then
    raise exception '0198: a validade da versão duplicada às 22h ganhou um dia';
  end if;
end $$;

reset role;
rollback;
