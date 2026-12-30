-- SOMENTE banco descartável local. Valida a 0197: a chave de API vai só para o
-- Vault, só o administrador grava, só o servidor lê, a auditoria não guarda o
-- valor e o registro de uso é gravado só pelo servidor. As chaves daqui são
-- textos inventados. Tudo termina no ROLLBACK final.
\if :{?kontrol_test_local}
\else
  \echo '0197: falta acknowledgement de banco descartável local.'
  \quit 3
\endif
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

create function pg_temp.como(p_rotulo text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', md5('kontrol-0197-' || p_rotulo)::uuid::text, true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', md5('kontrol-0197-' || p_rotulo)::uuid,
                      'email', 'ts-0197-' || p_rotulo || '@example.invalid',
                      'role', 'authenticated')::text, true);
end $$;
grant execute on function pg_temp.como(text) to authenticated;

do $$
declare
  v_rotulo text;
  v_tabela text;
begin
  if inet_server_addr() is not null
     and inet_server_addr() not in ('127.0.0.1'::inet, '::1'::inet) then
    raise exception '0197: alvo não local';
  end if;

  -- Nasce desligada, no DeepSeek e sem chave
  if not exists (select 1 from public.ia_configuracao where id = 1 and not ligada and provedor = 'deepseek')
     or exists (select 1 from public.ia_provedores where segredo_id is not null)
     or (select count(*) from public.ia_provedores) <> 3
     or (select count(*) from public.ia_funcoes) <> 12 then
    raise exception '0197: estado inicial divergente';
  end if;
  if exists (select 1 from public.permissoes_categorias where permissoes ->> 'ia.usar' = 'true') then
    raise exception '0197: alguma função ganhou "Usar inteligência artificial" sem o administrador marcar';
  end if;

  -- Privilégios das tabelas e funções
  foreach v_tabela in array array['ia_provedores', 'ia_configuracao', 'ia_funcoes', 'ia_uso'] loop
    if has_table_privilege('anon', 'public.' || v_tabela, 'SELECT')
       or has_table_privilege('authenticated', 'public.' || v_tabela, 'INSERT')
       or has_table_privilege('authenticated', 'public.' || v_tabela, 'UPDATE')
       or has_table_privilege('authenticated', 'public.' || v_tabela, 'DELETE') then
      raise exception '0197: % aberta demais', v_tabela;
    end if;
  end loop;
  if has_function_privilege('authenticated', 'public.ia_chave(text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.ia_chave(text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.ia_salvar_chave(text,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.ia_apagar_chave(text)', 'EXECUTE')
     or not has_function_privilege('service_role', 'public.ia_chave(text)', 'EXECUTE') then
    raise exception '0197: funções da chave com privilégio errado';
  end if;

  foreach v_rotulo in array array['admin', 'supervisor'] loop
    insert into auth.users(instance_id, id, aud, role, email, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', md5('kontrol-0197-' || v_rotulo)::uuid,
            'authenticated', 'authenticated', 'ts-0197-' || v_rotulo || '@example.invalid', now(), now());
    update public.perfis set papel = v_rotulo, suspenso = false, senha_provisoria = false, permissoes = '{}'::jsonb
     where id = md5('kontrol-0197-' || v_rotulo)::uuid;
  end loop;
end $$;

-- ---- Supervisor: não lê, não grava, não apaga
select pg_temp.como('supervisor');
set local role authenticated;
do $$
declare
  v_ok boolean;
begin
  if exists (select 1 from public.ia_provedores) or exists (select 1 from public.ia_configuracao)
     or exists (select 1 from public.ia_funcoes) or exists (select 1 from public.ia_uso) then
    raise exception '0197: Supervisor leu a configuração da IA';
  end if;
  v_ok := false;
  begin
    perform public.ia_salvar_chave('deepseek', 'chave-inventada-do-supervisor-0001');
  exception when insufficient_privilege then v_ok := true; end;
  if not v_ok then raise exception '0197: Supervisor gravou chave'; end if;
  v_ok := false;
  begin
    perform public.ia_apagar_chave('deepseek');
  exception when insufficient_privilege then v_ok := true; end;
  if not v_ok then raise exception '0197: Supervisor apagou chave'; end if;
  v_ok := false;
  begin
    perform public.ia_salvar_configuracao(true, 'openai', 5.5, '{}', '{}');
  exception when insufficient_privilege then v_ok := true; end;
  if not v_ok then raise exception '0197: Supervisor mudou a configuração'; end if;
end $$;
reset role;

-- ---- Administrador: grava, troca e recusa chave quebrada
select pg_temp.como('admin');
set local role authenticated;
do $$
declare
  v_ok boolean := false;
begin
  if public.ia_salvar_chave('deepseek', '  chave-inventada-deepseek-AB12  ') <> 'AB12' then
    raise exception '0197: final da chave divergente';
  end if;
  perform public.ia_salvar_chave('openai', 'chave-inventada-openai-XY99');
  begin
    perform public.ia_salvar_chave('anthropic', 'chave com espaço no meio 1234');
  exception when invalid_parameter_value then v_ok := true; end;
  if not v_ok then raise exception '0197: aceitou chave com espaço'; end if;

  perform public.ia_salvar_configuracao(true, 'deepseek', 5.7,
    '{"deepseek": "deepseek-v4-pro"}', '{"ler_orcamento": {"ligada": true, "provedor": "openai"}}');
  if not exists (select 1 from public.ia_configuracao where ligada and cotacao_dolar = 5.7)
     or not exists (select 1 from public.ia_provedores where provedor = 'deepseek' and modelo = 'deepseek-v4-pro')
     or not exists (select 1 from public.ia_funcoes where funcao = 'ler_orcamento' and provedor = 'openai')
     -- função fora do envio não muda (resumir_projeto está ligada desde a 0204)
     or not exists (select 1 from public.ia_funcoes where funcao = 'resumir_projeto' and ligada) then
    raise exception '0197: configuração não foi salva';
  end if;
end $$;
reset role;

do $$
declare
  v_id uuid;
begin
  select segredo_id into v_id from public.ia_provedores where provedor = 'deepseek';
  if (select decrypted_secret from vault.decrypted_secrets where id = v_id)
       is distinct from 'chave-inventada-deepseek-AB12' then
    raise exception '0197: a chave não está no Vault';
  end if;
  if (select secret from vault.secrets where id = v_id) like '%chave-inventada%' then
    raise exception '0197: a chave está em texto puro no Vault';
  end if;
  perform set_config('kontrol.teste_segredo', v_id::text, true);
end $$;

-- ---- O servidor lê a chave e grava o uso
set local role service_role;
do $$
begin
  if public.ia_chave('deepseek') is distinct from 'chave-inventada-deepseek-AB12'
     or public.ia_chave('anthropic') is not null then
    raise exception '0197: leitura da chave pelo servidor divergente';
  end if;
  insert into public.ia_uso (usuario_id, funcao, provedor, modelo, ok, tokens_entrada, tokens_saida, custo_usd, cotacao_dolar)
  values (md5('kontrol-0197-admin')::uuid, 'teste', 'deepseek', 'deepseek-flash', true, 1000, 100, 0.00021, 5.7);
  if not exists (select 1 from public.ia_uso where custo_brl = 0.001197) then
    raise exception '0197: custo em reais divergente';
  end if;
end $$;
reset role;

-- ---- Trocar reaproveita o segredo; apagar remove do Vault
select pg_temp.como('admin');
set local role authenticated;
select public.ia_salvar_chave('deepseek', 'chave-inventada-deepseek-CD34');
reset role;
do $$
begin
  if (select count(*) from vault.secrets where name = 'kontrol_ia_deepseek') <> 1
     or public.ia_chave('deepseek') is distinct from 'chave-inventada-deepseek-CD34' then
    raise exception '0197: troca da chave divergente';
  end if;
end $$;
set local role authenticated;
select public.ia_apagar_chave('deepseek');
reset role;
do $$
begin
  if exists (select 1 from vault.secrets where id = current_setting('kontrol.teste_segredo')::uuid)
     or exists (select 1 from public.ia_provedores
                 where provedor = 'deepseek' and (segredo_id is not null or chave_final is not null)) then
    raise exception '0197: a chave apagada continua guardada';
  end if;

  -- Auditoria: quem e quando, nunca o valor
  if not exists (select 1 from public.auditoria
                  where tabela = 'ia_provedores' and registro_id = 'deepseek'
                    and usuario = 'ts-0197-admin@example.invalid') then
    raise exception '0197: a troca da chave não foi auditada';
  end if;
  if exists (select 1 from public.auditoria
              where tabela like 'ia\_%'
                and concat(valor_anterior::text, valor_novo::text) like '%chave-inventada%') then
    raise exception '0197: a auditoria guardou o valor da chave';
  end if;
end $$;

rollback;
\echo '0197: configurações da inteligência artificial OK'
