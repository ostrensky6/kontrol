-- 0198 — A proposta vence no fim do dia de Brasília (auditoria de 29/12/2026, item 2).
--
-- O banco usa a hora de Londres (UTC). `current_date` vira o dia às 21h de
-- Brasília, então o link público dizia "válida até 29/12" e recusava a
-- aprovação às 21h do próprio dia 29. Pelo mesmo motivo, a proposta emitida
-- depois das 21h ganhava um dia a mais de validade.
--
-- O que esta migration faz: nas sete funções da proposta, troca `current_date`
-- por kontrol_private.hoje_brasilia(), que existe desde a 0176. Na emissão, o
-- ano do número (OF-2026-...) passa a sair da mesma data: em 31/12, das 21h à
-- meia-noite, a proposta sairia com o ano seguinte. Nada mais muda no texto
-- delas, nem dono, permissões ou SECURITY DEFINER. Nenhum dado é alterado.
--
--   aprovar_orcamento_publico              aprovação do cliente pelo link
--   ler_orcamento_publico                  aviso de "vencida" na página do link
--   transicionar_orcamento_final           aprovação registrada pela equipe
--   atualizar_textos_versao_final          edição dos textos da proposta viva
--   vencer_orcamentos_finais               vencimento automático (00:10 de Brasília)
--   emitir_orcamento_final_transacional    validade e ano do número da proposta nova
--   duplicar_orcamento_final_transacional  validade da versão duplicada
--
-- A migration para sem mudar nada se alguma função não estiver como esperado
-- (exatamente um `current_date` em cada uma e um ano de `now()` na emissão).
--
-- Para voltar: a mesma troca ao contrário, com
--   replace(pg_get_functiondef(oid), 'kontrol_private.hoje_brasilia()', 'current_date')
-- nas sete funções (o ano do número sai igual com current_date). Não há dado
-- para desfazer.

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $$
begin
  if to_regprocedure('kontrol_private.hoje_brasilia()') is null then
    raise exception '0198: falta kontrol_private.hoje_brasilia() (0176)';
  end if;
end $$;

do $$
declare
  v_assinatura text;
  v_funcao regprocedure;
  v_definicao text;
  v_dono oid;
  v_vezes integer;
begin
  foreach v_assinatura in array array[
    'public.aprovar_orcamento_publico(text, text)',
    'public.ler_orcamento_publico(text)',
    'public.transicionar_orcamento_final(bigint, text, text)',
    'public.atualizar_textos_versao_final(bigint, jsonb)',
    'public.vencer_orcamentos_finais()',
    'public.emitir_orcamento_final_transacional(bigint, integer, numeric, numeric, numeric, numeric, numeric, jsonb, jsonb, uuid, text)',
    'public.duplicar_orcamento_final_transacional(bigint, integer, uuid)'
  ] loop
    v_funcao := to_regprocedure(v_assinatura);
    if v_funcao is null then
      raise exception '0198: função não encontrada: %', v_assinatura;
    end if;

    -- quem roda como o usuário comum não alcança kontrol_private da mesma forma
    if not (select prosecdef from pg_proc where oid = v_funcao) then
      raise exception '0198: % deveria ser SECURITY DEFINER', v_assinatura;
    end if;

    v_definicao := pg_get_functiondef(v_funcao);
    v_vezes := (select count(*) from regexp_matches(v_definicao, '\mcurrent_date\M', 'gi'));
    if v_vezes <> 1 then
      raise exception '0198: esperava um current_date em %, achei %', v_assinatura, v_vezes;
    end if;

    v_definicao := regexp_replace(v_definicao, '\mcurrent_date\M', 'kontrol_private.hoje_brasilia()', 'i');
    if v_assinatura like 'public.emitir_orcamento_final_transacional%' then
      if (select count(*) from regexp_matches(v_definicao, 'extract\(year from now\(\)\)', 'g')) <> 1 then
        raise exception '0198: esperava um ano de now() em %', v_assinatura;
      end if;
      v_definicao := replace(v_definicao, 'extract(year from now())', 'extract(year from kontrol_private.hoje_brasilia())');
    end if;

    v_dono := (select proowner from pg_proc where oid = v_funcao);
    execute v_definicao;

    if (select proowner from pg_proc where oid = v_funcao) is distinct from v_dono
       or not has_function_privilege(v_dono, 'kontrol_private.hoje_brasilia()', 'EXECUTE')
       or not has_schema_privilege(v_dono, 'kontrol_private', 'USAGE') then
      raise exception '0198: o dono de % não alcança kontrol_private.hoje_brasilia()', v_assinatura;
    end if;
  end loop;
end $$;

commit;
