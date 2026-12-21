# Claude · DataGroup

Sistema interno que substitui a planilha de controle de clientes fechados da operação Claude: registra a proposta de cada cliente, invoices, custo e resultado, e monta propostas (Calculadora e Omnis). Ao entrar, o sistema abre em **Clientes**.

> **Status:** 🟢 v0.2 — cálculos idênticos à planilha **CLAUDE DATAGROUP 2026** (289 valores conferidos, 0 divergências).

---

## ✨ Funcionalidades

| Área | O que faz |
|---|---|
| **Login** | Apenas o e-mail. Só entra quem tem `@datagroup.global`. Depois do primeiro acesso a sessão dura **1 ano** (login automático). |
| **Planilha** | Todas as colunas **A → AJ** em **tela inteira** (com modo *Tela cheia*), **editáveis como no Excel/Sheets**: duplo clique, Enter ou digitar para editar; Enter/Tab salva; setas navegam; Delete limpa e volta à fórmula. Cada alteração **recalcula na hora** (N, T, AC, totais) e é salva automaticamente, com registro no histórico do contrato. Colunas calculadas (N, T, AC, AD, AE, AF) não são editáveis. Seção **Atualização**, filtros e exportação CSV. Valores digitados à mão aparecem em amarelo. |
| **Clientes** | Lista em **tela inteira** (cabeçalho e total fixos): assinatura, modalidade, quantidade, valor anual, total licença, resultado (margem no tooltip), saldo a receber, vigência em dias e status de faturamento/licenças. Cadastro com prévia do cálculo ao vivo; cada cliente pode ter vários contratos e **atualizações** (aditivos de licenças). |
| **Atualizar contrato** | Gera uma nova versão no histórico (motivo, autor, data, anexo) e recalcula tudo. |
| **Financeiro** | Parcelas, valor por parcela, recebimentos (botão *Recebimento*), saldo a receber e situação financeira. |
| **Invoices e anexos** | Invoices para conferir o custo previsto (coluna R) e anexos de propostas, com download autenticado. |
| **Calculadora** | Simulador de proposta de licenças de IA (Claude Team Standard/Premium, ChatGPT Business), abas **Mensal** e **Anual** (= mensal × 12) — réplica de `Calculadora_De_Licencas.xlsx`. Preencher só os campos **laranja** (quantidade e valor unitário); custo dólar, valor do dólar, valor unit., IOF e custo licença vêm com o padrão da planilha e podem ser editados (↺ volta à fórmula). Valor total cliente, valor líquido e resultado são automáticos; a margem é só sobre as licenças (o suporte não entra). Indicadores: valor total cliente, suporte e a soma dos dois. O **suporte mensal** é automático pela quantidade de licenças (5–10: R$ 490 · 11–20: R$ 990 · 21–40: R$ 1.500 · 41–50: R$ 2.800 · 51+: R$ 4.500), mas o campo é **editável**: o valor digitado prevalece no total e na proposta (no anual, × 12), e o botão *Automático* (↺) volta à faixa. **Pro rata (só na aba Anual):** o quadradinho abaixo do *Valor total cliente* abre o cálculo da cobrança proporcional até a próxima fatura — a mesma conta da Anthropic (Stripe): valor do ano × tempo que falta até a renovação ÷ 12 meses, contado até o segundo e arredondado no total de cada licença. O resumo mostra, por licença, o **preço na Anthropic** (coluna *Valor unitário em reais*, sem IOF: Standard R$ 110, Premium R$ 550) e o **preço ao cliente** (com o nosso lucro); embaixo, **Total Anthropic — nós pagamos hoje**, **Total a pagar hoje — cliente** (licenças + suporte, que é só do cliente) e a **diferença** (lucro bruto, antes de impostos e IOF). *Pelas datas*: data da próxima fatura e da compra (hoje por padrão), com horários opcionais; sem horários a conta é por dias inteiros e mostra a faixa em que o valor da Anthropic vai cair. Os campos de data e horário são de digitação livre: só números (dd/mm/aaaa e hh:mm:ss — barras e dois-pontos entram sozinhos), aceita colar a data como aparece na Anthropic ("28 de out. de 2027"), botão de calendário, atalhos *Hoje* e *Agora*, botão para limpar o horário, dia da semana por extenso embaixo e aviso em vermelho para data/horário inválido. *Igual à Anthropic*: digita-se o "Total a pagar hoje" da tela da Anthropic (o valor cheio vem automático da calculadora, mas pode ser digitado) e a mesma proporção é aplicada aos valores do cliente, batendo no centavo. **Descobrir o horário da renovação:** como a Anthropic conta até o segundo, o valor dela cai com o tempo (~R$ 0,75/hora em 5 Standard); com o valor que ela mostrou + o dia e a hora em que foi visto (preenchida com "agora" ao digitar o valor), o sistema calcula a data e a **hora exata da renovação** da assinatura (± ~24 s) e avisa se a data da próxima fatura digitada estiver errada (botão *Corrigir e usar*). *Usar nas datas* leva o horário para *Pelas datas*; daí em diante, com o horário da compra (*Agora*), a simulação bate com a Anthropic no centavo. A data/hora da renovação fica salva no navegador. Tabelas de apoio com botão *Usar*. Ferramenta de simulação — não grava nada no banco. |
| **Omnis** | Página própria no menu (abaixo de Calculadora): proposta **"Omnis: a IA que trabalha na operação"** (réplica da *Proposta Omnis para Unimed*). Digita-se a **quantidade de usuários** (até 3 opções; padrão 300 e 600): o **preço por usuário sai da tabela de faixas** (até 15: R$ 300 · 16–30: R$ 250 · 31–50: R$ 200 · 51–100: R$ 150 · 101–300: R$ 115 · 301–600: R$ 99 · acima de 600: R$ 89) e a mensalidade, os 12 meses e a franquia de 300 créditos por usuário vão direto para a proposta. **Condição especial:** todos os preços são editáveis — a tabela de faixas (fica **minimizada** por padrão, mostrando só as faixas em uso e o selo "editada" quando mudou; *Mostrar tabela*/*Minimizar* abre e fecha e a escolha fica salva; vale para todas as opções da proposta; *Restaurar tabela padrão* desfaz) e o preço de cada opção (prevalece sobre a tabela; ↺ volta). **Serviço opcional AI Solutions Architect:** aparece em cada opção, abaixo da Franquia de IA, marcado como serviço opcional e fora da mensalidade/12 meses; padrão R$ 1.500,00 por mês, com valor e cobrança (por mês ou valor único) editáveis e uma caixa para excluí-lo da proposta. O **nome do cliente** substitui "Unimed" em toda a proposta (com artigo a/o e o termo genérico — "cooperativa", "banco"…). **Pesquisa com IA:** cada usuário cadastra a **sua chave da API do Claude** (testada e guardada criptografada); na tela de casos de uso há **um único campo** ("O que a IA deve procurar sobre a empresa?", opcional) e o botão de pesquisa: o Claude pesquisa a empresa na web priorizando o que foi digitado e **preenche sozinho** artigo/termo do cliente, os **4 casos de uso** (com volumes e créditos), o exemplo do AI Engineer, a proteção de dados e os rodapés. O resultado aparece em cartões de leitura; a edição campo a campo fica recolhida em "Ajustar manualmente". Consumo da franquia ("os quatro casos gastam X%"), créditos adicionais e condições são recalculados. Gera o **PDF de 9 páginas 16:9** no navegador. O rascunho fica salvo no navegador. Layout em [`omnis-pdf.tsx`](src/app/(app)/omnis/omnis-pdf.tsx); textos em [`omnis.ts`](src/lib/omnis.ts); contas em [`calc.ts`](src/lib/calc.ts); pesquisa em [`omnis-research.ts`](src/lib/omnis-research.ts); imagens e fontes (Inter e Space Grotesk) em `public/proposta/omnis/`. |
| **Proposta automatizada** | Abaixo da calculadora: informe cliente, contato, nº (automático: CLIENTE + data), revisão, data, serviços opcionais (Implantação e Treinamento, com valor) e quem assina. Licenças, valores e suporte vêm da calculadora (aba Mensal ou Anual). Gera o **PDF no padrão do "Modelo Mestre"** (capa, seções I–X, investimento consolidado, parâmetros contratuais) para baixar ou pré-visualizar. O PDF é montado no navegador (`@react-pdf/renderer`), então funciona igual em produção. Textos fixos em [`proposal-pdf.tsx`](src/app/(app)/calculadora/proposal-pdf.tsx); regras em [`proposal.ts`](src/lib/proposal.ts); imagens e fontes em `public/proposta/`. |

## 🧮 Regras de cálculo (= planilha)

Fonte única de verdade: [`src/lib/calc.ts`](src/lib/calc.ts). Sem arredondamento intermediário (como o Google Sheets); arredonda só na exibição.

| Col. | Campo | Fórmula |
|---|---|---|
| K | Valor mensal | digitado · ou `L ÷ 12` |
| L | Valor anual | `K × 12` · ou digitado |
| M | Imposto NF | `L × 12%` · ou digitado |
| N | Valor líquido | `L − M` |
| O | Valor Claude mensal | digitado |
| P | Valor licença anual | `O × 12` · ou digitado |
| Q | IOF | `P × 3,5%` · ou digitado |
| R | Total licença | `P + Q` · ou digitado |
| S | Consultoria | suporte no ano (mensal × 12 ou anual) + treinamento |
| **T** | **Resultado** | **`N − R + S`** |
| Z | Nº de parcelas | digitado · ou 12 (mensal) / 1 (anual) |
| AA | Valor por parcela | `L ÷ Z` · ou digitado |
| AC | Saldo a receber | `AA × Z − AB` |
| AD | Situação da vigência | ativo · a vencer (≤ 60 dias) · vencido · sem data |
| AE | Dias até vencer | `H − hoje` (calculado todo dia) |
| AF | Situação financeira | a receber se saldo > 0 |

### Omnis

| Item | Fórmula |
|---|---|
| Valor por usuário/mês | preço digitado na opção, ou a tabela de faixas (padrão ou editada) pela quantidade de usuários (todo o total usa o preço da faixa): até 15 → R$ 300 · 16 a 30 → R$ 250 · 31 a 50 → R$ 200 · 51 a 100 → R$ 150 · 101 a 300 → R$ 115 · 301 a 600 → R$ 99 · acima de 600 → R$ 89 |
| Mensalidade | usuários × valor por usuário/mês |
| AI Solutions Architect | serviço opcional, fora dos totais; padrão R$ 1.500/mês (editável, ou valor único; pode ser excluído) |
| 12 meses | mensalidade × 12 |
| Franquia de IA | usuários × 300 créditos/mês |
| Créditos da automação | itens no mês × créditos por item (passo simples 0,1 · normal 1,4 · com raciocínio 7,5) |
| Consumo típico (1ª faixa) | conversas 36,2 mil + AI Engineer 6,5 mil a cada 300 usuários + automações; folga = franquia − consumo |
| "Com o dobro das automações" | (conversas + AI Engineer + 2 × automações) ÷ franquia; aviso em 80% |
| Crédito adicional | R$ 0,35, pacotes de 10 mil (R$ 3.500); exemplo por usuário = R$ 3.500 ÷ usuários |
| Selo "Menor preço por pessoa" | faixa com o menor R$ por usuário (só com 2+ faixas, sem empate) |

"Ou digitado": quando a planilha tem um valor fixo no lugar da fórmula (ex.: IOF real), ele fica salvo como **ajuste manual** e prevalece — igual à planilha.

### Importar / conferir a planilha

```bash
npm run import:planilha -- "C:/caminho/CLAUDE DATAGROUP 2026.xlsx" --check    # só confere, linha a linha
npm run import:planilha -- "C:/caminho/CLAUDE DATAGROUP 2026.xlsx"            # importa (banco vazio)
npm run import:planilha -- "C:/caminho/CLAUDE DATAGROUP 2026.xlsx" --replace  # apaga clientes/contratos e reimporta
```

O importador lê fórmulas e valores, detecta o que foi digitado à mão e compara cada coluna calculada pelo sistema com a planilha. Se houver qualquer divergência, ele não grava.

> 🔒 O repositório é **público**: a planilha e os dados dos clientes **nunca** vão para o Git (ficam só em `data/`, que é ignorado).

## 🎨 Identidade visual

Baseada em [datagroup.global](https://datagroup.global/pt-br/solucoes) e [claude.datagroup.global](https://claude.datagroup.global):

- Cores: `abyss #1d1d1b` / `#121211`, `mist #f7f7f7`, gradiente da marca `#024ffa → #1382e9 → #25b9d7 → #35e8c8`.
- Tipografia: **Inter Variable** (texto) e **Nixie One** (destaques), como no site.
- Login com a **água-viva** do hero do site (mesmo vídeo).
- Respeita "reduzir movimento" do sistema operacional.

## 🧱 Stack

| Camada | Tecnologia |
|---|---|
| App | Next.js 16 (App Router, Server Actions, `proxy.ts`) + React 19 + TypeScript |
| UI | Tailwind CSS 4, Radix UI, Motion, Lucide, Sonner, class-variance-authority |
| Dados | Drizzle ORM + libSQL — SQLite local, **Turso** em produção |
| Anexos | Disco local (`data/uploads`) ou **Vercel Blob** em produção |
| Sessão | JWT HS256 (`jose`) em cookie httpOnly |
| Validação | Zod 4 |
| IA (proposta Omnis) | `@anthropic-ai/sdk` — Claude Opus 5.5 com busca na web + structured outputs, chave de cada usuário |

## 🗂️ Estrutura

```
src/
├─ proxy.ts                    # redireciona quem não tem sessão para /login
├─ app/
│  ├─ login/                   # tela de login + actions de login/logout
│  ├─ (app)/                   # área autenticada (sidebar)
│  │  ├─ page.tsx              # início: redireciona para /clientes
│  │  ├─ clientes/             # lista, novo, detalhe ([id]), campos de cliente e contrato
│  │  ├─ planilha/             # visão com todas as colunas A → AJ
│  │  ├─ calculadora/          # simulador de proposta de licenças (mensal/anual)
│  │  └─ omnis/                # proposta Omnis (item do menu abaixo de Calculadora)
│  │     ├─ omnis-section.tsx  # tela (faixas, chave da API, casos de uso, PDF)
│  │     ├─ omnis-actions.ts   # salvar/remover chave e pesquisar com IA
│  │     └─ omnis-pdf.tsx      # PDF 16:9 da proposta Omnis
│  ├─ files/[id]/route.ts      # download autenticado de anexos
│  └─ actions.ts               # todas as mutações (Server Actions)
├─ components/                 # água-viva, UI base
└─ lib/
   ├─ calc.ts                  # ★ regras de negócio (= fórmulas da planilha + contas do Omnis)
   ├─ omnis.ts                 # textos/casos da proposta Omnis (puro, testado em omnis.test.ts)
   ├─ omnis-research.ts        # pesquisa da empresa com o Claude (servidor)
   ├─ secret-box.ts            # criptografia AES-256-GCM da chave da API no banco
   ├─ labels.ts                # rótulos de status
   ├─ sheet-edit.ts            # regra de edição célula a célula (navegador e servidor)
   ├─ data.ts                  # consultas (sempre autenticadas)
   ├─ db/                      # schema Drizzle + conexão
   ├─ auth/                    # sessão (JWT) e DAL
   ├─ storage.ts               # anexos (local/Blob)
   ├─ validation.ts            # schemas Zod
   └─ format.ts                # moeda BRL, datas pt-BR
scripts/import-planilha.ts     # importação + conferência linha a linha
drizzle/                       # migrações SQL
public/brand, public/media     # logo, favicon e vídeo da água-viva
```

## 🚀 Como rodar localmente

Requisitos: Node 20+.

```bash
npm install
cp .env.example .env.local     # preencha SESSION_SECRET (comando no arquivo)
npm run setup                  # cria data/ e aplica as migrações
npm run dev                    # http://localhost:3000
```

| Script | Para quê |
|---|---|
| `npm run dev` / `build` / `start` | desenvolvimento / build / produção |
| `npm test` | testes das regras de cálculo |
| `npm run import:planilha` | importa/confere a planilha (ver acima) |
| `npm run lint` / `typecheck` | qualidade |
| `npm run db:generate` | gera migração após alterar `src/lib/db/schema.ts` |
| `npm run db:migrate` | aplica migrações |
| `npm run db:studio` | navegador visual do banco |

## ☁️ Deploy (Vercel + Turso)

O único serviço necessário é o **banco Turso**. Anexos ficam no próprio banco e a chave da sessão é derivada do token do banco — não há outras variáveis obrigatórias.

1. Na Vercel, abra o projeto → **Storage** → **Create Database** → **Turso** → conecte ao projeto (marque Production, Preview e Development). A integração cria `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN` sozinha.
   - Também funciona pela linha de comando: `vercel integration add tursocloud/database`.
   - Ou com um Turso próprio: cadastre `DATABASE_URL` e `DATABASE_AUTH_TOKEN` em *Settings → Environment Variables*.
2. Faça um **novo deploy** (Deployments → ⋯ → Redeploy). **As tabelas são criadas automaticamente** antes do build (`scripts/migrate-on-deploy.mjs`).
3. (Opcional) Carregar os clientes da planilha no banco de produção:
   ```bash
   vercel env pull .env.production.local --environment=production
   npx tsx --env-file=.env.production.local scripts/import-planilha.ts "C:/caminho/CLAUDE DATAGROUP 2026.xlsx"
   ```

| Variável | Obrigatória? | Observação |
|---|---|---|
| `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` (ou `DATABASE_URL` + `DATABASE_AUTH_TOKEN`) | **Sim** | Criadas pela integração Turso da Vercel |
| `SESSION_SECRET` | Não | Se ausente, a chave da sessão é derivada do token do banco (HKDF-SHA256) |
| `BLOB_READ_WRITE_TOKEN` | Não | Só para ler anexos antigos gravados no Vercel Blob |

> **Acesso público:** a *Deployment Protection* (Vercel Authentication) está **desligada** no projeto (`vercel project protection disable claude --sso`), para que qualquer pessoa com o link — principal ou de um deploy específico — chegue à tela de login. Quem entra continua restrito a e-mails `@datagroup.global` pelo login do próprio sistema.

> Sem o banco conectado, o build passa, mas o login mostra: "O sistema ainda não está configurado no servidor — falta conectar o banco de dados Turso…".
> Na Vercel o upload por requisição é limitado a ~4,5 MB pela plataforma (anexos até 4 MB).

## 🔐 Segurança

- Login sem senha nem confirmação por e-mail, **por decisão do negócio**: qualquer pessoa que digite um e-mail `@datagroup.global` válido entra. Se precisar endurecer, o próximo passo é enviar um link/código no primeiro acesso.
- Toda página, action e download revalida a sessão no servidor (`src/lib/auth/dal.ts`); o `proxy.ts` é só o redirecionamento rápido.
- Anexos só são servidos pela rota autenticada `/files/[id]`.
- Chave da API do Claude (Omnis): uma por usuário, testada antes de salvar e guardada **criptografada** (AES-256-GCM, chave derivada do segredo do servidor — `src/lib/secret-box.ts`). Nunca volta para o navegador (a tela mostra só os 4 últimos caracteres). Se o segredo do servidor mudar, basta cadastrar a chave de novo. A pesquisa costuma levar de 1 a 3 min; o código encerra em 280 s com mensagem clara, antes do limite de `maxDuration = 300` da página /omnis (que vale para a Server Action). A chave precisa ter a **busca na web** liberada no console da Anthropic.

## 📌 Pendências

- [ ] Linhas da seção **Atualização** (Grupasso, ENW, Nutrimental) repetem o valor mensal do contrato original com quantidade menor — conferir se os valores estão certos na planilha.
- [ ] Ajustar nomes importados que são códigos (SECOM, Venosan).

## 📜 Histórico de alterações

- **2026-11-18** — Corrigida condição de corrida na edição da Planilha: `updateSheetCell` agora valida a versão do contrato (como `updateContract` já fazia) e trata o conflito com uma mensagem, em vez de deixar a edição falhar silenciosamente quando duas células da mesma linha eram salvas quase ao mesmo tempo.
- **2026-11-18** — Corrigida a seleção/edição de célula na Planilha ficando "grudada" no índice errado depois de buscar ou trocar um filtro (podia acabar editando a linha errada).
- **2026-11-18** — Servidor "aquece" a conexão com o banco assim que sobe (`src/instrumentation.ts`), eliminando a demora da primeira requisição (login/painel) logo após um deploy/restart.
- **2026-11-18** — Nova **Calculadora** de proposta de licenças (abas Mensal/Anual, réplica de `Calculadora_De_Licencas.xlsx`), com tabela de apoio (preço zero margem / sugestão com margem) ao lado.
- **2026-11-18** — Corrigido logout ao navegar: o cookie de sessão só usa `Secure` na Vercel (`VERCEL`), não em qualquer `NODE_ENV=production` — evitava que o navegador descartasse o cookie fora de HTTPS.
- **2026-11-18** — Removido o cursor de texto (I-beam) do título decorativo da tela de login.
- **2026-11-18** — O vídeo da água-viva do login agora sempre toca, mesmo com "reduzir movimento" ativado no sistema.

---

## 📝 Regra de documentação

**Toda alteração no sistema deve atualizar este README** no mesmo commit — funcionalidades, regras de cálculo, estrutura e instruções. Ver [CLAUDE.md](CLAUDE.md).

## 📜 Histórico de alterações

| Data | Alteração |
|---|---|
| 2026-11-17 | Repositório conectado ao GitHub; README inicial com escopo do sistema. |
| 2026-11-17 | v0.1: login por domínio com sessão persistente, painel com barra de meta (metade/fim, animada), cadastro de clientes, versões de proposta, invoices, anexos, metas mensais, identidade visual DataGroup (água-viva + tentáculos), testes das regras de cálculo. |
| 2026-11-17 | v0.2: modelo refeito com base na planilha real — contratos (A→AJ), fórmulas idênticas (N, R, T…), ajustes manuais, atualizações, financeiro (parcelas, recebido, saldo), vigência, visão Planilha com totais/filtros/exportação, importador com conferência (289 valores, 0 divergências). |
| 2026-11-17 | v0.3: Planilha editável célula a célula com recálculo instantâneo e gravação automática (histórico por edição); tela inteira + modo tela cheia; testes da edição. |
| 2026-11-17 | Textos explicativos removidos do login, do painel e da tela de metas. |
| 2026-11-17 | Lista de Clientes em tela inteira, compacta para caber sem rolagem lateral a partir de 1440px, com linha de total. |
| 2026-11-18 | Layout responsivo revisado em Calculadora, Planilha e Clientes: nada cortado (texto longo quebra linha), nada sobreposto, tela inteira em qualquer tamanho. Auditoria automática em 15 tamanhos de tela (360px a 4K) × 5 telas: 0 problemas. |
| 2026-11-18 | Revisão de bugs e desempenho: S (consultoria) editado na Planilha fica exato (ajuste manual, sem perder centavos); parcelas = 0 recusado; edições rápidas na mesma linha não falham mais; desfazer só a edição que falhou; datas no horário de Brasília; mês inválido na URL não derruba o painel; leitura de números aceita "1,234.56"/"5.4321"; câmbio com 4 casas na Calculadora; recebimentos simultâneos seguros; anexos até 4 MB, caminho validado e apagados junto com o cliente; diálogos reabrem limpos; erro de formulário leva ao campo (sem aviso cobrindo o botão); Planilha mais leve (salvar 171→69 ms, seta 10→3 ms). |
| 2026-11-23 | Sincronizado com a v0.5 do outro computador e verificado (72 testes, 33 fluxos no navegador, layout em 15 telas, PDF da proposta). Navegação mais rápida: a tela de carregamento de página inteira (que o React mantém por no mínimo ~300 ms) foi trocada por um indicador instantâneo no item do menu — Planilha 365 → ~90 ms, Calculadora/Metas ~850 → ~40 ms na 1ª visita. |
| 2026-11-23 | Deploy na Vercel simplificado: basta conectar o Turso (aceita `TURSO_DATABASE_URL`/`TURSO_AUTH_TOKEN` da integração); `SESSION_SECRET` opcional (chave derivada do token do banco); anexos guardados no próprio banco (tabela `file_blobs`), sem Vercel Blob e sem endereço público. Testado simulando a Vercel. |
| 2026-11-23 | Produção funcionando para qualquer pessoa com o link: Turso conectado, proteção de deploy da Vercel desligada (links de deploy pediam login na Vercel). Testado como visitante anônimo no link principal e num link de deploy: login, Clientes, Planilha, Metas e Calculadora OK. |
| 2026-11-23 | Revisão completa (v0.5 + deploy): deploy de Preview não altera mais o banco de produção; nº da proposta acompanha a data de emissão; PDF só mostra preço/prazo/condição dos opcionais contratados; validação de opcional sem valor e licença sem preço; calculadora: dólar "5.432" = 5,432 (não 5 mil), quantidade só inteira ("1,5" não vira 15), preços negativos ignorados, "Restaurar padrões desta aba"; letras como Ø/ß no nº da proposta; nome do PDF limitado; produção nunca usa chave de desenvolvimento; anexo órfão removido se o cadastro falhar e 404 para anexo ausente. 76 testes + 33 fluxos + 14 correções + Calculadora (21) + PDF + layout (15 telas) + simulação Vercel. |
| 2026-12-08 | Nova página **Omnis** (item do menu abaixo de Calculadora): faixas de usuários com conta direta, nome do cliente em toda a proposta, chave da API do Claude por usuário (criptografada no banco — migração `0003`) e pesquisa da empresa com IA para os casos de uso; PDF de 9 páginas no padrão da "Proposta Omnis para Unimed". Testes das contas e dos textos (104 testes). |
| 2026-12-08 | Omnis: casos de uso viraram **um campo só** (o que a IA deve procurar sobre a empresa) + botão de pesquisa; a IA preenche toda a parte variável da proposta e a edição manual ficou recolhida. |
| 2026-12-08 | Omnis: tabela de preços por faixa de usuários (R$ 350 até 15 … R$ 89 acima de 600); só se digita a quantidade de usuários e o valor por usuário, a mensalidade e o anual saem sozinhos para a proposta. Testes da tabela (receitas de cada faixa). |
| 2026-12-08 | Revisão do Omnis: a pesquisa com IA dimensiona os casos pela franquia real (usuários da 1ª opção, não mais fixo em 90 mil); se a resposta vier cortada ou fora do formato, tenta de novo sozinha; prazo total de 280 s (dentro do limite de 300 s da página) com mensagem clara; mensagens em português para API sobrecarregada e busca na web desligada. PDF: com 3 opções, o selo "Menor preço por pessoa" e a franquia não se sobrepõem mais. |
| 2026-12-17 | Calculadora: o **suporte mensal** virou campo editável — continua automático pela quantidade de licenças, mas o valor digitado prevalece no total (mensal ou × 12 no anual) e na proposta; botão *Automático* volta à faixa. Testes do suporte digitado. |
| 2026-12-17 | Omnis: faixa "até 15 usuários" passa a R$ 300; todos os preços editáveis para condição especial (tabela de faixas e preço de cada opção, com ↺ para voltar); novo serviço opcional **AI Solutions Architect** abaixo da Franquia de IA na proposta (padrão R$ 1.500/mês, valor e cobrança editáveis, pode ser excluído). Corrigido filtro de números no rascunho salvo. Testes da tabela editada, do preço digitado e do serviço opcional (118 testes) + teste no navegador com download do PDF. |
| 2026-12-18 | Omnis: tabela de preços por faixa agora **minimizável** — começa fechada (resumo das faixas em uso + selo "editada"), botão *Mostrar tabela*/*Minimizar* (e clique no título ou Enter), estado salvo no rascunho do navegador. Teste no navegador: 21 verificações. |
| 2026-12-21 | Calculadora: quadradinho **Pro rata** abaixo do valor total — calcula o "Total a pagar hoje" igual à Anthropic (fração do período até o segundo, arredondada no total). Conferido com um caso real (5 assentos Standard, R$ 6.600/ano, renovação 28/10/2027): R$ 5.629,86 no centavo. Modos *Pelas datas* (com horários opcionais e faixa quando sem horários) e *Igual à Anthropic* (pela proporção da tela da Anthropic). Só na aba Anual; resumo com o que pagamos à Anthropic (preço Anthropic: Standard R$ 110, Premium R$ 550, sem IOF), o que o cliente paga (com o nosso lucro, + suporte) e a diferença. Funções em `calc.ts` com testes (129 testes) + 24 verificações no navegador. |
| 2026-12-21 | Pro rata: campos de **data e horário** mais fáceis — digitação só com números (máscara dd/mm/aaaa e hh:mm:ss), colar a data no formato da Anthropic ("28 de out. de 2027"), botão de calendário, atalhos *Hoje*/*Agora*, limpar horário, data por extenso e aviso de data/horário inválido. Funções em `format.ts` com testes (`format.test.ts`, 136 testes no total) + 25 verificações no navegador (teclado, colar, calendário, celular). |
| 2026-12-21 | Removidas as funcionalidades de **Painel** e **Metas**: saem do menu as páginas Painel e Metas, a barra de progresso, a "Soma na meta / mês" (Clientes, Planilha, detalhe e cadastro do contrato) e as regras de meta em `calc.ts`. O sistema passa a abrir em **Clientes** (login, logo e `/` levam para lá). As metas já cadastradas **continuam guardadas no banco** (tabela `goals`, sem migração), só não aparecem mais. Nome do sistema: "Claude · DataGroup". |
| 2026-12-21 | Pro rata: diferença com a Anthropic investigada — era a data da próxima fatura digitada errada (21/10 em vez de 28/10) e os horários: a Anthropic (Stripe) cobra até o segundo, então o valor cai com o tempo. Novo **Descobrir o horário da renovação** (`proRataRenewalFromQuote` em `calc.ts`): pelo valor que a Anthropic mostrou e a hora em que foi visto, descobre a data e a hora exata da renovação, detecta data errada e aplica em *Pelas datas* (com *Agora* bate no centavo). Renovação salva no navegador; aviso quando falta o horário da compra. Testes com as duas telas reais (R$ 5.629,86 e R$ 5.627,26) + 12 verificações no navegador. |
