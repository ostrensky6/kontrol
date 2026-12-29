-- Executar apenas em banco descartavel, como owner de migrations, com psql -v ON_ERROR_STOP=1.
-- Valida a 0200: ficha patrimonial na unidade de equipamento. Bem sem
-- equipamento do catalogo precisa de nome; faixas e datas recusadas; codigo
-- patrimonial unico; quem nao edita cadastros so le; projeto, local e
-- equipamento com bem nao somem; v_patrimonio_bens com nome, proprietario,
-- local e cadastro completo; auditoria. Tudo e revertido no ROLLBACK final.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

create function pg_temp.entrar(p_rotulo text)
returns void
language sql
as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', md5('kontrol-0200-' || p_rotulo)::uuid,
    'email', 'ts-0200-' || p_rotulo || '@example.invalid',
    'role', 'authenticated')::text, true);
  select null::void;
$$;
grant execute on function pg_temp.entrar(text) to authenticated;

-- ---- 1. Regras da tabela, view e vinculos -----------------------------------
do $$
declare
  v_rotulo text;
  v_uid uuid;
  v_eq bigint;
  v_projeto bigint;
  v_local bigint;
  v_aparelho bigint;
  v_movel bigint;
  v_linha record;
  v_caso text;
  v_msg text;
  v_alterado timestamptz;
begin
  foreach v_rotulo in array array['editor', 'leitor'] loop
    v_uid := md5('kontrol-0200-' || v_rotulo)::uuid;
    insert into auth.users(instance_id, id, aud, role, email, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated',
            'ts-0200-' || v_rotulo || '@example.invalid', now(), now());
    update public.perfis
       set papel = 'laboratorio', suspenso = false,
           permissoes = jsonb_build_object('cadastros.editar', v_rotulo = 'editor')
     where id = v_uid;
  end loop;

  insert into public.equipamentos (nome) values ('TS-0200 Centrífuga') returning id into v_eq;
  insert into public.projetos (nome) values ('TS-0200 Projeto') returning id into v_projeto;
  insert into public.locais (nome) values ('TS-0200 Sala') returning id into v_local;

  -- aparelho do catalogo, como o Kontrol ja cadastrava: so o numero
  insert into public.equipamento_unidades (equipamento_id, codigo_patrimonio)
  values (v_eq, 'TS-0200-1') returning id into v_aparelho;
  -- movel: bem sem equipamento do catalogo, com a ficha toda
  insert into public.equipamento_unidades (
    descricao, codigo_patrimonio, patrimonio_de, regime_uso, tipo_bem, responsavel_guarda, origem_recursos,
    data_aquisicao, nota_fiscal_aquisicao, projeto_id, local_uso, inicio_uso, custo_aquisicao, garantia_ate,
    vida_util_meses, valor_residual, evidencia
  ) values (
    'TS-0200 Bancada', 'TS-0200-2', 'UFPR', 'terceiro', 'Mobiliário', 'Pessoa de teste', 'Convênio',
    date '2025-01-10', 'NF 1', v_projeto, 'Galpão', date '2025-02-01', 1500, date '2026-01-10', 120, 150, 'Protocolo 1'
  ) returning id into v_movel;

  select * into v_linha from public.v_patrimonio_bens where id = v_aparelho;
  if v_linha.bem is distinct from 'TS-0200 Centrífuga' or v_linha.cadastro_completo then
    raise exception '0200: aparelho so com numero deveria ter o nome do equipamento e cadastro incompleto: %', v_linha;
  end if;
  select * into v_linha from public.v_patrimonio_bens where id = v_movel;
  if v_linha.bem is distinct from 'TS-0200 Bancada' or v_linha.proprietario_tipo is distinct from 'ufpr'
     or v_linha.projeto is distinct from 'TS-0200 Projeto' or v_linha.local_uso is distinct from 'Galpão'
     or v_linha.valor_referencia is distinct from 1500 or not v_linha.cadastro_completo then
    raise exception '0200: leitura do bem completo: %', v_linha;
  end if;
  -- o local cadastrado vale sobre o escrito
  update public.equipamento_unidades set local_id = v_local, patrimonio_de = 'Instituto de Teste' where id = v_movel;
  select * into v_linha from public.v_patrimonio_bens where id = v_movel;
  if v_linha.local_uso is distinct from 'TS-0200 Sala' or v_linha.proprietario_tipo is distinct from 'outra' then
    raise exception '0200: local cadastrado ou outra instituicao: %', v_linha;
  end if;

  -- a data da última mudança acompanha o que mudou de verdade
  select atualizado_em into v_alterado from public.v_patrimonio_bens where id = v_movel;
  if v_alterado is null or v_alterado <= transaction_timestamp() then
    raise exception '0200: a mudanca nao marcou a data do bem: %', v_alterado;
  end if;
  update public.equipamento_unidades set local_id = v_local where id = v_movel;
  if (select atualizado_em from public.v_patrimonio_bens where id = v_movel) is distinct from v_alterado then
    raise exception '0200: salvar sem mudar nada trocou a data do bem';
  end if;

  foreach v_caso in array array[
    'insert into public.equipamento_unidades (codigo_patrimonio) values (''TS-0200-sem-nome'')',
    'insert into public.equipamento_unidades (descricao, codigo_patrimonio) values (''   '', ''TS-0200-vazio'')',
    'insert into public.equipamento_unidades (descricao, regime_uso) values (''TS-0200 x'', ''alugado'')',
    'insert into public.equipamento_unidades (descricao, vida_util_meses) values (''TS-0200 x'', 0)',
    'insert into public.equipamento_unidades (descricao, valor_residual) values (''TS-0200 x'', -1)',
    'insert into public.equipamento_unidades (descricao, custo_aquisicao, valor_residual) values (''TS-0200 x'', 10, 11)',
    'insert into public.equipamento_unidades (descricao, data_aquisicao, inicio_uso) values (''TS-0200 x'', ''2025-02-01'', ''2025-01-01'')',
    'insert into public.equipamento_unidades (descricao, data_aquisicao, garantia_ate) values (''TS-0200 x'', ''2025-02-01'', ''2025-01-01'')',
    'insert into public.equipamento_unidades (descricao, evidencia) values (''TS-0200 x'', repeat(''a'', 501))'
  ] loop
    begin
      execute v_caso;
      raise exception '0200: deveria recusar: %', v_caso using errcode = 'P0001';
    exception when check_violation then null;
    end;
  end loop;

  begin
    insert into public.equipamento_unidades (descricao, codigo_patrimonio) values ('TS-0200 x', 'TS-0200-1');
    raise exception '0200: codigo patrimonial repetido foi aceito';
  exception when unique_violation then null;
  end;

  begin
    delete from public.projetos where id = v_projeto;
    raise exception '0200: projeto com bem foi excluido';
  exception when foreign_key_violation then
    get stacked diagnostics v_msg = message_text;
    if v_msg not like 'Não é possível excluir: o projeto%bens%' then
      raise exception '0200: mensagem do projeto: %', v_msg;
    end if;
  end;
  begin
    delete from public.locais where id = v_local;
    raise exception '0200: local com bem foi excluido';
  exception when foreign_key_violation then null;
  end;
  -- o cadastro do tipo nao leva o bem junto
  begin
    delete from public.equipamentos where id = v_eq;
    raise exception '0200: equipamento com unidade foi excluido';
  exception when foreign_key_violation then null;
  end;

  if not exists (
    select 1 from public.auditoria
     where tabela = 'equipamento_unidades' and registro_id = v_movel::text and acao = 'update'
       and valor_novo ->> 'patrimonio_de' = 'Instituto de Teste'
  ) then
    raise exception '0200: mudanca de proprietario fora da auditoria';
  end if;
end $$;

-- ---- 2. Quem edita cadastros grava; os outros so leem -----------------------
set local role authenticated;
select pg_temp.entrar('editor');
do $$
declare v_id bigint;
begin
  insert into public.equipamento_unidades (descricao, codigo_patrimonio) values ('TS-0200 do editor', 'TS-0200-E')
  returning id into v_id;
  update public.equipamento_unidades set evidencia = 'ok' where id = v_id;
  if (select evidencia from public.v_patrimonio_bens where id = v_id) is distinct from 'ok' then
    raise exception '0200: editor nao gravou ou nao leu';
  end if;
end $$;

select pg_temp.entrar('leitor');
do $$
declare v_linhas integer;
begin
  if not exists (select 1 from public.v_patrimonio_bens where codigo_patrimonio = 'TS-0200-E') then
    raise exception '0200: leitor nao ve a base';
  end if;
  update public.equipamento_unidades set evidencia = 'x' where codigo_patrimonio = 'TS-0200-E';
  get diagnostics v_linhas = row_count;
  if v_linhas <> 0 then raise exception '0200: leitor alterou bem'; end if;
  begin
    insert into public.equipamento_unidades (descricao) values ('TS-0200 do leitor');
    raise exception '0200: leitor cadastrou bem';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---- 3. Sem login nao le; a view nao aceita escrita --------------------------
reset role;
do $$
begin
  if has_table_privilege('anon', 'public.v_patrimonio_bens', 'select') then
    raise exception '0200: anon le a base patrimonial';
  end if;
  if has_table_privilege('authenticated', 'public.v_patrimonio_bens', 'insert')
     or has_table_privilege('authenticated', 'public.v_patrimonio_bens', 'update')
     or has_table_privilege('authenticated', 'public.v_patrimonio_bens', 'delete') then
    raise exception '0200: a view aceita escrita';
  end if;
end $$;

rollback;
\echo 'patrimonio_bens_0200: ok'
