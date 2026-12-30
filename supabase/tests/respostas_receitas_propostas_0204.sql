-- Executar apenas em banco descartável, como owner de migrations, com psql -v ON_ERROR_STOP=1.
-- 0204: numeração das propostas, quem assina, apagar orçamento com cópia, LGPD no
-- texto padrão e aviso fora de Erros do app. Tudo dentro de uma transação com
-- ROLLBACK no final.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- ---- A. Permissões e textos padrão
do $$
begin
  if has_function_privilege('anon', 'public.excluir_orcamento(bigint, text, boolean)', 'EXECUTE')
     or has_function_privilege('anon', 'public.situacao_exclusao_orcamentos()', 'EXECUTE')
     or has_function_privilege('authenticated', 'kontrol_private.numero_da_proposta(bigint, integer)', 'EXECUTE')
     or has_table_privilege('authenticated', 'public.orcamentos_excluidos', 'INSERT')
     or has_table_privilege('authenticated', 'public.orcamentos_excluidos', 'DELETE')
     or has_table_privilege('anon', 'public.orcamentos_excluidos', 'SELECT')
     or has_table_privilege('anon', 'public.proposta_signatarios', 'SELECT')
     or has_table_privilege('authenticated', 'kontrol_private.orcamentos_exclusao_autorizados', 'INSERT') then
    raise exception '0204: permissão errada nas funções ou tabelas novas';
  end if;
  if (select count(*) from public.proposta_secoes_padrao where chave = 'confidencialidade' and texto::text like '%13.709/2018%')
     <> (select count(*) from public.proposta_secoes_padrao where chave = 'confidencialidade') then
    raise exception '0204: a confidencialidade padrão saiu sem a LGPD';
  end if;
  if not exists (select 1 from public.ia_funcoes where funcao = 'resumir_projeto' and ligada) then
    raise exception '0204: Resumir o projeto continua desligado';
  end if;
end $$;

-- ---- Preparo
create function pg_temp.pessoa(p_rotulo text, p_papel text) returns uuid language plpgsql as $$
declare
  v_id uuid := md5('kontrol-0204-' || p_rotulo)::uuid;
begin
  insert into auth.users(instance_id, id, aud, role, email, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', 'ts-0204-' || p_rotulo || '@example.invalid', now(), now());
  update public.perfis set papel = p_papel, suspenso = false, nome = 'TS ' || p_rotulo where id = v_id;
  return v_id;
end $$;
create function pg_temp.entrar(p_rotulo text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', md5('kontrol-0204-' || p_rotulo)::uuid, 'role', 'authenticated',
    'email', 'ts-0204-' || p_rotulo || '@example.invalid')::text, true)
$$;
create function pg_temp.orcamento(p_rotulo text) returns bigint language plpgsql as $$
declare
  v_demanda bigint;
begin
  insert into public.demandas_propostas (titulo, cliente_nome, status)
  values ('TS-0204 ' || p_rotulo, 'Cliente TS-0204', 'orcada') returning id into v_demanda;
  insert into public.orcamentos (demanda_id, cliente_nome, status) values (v_demanda, 'Cliente TS-0204', 'enviado');
  insert into public.orcamento_projetos (demanda_id, titulo, status) values (v_demanda, 'TS-0204 ' || p_rotulo, 'rascunho');
  perform set_config('ts0204.' || p_rotulo, v_demanda::text, true);
  return v_demanda;
end $$;
create function pg_temp.d(p_rotulo text) returns bigint language sql as $$ select current_setting('ts0204.' || p_rotulo)::bigint $$;
create function pg_temp.emitir(p_rotulo text) returns text language sql as $$
  select public.emitir_orcamento_final_transacional(pg_temp.d(p_rotulo), 30, 0, 0, 0, 0, 100, '{}'::jsonb,
           '{"total_final": 100}'::jsonb, auth.uid(), 'ts', gen_random_uuid()) ->> 'numero'
$$;
create function pg_temp.recusa(p_demanda bigint, p_ciente boolean) returns text language plpgsql as $$
begin
  perform public.excluir_orcamento(p_demanda, null, p_ciente);
  return null;
exception when others then
  return sqlerrm;
end $$;

do $$
begin
  perform pg_temp.pessoa('coordenador', 'coordenador');
  perform pg_temp.pessoa('admin', 'admin');
  perform pg_temp.pessoa('autorizada', 'supervisor');
  perform pg_temp.pessoa('tecnico', 'laboratorio');
  delete from kontrol_private.orcamentos_exclusao_autorizados;
  insert into kontrol_private.orcamentos_exclusao_autorizados (usuario_id) values (md5('kontrol-0204-autorizada')::uuid);
  -- a contagem do banco em que o teste roda não interfere
  delete from kontrol_private.proposta_numeros;
  update public.parametros set valor = 106 where chave = 'proposta_numero_inicial';
  perform pg_temp.orcamento('um');
  perform pg_temp.orcamento('dois');
  perform pg_temp.orcamento('tres');
  perform pg_temp.orcamento('plano');
end $$;

-- ---- B. Numeração
do $$
declare
  v_ano text := extract(year from kontrol_private.hoje_brasilia())::text;
  v_veio text;
  v_versao bigint;
begin
  perform pg_temp.entrar('coordenador');
  v_veio := pg_temp.emitir('um');
  if v_veio is distinct from '106/' || v_ano then raise exception '0204: a primeira proposta saiu com o número %', v_veio; end if;
  v_veio := pg_temp.emitir('dois');
  if v_veio is distinct from '107/' || v_ano then raise exception '0204: a segunda proposta saiu com o número %', v_veio; end if;
  v_veio := pg_temp.emitir('um');
  if v_veio is distinct from '106/' || v_ano || '-v2' then raise exception '0204: a nova versão saiu com o número %', v_veio; end if;
  select id into v_versao from public.orcamento_final_versoes where demanda_id = pg_temp.d('um') and versao = 2;
  v_veio := public.duplicar_orcamento_final_transacional(v_versao, 30, gen_random_uuid()) ->> 'numero';
  if v_veio is distinct from '106/' || v_ano || '-v3' then raise exception '0204: a versão duplicada saiu com o número %', v_veio; end if;
end $$;

-- ---- C. Apagar: quem pode e o que segura
do $$
declare
  v_veio text;
  v_situacao jsonb;
  v_versao bigint;
begin
  -- "um" foi ao cliente; "dois" foi só emitida
  select id into v_versao from public.orcamento_final_versoes where demanda_id = pg_temp.d('um') and versao = 3;
  perform public.transicionar_orcamento_final(v_versao, 'enviado', 'TS-0204');

  perform pg_temp.entrar('tecnico');
  v_veio := pg_temp.recusa(pg_temp.d('dois'), false);
  if coalesce(v_veio, '') not like 'Sem permissão%' then raise exception '0204: técnico apagou ou recebeu outro erro: %', v_veio; end if;

  -- ser administrador não basta para o que já foi ao cliente
  perform pg_temp.entrar('admin');
  v_veio := pg_temp.recusa(pg_temp.d('um'), true);
  if coalesce(v_veio, '') not like '%já foi ao cliente: só TS autorizada pode apagar.' then
    raise exception '0204: administrador fora da lista apagou proposta enviada ou recebeu outro erro: %', v_veio;
  end if;
  v_situacao := public.situacao_exclusao_orcamentos();
  if (v_situacao->>'pode')::boolean is not true or (v_situacao->>'pode_enviados')::boolean is not false
     or not v_situacao->'enviados' @> to_jsonb(array[pg_temp.d('um')])
     or v_situacao->'enviados' @> to_jsonb(array[pg_temp.d('dois')]) then
    raise exception '0204: situação para a lista errada: %', v_situacao;
  end if;

  perform pg_temp.entrar('autorizada');
  if (public.situacao_exclusao_orcamentos()->>'pode_enviados')::boolean is not true then
    raise exception '0204: a pessoa autorizada não aparece como autorizada';
  end if;
  v_veio := pg_temp.recusa(pg_temp.d('um'), false);
  if coalesce(v_veio, '') not like '%confirme de novo.' then
    raise exception '0204: apagou proposta enviada sem a confirmação própria: %', v_veio;
  end if;

  -- planejamento aberto segura
  insert into public.planejamento (nome, orcamento_projeto_id)
  select 'TS-0204 plano', id from public.orcamento_projetos where demanda_id = pg_temp.d('plano');
  v_veio := pg_temp.recusa(pg_temp.d('plano'), false);
  if coalesce(v_veio, '') not like 'Há planejamento ligado a este orçamento: “TS-0204 plano”%' then
    raise exception '0204: apagou orçamento com planejamento aberto: %', v_veio;
  end if;
end $$;

-- ---- D. Apagar: o que sai, o que fica e a cópia
do $$
declare
  v_ano text := extract(year from kontrol_private.hoje_brasilia())::text;
  v_versao bigint;
  v_memorias bigint;
  v_copia public.orcamentos_excluidos%rowtype;
  v_veio text;
begin
  -- não enviada: o coordenador apaga e o número volta para a contagem
  perform pg_temp.entrar('coordenador');
  select count(*) into v_memorias from public.orcamento_parametros_aplicados;
  perform public.excluir_orcamento(pg_temp.d('dois'), '  teste  ', false);
  if exists (select 1 from public.demandas_propostas where id = pg_temp.d('dois'))
     or exists (select 1 from public.orcamentos where demanda_id = pg_temp.d('dois'))
     or exists (select 1 from public.orcamento_projetos where titulo = 'TS-0204 dois')
     or exists (select 1 from public.orcamento_final_versoes where demanda_id = pg_temp.d('dois')) then
    raise exception '0204: sobrou parte do orçamento apagado';
  end if;
  if (select count(*) from public.orcamento_parametros_aplicados) <> v_memorias then
    raise exception '0204: a memória de cálculo da emissão foi apagada';
  end if;
  select * into v_copia from public.orcamentos_excluidos where demanda_id = pg_temp.d('dois');
  if v_copia.motivo is distinct from 'teste' or v_copia.foi_ao_cliente
     or v_copia.numeros <> array['107/' || v_ano]
     or jsonb_array_length(v_copia.copia->'orcamento_final_versoes') <> 1
     or jsonb_array_length(v_copia.copia->'orcamentos') <> 1
     or jsonb_array_length(v_copia.copia->'orcamento_projetos') <> 1
     or jsonb_array_length(v_copia.copia->'orcamento_parametros_aplicados') <> 1
     or v_copia.copia->'demandas_propostas'->0->>'titulo' <> 'TS-0204 dois' then
    raise exception '0204: cópia incompleta: %', to_jsonb(v_copia);
  end if;
  if not exists (select 1 from public.eventos_status where entidade = 'demanda' and entidade_id = pg_temp.d('dois') and para_status = 'excluido') then
    raise exception '0204: a exclusão não ficou no histórico';
  end if;
  v_veio := pg_temp.emitir('tres');
  if v_veio is distinct from '107/' || v_ano then raise exception '0204: o número da proposta apagada não voltou: %', v_veio; end if;
  v_veio := pg_temp.recusa(pg_temp.d('dois'), false);
  if coalesce(v_veio, '') not like '%já foi apagado%' then raise exception '0204: apagar de novo deu %', v_veio; end if;

  -- enviada, com link, resposta, recebimento e versões encadeadas: a pessoa autorizada apaga
  perform pg_temp.entrar('autorizada');
  select id into v_versao from public.orcamento_final_versoes where demanda_id = pg_temp.d('um') and versao = 3;
  insert into public.orcamento_projeto_links (orcamento_final_versao_id, token_hash) values (v_versao, md5('ts-0204'));
  insert into public.orcamento_fundos_acompanhamento (orcamento_final_versao_id) values (v_versao);
  update public.orcamento_final_versoes n
     set reformulacao_de = a.id
    from public.orcamento_final_versoes a
   where n.id = v_versao and a.demanda_id = n.demanda_id and a.versao = 1;
  perform public.excluir_orcamento(pg_temp.d('um'), null, true);
  if exists (select 1 from public.orcamento_final_versoes where demanda_id = pg_temp.d('um'))
     or exists (select 1 from public.orcamento_projeto_links where token_hash = md5('ts-0204')) then
    raise exception '0204: sobrou parte da proposta enviada';
  end if;
  if (select jsonb_array_length(copia->'orcamento_final_versoes') from public.orcamentos_excluidos where demanda_id = pg_temp.d('um') and foi_ao_cliente) <> 3 then
    raise exception '0204: a cópia da proposta enviada não tem as três versões';
  end if;
  -- o número que foi ao cliente fica gasto
  if not exists (select 1 from kontrol_private.proposta_numeros where numero = 106 and demanda_id is null) then
    raise exception '0204: o número de proposta enviada voltou para a contagem';
  end if;
  -- pular números usados fora do Kontrol
  update public.parametros set valor = 120 where chave = 'proposta_numero_inicial';
  if kontrol_private.numero_da_proposta(pg_temp.d('plano'), 1) <> '120/' || v_ano then
    raise exception '0204: o número inicial maior não foi respeitado';
  end if;
end $$;

-- ---- E. Leitura da cópia e lista de quem assina pelas políticas
set local role authenticated;
do $$
declare
  v_n integer;
begin
  perform pg_temp.entrar('coordenador');
  if exists (select 1 from public.orcamentos_excluidos) then raise exception '0204: coordenador leu a cópia dos apagados'; end if;
  insert into public.proposta_signatarios (nome, cargo) values ('TS-0204 Pessoa', 'Cargo');
  update public.proposta_signatarios set ativo = false where nome = 'TS-0204 Pessoa';
  perform pg_temp.entrar('tecnico');
  if not exists (select 1 from public.proposta_signatarios where nome = 'TS-0204 Pessoa') then raise exception '0204: técnico não lê quem assina'; end if;
  update public.proposta_signatarios set ativo = true where nome = 'TS-0204 Pessoa';
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception '0204: técnico alterou quem assina'; end if;
  begin
    insert into public.proposta_signatarios (nome) values ('TS-0204 Outra');
    raise exception '0204: técnico incluiu quem assina';
  exception when insufficient_privilege then null;
  end;
  perform pg_temp.entrar('admin');
  if not exists (select 1 from public.orcamentos_excluidos) then raise exception '0204: administrador não leu a cópia dos apagados'; end if;
end $$;
reset role;

-- ---- F. Aviso não conta como erro do app
do $$
begin
  delete from public.erros_app;
  delete from public.notificacoes where dedupe_key like 'erros-app:%';
  insert into public.erros_app (origem, mensagem, situacao) values ('servidor', 'TS-0204 aviso', 'aviso');
  if kontrol_private.verificar_erros() <> 0 then raise exception '0204: aviso gerou notificação de erro'; end if;
  insert into public.erros_app (origem, mensagem) values ('servidor', 'TS-0204 erro');
  if kontrol_private.verificar_erros() <> 1 then raise exception '0204: erro de verdade não foi contado'; end if;
  if not exists (select 1 from public.notificacoes where dedupe_key like 'erros-app:%' and titulo = '1 erro no app na última hora') then
    raise exception '0204: erro de verdade não avisou o administrador';
  end if;
end $$;

rollback;
\echo 'OK 0204: numeração, quem assina, apagar orçamento, LGPD e avisos'
