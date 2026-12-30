-- Executar apenas em banco descartável, como owner de migrations, com psql -v ON_ERROR_STOP=1.
-- 0202: o cliente pede ajuste ou recusa pelo link da proposta. Tudo dentro de
-- uma transação com ROLLBACK no final.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- ---- A. Permissões: só o servidor do app responde e lê pelo link
do $$
begin
  if has_function_privilege('anon', 'public.responder_orcamento_publico(text, text, text, text)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.responder_orcamento_publico(text, text, text, text)', 'EXECUTE')
     or not has_function_privilege('service_role', 'public.responder_orcamento_publico(text, text, text, text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.ler_orcamento_publico(text)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.ler_orcamento_publico(text)', 'EXECUTE')
     or not has_function_privilege('service_role', 'public.ler_orcamento_publico(text)', 'EXECUTE') then
    raise exception '0202: permissão das funções do link errada';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.orcamento_respostas_cliente'::regclass)
     or has_table_privilege('anon', 'public.orcamento_respostas_cliente', 'SELECT')
     or has_table_privilege('authenticated', 'public.orcamento_respostas_cliente', 'INSERT')
     or has_table_privilege('authenticated', 'public.orcamento_respostas_cliente', 'UPDATE')
     or has_table_privilege('authenticated', 'public.orcamento_respostas_cliente', 'DELETE') then
    raise exception '0202: a tabela de respostas aceita gravação ou leitura fora da função';
  end if;
end $$;

-- ---- Preparo
do $$
declare
  v_coord uuid := md5('kontrol-0202-coordenador')::uuid;
  v_autor uuid := md5('kontrol-0202-autor')::uuid;
begin
  insert into auth.users(instance_id, id, aud, role, email, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', v_coord, 'authenticated', 'authenticated', 'ts-0202-coordenador@example.invalid', now(), now()),
         ('00000000-0000-0000-0000-000000000000', v_autor, 'authenticated', 'authenticated', 'ts-0202-autor@example.invalid', now(), now());
  update public.perfis set papel = 'coordenador', suspenso = false where id = v_coord;
  update public.perfis set papel = 'administrativo', suspenso = false where id = v_autor;
end $$;

create function pg_temp.proposta(p_rotulo text, p_status text, p_valido_ate date, p_criado_por uuid default null) returns bigint language plpgsql as $$
declare
  v_demanda bigint;
  v_versao bigint;
begin
  insert into public.demandas_propostas (titulo, cliente_nome, status)
  values ('TS-0202 ' || p_rotulo, 'Cliente TS-0202', 'orcada') returning id into v_demanda;
  insert into public.orcamento_final_versoes (demanda_id, versao, numero, status, validade_dias, valido_ate, snapshot)
  values (v_demanda, 1, 'TS-0202-' || p_rotulo || '-v1', 'enviado', 10, p_valido_ate,
          jsonb_build_object('demanda', jsonb_build_object('id', v_demanda), 'orcamentos_analises', '[]'::jsonb, 'orcamentos_projeto', '[]'::jsonb))
  returning id into v_versao;
  insert into public.orcamento_projeto_links (orcamento_final_versao_id, token_hash, criado_por)
  values (v_versao, encode(extensions.digest('ts-0202-' || p_rotulo, 'sha256'), 'hex'), p_criado_por);
  if p_status <> 'enviado' then
    alter table public.orcamento_final_versoes disable trigger user;
    update public.orcamento_final_versoes set status = p_status where id = v_versao;
    alter table public.orcamento_final_versoes enable trigger user;
  end if;
  perform set_config('ts0202.' || p_rotulo, v_versao::text, true);
  return v_versao;
end $$;

do $$
begin
  perform pg_temp.proposta('ajuste', 'enviado', current_date + 10, md5('kontrol-0202-autor')::uuid);
  perform pg_temp.proposta('recusa', 'enviado', current_date + 10, md5('kontrol-0202-coordenador')::uuid);
  perform pg_temp.proposta('vencida', 'vencido', current_date - 5);
  perform pg_temp.proposta('aprovada', 'aprovado', current_date + 10);
  perform pg_temp.proposta('revogada', 'enviado', current_date + 10);
  update public.orcamento_projeto_links set revogado = true
   where orcamento_final_versao_id = current_setting('ts0202.revogada')::bigint;
  perform pg_temp.proposta('antiga', 'enviado', current_date + 10);
  insert into public.orcamento_final_versoes (demanda_id, versao, numero, status, validade_dias, valido_ate, snapshot)
  select demanda_id, 2, 'TS-0202-antiga-v2', 'enviado', 10, current_date + 10, snapshot
    from public.orcamento_final_versoes where id = current_setting('ts0202.antiga')::bigint;
end $$;

create function pg_temp.motivo(p_token text, p_tipo text, p_nome text, p_mensagem text) returns text language sql as $$
  select coalesce(r->>'motivo', case when (r->>'registrada')::boolean then case when (r->>'repetida')::boolean then 'repetida' else 'ok' end end)
    from (select public.responder_orcamento_publico(p_token, p_tipo, p_nome, p_mensagem) as r) x
$$;
create function pg_temp.espera(p_caso text, p_veio text, p_esperado text) returns void language plpgsql as $$
begin
  if p_veio is distinct from p_esperado then
    raise exception '0202 [%]: esperava %, veio %', p_caso, p_esperado, p_veio;
  end if;
end $$;
grant execute on function pg_temp.motivo(text, text, text, text), pg_temp.espera(text, text, text) to service_role;

-- ---- B. Respostas aceitas e recusadas
set local role service_role;
do $$
declare
  v_lido jsonb;
begin
  perform pg_temp.espera('token inexistente', pg_temp.motivo('nao-existe', 'ajuste', 'Ana', 'Mudar prazo'), 'indisponivel');
  perform pg_temp.espera('sem nome', pg_temp.motivo('ts-0202-ajuste', 'ajuste', '  ', 'Mudar prazo'), 'sem_nome');
  perform pg_temp.espera('ajuste sem texto', pg_temp.motivo('ts-0202-ajuste', 'ajuste', 'Ana', ' '), 'sem_mensagem');
  perform pg_temp.espera('ajuste', pg_temp.motivo('ts-0202-ajuste', 'ajuste', ' Ana ', ' Mudar o prazo para março '), 'ok');
  perform pg_temp.espera('clique repetido', pg_temp.motivo('ts-0202-ajuste', 'ajuste', 'Ana', 'Mudar o prazo para março'), 'repetida');
  perform pg_temp.espera('recusa sem motivo', pg_temp.motivo('ts-0202-recusa', 'recusa', 'Bia', null), 'ok');
  perform pg_temp.espera('vencida pede nova', pg_temp.motivo('ts-0202-vencida', 'ajuste', 'Caio', 'Preciso de uma nova'), 'ok');
  perform pg_temp.espera('vencida nao recusa', pg_temp.motivo('ts-0202-vencida', 'recusa', 'Caio', null), 'indisponivel');
  perform pg_temp.espera('aprovada', pg_temp.motivo('ts-0202-aprovada', 'recusa', 'Davi', null), 'ja_aprovada');
  perform pg_temp.espera('link revogado', pg_temp.motivo('ts-0202-revogada', 'ajuste', 'Eva', 'x'), 'indisponivel');
  perform pg_temp.espera('versao mais nova', pg_temp.motivo('ts-0202-antiga', 'ajuste', 'Fabi', 'x'), 'versao_nova');

  v_lido := public.ler_orcamento_publico('ts-0202-ajuste');
  perform pg_temp.espera('leitura: tipo', v_lido->'resposta'->>'tipo', 'ajuste');
  perform pg_temp.espera('leitura: nome', v_lido->'resposta'->>'nome', 'Ana');
  perform pg_temp.espera('leitura: texto', v_lido->'resposta'->>'mensagem', 'Mudar o prazo para março');
  perform pg_temp.espera('leitura: situacao', v_lido->'versao'->>'status', 'enviado');
  perform pg_temp.espera('leitura sem resposta', jsonb_typeof(public.ler_orcamento_publico('ts-0202-aprovada')->'resposta'), 'null');

  begin
    perform public.responder_orcamento_publico('ts-0202-ajuste', 'aprovar', 'Ana', 'x');
    raise exception '0202: aceitou um tipo de resposta que não existe';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;

-- ---- C. Situação, histórico e avisos
do $$
declare
  v_ajuste bigint := current_setting('ts0202.ajuste')::bigint;
  v_recusa bigint := current_setting('ts0202.recusa')::bigint;
begin
  if exists (select 1 from public.orcamento_final_versoes where id in (v_ajuste, v_recusa) and status <> 'enviado') then
    raise exception '0202: a resposta do cliente mudou a situação da proposta';
  end if;
  if (select count(*) from public.orcamento_respostas_cliente where orcamento_final_versao_id = v_ajuste) <> 1 then
    raise exception '0202: o clique repetido gravou outra resposta';
  end if;
  if (select count(*) from public.eventos_status where entidade = 'orcamento_final' and entidade_id = v_ajuste
        and usuario = 'Ana' and observacao = 'Cliente pediu ajuste pelo link: Mudar o prazo para março') <> 1
     or (select count(*) from public.eventos_status where entidade = 'orcamento_final' and entidade_id = v_recusa
        and usuario = 'Bia' and observacao = 'Cliente recusou pelo link.') <> 1 then
    raise exception '0202: a resposta não ficou no histórico da proposta';
  end if;
  -- quem mandou o link e não é coordenação recebe também; o coordenador que mandou não recebe em dobro
  if (select count(*) from public.notificacoes where entidade_tipo = 'orcamento_final' and entidade_id = v_ajuste and papel_destino = 'coordenador') <> 1
     or (select count(*) from public.notificacoes where entidade_tipo = 'orcamento_final' and entidade_id = v_ajuste
           and usuario_destino = md5('kontrol-0202-autor')::uuid) <> 1
     or (select count(*) from public.notificacoes where entidade_tipo = 'orcamento_final' and entidade_id = v_recusa) <> 1 then
    raise exception '0202: os avisos da resposta não saíram como esperado';
  end if;
end $$;

-- ---- D. Recusada pela equipe continua à vista de quem recusou; mudar de ideia ainda aprova
do $$
begin
  alter table public.orcamento_final_versoes disable trigger user;
  update public.orcamento_final_versoes set status = 'recusado'
   where id in (current_setting('ts0202.recusa')::bigint, current_setting('ts0202.vencida')::bigint);
  alter table public.orcamento_final_versoes enable trigger user;
end $$;
set local role service_role;
do $$
begin
  perform pg_temp.espera('recusada à vista', public.ler_orcamento_publico('ts-0202-recusa')->'versao'->>'status', 'recusado');
  if public.ler_orcamento_publico('ts-0202-vencida') is not null then
    raise exception '0202: a recusada pela equipe, sem recusa do cliente, voltou a abrir';
  end if;
  perform pg_temp.espera('recusada nao responde', pg_temp.motivo('ts-0202-recusa', 'ajuste', 'Bia', 'Pensei melhor'), 'indisponivel');
  if not (public.aprovar_orcamento_publico('ts-0202-ajuste', 'Ana')->>'aprovado')::boolean then
    raise exception '0202: quem pediu ajuste não consegue mais aprovar';
  end if;
end $$;
reset role;

-- ---- E. Limite por link e leitura pela equipe
do $$
begin
  perform pg_temp.proposta('limite', 'enviado', current_date + 10);
end $$;
set local role service_role;
do $$
begin
  for i in 1..10 loop
    perform pg_temp.espera('resposta ' || i, pg_temp.motivo('ts-0202-limite', 'ajuste', 'Gil', 'Pedido ' || i), 'ok');
  end loop;
  perform pg_temp.espera('limite', pg_temp.motivo('ts-0202-limite', 'ajuste', 'Gil', 'Pedido 11'), 'limite');
end $$;
reset role;
select set_config('request.jwt.claims', json_build_object('sub', md5('kontrol-0202-autor')::uuid, 'role', 'authenticated',
  'email', 'ts-0202-autor@example.invalid')::text, true);
set local role authenticated;
do $$
begin
  if (select count(*) from public.orcamento_respostas_cliente
       where orcamento_final_versao_id = current_setting('ts0202.limite')::bigint) <> 10 then
    raise exception '0202: quem lê a proposta não lê as respostas do cliente';
  end if;
end $$;
reset role;

rollback;
