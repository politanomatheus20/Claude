/**
 * Proposta Omnis ("Omnis: a IA que trabalha na operação") — dados variáveis.
 * Funções puras (sem I/O): textos que dependem do cliente, casos de uso e a
 * montagem dos dados do PDF. Contas (faixas, franquia, créditos) ficam em calc.ts;
 * o layout do PDF fica em src/app/(app)/omnis/omnis-pdf.tsx.
 */

import { format, parse } from "date-fns";
import { ptBR } from "date-fns/locale";
import * as z from "zod";
import {
  OMNIS_ALERT_SHARE,
  OMNIS_EXTRA_CREDIT_CENTS,
  OMNIS_MONTHS,
  OMNIS_STEP_CREDITS,
  omnisAutomationCredits,
  omnisCheapestTier,
  omnisExtraExample,
  omnisTier,
  omnisUsage,
} from "./calc";
import { clientSlug } from "./proposal";

export const OMNIS_ICONS = ["livro", "grafico", "conversa", "barras"] as const;
export type OmnisIcon = (typeof OMNIS_ICONS)[number];

/**
 * Conteúdo que muda de cliente para cliente (preenchido pela pesquisa com IA ou à mão).
 * Também é o formato pedido ao Claude (structured outputs) — por isso as descrições.
 */
export const omnisCaseSchema = z.object({
  area: z.string().describe('Área da empresa, curta. Ex.: "Jurídico", "Contas médicas".'),
  titulo: z.string().describe('O assunto com artigo, curto. Ex.: "a NIP", "a glosa", "a reclamação".'),
  citacao: z
    .string()
    .describe("O pedido da pessoa da área, em primeira pessoa, entre 12 e 22 palavras, sem aspas. Ex.: Toda NIP vira caso com o prazo, e as que vencem em 2 dias me avisam no Teams."),
  comoAjuda: z
    .string()
    .describe("O que o Omnis faz, em uma frase de 14 a 24 palavras, sempre com aprovação humana quando escreve ou responde."),
  icone: z.enum(OMNIS_ICONS).describe("livro = jurídico/documentos; grafico = análise/regulação; conversa = atendimento; barras = financeiro/contas."),
  automacao: z.string().describe('Nome da automação na tabela de consumo, curto. Ex.: "NIP: caso e resposta", "Autorização: triagem".'),
  itensMes: z.number().int().describe("Volume realista de itens por mês para o porte da empresa."),
  creditosItem: z
    .number()
    .describe("Créditos por item = soma dos passos (simples 0,1; normal 1,4; com raciocínio 7,5). Ex.: triagem 1,4; caso e resposta 2,8; com parecer 8,9."),
});

export const omnisContentSchema = z.object({
  artigoCliente: z.enum(["a", "o"]).describe('Artigo usado antes do nome do cliente: "a Unimed", "o Itaú".'),
  termo: z.string().describe('Como chamar o cliente de forma genérica, minúsculo: "cooperativa", "empresa", "hospital", "prefeitura".'),
  generoTermo: z.enum(["f", "m"]).describe("Gênero gramatical do termo."),
  casosSubtitulo: z
    .string()
    .describe("Uma frase curta sob o título dos casos, citando a regra ou o prazo que pesa no setor. Ex.: Todos com prazo: a RN 623 vai da resposta imediata na urgência a 10 dias úteis."),
  casosRodape: z.string().describe("Nota de rodapé dos casos: onde os fluxos foram testados e a fonte das regras citadas."),
  casos: z.array(omnisCaseSchema).describe("Exatamente 4 casos, de 4 áreas diferentes."),
  engenheiro: z
    .object({
      quemPede: z.string().describe('Quem faz o pedido, ex.: "a gerente de contas médicas".'),
      pedido: z.string().describe("O pedido em primeira pessoa, até 22 palavras."),
      quando: z.string().describe('Ex.: "Toda segunda, às 8h".'),
      oQueLe: z.string().describe('Ex.: "As contas do sistema de gestão".'),
      oQueDecide: z.string().describe('Ex.: "Junta as glosas da semana por prestador".'),
      quemAvisa: z.string().describe('Ex.: "Você, no Teams, com uma linha por prestador".'),
    })
    .describe("Exemplo do slide AI Engineer: um pedido de automação de uma área do cliente."),
  protecao: z
    .object({
      titulo: z.string().describe('Ex.: "Protege o dado de saúde", "Protege o dado financeiro".'),
      mascarado: z.string().describe("Que dados são mascarados antes da IA, até 18 palavras."),
      areas: z.string().describe('Exemplo de separação entre áreas: "A regulação não vê os casos do jurídico."'),
      rodape: z.string().describe("Nota legal curta (LGPD e regras do setor). Termine com: As licenças dos sistemas seguem com cada fornecedor."),
    })
    .describe("Bloco de proteção de dados do slide de sistemas."),
});

export type OmnisCase = z.infer<typeof omnisCaseSchema>;
export type OmnisContent = z.infer<typeof omnisContentSchema>;

/** Conteúdo-padrão (genérico) — vale até a pesquisa com IA ou a edição à mão. */
export const OMNIS_DEFAULT_CONTENT: OmnisContent = {
  artigoCliente: "a",
  termo: "empresa",
  generoTermo: "f",
  casosSubtitulo: "Todos com prazo e com dono: cada caso tem quem aprova e quem é avisado.",
  casosRodape: "Fluxos testados no Omnis com dados fictícios. Volumes de exemplo, para trocar pelos reais.",
  casos: [
    {
      area: "Jurídico",
      titulo: "o processo",
      citacao: "Todo processo novo vira caso com o prazo, e os que vencem em 2 dias me avisam no Teams.",
      comoAjuda: "Abre o caso na fila do advogado, propõe a resposta e só envia com a aprovação dele, com recibo.",
      icone: "livro",
      automacao: "Processo: caso e resposta",
      itensMes: 60,
      creditosItem: 8.9,
    },
    {
      area: "Financeiro",
      titulo: "a nota fiscal",
      citacao: "Toda nota que chega é conferida com o pedido, e a divergência vem para mim com o motivo.",
      comoAjuda: "Lê a nota e o pedido, separa o que bate do que diverge e avisa quando o anexo não dá para ler.",
      icone: "grafico",
      automacao: "Nota fiscal: conferência",
      itensMes: 3_000,
      creditosItem: 1.4,
    },
    {
      area: "Atendimento",
      titulo: "a reclamação",
      citacao: "Toda reclamação vira caso com prazo, e a resposta só sai com a minha aprovação.",
      comoAjuda: "Separa a reclamação da propaganda, tira o CPF antes da IA e não duplica a queixa repetida.",
      icone: "conversa",
      automacao: "Reclamação: caso e resposta",
      itensMes: 1_000,
      creditosItem: 2.8,
    },
    {
      area: "Compras",
      titulo: "o pedido",
      citacao: "Pedido acima do limite vai direto ao gestor, e o resto segue sozinho com o contrato anexo.",
      comoAjuda: "Confere o pedido com o orçamento e o contrato, e só aprova acima do limite com a assinatura do gestor.",
      icone: "barras",
      automacao: "Pedido de compra: aprovação",
      itensMes: 2_000,
      creditosItem: 1.4,
    },
  ],
  engenheiro: {
    quemPede: "a gerente financeira",
    pedido: "Toda segunda, quero as notas em atraso da semana por fornecedor, num aviso no Teams para mim.",
    quando: "Toda segunda, às 8h",
    oQueLe: "As notas do sistema de gestão",
    oQueDecide: "Junta as notas em atraso da semana por fornecedor",
    quemAvisa: "Você, no Teams, com uma linha por fornecedor",
  },
  protecao: {
    titulo: "Protege o dado sensível",
    mascarado: "CPF, cartão, conta e documentos, antes de qualquer dado chegar à IA.",
    areas: "O financeiro não vê os casos do jurídico.",
    rodape: "LGPD, art. 5º, II, e art. 11: dado pessoal sensível tem proteção especial. As licenças dos sistemas seguem com cada fornecedor.",
  },
};

/** Conteúdo da proposta de referência (Unimed) — exemplo de tom e formato para a IA. */
export const OMNIS_REFERENCE_CONTENT: OmnisContent = {
  artigoCliente: "a",
  termo: "cooperativa",
  generoTermo: "f",
  casosSubtitulo: "Todos com prazo: a RN 623 vai da resposta imediata na urgência a 10 dias úteis.",
  casosRodape: "Fluxos testados no Omnis com dados fictícios de operadora e de hospital. Prazos: RN 623/2024, da ANS.",
  casos: [
    {
      area: "Jurídico",
      titulo: "a NIP",
      citacao: "Toda NIP vira caso com o prazo, e as que vencem em 2 dias me avisam no Teams.",
      comoAjuda: "Abre o caso na fila da advogada, propõe a resposta e só envia com a aprovação dela, com recibo.",
      icone: "livro",
      automacao: "NIP: caso e resposta",
      itensMes: 80,
      creditosItem: 8.9,
    },
    {
      area: "Regulação",
      titulo: "a autorização",
      citacao: "Urgência vai na hora ao médico regulador; a eletiva entra na fila com o prazo.",
      comoAjuda: "Lê o pedido e a guia anexa, separa urgência de eletiva e avisa quando a guia não dá para ler.",
      icone: "grafico",
      automacao: "Autorização: triagem",
      itensMes: 4_000,
      creditosItem: 1.4,
    },
    {
      area: "Atendimento",
      titulo: "a reclamação",
      citacao: "Toda reclamação vira caso com prazo, e a resposta só sai com a minha aprovação.",
      comoAjuda: "Separa a reclamação da propaganda, tira o CPF antes da IA e não duplica a queixa repetida.",
      icone: "conversa",
      automacao: "Reclamação: caso e resposta",
      itensMes: 1_000,
      creditosItem: 2.8,
    },
    {
      area: "Contas médicas",
      titulo: "a glosa",
      citacao: "Recurso de glosa vira caso com a conta, o valor e o motivo.",
      comoAjuda: "Só o auditor médico aprova a resposta, e a gerente recebe um aviso a 3 dias do fim do prazo.",
      icone: "barras",
      automacao: "Recurso de glosa: caso",
      itensMes: 3_200,
      creditosItem: 1.4,
    },
  ],
  engenheiro: {
    quemPede: "a gerente de contas médicas",
    pedido: "Toda segunda, quero as glosas da semana por prestador, num aviso no Teams para mim.",
    quando: "Toda segunda, às 8h",
    oQueLe: "As contas do sistema de gestão",
    oQueDecide: "Junta as glosas da semana por prestador",
    quemAvisa: "Você, no Teams, com uma linha por prestador",
  },
  protecao: {
    titulo: "Protege o dado de saúde",
    mascarado: "CPF, cartão, conta e documentos. Carteirinha e CID, antes do início do contrato.",
    areas: "A regulação não vê os casos do jurídico.",
    rodape: "LGPD, art. 5º, II, e art. 11: dado de saúde é dado sensível. As licenças dos sistemas seguem com cada fornecedor.",
  },
};

/** Conectores mostrados no slide de sistemas (catálogo do Omnis). */
export const OMNIS_CONNECTORS = [
  "Oracle", "SQL Server", "Postgres", "MySQL", "Outlook e agenda", "SharePoint", "OneDrive", "Planilhas",
  "Teams", "WhatsApp", "Power BI", "Tableau", "Looker", "Snowflake", "BigQuery", "Databricks",
  "Salesforce", "HubSpot", "Freshdesk", "Movidesk", "Omie",
] as const;

// ——— Texto que depende do cliente ———

/** "a cooperativa" / "o hospital" e as contrações usadas no texto. */
export function termForms(c: Pick<OmnisContent, "termo" | "generoTermo">) {
  const t = c.termo.trim() || "empresa";
  const f = c.generoTermo === "f";
  return {
    a: `${f ? "a" : "o"} ${t}`,
    A: `${f ? "A" : "O"} ${t}`,
    da: `${f ? "da" : "do"} ${t}`,
    pela: `${f ? "pela" : "pelo"} ${t}`,
  };
}

/** "a Unimed" / "da Unimed" / "na Unimed" / "pelos da Unimed" (artigo do cliente). */
export function clientForms(name: string, artigo: "a" | "o") {
  const f = artigo === "a";
  return {
    a: `${f ? "a" : "o"} ${name}`,
    da: `${f ? "da" : "do"} ${name}`,
    na: `${f ? "na" : "no"} ${name}`,
  };
}

/** "a gerente financeira" → "da gerente financeira"; "o diretor" → "do diretor"; "Ana" → "de Ana". */
export function ofWhom(who: string) {
  const w = who.trim();
  const m = /^(a|o|as|os)\s+(.+)$/i.exec(w);
  if (!m) return `de ${w}`;
  return `d${m[1].toLowerCase()} ${m[2]}`;
}

const numberFmt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const decimalFmt = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** 4000 → "4.000". */
export const intLabel = (n: number) => numberFmt.format(Math.round(n));
/** 8.9 → "8,9". */
export const oneDecimal = (n: number) => decimalFmt.format(n);
/** 36200 → "36,2 mil"; 90000 → "90 mil"; 712 → "712". */
export function thousandsLabel(n: number) {
  if (Math.abs(n) < 1_000) return intLabel(n);
  const k = Math.round(n / 100) / 10;
  return `${Number.isInteger(k) ? numberFmt.format(k) : decimalFmt.format(k)} mil`;
}
/** Reais sem centavos quando redondo: 9900 → "R$ 99"; 1170 → "R$ 11,70". */
export function brlShort(cents: number) {
  const whole = Math.round(cents) % 100 === 0;
  const value = Math.round(cents) / 100;
  const txt = value.toLocaleString("pt-BR", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
  return `R$ ${txt}`; // espaço inseparável: "R$" nunca fica sozinho no fim da linha
}
const pctLabel = (share: number) => `${Math.round(share * 100)}%`;

/** "1, 2, 3 e 4" (ou "1, 2 ou 3"). */
function joinPt(items: string[], conj: "e" | "ou" = "e") {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} ${conj} ${items[items.length - 1]}`;
}

/** Número por extenso para os títulos ("Quatro casos…"). */
const COUNT_WORDS = ["Nenhum", "Um", "Dois", "Três", "Quatro", "Cinco", "Seis"];
const countWord = (n: number) => COUNT_WORDS[n] ?? String(n);

export interface OmnisTierInput {
  users: number;
  priceCents: number;
}

/** Serviço opcional "AI Solutions Architect" (aparece abaixo da Franquia de IA, à parte do total). */
export interface OmnisArchitectInput {
  /** false = o item não aparece na proposta. */
  included: boolean;
  cents: number;
  /** "mensal" = R$ X/mês · "unico" = valor único. */
  recurrence: "mensal" | "unico";
}

export interface OmnisProposalInput {
  clientName: string;
  /** AAAA-MM-DD */
  issuedAt: string;
  tiers: readonly OmnisTierInput[];
  content: OmnisContent;
  /** Ausente = sem o serviço opcional. */
  architect?: OmnisArchitectInput;
}

export const OMNIS_ARCHITECT_LABEL = "AI Solutions Architect";

/** Linha do serviço opcional nos cartões de investimento (null = não aparece). */
export function omnisArchitectLine(a: OmnisArchitectInput | undefined) {
  if (!a?.included) return null;
  return {
    label: OMNIS_ARCHITECT_LABEL,
    tag: "Serviço opcional",
    value: a.recurrence === "mensal" ? `${brlShort(a.cents)}/mês` : `${brlShort(a.cents)} (único)`,
  };
}

export const isValidIso = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(parse(iso, "yyyy-MM-dd", new Date()).getTime());

/** "dezembro de 2026" */
export const monthYearLabel = (iso: string) => format(parse(iso, "yyyy-MM-dd", new Date()), "MMMM 'de' yyyy", { locale: ptBR });

/** O que falta para gerar a proposta (vazio = pronto). */
export function omnisProblems(input: OmnisProposalInput) {
  const p: string[] = [];
  if (!input.clientName.trim()) p.push("Informe o nome do cliente.");
  if (!isValidIso(input.issuedAt)) p.push("Informe a data da proposta.");
  if (input.tiers.length === 0) p.push("Inclua pelo menos uma faixa de usuários.");
  if (input.tiers.some((t) => !Number.isInteger(t.users) || t.users <= 0)) p.push("Informe a quantidade de usuários de cada faixa.");
  if (input.tiers.some((t) => t.priceCents <= 0)) p.push("Informe o preço por usuário de cada faixa.");
  if (input.architect?.included && !(input.architect.cents > 0)) p.push("Informe o valor do AI Solutions Architect (ou desmarque o serviço opcional).");
  if (input.content.casos.length === 0) p.push("Inclua pelo menos um caso de uso.");
  if (input.content.casos.some((c) => !c.area.trim() || !c.citacao.trim())) p.push("Preencha a área e o pedido de cada caso de uso.");
  return p;
}

/** Dados prontos para o PDF (todo texto variável já montado). */
export function buildOmnisProposal(input: OmnisProposalInput) {
  const name = input.clientName.trim();
  const c = input.content;
  const term = termForms(c);
  const client = clientForms(name, c.artigoCliente);
  const tiers = input.tiers.map((t) => omnisTier(t.users, t.priceCents));
  const cheapest = omnisCheapestTier(tiers);
  const base = tiers[0];
  const cases = c.casos.slice(0, 4);
  const automations = cases.map((k) => ({ itemsPerMonth: k.itensMes, creditsPerItem: k.creditosItem }));
  const usage = omnisUsage(base.users, automations);
  const extra = omnisExtraExample(base.users);
  const n = cases.length;
  const casesWord = n === 1 ? "O caso" : `Os ${countWord(n).toLowerCase()} casos`;

  return {
    clientName: name,
    issuedLabel: monthYearLabel(input.issuedAt),
    footer: `Data Omnis · Proposta para ${client.a}`,
    cover: {
      eyebrow: `Proposta para ${client.a}`,
      lead: `Conversa com os dados ${term.da}, monta automações a partir de um pedido em português e trabalha nos sistemas que ${client.a} já usa.`,
    },
    tool: {
      title: `O que o Omnis faz ${term.pela}`,
      systems: `As automações rodam sozinhas nos sistemas ${term.da} e abrem casos com prazo e dono.`,
    },
    engineer: { ...c.engenheiro, label: `O pedido ${ofWhom(c.engenheiro.quemPede)}` },
    cases: {
      title: n === 1 ? `Um caso para começar ${client.na}` : `${countWord(n)} casos para começar ${client.na}`,
      subtitle: c.casosSubtitulo,
      footnote: c.casosRodape,
      items: cases,
    },
    systems: {
      title: `Nos sistemas ${client.da}, com o dado protegido`,
      connectTitle: `Conecta com o que ${client.a} já usa`,
      connectors: OMNIS_CONNECTORS,
      mcp: `E os servidores MCP ${term.da}, no mesmo preço, quando lançar.`,
      protection: c.protecao,
    },
    investment: {
      title: tiers.length === 2 ? "O investimento, em duas faixas" : tiers.length > 2 ? `O investimento, em ${countWord(tiers.length).toLowerCase()} faixas` : "O investimento",
      tiers: tiers.map((t, i) => ({ ...t, cheapest: i === cheapest })),
      architect: omnisArchitectLine(input.architect),
      included: `${tiers.length === 2 ? "Incluso nas duas faixas" : tiers.length > 2 ? "Incluso em todas as faixas" : "Incluso"}: a conversa com a IA, o AI Engineer, as automações rodando, os conectores do catálogo, a franquia de IA, a implantação e o suporte. Usuário a mais entra pelo mesmo preço.${input.architect?.included ? ` O ${OMNIS_ARCHITECT_LABEL} é opcional, cobrado à parte.` : ""}`,
      footnote: "Valores em reais, com os impostos da nota fiscal do Omnis. Proposta válida por 30 dias.",
    },
    usage: {
      title: `${casesWord} ${n === 1 ? "gasta" : "gastam"} ${pctLabel(usage.casesShare)} da franquia`,
      rows: cases.map((k) => ({
        name: k.automacao,
        items: k.itensMes,
        perItem: k.creditosItem,
        credits: omnisAutomationCredits({ itemsPerMonth: k.itensMes, creditsPerItem: k.creditosItem }),
      })),
      totalLabel: n === 1 ? "O caso" : casesWord,
      ...usage,
      chartLabel: `A franquia de ${intLabel(base.users)} usuários num mês típico: ${thousandsLabel(usage.franchise)} créditos`,
      conclusion: usage.doubledBelowAlert
        ? `Com o dobro das automações, a franquia fica em ${pctLabel(usage.doubledShare)}, abaixo do aviso de ${pctLabel(OMNIS_ALERT_SHARE)}.`
        : `Com o dobro das automações, a franquia chega a ${pctLabel(usage.doubledShare)}: aí entram os créditos adicionais.`,
      footnote: `Volumes de exemplo, para trocar pelos ${client.da}. Créditos por passo: normal ${oneDecimal(OMNIS_STEP_CREDITS.normal)}; com raciocínio ${oneDecimal(OMNIS_STEP_CREDITS.raciocinio)}; simples ${oneDecimal(OMNIS_STEP_CREDITS.simples)}.`,
    },
    extra: {
      choose: `${term.A} escolhe: créditos adicionais, ou a IA segue no limite diário até o mês virar.`,
      price: brlShort(OMNIS_EXTRA_CREDIT_CENTS),
      priceText: `por crédito adicional, em pacotes de ${thousandsLabel(extra.packCredits)} por ${brlShort(extra.packCents)}, só com aprovação por escrito.`,
      example: `Exemplo: num mês de pico, ${term.a} usa ${thousandsLabel(extra.peakCredits)} créditos, ${thousandsLabel(extra.packCredits)} além da franquia de ${thousandsLabel(extra.franchise)}. Um pacote cobre: ${brlShort(extra.packCents)} naquele mês, cerca de ${brlShort(Math.round(extra.perUserCents / 10) * 10)} por usuário.`,
    },
    conditions: [
      `Contrato de ${OMNIS_MONTHS} meses, com nota fiscal.`,
      tiers.length > 1
        ? `O mínimo da faixa, ${joinPt(tiers.map((t) => intLabel(t.users)), "ou")} usuários, pago nos ${OMNIS_MONTHS} meses.`
        : `O mínimo de ${intLabel(base.users)} usuários, pago nos ${OMNIS_MONTHS} meses.`,
      "Reajuste anual pelo IPCA.",
      "Revisão do preço, para os dois lados, se o preço dos modelos ou o dólar mudar mais de 15%.",
      "O excedente só com aprovação por escrito.",
    ],
  };
}

export type OmnisProposalData = ReturnType<typeof buildOmnisProposal>;

/** "Proposta Omnis - CLIENTE - AAAAMMDD.pdf" */
export function omnisFileName(clientName: string, issuedAt: string) {
  const safe = clientName.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  return `Proposta Omnis - ${safe || clientSlug(clientName)} - ${issuedAt.replace(/-/g, "")}.pdf`;
}

/** Garante 4 casos válidos (a IA às vezes devolve mais ou menos): completa com os padrões. */
export function normalizeOmnisContent(c: OmnisContent): OmnisContent {
  const casos = c.casos
    .filter((k) => k.area.trim() && k.citacao.trim())
    .slice(0, 4)
    .map((k) => ({
      ...k,
      citacao: k.citacao.trim().replace(/^["“”']+|["“”']+$/g, ""),
      itensMes: Math.max(0, Math.round(k.itensMes)),
      creditosItem: Math.max(0, Math.round(k.creditosItem * 10) / 10),
    }));
  for (const d of OMNIS_DEFAULT_CONTENT.casos) {
    if (casos.length >= 4) break;
    if (!casos.some((k) => k.area === d.area)) casos.push(d);
  }
  return { ...c, casos };
}
