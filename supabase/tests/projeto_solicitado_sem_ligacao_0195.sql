-- Executar apenas em banco descartavel, como owner de migrations, com psql -v ON_ERROR_STOP=1.
-- 0195: pedidos_internos e projetos têm uma chave estrangeira só (projeto_id).
-- Com duas, a API recusa "pedidos_internos ... projetos(nome)" com PGRST201 e
-- as telas de Pedidos param de ler. Tudo e revertido no ROLLBACK final.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $$
declare
  v_chaves text;
  v_projeto bigint;
  v_pedido bigint;
begin
  select string_agg(conname, ', ' order by conname) into v_chaves
    from pg_constraint
   where conrelid = 'public.pedidos_internos'::regclass
     and confrelid = 'public.projetos'::regclass
     and contype = 'f';
  if v_chaves is distinct from 'pedidos_internos_projeto_id_fkey' then
    raise exception '0195: pedidos_internos deveria ter só a chave projeto_id para projetos, tem: %', v_chaves;
  end if;

  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'pedidos_internos'
                    and column_name = 'projeto_solicitado_id') then
    raise exception '0195: a coluna projeto_solicitado_id deveria continuar existindo';
  end if;

  -- apagar o projeto limpa a coluna (o papel que era do "on delete set null")
  insert into public.projetos (nome) values ('TS-0195 projeto apagado') returning id into v_projeto;
  select id into v_pedido from public.pedidos_internos order by id limit 1;
  if v_pedido is not null then
    update public.pedidos_internos set projeto_solicitado_id = v_projeto where id = v_pedido;
    delete from public.projetos where id = v_projeto;
    if (select projeto_solicitado_id from public.pedidos_internos where id = v_pedido) is not null then
      raise exception '0195: apagar o projeto deveria limpar projeto_solicitado_id';
    end if;
  end if;
end $$;

select '0195_OK' as resultado;
rollback;
