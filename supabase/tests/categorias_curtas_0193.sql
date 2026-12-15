-- Executar como owner de migrations, com psql -v ON_ERROR_STOP=1.
-- 0193: categoria curta do insumo ligada à lista fixa. A migration é uma troca
-- de grafia feita uma vez; este arquivo confere o resultado:
--   * nenhum insumo ficou com uma grafia conhecida que não seja a da lista
--     ("Consumível", "Reagente Uso Geral", "Exclusivo"...);
--   * toda troca registrada na auditoria em nome da migration levou a uma
--     categoria da lista e só mexeu em nome_item;
--   * a troca não é uma trava: um texto fora da lista continua gravável (a
--     lista é cobrada pelo formulário e pela importação, não pelo banco).
-- Só lê, exceto o último passo, revertido no ROLLBACK final.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $$
declare
  v_restantes text;
  v_erradas integer;
  v_insumo bigint;
begin
  with grafias(chave, categoria) as (
    values
      ('consumiveis', 'Consumíveis'), ('consumivel', 'Consumíveis'), ('material de consumo', 'Consumíveis'),
      ('reagente molecular', 'Reagente molecular'), ('reagentes moleculares', 'Reagente molecular'),
      ('reagente de biologia molecular', 'Reagente molecular'), ('reagentes de biologia molecular', 'Reagente molecular'),
      ('biologia molecular', 'Reagente molecular'),
      ('reagente de uso geral', 'Reagente de uso geral'), ('reagentes de uso geral', 'Reagente de uso geral'),
      ('reagente uso geral', 'Reagente de uso geral'), ('reagente geral', 'Reagente de uso geral'),
      ('reagentes gerais', 'Reagente de uso geral'), ('uso geral', 'Reagente de uso geral'),
      ('plastico', 'Plástico'), ('plasticos', 'Plástico'),
      ('epi', 'EPI'), ('epis', 'EPI'),
      ('equipamento de protecao individual', 'EPI'), ('equipamentos de protecao individual', 'EPI'),
      ('produto de limpeza', 'Produto de limpeza'), ('produtos de limpeza', 'Produto de limpeza'),
      ('material de limpeza', 'Produto de limpeza'), ('limpeza', 'Produto de limpeza'),
      ('exclusivos', 'Exclusivos'), ('exclusivo', 'Exclusivos')
  )
  select string_agg(distinct i.nome_item, '; ') into v_restantes
    from public.insumos i
    join grafias g
      on g.chave = btrim(regexp_replace(
           lower(translate(i.nome_item,
                           'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
                           'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')),
           '\s+', ' ', 'g'))
   where i.nome_item is distinct from g.categoria;
  if v_restantes is not null then
    raise exception '0193: grafias conhecidas que não foram trocadas pela da lista: %', v_restantes;
  end if;

  select count(*) into v_erradas
    from public.auditoria a
   where a.tabela = 'insumos' and a.usuario = 'migration 0193'
     and (a.acao <> 'update'
          or a.valor_novo->>'nome_item' not in ('Consumíveis', 'Reagente molecular', 'Reagente de uso geral',
                                                 'Plástico', 'EPI', 'Produto de limpeza', 'Exclusivos')
          or (a.valor_novo - 'nome_item') is distinct from (a.valor_anterior - 'nome_item'));
  if v_erradas > 0 then
    raise exception '0193: % registro(s) de auditoria da migration fora do esperado (só nome_item, só para a lista)', v_erradas;
  end if;

  -- sem trava no banco: texto fora da lista continua gravável
  insert into public.insumos (especificacao, unidade, ativo, nome_item)
  values ('TS-0193 insumo com categoria antiga', 'un', true, 'Categoria antiga fora da lista')
  returning id into v_insumo;
  if (select nome_item from public.insumos where id = v_insumo) <> 'Categoria antiga fora da lista' then
    raise exception '0193: o banco mudou um texto fora da lista';
  end if;
end $$;

select '0193_OK' as resultado;
rollback;
