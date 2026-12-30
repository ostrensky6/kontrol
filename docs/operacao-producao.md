# Kontrol - Operacao de Producao

## App em producao

- App: Kontrol
- URL primaria/canonica: https://kontrol-atgc.vercel.app
- Login administrador: `ostrensky@ufpr.br`
- Papel: `admin`
- Senha do usuario admin: armazenada no Supabase Auth / gerenciador de senhas, nao versionar.
- Autenticacao: o app protege as rotas por Supabase Auth e redireciona acessos nao autenticados para `/login`.

## Codigo

- Repositorio: https://github.com/ostrensky6/kontrol
- Conta GitHub: `ostrensky6`
- Branch de producao: `main`
- Baseline estavel pos-auditoria: `efa20f15205ea3d12b7bd9b0f72444d27561173a`
- Tag local do baseline: `baseline-producao-pos-auditoria-20260704`
- Referencia historica (julho/2026, nao e a main atual): main validada apos blindagem `1f03603c69c7915c5e702b0115525eaa71da80e1`.
- Main e versao que estao no ar: abrir `https://kontrol-atgc.vercel.app/api/versao`, que mostra versao, commit e migration esperada do deploy servido pelo endereco oficial. E a prova de qual release o alias serve; nao copiar o commit para este documento.
- Fluxo atual: deploy automatico pela integracao GitHub/Vercel do projeto `kontrol` na branch `main`.
- Antes de publicar, rode `npm run prod:check`.

### Ambiente local corrompido

Use este procedimento quando `node_modules` existir, mas comandos como
`npm run lint` ou `npm run test` falharem por nao encontrar binarios locais
como `eslint` ou `vitest`.

```powershell
Remove-Item node_modules -Recurse -Force
npm ci
npm ls eslint vitest next --depth=0
npm run lint
npm run test
```

Se `Remove-Item` falhar por arquivo em uso, feche servidores locais,
terminais e editores que possam estar mantendo handles abertos no projeto e
repita o procedimento.

## Hospedagem - Vercel

- Conta/time: `Gia`
- Team ID: `team_N5uHkBDu4hLjI9Yx2gmtpg4L`
- Scope: `giaufpr`
- Projeto oficial: `kontrol`
- Project ID: `prj_3l6QuGqsG63Lna4pTZ5Di1vV8RZc`
- Dashboard: https://vercel.com/giaufpr/kontrol
- Framework preset: Next.js (Turbopack, Next 16)
- Build command: padrao Next.js (`npm run build`)
- Output directory: padrao Next.js
- Production URL canonica: https://kontrol-atgc.vercel.app
- Dominio alternativo validado: https://kontrol-lac.vercel.app
- Commit validado em producao: `1f03603c69c7915c5e702b0115525eaa71da80e1`
- Status do commit validado: CI success, Vercel success, login e `/analises` validados em producao.
- Deploy: preferir merge/push em `main` para acionar a integracao GitHub/Vercel. Deploy manual pela CLI/API deve ser excecao controlada, com `VERCEL_TOKEN` definido no ambiente e sem colar tokens em chat/logs.
- Se o Node local falhar com erro de certificado do proxy, configure `NODE_EXTRA_CA_CERTS` para a cadeia corporativa/local. Evite `NODE_TLS_REJECT_UNAUTHORIZED=0`, salvo diagnostico pontual.
- Variaveis de ambiente configuradas e verificadas em producao (Production scope):
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY`
- `DATABASE_URL`/`POSTGRES_URL` nao sao obrigatorias no Vercel: o runtime Next.js usa Supabase HTTP/SSR e nao faz conexao PostgreSQL direta. Essas variaveis aparecem apenas em scripts operacionais/preflight/backup fora do runtime.

### Estado Vercel

- Variaveis de ambiente de producao configuradas no projeto `kontrol`.
- Supabase Auth deve manter Site URL/Redirect URLs para `https://kontrol-atgc.vercel.app`.
- Producao validada em `https://kontrol-atgc.vercel.app/login`.

## Banco de dados - Supabase producao

- Conta: `ostrensky6@gmail.com`
- Projeto: `estoque`
- Project ref: `gkcjzwfsnoknxgpsumxi`
- Regiao: `sa-east-1`
- API URL: https://gkcjzwfsnoknxgpsumxi.supabase.co
- Pooler IPv4:
  - Host: `aws-1-sa-east-1.pooler.supabase.com`
  - Porta: `5432`
  - User: `postgres.gkcjzwfsnoknxgpsumxi`
  - Database: `postgres`
- Chave anon/public: configurar como `NEXT_PUBLIC_SUPABASE_ANON_KEY` no host. Pode usar o formato novo `sb_publishable_...` (Settings -> API Keys -> Publishable key) ou o legacy anon JWT.
- Chave service/secret: configurar como `SUPABASE_SERVICE_ROLE_KEY` no host. Pode usar o formato novo `sb_secret_...` (Settings -> API Keys -> Secret keys) ou o legacy service_role JWT.
- Status CLI esperado: linkado com `supabase link --project-ref gkcjzwfsnoknxgpsumxi`.
- Historico de migrations em producao: conferir sempre com `psql` em `supabase_migrations.schema_migrations` antes de qualquer operacao (ver "Como aplicar uma migration" abaixo); nao assumir um intervalo fixo a partir da documentacao. `supabase migration list --linked` e `supabase db push` NAO servem enquanto a `0109` estiver registrada como `20260922185946`.
- Senha Postgres: armazenada no gerenciador de senhas. Nunca versionar.

Nota operacional (2026-07-05): `gkcjzwfsnoknxgpsumxi` e o Supabase atual
de producao do Kontrol no projeto Vercel `kontrol`. O ref legado
`hhxwdcwphitfxywbgtju` foi removido apos validacao de producao e nao deve ser
usado como alvo de producao, homologacao, migrations ou exemplos ativos.

### LEGADO / NAO USAR

- Project ref legado: `hhxwdcwphitfxywbgtju`
- API URL legada: https://hhxwdcwphitfxywbgtju.supabase.co
- Pooler user legado: `postgres.hhxwdcwphitfxywbgtju`
- Status: projeto legado apagado em 2026-07-05 apos validacao de producao.
- Manter apenas como referencia historica. Nao usar como producao, default, alvo esperado, homologacao ou exemplo ativo.

## Checklist operacional

1. Rode `npm run prod:check` antes de deploy ou de migration; ele bloqueia projeto Vercel errado, Supabase linkado no ref errado e migrations com prefixo duplicado.
2. Antes de features que dependam de schema novo, aplicar as migrations pendentes no Supabase producao (`gkcjzwfsnoknxgpsumxi`) pelo procedimento abaixo, **antes** do merge em `main`.
3. No projeto Vercel (`kontrol`), manter configurado:
   - `NEXT_PUBLIC_SUPABASE_URL=https://gkcjzwfsnoknxgpsumxi.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable key do Supabase>`
   - `SUPABASE_SERVICE_ROLE_KEY=<secret/service role key do Supabase>`
4. No Supabase Auth, manter Site URL/Redirect URLs para `https://kontrol-atgc.vercel.app`.
5. Para publicar, usar o fluxo GitHub/Vercel em `main`; `npm run prod:deploy` e API Vercel ficam para excecoes controladas.
6. Validar login admin, `/`, `/analises`, `/orcamento`, `/orcamento/demandas`, `/estoque`, `/compras`, `/governanca/privilegios`, `/usuarios`, `/auditoria` e `/governanca/backups`.
7. Depois de cada publicacao, conferir o que o dominio oficial serve:
   `npm run prod:rastreio -- --env-file G:\Aplicativos\Kontrol\.env.local`.
   Le `https://kontrol-atgc.vercel.app/api/versao`, compara o commit com
   `origin/main` e a migration esperada com a ultima registrada no banco, e
   sai com erro se algo divergir. Sem `--env-file`, confere so dominio e commit.

## Como aplicar uma migration em producao

Procedimento usado de fato desde a 0125 (26-27/09/2026). Cada migration so vai
para producao com autorizacao explicita do dono, na hora.

1. `npm run prod:check`.
2. Conferir o que ja esta aplicado, com `psql` pela porta **5432** do pooler
   (sessao; a 6543 e de transacao e nao serve para migration):
   `select version, name from supabase_migrations.schema_migrations order by version desc limit 10;`
3. Backup antes, em `D:\Dropbox\Aplicativos\Kontrol\HISTORICO\deploy-NNNN-AAAA-MM-DD`:
   `pg_dump -Fc` do banco e as definicoes atuais (`pg_get_functiondef`,
   `pg_get_viewdef`, grants) de tudo que a migration recria, ja no formato de
   rollback.
4. Ver o que falta: `npm run db:migration -- --situacao --env-file G:\Aplicativos\Kontrol\.env.local`.
5. Ensaiar e aplicar uma por vez com o script, que aplica **e registra na mesma
   transação** (se cair no meio, nada fica aplicado nem registrado), sempre em
   UTF8 e na porta 5432 (a 6543 do `.env.local` e trocada sozinha):
   - ensaio (termina em rollback): `npm run db:migration -- --arquivo supabase/migrations/NNNN_nome.sql --env-file G:\Aplicativos\Kontrol\.env.local --ensaio`
   - aplicar: o mesmo comando sem `--ensaio` e com `--log <pasta do backup>`, que guarda a saida sem a senha.
   - migration ja registrada: o script avisa e nao faz nada.
   - migration aplicada a mao e nao registrada (o caso antigo, antes do
     script): se ela e idempotente (`create or replace`) e o ensaio passa,
     aplicar pelo script de novo; se o ensaio falhar porque os objetos ja
     existem, conferir as definicoes (passo 6) e so entao usar `--somente-registrar`.
6. Conferir: definicoes iguais as testadas no banco local (md5 de
   `pg_get_functiondef`), nenhuma funcao com acento estragado (`chr(195)`), e os
   `supabase/tests/*.sql` da migration rodando em transacao revertida.
7. So entao fazer o merge do PR em `main` (a Vercel publica) e abrir as rotas
   principais.

Nunca usar `supabase db push` neste projeto enquanto o historico da `0109` nao
for conciliado.

## Migrations recentes (0141 em diante)

Uma linha por migration: o que ela muda e o teste que a valida no CI (job
`schema`). Conferir em producao com o passo 2 acima; nao assumir pela lista.

| Migration | O que muda | Teste |
|---|---|---|
| 0141 | Registro de erros do app (`erros_app`) e aviso por hora ao administrador | `registro_erros_0141.sql` |
| 0142 | Anexos de orcamento e de pedido interno pela permissao; proposta aprovada e cancelada volta a ser aprovavel | `anexos_proposta_cancelada_0142.sql` |
| 0143 | Entrada e saida por leitura de codigo de barras, desfazer e inventario por insumo | `leitura_codigo_barras_0143.sql` |
| 0144 | Inativar insumo sem apagar historico | `inativacao_insumos_0144.sql` e `inativacao_insumos_0144.test.mjs` |
| 0145 | Excluir insumo junto com o historico (cascata), com auditoria | `excluir_insumo_em_cascata_0145.sql` |
| 0146 | Seis funcoes (Laboratorio, Compra, Cadastro, Coordenador, Gestor, Administrador) | `seis_funcoes_0146.sql` |
| 0147 | Exclusao definitiva pela caixinha do modulo (Editar insumos, Corrigir estoque) e exclusao de lote | `exclusao_por_privilegio_0147.sql` |
| 0148 | Registro de leituras protegido; auditoria de contagens, conferencias e leituras apagadas | `registro_leituras_0148.sql` |
| 0151 | Base do catalogo de funcoes (aceita Supervisor, vinculos de projeto); nao muda o acesso de ninguem | `funcoes_base_0151.sql` |
| 0152 | Revisoes manuais de consumo, sem efeito no estoque | `consumo_manual_insumos_0152.sql` |
| 0157 | Consumo mensal calculado das saidas e consumo de referencia | `consumo_mensal_automatico_0157.sql` |
| 0158 | Avisos de manutencao e calibracao de equipamentos | `equipamentos_avisos_0158.sql` |
| 0159 | Validacao de reagentes alternativos da analise | `alternativas_validadas_0159.sql` |
| 0160 | Supervisor como funcao; Coordenador e Gestor so nos projetos ligados (vinculos semeados) | `supervisor_vinculos_0160.sql` |
| 0161 | Equipamento de parceiro cobrado por amostra | `equipamento_parceiro_0161.sql` |
| 0162 | Incidentes: registrar, avisar afetados e orientar | `incidentes_0162.sql` |
| 0163 | Falta e disputa de reservas entre planos | `disputa_reservas_0163.sql` |
| 0164 | Memoria de calculo da proposta emitida congelada | `ciclo_proposta_0164.sql` |
| 0165 | Proposta aprovada nao cria planejamento sozinha; Coordenador confirma | `plano_da_proposta_0122.sql` |
| 0166 | Leitura de compras (pedidos, itens, recebimentos) pela caixinha | `leitura_compras_0166.sql` |
| 0167 | Consumo mensal sem leitura desfeita; data do movimento em Brasilia; pedidos internos, leituras, codigos e inventario lidos pela caixinha; auditoria da estimativa manual e dos vinculos | `auditoria_banco_0167.sql` |
| 0168 | Solicitacao de compra completa (natureza, objetivo, caracteristicas, exigencia tecnica, exclusividade, outros fornecedores) e sinonimos do insumo; so acrescenta colunas | `solicitacao_0168.sql` |
| 0169 | Aprovacao por competencia: coordenador do projeto (Supervisao sem projeto, Admin substituto), coordenacao do laboratorio para material de consumo de laboratorio, envio trava sem coordenador; cria `coordenacoes_area` e semeia Genetica, LAPOA, LHM, LQA e Campo | `aprovacao_competencia_0169.sql` |
| 0170 | Caminho unico e entrega antes do pagamento: compra ligada aprovada junto com o pedido interno; pedido so vai a pagamento com materiais recebidos ou servico confirmado (diaria antes), excecao so com acordo registrado; novas colunas de entrega e excecao em `pedidos_internos` | `caminho_unico_pagamento_0170.sql` |
| 0171 | Tres orcamentos: cria `pedidos_internos_cotacoes` (fornecedor, valor, prazo, validade, documento, escolhido); "Cotacoes recebidas" exige 3 fornecedores diferentes; aprovacao final exige orcamento escolhido (fora do menor valor, com justificativa); fornecedor escolhido vai para a compra ligada | `tres_orcamentos_0171.sql` |
| 0172 | Ciclo do dia 10 e urgencia: `pedidos_internos.ciclo_pagamento` gravado na ultima aprovacao de coordenacao (ate o dia 10, sabado/domingo vao para a segunda: ciclo do mes; depois, o seguinte; horario de Brasilia; feriados fora da conta); urgencia alta/critica fura o ciclo e exige `urgencia_justificativa` no envio; preenche o ciclo dos pedidos ja aprovados | `ciclo_dia_10_0172.sql` |
| 0173 | Avisos em cada passagem (D8): tabela `responsaveis_compras` (administrativo e pagamento, com substituto; liga Nathieli se houver exatamente uma usuaria ativa com esse nome; so o Administrador troca, em Cadastros > Responsaveis); `avisar_passagem_etapa` avisa quem age em cada status do pedido interno (coordenador, laboratorio, responsavel do administrativo ou, sem ele, o Administrador; responsavel do pagamento; solicitante nos marcos); aviso de laboratorio aprovado e de entrega registrada; compra ligada ao pedido nao avisa "aguardando aprovacao"; `aguardando_voce` por competencia (novas chaves pedidos_laboratorio, pedidos_administrativo, pedidos_compras, pedidos_pagamento). O app manda o e-mail logo apos cada acao, alem do envio diario | `avisos_etapas_0173.sql` |
| 0174 | Controlados e laboratorio dono (D9, D10): `insumos.controlado` (marca clorofórmio e acetona pelo nome; o NOTICE lista quais) e `insumos.laboratorio_id`; cria os locais Almoxarifado geral e Almoxarifado do LGA se faltarem; pedido com item controlado exige projeto, fonte FUNPAR na autorizacao, nao fecha compra direta e so e encaminhado a FUNPAR; compra avulsa com item controlado nao e aprovada; tabela `previsao_equipamentos` (prioridade 1 a 3, patrimonio de, ligacao ao pedido, situacao acompanha o pedido) | `controlados_previsao_0174.sql` |
| 0175 | Devolucao sem perder aprovacoes (D5): a validacao do coordenador guarda projeto, justificativa e valor (`validacao_*` em `pedidos_internos`); `reenviar_pedido_interno` devolve o pedido ajustado direto para "validado" quando os tres nao mudaram (aprovacao do laboratorio vale se ja tinha sido dada) e para validacao quando algo mudou; `reenvio_mantem_aprovacoes` explica na tela; aviso do laboratorio nao repete quando ele ja aprovou. Pedidos ja validados recebem a foto com os valores de hoje (NOTICE) | `devolucao_mantem_aprovacoes_0175.sql` |
| 0176 | Trava do ciclo seguinte (decisao de 09/11): pedido aprovado depois do prazo do dia 10 nao sai de "validado" para compras antes do dia 1 do mes do ciclo (gatilho `pedidos_internos_travar_ciclo`); urgencia alta ou critica com justificativa fura; urgencia so muda em rascunho ou ajuste; "Aguardando voce" esconde o pedido travado; avisos dizem quando a formalizacao abre e a rotina `kontrol-ciclo-aberto` (pg_cron, dia 1 as 10:00 UTC) avisa o administrativo. NOTICE com quantos pedidos validados aguardam o ciclo | `trava_ciclo_0176.sql` |
| 0177 | Devolucao com objeto diferente (ajuste da D5 em 10/11): a foto da validacao guarda tambem a marca dos itens (`pedidos_internos.validacao_itens`: insumo, tipo, especificacao, modelo, volume, caracteristicas, exigencia tecnica, quantidade e unidade); no reenvio, item, quantidade ou especificacao diferente passa de novo pelo coordenador mesmo com o valor igual; pedido ja devolvido antes da 0177 (sem a marca) tambem passa. A mensagem da trava do ciclo seguinte passa a dizer "ciclo de compras" (a coluna `ciclo_pagamento` mantem o nome). NOTICE com quantos pedidos validados receberam a marca | `devolucao_objeto_diferente_0177.sql` |
| 0178 | Disputa de reservas sem o Gestor (decisao de 10/11): decidem a disputa (transferir ou negar) so Coordenador, Supervisor e Administrador, pela funcao privada `kontrol_private.pode_decidir_disputa_reserva()`; o Gestor continua identificando a falta e pedindo a reserva (`pedir_reserva_de_outro_plano` nao muda). `decidir_disputa_reserva` e recriada com o corpo da 0163 e a checagem trocada; ligacao ao projeto do plano que cede, travas, avisos e auditoria nao mudam. Nenhuma tabela, coluna, politica ou gatilho muda; decisoes ja registradas ficam como estao | `disputa_sem_gestor_0178.sql` |
| 0179 | Catalogo de custos ligado aos cadastros (decisao 5 de 11/11): colunas anulaveis `insumo_id` (so MC, valor por embalagem ou por unidade) e `tecnico_id` (so PE, por mes ou por hora) em `orcamento_projeto_catalogo`; ligar e desfazer so por `catalogo_projeto_vincular` ("Modelos e catalogos"; pessoal exige tambem "Ver salario"); o cadastro manda no valor do item ligado (ao ligar e quando o insumo ou o tecnico muda; cadastro com custo zero nao substitui), com historico (`vinculo_cadastro`, `valor_cadastro`); item ligado nao aprende o valor digitado na revisao nem na planilha (acao `cadastro`); leitura por `orcamento_projeto_catalogo_vinculos()` sem valores. Nenhum item nasce ligado; linhas de orcamento e propostas nao mudam | `catalogo_vinculo_cadastros_0179.sql` |
| 0180 | Funcao Administrativo (13/11, pedido do Antonio): chave `administrativo` nos CHECKs de `perfis`, `usuarios_pre_aprovados` e `permissoes_categorias`, nivel 0, categoria com caixinhas de organizacao, planejamento, compras e financeiro (sem usuarios, privilegios e backups); `responsavel_compras` passa a cair na primeira pessoa ativa com a funcao Administrativo quando nao ha responsavel nem substituto ativos (antes: NULL, avisos ao Administrador). Remover usuario guardando historico: colunas anulaveis `perfis.removido_em` e `removido_por`, CHECK removido => suspenso. Ninguem muda de funcao | `funcao_administrativo_0180.sql` |
| 0181 | Repor desconta a leitura desfeita (auditoria de 16/11, item 4): `v_previsao_suprimentos` e recriada com a mesma definicao (0132 com o filtro de ativo da 0144), mudando so o bloco do consumo da janela: a devolucao de motivo `leitura desfeita: abertura de embalagem` (0143) abate a saida, na mesma unidade, e o consumo nunca fica negativo, como o consumo mensal da ficha (0167). Colunas, ordem, tipos, `security_invoker` e permissoes nao mudam; `v_alertas_estoque` le a view e reflete a conta nova. Nenhuma tabela, dado, politica, gatilho ou funcao muda | `previsao_leitura_desfeita_0181.sql` |
| 0182 | Compra unica (auditoria de 16/11, item 10, proposta 2): fechar o pedido com o fornecedor (`compra_fechada`) marca a compra ligada como enviada na mesma transacao, com o evento na linha do tempo, e calcula a previsao de entrega (prazo do orcamento escolhido; sem ele, a conta do "Marcar enviado"). So acrescenta a funcao `kontrol_private.enviar_compra_ligada()` e o gatilho `pedidos_internos_enviar_compra_ligada`, no molde da 0170. Nenhuma tabela, coluna, dado, politica ou funcao existente muda; compras antigas nao sao acertadas; encaminhar a instituicao nao envia a compra | `compra_enviada_com_o_pedido_0182.sql` |
| 0183 | Urgencia do pedido definida so por quem tem a permissao (relatorio de ajustes de Compras de 17/11, ajuste 2): permissao nova `pedido.urgencia` ("Definir urgencia do pedido"), marcada para a funcao Administrativo; colunas anulaveis `urgencia_definida_por` e `urgencia_definida_em` em `pedidos_internos`; gatilho `pedidos_internos_proteger_urgencia` recusa urgencia e justificativa de urgencia gravadas direto por quem usa o app (na criacao e depois); funcao `definir_urgencia_pedido_interno` exige a permissao, pede justificativa para Alta ou Critica, grava quem definiu e o evento, e refaz o ciclo so enquanto o pedido espera em "validado". Pedido gerado pelo planejamento sem saldo nasce com a justificativa escrita. Nenhuma funcao, gatilho, politica ou dado existente muda; pedidos antigos nao sao acertados | `urgencia_por_permissao_0183.sql` |
| 0184 | Conduzir a compra inteira (24/11, pedido do Antonio): caixinha nova `compras.conduzir`; quem a tem age como substituto em cada etapa do pedido (envia sem coordenador indicado, aprova no lugar do coordenador do projeto e da coordenacao do laboratorio, da a aprovacao final do proprio pedido e segue antes do ciclo do dia 10, com evento na linha do tempo). Funcao Compra passa a ter todas as caixinhas de Compras. Recria `exigir_competencia_pedido`, `decidir_coordenacao_laboratorio`, `travar_ciclo_seguinte` e `pode_decidir_proprio_pedido` com o mesmo corpo e a caixinha nos pontos de substituicao; cria `kontrol_private.conduz_compra()`. Nenhuma tabela, coluna, dado, politica ou gatilho e apagado | `conduzir_compra_inteira_0184.sql` |
| 0185 | Aguardando voce de quem conduz a compra inteira (25/11, pedido do Antonio: "nada pode travar administrador"): `public.aguardando_voce()` mostra o pedido travado no ciclo seguinte a quem tem `compras.conduzir` (o Administrador tem todas as caixinhas), e as filas de Compras e pagamento aparecem tambem para quem conduz. Recria so essa funcao de leitura, com o mesmo corpo da 0176. Nenhuma tabela, coluna, dado, politica ou gatilho e apagado | `aguardando_voce_quem_conduz_0185.sql` |
| 0186 | Reprovar e apagar pedido (27/11, processo da Rafaela): `reprovar_pedido_interno` encerra o pedido com o motivo e avisa quem pediu; `excluir_pedido_interno` apaga o pedido em qualquer etapa (itens, documentos, orcamentos e a compra ligada), menos quando ja chegou material no estoque. So funcoes novas | `reprovar_apagar_pedido_0186.sql` |
| 0187 | Campos do insumo com os nomes da planilha de compras (27/11). Nenhum dado apagado | `insumo_campos_planilha_0187.sql` |
| 0188 | Ordem nova das aprovacoes (27/11, Antonio e Rafaela): pedidos novos (`fluxo` 2) passam por laboratorio ou campo, financeiro (funcao Administrativo, escolhe a fonte em `fontes_recurso`) e coordenador do projeto; `enviar_pedido_interno` e `decidir_aprovacao_pedido`; devolver volta para quem devolveu. Pedidos antigos seguem no fluxo 1 | `nova_ordem_aprovacoes_0188.sql` |
| 0189 | Cotacao depois do financeiro (28/11, relatorio da Rafaela e decisao do Antonio): o pedido vai so com o orcamento previo; o financeiro aprova e o pedido vai para `aguardando_cotacao`, em que quem pediu registra 3 orcamentos de fornecedores diferentes, cada um com o documento, e envia (`enviar_cotacao_pedido`; sem escolha, fica o de menor valor); o coordenador do projeto aprova por ultimo vendo os 3. Recria 11 funcoes do fluxo 2, as 3 politicas dos orcamentos do solicitante e o CHECK de status (acrescenta `aguardando_cotacao`). Nenhuma tabela, coluna ou dado e apagado | `nova_ordem_aprovacoes_0188.sql` (cobre 0188 e 0189) |
| 0190 | Cotacao depois do coordenador do projeto (01/12, ordem da Rafaela, pedido do Antonio): laboratorio ou campo, financeiro (fonte) e coordenador do projeto aprovam; depois quem pediu faz a cotacao (`aguardando_cotacao`) e a envia ao financeiro, que confere em `aguardando_conferencia` (status novo), pode trocar o escolhido, devolver a cotacao (volta a quem pediu, com as tres aprovacoes mantidas) ou liberar a compra, que nasce aprovada e define o ciclo. Acrescenta as colunas `cotacao_conferida_em` e `cotacao_conferida_por` e o status no CHECK; recria as funcoes do fluxo 2. Pedido que estava na cotacao sem a aprovacao do projeto passa para `aguardando_projeto` (orcamentos mantidos); pedido que ja enviou a cotacao na ordem da 0189 vai direto a conferencia depois do projeto. Nada e apagado | `nova_ordem_aprovacoes_0188.sql` (cobre 0188 a 0190) |
| 0191 | Fechamento da compra so do financeiro (relatorio da Rafaela de 02/12, ajustes 6 e 7; decisao do Antonio em 03/12): do `aprovado_para_compra` a `compra_concluida` (registrar compra feita, direto ou pela instituicao; aguardar pagamento; excecao de pagamento; concluir), so passa o financeiro (funcao Administrativo e os responsaveis das etapas administrativo e pagamento) ou, na ausencia, o Administrador e quem tem "Conduzir a compra inteira"; antes bastava "Aprovar pedidos". Cria `financeiro_compras`, `pode_fechar_compra` e `recusa_fechamento_compra`; recria `exigir_competencia_pedido`, `registrar_excecao_pagamento`, `aprovadores_pedido_interno` (chave `fechamento`), `exigir_funpar_pedido` e `avisar_passagem_etapa` (textos do botao "Registrar compra feita"). Nenhuma tabela, coluna ou dado muda | `fechamento_financeiro_0191.sql` |
| 0192 | Tipo de embalagem do insumo (relatorio da Rafaela de 14/12, decisao do Antonio em 15/12): `insumos.tipo_embalagem` (frasco, pacote, caixa, kit, unidade, galao, saco, rolo, tubo, ampola, fardo, cartela, lata; vazio = "embalagem"); `rotulo_tipo_embalagem`; `v_estoque_saldo` (coluna nova `tipo_embalagem` no fim) e `v_planejamento_compromissos_estoque` escrevem "pacote(s) de 200 Un" em vez de "frasco(s) de"; mensagens de `lote_do_recebimento` e `receber_item_compra_formal`. Nenhum dado alterado; sem tipo escolhido o texto passa a "embalagem(ns) de" | `tipo_embalagem_0192.sql` |
| 0193 | Categoria curta do insumo na lista fixa (mesmo relatorio): regrava `insumos.nome_item` na grafia da lista (Consumiveis, Reagente molecular, Reagente de uso geral, Plastico, EPI, Produto de limpeza, Exclusivos), sem diferenciar maiusculas, acentos ou espacos. Texto sem equivalente fica como esta. Cada troca fica na auditoria como `migration 0193`. Sem CHECK | `categorias_curtas_0193.sql` |
| 0194 | Projeto da verba (mesmo relatorio): `pedidos_internos` ganha `projeto_solicitado_id`, `projeto_verba_definido_em` e `projeto_verba_definido_por`; `decidir_aprovacao_pedido` le `p_dados->>'projeto_verba_id'` na vez do financeiro e troca o projeto do pedido no mesmo UPDATE do status (a aprovacao seguinte e o aviso vao para o coordenador do projeto escolhido; `coordenador_projeto_nome/email`, `validacao_projeto_id` e a compra formal ja ligada acompanham). Sem a chave, nada muda. Gatilho `pedidos_internos_guardar_projeto_verba`: as colunas novas so mudam pela RPC | `projeto_verba_0194.sql` |
| 0195 | Correcao da 0194: tira a chave estrangeira de `pedidos_internos.projeto_solicitado_id` (com duas chaves para `projetos` a API recusava a leitura dos pedidos com PGRST201); a coluna e os dados ficam, e um gatilho em `projetos` limpa a coluna quando o projeto e apagado | `projeto_solicitado_sem_ligacao_0195.sql` |
| 0201 | Apagar o historico de compras, tudo ou um periodo (29/12, pedido do Antonio): tabela nova `compras_limpezas` (quem, quando, motivo, periodo, resumo e a copia em jsonb de tudo o que saiu; leitura so do Administrador, gravacao so pela funcao); `previa_historico_compras()` lista os processos (pedido, compra ligada e compra de pendencia); `apagar_historico_compras()` copia e apaga os processos inteiros que a tela mostrou, recusa o que esta em andamento sem a opcao marcada e nao avisa quem pediu. Lotes, saldo, movimentacoes e custos do estoque nao mudam. Os arquivos dos documentos ficam no Storage e a copia guarda o caminho. So objetos novos: aplicar nao apaga nada. O rollback que remove `compras_limpezas` leva as copias embora: exportar antes | `apagar_historico_compras_0201.sql` |
| 0202 | Resposta do cliente pelo link da proposta (29/12, etapa 3 do plano dos Orcamentos): tabela nova `orcamento_respostas_cliente` (pedido de ajuste ou recusa; le quem le a proposta, grava so a funcao); `responder_orcamento_publico()` grava, registra no historico e avisa a coordenacao e quem mandou o link, com limite de 10 respostas por link; `ler_orcamento_publico()` devolve tambem a ultima resposta. A situacao da proposta nao muda sozinha: a equipe registra a recusa ou emite a nova versao. So objetos novos e uma funcao recriada: nenhum dado existente muda. Rollback: recriar `ler_orcamento_publico` sem `resposta` e remover a funcao nova; a tabela pode ficar | `resposta_cliente_link_0202.sql` |
| 0203 | O que sobrou da auditoria de 29/12: (1) dezessete funcoes, sete visoes e cinco datas padrao de estoque, compras e orcamentos deixam de usar `current_date` (dia de Londres, vira as 21h) e seguem o dia de Brasilia; a reserva de equipamento tambem e comparada pelo dia de Brasilia; (2) nove funcoes SECURITY DEFINER fecham para `anon` (fica so `aprovar_orcamento_publico`); (3) `reabrir_revisao_custos_laboratorio()` devolve para edicao o custo de laboratorio marcado como revisado, com registro no historico; com proposta aprovada, so junto da reformulacao aberta nos custos de projeto. Nenhum dado muda. Rollback no cabecalho da migration. Aplicar antes de publicar a versao: o botao "Reabrir revisao" depende da funcao | `datas_brasilia_e_reabrir_laboratorio_0203.sql` |
| 0204 | Respostas do Antonio de 30/12: (1) receitas: material do gel dividido por 19 amostras e agarose 0,6 g ligada ao cadastro, DNeasy uma vez por amostra nas receitas Illumina, alcool absoluto 1 L = 1.000 mL, incubacao 2% e microplaca K4-9615 em um cadastro so (o repetido fica inativo); (2) `proposta_signatarios` (quem assina, com cargo e registro); (3) numero corrido das propostas a partir do parametro `proposta_numero_inicial` (106): `106/2026`, `106/2026-v2`; (4) LGPD no texto padrao de confidencialidade; (5) `excluir_orcamento()` e `situacao_exclusao_orcamentos()`: apaga o orcamento com copia em `orcamentos_excluidos`; proposta que ja foi ao cliente so por quem esta em `kontrol_private.orcamentos_exclusao_autorizados`; planejamento aberto segura; (6) IA "Resumir o projeto" ligada; (7) `erros_app.situacao` (erro, aviso, resolvido): so erro aparece na tela e avisa o administrador. Rollback no cabecalho da migration | `respostas_receitas_propostas_0204.sql` |

Os numeros 0149, 0150 e 0153 a 0156 nao existem: foram reservados no pacote de
evolucao e nao viraram migration. Nao e falta. `npm run db:migration -- --situacao`
avisa se algum arquivo que existe no repositorio ficou sem registro no meio da fila.

As seis funcoes e a exclusao estao explicadas para quem usa em
`docs/funcoes-e-exclusao.md`.

## Backup e recuperacao

O que roda sozinho (tarefa "Kontrol - Backup banco nuvem", 00:30 e 12:30, no
computador do laboratorio; instalar com `scripts/install-windows-backup-tasks.ps1`):

1. `pg_dump` do banco da nuvem em `D:\Dropbox\Aplicativos\Kontrol\BD`
   (30 dias, mais os dias 1 e 15 de cada mes para sempre).
2. Copia dos arquivos do Storage (anexos, assinaturas) em
   `D:\Dropbox\Aplicativos\Kontrol\ARQUIVOS`, 14 copias. O `pg_dump` leva so a
   lista dos arquivos; sem esta copia, os anexos voltariam quebrados. Precisa de
   `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` da nuvem no
   `.env.local` da pasta principal e do Node instalado.
3. Cada execucao (boa ou com falha) fica em `public.backups_execucoes` (0134).

Alerta: todo dia as 8h (Brasilia) o banco confere o registro. Se o ultimo
backup bom do banco ou dos arquivos tiver mais de 26 horas, ou se houve falha
nas ultimas 24 horas, os administradores recebem aviso em Notificacoes. Pega
tambem o computador desligado e a tarefa parada.

Ensaio de restauracao (uma vez por mes e depois de mudanca grande no banco):
`npm run backup:ensaio` restaura o backup mais recente num banco descartavel do
Supabase local (Docker), confere tabelas, historico de migrations e contagens,
mede o tempo e grava o relatorio em `D:\Dropbox\Aplicativos\Kontrol\HISTORICO\ensaios`.
Nao toca a producao. Resultado "OK" = o backup volta inteiro.

Recuperacao de verdade (incidente): 1) parar o uso do app; 2) escolher o backup
(o ultimo "OK" do ensaio); 3) backup do estado atual antes de qualquer coisa;
4) restaurar com `pg_restore --clean --if-exists --no-owner --no-privileges` no
banco alvo (ou num projeto Supabase novo, apontando a Vercel para ele); 5)
reenviar os arquivos da copia de `ARQUIVOS` para os mesmos buckets e caminhos;
6) `npm run db:migration -- --situacao` e o passo 6 da secao anterior; 7) abrir
as rotas do checklist. So com autorizacao explicita do dono.

## Observacoes de seguranca

- Nao registrar senha Postgres, senha de usuario ou `service_role` em arquivos versionados.
- Se algum segredo tiver sido colado em chat, issue, commit ou documento, rotacionar no Supabase e atualizar as variaveis do host.
- A conta Supabase correta de producao e `ostrensky6@gmail.com`; nao misturar com a conta dos projetos BioLog/WaiOra.
