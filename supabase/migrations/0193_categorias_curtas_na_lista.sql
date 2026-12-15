-- 0193 — Categoria curta do insumo ligada à lista fixa.
--
-- Relatório de Ajustes do App Kontrol (homologação de 14/12/2026, preparado
-- pela Rafaela) e áudios enviados por Antonio em 15/12/2026: a categoria curta
-- (campo "Natureza/Rubrica", coluna insumos.nome_item) era texto livre; cada
-- pessoa escrevia de um jeito e, na compra, o insumo só aparecia para quem
-- procurasse aquela grafia. A lista passou a ser fixa, confirmada por Antonio
-- em 15/12/2026:
--   Consumíveis, Reagente molecular, Reagente de uso geral, Plástico, EPI,
--   Produto de limpeza, Exclusivos.
--
-- O que esta migration faz: troca a grafia já gravada pela grafia da lista
-- ("Consumível" → "Consumíveis", "Reagente Uso Geral" → "Reagente de uso
-- geral", "Exclusivo" → "Exclusivos"...), sem diferenciar maiúsculas, acentos
-- ou espaços. As grafias aceitas são as mesmas de
-- src/lib/cadastros/categorias-curtas.ts (APELIDOS_CATEGORIA_CURTA).
--
-- O que não casa com nenhuma grafia conhecida FICA COMO ESTÁ: nada é apagado
-- nem adivinhado. O formulário mostra esse texto como "fora da lista" até
-- alguém escolher uma categoria. A migration avisa (NOTICE) quantos ficaram.
--
-- Sem restrição no banco (CHECK): a lista é cobrada pelo formulário e pela
-- importação; um texto antigo fora da lista não pode travar a edição do
-- insumo por outro motivo.
--
-- No backup de produção de 15/12/2026: 44 insumos; 42 com categoria, todas com
-- grafia conhecida (Plástico 16, Consumível 14, Exclusivo 6, Reagente Uso
-- Geral 4, Reagente Molecular 2); 2 sem categoria.
--
-- Não destrutiva: só muda o texto de nome_item nos insumos cuja grafia tem
-- equivalente na lista. Cada troca fica na auditoria (aud_insumos), com o
-- valor anterior, em nome de "migration 0193".
--
-- Rollback: os valores anteriores estão na auditoria
--   (tabela = 'insumos', usuario = 'migration 0193', valor_anterior->>'nome_item')
--   e no backup do deploy; basta regravar nome_item a partir deles.

begin;

set local lock_timeout = '5s';
set local statement_timeout = '120s';

do $$
begin
  if to_regprocedure('public.rotulo_tipo_embalagem(text)') is null then
    raise exception '0193: requer a migration 0192';
  end if;
end $$;

-- quem aparece na auditoria das trocas
select set_config('app.usuario', 'migration 0193', true);

do $$
declare
  v_trocados integer;
  v_fora integer;
  v_exemplos text;
begin
  with grafias(chave, categoria) as (
    values
      ('consumiveis', 'Consumíveis'),
      ('consumivel', 'Consumíveis'),
      ('material de consumo', 'Consumíveis'),
      ('reagente molecular', 'Reagente molecular'),
      ('reagentes moleculares', 'Reagente molecular'),
      ('reagente de biologia molecular', 'Reagente molecular'),
      ('reagentes de biologia molecular', 'Reagente molecular'),
      ('biologia molecular', 'Reagente molecular'),
      ('reagente de uso geral', 'Reagente de uso geral'),
      ('reagentes de uso geral', 'Reagente de uso geral'),
      ('reagente uso geral', 'Reagente de uso geral'),
      ('reagente geral', 'Reagente de uso geral'),
      ('reagentes gerais', 'Reagente de uso geral'),
      ('uso geral', 'Reagente de uso geral'),
      ('plastico', 'Plástico'),
      ('plasticos', 'Plástico'),
      ('epi', 'EPI'),
      ('epis', 'EPI'),
      ('equipamento de protecao individual', 'EPI'),
      ('equipamentos de protecao individual', 'EPI'),
      ('produto de limpeza', 'Produto de limpeza'),
      ('produtos de limpeza', 'Produto de limpeza'),
      ('material de limpeza', 'Produto de limpeza'),
      ('limpeza', 'Produto de limpeza'),
      ('exclusivos', 'Exclusivos'),
      ('exclusivo', 'Exclusivos')
  ),
  -- mesma chave do app: sem acento, minúsculas, espaços únicos, sem espaço nas pontas
  chaves as (
    select i.id,
           btrim(regexp_replace(
             lower(translate(i.nome_item,
                             'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
                             'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')),
             '\s+', ' ', 'g')) as chave
      from public.insumos i
     where nullif(btrim(i.nome_item), '') is not null
  ),
  trocas as (
    update public.insumos i
       set nome_item = g.categoria
      from chaves c
      join grafias g on g.chave = c.chave
     where i.id = c.id
       and i.nome_item is distinct from g.categoria
    returning i.id
  )
  select count(*) into v_trocados from trocas;

  select count(*), string_agg(distinct nome_item, '; ' order by nome_item)
    into v_fora, v_exemplos
    from public.insumos
   where nullif(btrim(nome_item), '') is not null
     and nome_item not in ('Consumíveis', 'Reagente molecular', 'Reagente de uso geral', 'Plástico',
                           'EPI', 'Produto de limpeza', 'Exclusivos');

  raise notice '0193: % insumo(s) com a categoria regravada na grafia da lista.', v_trocados;
  if v_fora > 0 then
    raise notice '0193: % insumo(s) com categoria fora da lista, mantida como estava: %', v_fora, left(v_exemplos, 500);
  else
    raise notice '0193: nenhum insumo ficou com categoria fora da lista.';
  end if;
end $$;

commit;
