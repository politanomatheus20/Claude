import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { BetaContentBlock, BetaMessage, BetaMessageParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { OMNIS_CREDITS_PER_USER } from "./calc";
import { normalizeOmnisContent, OMNIS_REFERENCE_CONTENT, omnisContentSchema, type OmnisContent } from "./omnis";

/**
 * Pesquisa da proposta Omnis com a chave da API do Claude do próprio usuário:
 * 1) o Claude pesquisa a empresa na web (setor, áreas, regras, sistemas);
 * 2) com essas notas, escreve os casos de uso no formato da proposta
 *    (structured outputs → JSON validado pelo schema de src/lib/omnis.ts).
 */

const MODEL = "claude-opus-5-5";
/** Se o modelo recusar por política, a API refaz a chamada em outro modelo (mesma requisição). */
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export interface OmnisResearchResult {
  content: OmnisContent;
  sources: { title: string; url: string }[];
}

export class OmnisResearchError extends Error {}

/** O que quem faz a proposta pediu para procurar (texto livre, opcional). */
const focusBlock = (focus: string) =>
  focus ? `\n\nO que quem está fazendo a proposta quer que você procure e destaque (priorize isto):\n"""\n${focus}\n"""` : "";

const RESEARCH_PROMPT = (client: string, focus: string) => `Pesquise na web a empresa brasileira "${client}" para uma proposta comercial do Omnis — uma IA que conversa com os dados da empresa, monta automações a partir de pedidos em português e trabalha nos sistemas que a empresa já usa (sempre com aprovação humana antes de escrever ou responder).

Descubra e anote, de forma objetiva:
- o que a empresa faz, setor, porte (funcionários, clientes, unidades) e se é cooperativa, hospital, órgão público, indústria etc.;
- as áreas com trabalho repetitivo e com prazo (jurídico, atendimento, financeiro, regulação, compras, RH, operações…);
- regras, órgãos reguladores e prazos do setor (ex.: ANS e RN 623 na saúde suplementar, BACEN, ANEEL, LGPD);
- sistemas e ferramentas que a empresa usa ou provavelmente usa;
- volumes que ajudem a estimar itens por mês (reclamações, pedidos, notas, processos), quando houver dado público.

Responda em português, em tópicos curtos. Diga o que é fato encontrado e o que é estimativa. Se houver mais de uma empresa com esse nome, escolha a mais conhecida no Brasil e diga qual.${focusBlock(focus)}`;

const WRITE_SYSTEM = `Você escreve o conteúdo variável de uma proposta comercial do Omnis (Data Omnis) em português do Brasil.

Estilo da proposta: frases curtas, concretas e sem jargão; voz de quem conhece a operação do cliente. Nada de adjetivos vazios ("revolucionário", "inovador"). Toda ação que escreve num sistema ou responde a alguém espera aprovação de uma pessoa e deixa recibo. As citações são pedidos reais que uma pessoa da área faria, em primeira pessoa.

Regras:
- Exatamente 4 casos de uso, de 4 áreas diferentes, cada um com um ícone diferente quando fizer sentido.
- Os casos devem ser específicos do setor e da empresa pesquisada (use os termos, regras e prazos do setor), no mesmo nível de concretude do exemplo.
- Volumes (itensMes) realistas para o porte da empresa; créditos por item seguem os passos: simples 0,1; normal 1,4; com raciocínio 7,5 (ex.: triagem 1,4; caso e resposta 2,8; com parecer 8,9). A soma dos 4 casos (itensMes × creditosItem) deve ficar entre 8% e 25% da franquia mensal informada no pedido — dimensione os volumes para caber nela.
- Não invente números sobre o cliente apresentados como fato; os volumes são exemplos.
- Rodapé dos casos: "Fluxos testados no Omnis com dados fictícios de …" + a fonte das regras citadas.

Exemplo de conteúdo pronto (proposta para a Unimed, uma cooperativa de saúde):
${JSON.stringify(OMNIS_REFERENCE_CONTENT, null, 2)}`;

function apiError(err: unknown): never {
  if (err instanceof Anthropic.AuthenticationError) throw new OmnisResearchError("A chave da API do Claude foi recusada. Cadastre uma chave válida.");
  if (err instanceof Anthropic.PermissionDeniedError) throw new OmnisResearchError("A chave não tem permissão para usar este modelo ou a busca na web.");
  if (err instanceof Anthropic.RateLimitError) throw new OmnisResearchError("Limite de uso da API atingido. Tente de novo em alguns minutos.");
  if (err instanceof Anthropic.BadRequestError) {
    const msg = err.message.toLowerCase();
    if (msg.includes("credit") || msg.includes("balance")) throw new OmnisResearchError("A conta da chave está sem créditos na API do Claude.");
    if (msg.includes("web search") || msg.includes("web_search")) {
      throw new OmnisResearchError("A busca na web não está liberada para esta chave. Um administrador precisa ativá-la no console da Anthropic (Settings → Privacy/Tools).");
    }
    throw new OmnisResearchError(`A API do Claude recusou o pedido: ${err.message}`);
  }
  if (err instanceof Anthropic.APIUserAbortError || err instanceof Anthropic.APIConnectionTimeoutError) {
    throw new OmnisResearchError("A pesquisa passou do tempo limite (cerca de 5 minutos). Tente de novo — se repetir, escreva um foco mais específico.");
  }
  if (err instanceof Anthropic.APIConnectionError) throw new OmnisResearchError("Sem conexão com a API do Claude.");
  if (err instanceof Anthropic.InternalServerError || (err instanceof Anthropic.APIError && (err.status === 529 || err.status === 503))) {
    throw new OmnisResearchError("A API do Claude está sobrecarregada agora. Tente de novo em alguns minutos.");
  }
  if (err instanceof Anthropic.APIError) throw new OmnisResearchError(`Erro da API do Claude (${err.status ?? "?"}): ${err.message}`);
  throw err;
}

/**
 * Tempo total da pesquisa. A página /omnis tem `maxDuration = 300` (s), que vale
 * para a Server Action; paramos antes para devolver uma mensagem clara em vez de
 * a função ser cortada no meio.
 */
const TOTAL_BUDGET_MS = 280_000;
/** Só continua a busca (pause_turn) se sobrar pelo menos isto para escrever a proposta. */
const RESERVE_FOR_WRITING_MS = 100_000;
/** Só tenta escrever de novo (resposta fora do formato) se sobrar pelo menos isto. */
const MIN_FOR_RETRY_MS = 50_000;

function checkRefusal(msg: BetaMessage) {
  if (msg.stop_reason === "refusal") throw new OmnisResearchError("O Claude não aceitou pesquisar esta empresa. Tente com o nome completo.");
}

/** Fontes encontradas pela busca na web (sem repetir). */
function sourcesOf(blocks: BetaContentBlock[]) {
  const seen = new Map<string, string>();
  for (const b of blocks) {
    if (b.type !== "web_search_tool_result" || !Array.isArray(b.content)) continue;
    for (const r of b.content) {
      if (r.type === "web_search_result" && !seen.has(r.url)) seen.set(r.url, r.title || r.url);
    }
  }
  return [...seen].map(([url, title]) => ({ url, title })).slice(0, 8);
}

/** Franquia usada para dimensionar os casos: a da 1ª opção da proposta (a da página de consumo). */
function franchiseBlock(users: number) {
  if (!(users > 0)) return "";
  const franchise = users * OMNIS_CREDITS_PER_USER;
  const fmt = (n: number) => Math.round(n).toLocaleString("pt-BR");
  return `

Usuários na proposta: ${fmt(users)}. Franquia mensal: ${fmt(franchise)} créditos. A soma dos 4 casos deve ficar entre ${fmt(franchise * 0.08)} e ${fmt(franchise * 0.25)} créditos no mês.`;
}

export async function researchOmnisContent(apiKey: string, clientName: string, focus = "", users = 0): Promise<OmnisResearchResult> {
  const client = new Anthropic({ apiKey, maxRetries: 1 });
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  const remaining = () => deadline - Date.now();
  /** Cada chamada (com as novas tentativas do SDK) termina antes do prazo total. */
  const bounded = () => ({ signal: AbortSignal.timeout(Math.max(1_000, remaining())) });

  // 1) Pesquisa na web
  const messages: BetaMessageParam[] = [{ role: "user", content: RESEARCH_PROMPT(clientName, focus) }];
  const blocks: BetaContentBlock[] = [];
  let research: BetaMessage | undefined;
  try {
    for (let i = 0; i < 4; i++) {
      // Sem tempo para continuar a busca: escreve com as notas que já tem.
      if (i > 0 && remaining() < RESERVE_FOR_WRITING_MS) break;
      research = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 16_000,
        betas: [FALLBACK_BETA],
        fallbacks: "default",
        output_config: { effort: "medium" },
        tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 6, user_location: { type: "approximate", country: "BR" } }],
        messages,
      }, bounded());
      blocks.push(...research.content);
      // Turno longo de ferramenta do servidor: devolve para a API continuar de onde parou.
      if (research.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: research.content });
    }
  } catch (err) {
    apiError(err);
  }
  if (!research) throw new OmnisResearchError("A pesquisa não retornou nada.");
  // Notas cortadas por max_tokens ainda servem; só a recusa encerra.
  checkRefusal(research);
  const notes = blocks
    .filter((b) => b.type === "text")
    .map((b) => (b.type === "text" ? b.text : ""))
    .join("\n")
    .trim();
  if (!notes) throw new OmnisResearchError("A pesquisa não encontrou informações sobre a empresa.");

  // 2) Conteúdo da proposta (JSON validado). Se vier cortado ou fora do formato,
  //    tenta mais uma vez (quando ainda há tempo) em vez de perder a pesquisa.
  for (let attempt = 1; ; attempt++) {
    const canRetry = attempt < 2 && remaining() > MIN_FOR_RETRY_MS;
    try {
      return await writeProposal(client, clientName, notes, focus, users, blocks, bounded());
    } catch (err) {
      if (err instanceof BadOutput) {
        if (canRetry) continue;
        throw new OmnisResearchError(err.message);
      }
      if (err instanceof OmnisResearchError) throw err;
      apiError(err);
    }
  }
}

/** A resposta veio cortada ou fora do formato (vale tentar de novo). */
class BadOutput extends Error {}

async function writeProposal(
  client: Anthropic,
  clientName: string,
  notes: string,
  focus: string,
  users: number,
  blocks: BetaContentBlock[],
  options: { signal: AbortSignal },
): Promise<OmnisResearchResult> {
  let written;
  try {
    written = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16_000,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(omnisContentSchema) },
      system: WRITE_SYSTEM,
      messages: [
        {
          role: "user",
          content: `Cliente: ${clientName}\n\nNotas da pesquisa:\n${notes}${focusBlock(focus)}${franchiseBlock(users)}\n\nEscreva o conteúdo completo da proposta Omnis para este cliente: artigo e termo do cliente, os 4 casos de uso (com volumes e créditos), o exemplo do AI Engineer, a proteção de dados e os rodapés.`,
        },
      ],
    }, options);
  } catch (err) {
    // O SDK lança AnthropicError (sem status HTTP) quando o JSON não fecha ou não bate com o schema.
    if (err instanceof Anthropic.AnthropicError && !(err instanceof Anthropic.APIError)) {
      throw new BadOutput("A resposta do Claude veio incompleta ou fora do formato esperado. Tente de novo.");
    }
    throw err;
  }
  checkRefusal(written);
  if (written.stop_reason === "max_tokens") throw new BadOutput("A resposta ficou longa demais. Tente de novo.");
  if (!written.parsed_output) throw new BadOutput("A resposta do Claude veio fora do formato esperado. Tente de novo.");
  return { content: normalizeOmnisContent(written.parsed_output), sources: sourcesOf(blocks) };
}

/** Confere se a chave funciona (chamada leve, sem custo de tokens). */
export async function checkAnthropicKey(apiKey: string) {
  const client = new Anthropic({ apiKey, timeout: 20_000, maxRetries: 1 });
  try {
    await client.models.retrieve(MODEL);
  } catch (err) {
    apiError(err);
  }
}
