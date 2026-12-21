/**
 * Regras de negócio — réplica EXATA das fórmulas da planilha "CLAUDE DATAGROUP 2026".
 *
 * Funções puras, sem I/O. Entradas em centavos (inteiros). Os cálculos intermediários
 * NÃO são arredondados (igual ao Google Sheets); o arredondamento acontece só na exibição.
 *
 * Mapa de colunas (planilha → função):
 *   K  Valor Mensal (R$)       = valor digitado  | L ÷ 12
 *   L  Valor Anual (R$)        = K × 12          | valor digitado
 *   M  Imposto NF              = L × 12%         | valor digitado
 *   N  Valor Líquido           = L − M
 *   O  Valor Claude Mensal     = valor digitado
 *   P  Valor Licença Anual     = O × 12          | valor digitado
 *   Q  IOF                     = P × 3,5%        | valor digitado
 *   R  Total Licença           = P + Q           | valor digitado
 *   S  Consultoria             = suporte (anualizado) + treinamento
 *   T  Resultado               = N − R + S
 *   Z  Nº de parcelas          = digitado        | 12 (mensal) ou 1 (anual)
 *   AA Valor por parcela       = L ÷ Z           | valor digitado
 *   AC Saldo a receber         = AA × Z − AB
 *   AE Dias até vencer         = H − hoje
 */

import type { PaymentType } from "./db/schema";

export const NF_TAX_RATE = 0.12;
export const IOF_RATE = 0.035;
const MONTHS = 12;

export interface ContractValues {
  paymentType: PaymentType;
  licensesMonthlyCents: number | null;
  licensesAnnualOverrideCents: number | null;
  taxOverrideCents: number | null;
  claudeMonthlyCents: number | null;
  claudeAnnualOverrideCents: number | null;
  iofOverrideCents: number | null;
  licenseTotalOverrideCents: number | null;
  supportCents: number;
  trainingCents: number;
  /** S digitado à mão (ex.: na Planilha). Vazio = suporte no ano + treinamento. */
  consultingOverrideCents?: number | null;
  installments: number | null;
  installmentOverrideCents: number | null;
  receivedCents: number;
  endAt: string | null;
}

const n = (v: number | null | undefined) => v ?? 0;

/** L — Valor anual cobrado do cliente. */
export const annualValue = (c: ContractValues) => c.licensesAnnualOverrideCents ?? n(c.licensesMonthlyCents) * MONTHS;

/** K — Valor mensal cobrado do cliente. */
export const monthlyValue = (c: ContractValues) => c.licensesMonthlyCents ?? annualValue(c) / MONTHS;

/** M — Imposto da nota fiscal. */
export const nfTax = (c: ContractValues) => c.taxOverrideCents ?? annualValue(c) * NF_TAX_RATE;

/** N — Valor líquido. */
export const netValue = (c: ContractValues) => annualValue(c) - nfTax(c);

/** P — Custo anual da licença Claude. */
export const claudeAnnual = (c: ContractValues) => c.claudeAnnualOverrideCents ?? n(c.claudeMonthlyCents) * MONTHS;

/** Q — IOF sobre a licença. */
export const iof = (c: ContractValues) => c.iofOverrideCents ?? claudeAnnual(c) * IOF_RATE;

/** R — Total da licença (custo). */
export const licenseTotal = (c: ContractValues) => c.licenseTotalOverrideCents ?? claudeAnnual(c) + iof(c);

/** Suporte por mês: mensal = valor informado; anual = valor ÷ 12. */
export const monthlySupport = (c: Pick<ContractValues, "paymentType" | "supportCents">) =>
  c.paymentType === "anual" ? c.supportCents / MONTHS : c.supportCents;

/** Suporte no ano: mensal = valor × 12; anual = valor informado. */
export const annualSupport = (c: Pick<ContractValues, "paymentType" | "supportCents">) =>
  c.paymentType === "anual" ? c.supportCents : c.supportCents * MONTHS;

/** Treinamento para liderança diluído no mês. */
export const monthlyTraining = (c: Pick<ContractValues, "trainingCents">) => c.trainingCents / MONTHS;

/** S — Consultoria (suporte no ano + treinamento). */
export const consulting = (c: Pick<ContractValues, "paymentType" | "supportCents" | "trainingCents" | "consultingOverrideCents">) =>
  c.consultingOverrideCents ?? annualSupport(c) + c.trainingCents;

/** T — Resultado = N − R + S. */
export const result = (c: ContractValues) => netValue(c) - licenseTotal(c) + consulting(c);

/** Z — Nº de parcelas. */
export const installmentsOf = (c: Pick<ContractValues, "installments" | "paymentType">) =>
  c.installments ?? (c.paymentType === "anual" ? 1 : MONTHS);

/** AA — Valor por parcela. */
export const installmentValue = (c: ContractValues) =>
  c.installmentOverrideCents ?? annualValue(c) / installmentsOf(c);

/** AC — Saldo a receber. */
export const balanceDue = (c: ContractValues) => installmentValue(c) * installmentsOf(c) - c.receivedCents;

/** Data de hoje no fuso de Brasília (o servidor pode estar em UTC). */
export function todayInBrazil(): { y: number; m: number; d: number } {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date())
    .split("-")
    .map(Number);
  return { y, m, d };
}

/** AE — Dias até vencer (null sem data de fim). */
export function daysToExpire(c: Pick<ContractValues, "endAt">, today?: Date): number | null {
  if (!c.endAt) return null;
  const end = Date.UTC(+c.endAt.slice(0, 4), +c.endAt.slice(5, 7) - 1, +c.endAt.slice(8, 10));
  const t = today ? { y: today.getFullYear(), m: today.getMonth() + 1, d: today.getDate() } : todayInBrazil();
  const now = Date.UTC(t.y, t.m - 1, t.d);
  return Math.round((end - now) / 86_400_000);
}

export type TermStatus = "ativo" | "a_vencer" | "vencido" | "sem_data";
/** AD — Situação da vigência (a vencer = 60 dias ou menos). */
export function termStatus(c: Pick<ContractValues, "endAt">, today?: Date): TermStatus {
  const d = daysToExpire(c, today);
  if (d === null) return "sem_data";
  if (d < 0) return "vencido";
  if (d <= 60) return "a_vencer";
  return "ativo";
}

export type FinancialStatus = "a_receber" | "recebido";
/** AF — Situação financeira. */
export const financialStatus = (c: ContractValues): FinancialStatus =>
  balanceDue(c) > 0.5 ? "a_receber" : "recebido";

/** Todas as colunas calculadas de um contrato, de uma vez. */
export function computeContract(c: ContractValues, today?: Date) {
  const L = annualValue(c);
  const T = result(c);
  return {
    monthly: monthlyValue(c), // K
    annual: L, // L
    tax: nfTax(c), // M
    net: netValue(c), // N
    claudeAnnual: claudeAnnual(c), // P
    iof: iof(c), // Q
    licenseTotal: licenseTotal(c), // R
    consulting: consulting(c), // S
    result: T, // T
    margin: L > 0 ? T / L : null,
    installments: installmentsOf(c), // Z
    installmentValue: installmentValue(c), // AA
    balanceDue: balanceDue(c), // AC
    daysToExpire: daysToExpire(c, today), // AE
    termStatus: termStatus(c, today), // AD
    financialStatus: financialStatus(c), // AF
  };
}

export type ContractComputed = ReturnType<typeof computeContract>;

/** Soma colunas monetárias de vários contratos (linha de totais da planilha). */
export function sumComputed(rows: ReadonlyArray<ContractComputed>) {
  const keys = ["annual", "tax", "net", "claudeAnnual", "iof", "licenseTotal", "consulting", "result", "balanceDue"] as const;
  const out = Object.fromEntries(keys.map((k) => [k, 0])) as Record<(typeof keys)[number], number>;
  for (const r of rows) for (const k of keys) out[k] += r[k];
  return out;
}

/**
 * Calculadora de Proposta — Licenças de IA.
 * Réplica das abas "Mensal" e "Anual" de "Calculadora_De_Licencas (1).xlsx".
 * Ferramenta de simulação (não persiste no banco); valores em centavos, sem
 * arredondamento intermediário (arredonda só na exibição, como o Excel).
 *
 * Por linha de licença:
 *   C  Custo dólar        fixo editável
 *   D  Valor do dólar     fixo editável
 *   E  Valor unit. (R$)   = C × D            | valor fixo/digitado
 *   F  IOF                = E × 3,5%         | valor digitado
 *   G  Custo licença      = E + F            | valor digitado
 *   H  Quantidade         ENTRADA (laranja)
 *   J  Valor unitário     ENTRADA (laranja) — preço mensal por licença ao cliente
 * Mensal:  I = G × H · K = J × 12% · L = J − K · M = H × J · N = H × L · O = N − I · P = O ÷ M
 * Anual:   tudo × 12 meses (custo, valor cliente, líquido e resultado).
 * Margem = resultado ÷ valor cliente, só das licenças (o suporte não entra).
 */

/** O anual é sempre 12 meses. */
export const LICENSE_CALC_MONTHS = 12;

export interface LicenseReference {
  name: string;
  /** Custo em dólar padrão (C), em centavos de dólar. */
  usdCostCents: number;
  /** Valor unitário em reais padrão (E). null = fórmula C × D. */
  unitCostCents: number | null;
  /** Preço de referência fixo, sem margem — usado como valor unitário padrão. */
  zeroMarginCents: number;
  /** Preço de referência para licitação/edital — tabela de apoio à parte. */
  biddingCents: number;
}

/** Valor do dólar padrão (D) da planilha, em centavos. */
export const DEFAULT_FX_RATE_CENTS = 5_00;

/** Aba "Mensal" (valores padrão da planilha + tabelas de apoio, por licença/mês). */
export const MONTHLY_LICENSE_REFERENCE: readonly LicenseReference[] = [
  { name: "Claude Team Standard", usdCostCents: 25_00, unitCostCents: 138_00, zeroMarginCents: 171_00, biddingCents: 210_00 },
  { name: "Claude Team Premium", usdCostCents: 125_00, unitCostCents: 688_00, zeroMarginCents: 849_00, biddingCents: 990_00 },
  { name: "ChatGPT Business", usdCostCents: 20_00, unitCostCents: null, zeroMarginCents: 168_00, biddingCents: 168_00 },
];

/** Aba "Anual" (valores padrão da planilha + tabelas de apoio, equivalente mensal). */
export const ANNUAL_LICENSE_REFERENCE: readonly LicenseReference[] = [
  { name: "Claude Team Standard", usdCostCents: 25_00, unitCostCents: 110_00, zeroMarginCents: 136_00, biddingCents: 171_00 },
  { name: "Claude Team Premium", usdCostCents: 125_00, unitCostCents: 550_00, zeroMarginCents: 689_00, biddingCents: 854_00 },
  { name: "ChatGPT Business", usdCostCents: 20_00, unitCostCents: null, zeroMarginCents: 168_00, biddingCents: 168_00 },
];

/**
 * Suporte mensal: taxa fixa pela quantidade TOTAL de licenças (todas as linhas),
 * faixas por volume.
 */
export const SUPPORT_FEE_TIERS: readonly { minQuantity: number; cents: number }[] = [
  { minQuantity: 51, cents: 4_500_00 },
  { minQuantity: 41, cents: 2_800_00 },
  { minQuantity: 21, cents: 1_500_00 },
  { minQuantity: 11, cents: 990_00 },
  { minQuantity: 5, cents: 490_00 },
];

/** Taxa de suporte mensal para a quantidade total de licenças (0 abaixo de 5). */
export function supportFeeFor(totalQuantity: number) {
  return SUPPORT_FEE_TIERS.find((t) => totalQuantity >= t.minQuantity)?.cents ?? 0;
}

export interface LicenseCalcRowInput {
  name: string;
  /** Custo em dólar (C), em centavos de dólar. */
  usdCostCents: number;
  /** Valor do dólar (D), em centavos (ex.: 520 = R$ 5,20; aceita fração). */
  fxRateCents: number;
  /** Valor unitário em reais (E) fixo/digitado — null/ausente usa C × D. */
  unitCostOverrideCents?: number | null;
  /** IOF (F) digitado — null/ausente usa E × 3,5%. */
  iofOverrideCents?: number | null;
  /** Custo da licença (G) digitado — null/ausente usa E + F. */
  licenseCostOverrideCents?: number | null;
  /** Quantidade de licenças (H). */
  quantity: number;
  /** Valor unitário mensal cobrado do cliente (J), em centavos. */
  unitPriceCents: number;
}

/** E, F, G — custo da licença em reais, cada etapa com ajuste manual opcional. */
export function licenseCostOf(row: LicenseCalcRowInput) {
  const unitCostCents = row.unitCostOverrideCents ?? (row.usdCostCents * row.fxRateCents) / 100; // E
  const iofCents = row.iofOverrideCents ?? unitCostCents * IOF_RATE; // F
  const licenseCostCents = row.licenseCostOverrideCents ?? unitCostCents + iofCents; // G
  return { unitCostCents, iofCents, licenseCostCents };
}

/**
 * Uma linha da calculadora. `months` = 1 (aba Mensal) ou 12 (aba Anual):
 * custo, valor cliente, líquido e resultado são multiplicados por `months`.
 */
export function computeLicenseRow(row: LicenseCalcRowInput, months: number) {
  const { unitCostCents, iofCents, licenseCostCents } = licenseCostOf(row);
  const q = row.quantity;
  const totalCostCents = licenseCostCents * q * months; // I (mensal) · J (anual)
  const taxUnitCents = row.unitPriceCents * NF_TAX_RATE; // K
  const netUnitCents = row.unitPriceCents - taxUnitCents; // L
  const clientTotalCents = q * row.unitPriceCents * months; // M (mensal) · N (anual)
  const taxCents = clientTotalCents * NF_TAX_RATE; // imposto 12% sobre o total
  const netTotalCents = clientTotalCents - taxCents; // N (mensal) · P (anual)
  const resultCents = q === 0 ? 0 : netTotalCents - totalCostCents; // O (mensal) · Q (anual)
  const margin = q === 0 || clientTotalCents === 0 ? null : resultCents / clientTotalCents; // P · R
  return {
    unitCostCents,
    iofCents,
    licenseCostCents,
    totalCostCents,
    taxUnitCents,
    netUnitCents,
    clientTotalCents,
    taxCents,
    netTotalCents,
    resultCents,
    margin,
  };
}

export type LicenseCalcResult = ReturnType<typeof computeLicenseRow>;

/** Linha de totais (soma as linhas; margem = resultado ÷ valor cliente, sem suporte). */
export function sumLicenseRows(rows: ReadonlyArray<LicenseCalcResult>, quantities: ReadonlyArray<number>) {
  const sum = (k: "totalCostCents" | "clientTotalCents" | "taxCents" | "netTotalCents" | "resultCents") =>
    rows.reduce((s, r) => s + r[k], 0);
  const clientTotalCents = sum("clientTotalCents");
  const resultCents = sum("resultCents");
  return {
    quantity: quantities.reduce((s, n) => s + n, 0),
    totalCostCents: sum("totalCostCents"),
    clientTotalCents,
    taxCents: sum("taxCents"),
    netTotalCents: sum("netTotalCents"),
    resultCents,
    margin: clientTotalCents === 0 ? null : resultCents / clientTotalCents,
  };
}

/**
 * Suporte mensal em uso: o valor digitado à mão (quando houver) prevalece sobre
 * a faixa automática pela quantidade. `null` = automático. Nunca negativo.
 */
export function supportMonthlyFor(totalQuantity: number, overrideMonthlyCents: number | null = null) {
  if (overrideMonthlyCents !== null && Number.isFinite(overrideMonthlyCents)) return Math.max(0, Math.round(overrideMonthlyCents));
  return supportFeeFor(totalQuantity);
}

/**
 * Indicadores: valor total cliente, suporte (automático pela quantidade total de
 * licenças, ou o valor mensal digitado) e a soma dos dois — no período
 * (`months` = 1 mensal, 12 anual).
 */
export function licenseProposalSummary(
  clientTotalCents: number,
  totalQuantity: number,
  months: number,
  supportOverrideMonthlyCents: number | null = null,
) {
  const supportMonthlyCents = supportMonthlyFor(totalQuantity, supportOverrideMonthlyCents);
  const supportCents = supportMonthlyCents * months;
  return { clientTotalCents, supportMonthlyCents, supportCents, grandTotalCents: clientTotalCents + supportCents };
}

// ——— Pro rata (igual à cobrança da Anthropic) ———
/*
 * A Anthropic cobra assentos adicionais de forma proporcional (pro rata) até a
 * próxima fatura, contando o TEMPO EXATO, até o segundo (como o Stripe):
 *
 *   fração = (renovação − compra) ÷ (renovação − início do período)
 *   início do período = renovação − 12 meses (anual) ou − 1 mês (mensal)
 *   valor  = valor do período cheio × fração, arredondado ao centavo
 *            (sobre o total, não por assento)
 *
 * Caso real (print da Anthropic, 21/12/2026): 5 assentos Standard anuais
 * × R$ 1.320,00 = R$ 6.600,00; próxima fatura 28/10/2027 → R$ 5.629,86
 * = 311 dias, 8h21min e 11 a 58 segundos restantes de 365 dias. Nenhum minuto
 * inteiro reproduz esse valor — por isso, para bater no centavo, há o modo
 * "igual à Anthropic" (fração = total a pagar hoje ÷ valor cheio na Anthropic).
 * Só com as datas, a conta por dia inteiro dá R$ 5.623,56 (311 dias).
 */

/** Data "AAAA-MM-DD" + hora "HH:MM" ou "HH:MM:SS" → segundos desde 1970 (relógio local, sem fuso). */
export function wallClockSeconds(date: string, time = ""): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const t = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec((time || "00:00").trim());
  if (!d || !t) return null;
  const [y, mo, da] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const [h, mi, se] = [Number(t[1]), Number(t[2]), Number(t[3] ?? 0)];
  if (mo < 1 || mo > 12 || da < 1 || h > 23 || mi > 59 || se > 59) return null;
  const ms = Date.UTC(y, mo - 1, da, h, mi, se);
  const back = new Date(ms);
  if (back.getUTCDate() !== da || back.getUTCMonth() !== mo - 1) return null; // ex.: 31/02
  return ms / 1000;
}

/** "AAAA-MM-DD" menos N meses (dia que não existe vira o último dia do mês: 31/03 − 1 mês = 28/02). */
export function minusMonths(date: string, months: number): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  if (!d) return null;
  const total = Number(d[1]) * 12 + (Number(d[2]) - 1) - months;
  const y = Math.floor(total / 12);
  const m = total - y * 12; // 0–11
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const day = Math.min(Number(d[3]), lastDay);
  return `${String(y).padStart(4, "0")}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export interface ProRataInput {
  /** Próxima fatura (renovação) — AAAA-MM-DD. */
  renewalDate: string;
  /** Horário da renovação na Anthropic (HH:MM ou HH:MM:SS). Vazio = 00:00. */
  renewalTime?: string;
  /** Data da compra — AAAA-MM-DD. */
  purchaseDate: string;
  /** Horário da compra (HH:MM ou HH:MM:SS). Vazio = 00:00. */
  purchaseTime?: string;
  /** 12 = contrato anual · 1 = mensal. */
  periodMonths: number;
}

/**
 * Fração do período que falta pagar (0 a 1) e os detalhes para mostrar na tela.
 * null = datas inválidas.
 */
export function proRataFraction(input: ProRataInput) {
  const start = minusMonths(input.renewalDate, input.periodMonths);
  if (!start) return null;
  const end = wallClockSeconds(input.renewalDate, input.renewalTime);
  const begin = wallClockSeconds(start, input.renewalTime);
  const buy = wallClockSeconds(input.purchaseDate, input.purchaseTime);
  if (end === null || begin === null || buy === null || end <= begin) return null;
  const period = end - begin;
  const remaining = Math.min(Math.max(end - buy, 0), period);
  return {
    periodStart: start,
    periodDays: period / 86_400,
    remainingSeconds: remaining,
    remainingDays: Math.floor(remaining / 86_400),
    remainingHours: Math.floor((remaining % 86_400) / 3600),
    remainingMins: Math.floor((remaining % 3600) / 60),
    remainingSecs: remaining % 60,
    fraction: remaining / period,
    /** Compra antes do início do período (cobra o período inteiro) ou na/depois da renovação (nada). */
    outside: buy < begin ? ("antes" as const) : buy >= end ? ("depois" as const) : null,
  };
}

/**
 * Fração igual à da Anthropic, a partir do que ela mostrou na tela: "Total a
 * pagar hoje" ÷ valor cheio do período (ex.: 5.629,86 ÷ 6.600,00). null = inválido.
 */
export function proRataFractionFromQuote(chargedCents: number, fullCents: number): number | null {
  if (!(fullCents > 0) || !(chargedCents >= 0) || chargedCents > fullCents) return null;
  return chargedCents / fullCents;
}

/** Segundos de relógio → "AAAA-MM-DD" e "HH:MM:SS". */
function wallClockParts(seconds: number) {
  const d = new Date(Math.round(seconds) * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${String(d.getUTCFullYear()).padStart(4, "0")}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`,
    time: `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`,
  };
}

/**
 * Descobre o momento exato da renovação (dia e HORA) a partir do valor que a
 * Anthropic mostrou. A Anthropic (Stripe) cobra até o segundo:
 *   cobrado = valor cheio × (renovação − compra) ÷ (renovação − início do período)
 * Sabendo o valor cobrado e QUANDO ele foi visto (data + hora da compra), o
 * tempo que faltava é fração × duração do período, e a renovação = compra + isso.
 * Com o horário da renovação, qualquer simulação depois ("Agora") bate no centavo.
 *
 * `renewalDate` = a data da próxima fatura digitada (para a duração do período).
 * Se o valor indicar outra data, `matchesDate` = false (data digitada errada).
 * `uncertaintySeconds`: o centavo arredondado deixa uma folga de ± alguns segundos.
 */
export function proRataRenewalFromQuote(
  input: { renewalDate: string; purchaseDate: string; purchaseTime: string; periodMonths: number },
  chargedCents: number,
  fullCents: number,
) {
  const f = proRataFractionFromQuote(chargedCents, fullCents);
  const buy = wallClockSeconds(input.purchaseDate, input.purchaseTime);
  if (f === null || buy === null || !input.purchaseTime.trim() || f <= 0 || f >= 1) return null;
  const periodSecondsFor = (renewalDate: string) => {
    const start = minusMonths(renewalDate, input.periodMonths);
    const end = wallClockSeconds(renewalDate);
    const begin = start ? wallClockSeconds(start) : null;
    return end === null || begin === null || end <= begin ? null : end - begin;
  };
  let period = periodSecondsFor(input.renewalDate);
  if (period === null) return null;
  let renewal = buy + f * period;
  // A data indicada pode ser outra (e o período, ter outra duração): recalcula uma vez.
  const firstGuess = wallClockParts(renewal).date;
  if (firstGuess !== input.renewalDate) {
    const p2 = periodSecondsFor(firstGuess);
    if (p2 !== null) {
      period = p2;
      renewal = buy + f * period;
    }
  }
  const { date, time } = wallClockParts(renewal);
  const halfCent = 0.5 / fullCents;
  return { date, time, matchesDate: date === input.renewalDate, uncertaintySeconds: Math.ceil(halfCent * period) };
}

/** Valor proporcional, arredondado ao centavo (sobre o total, não por unidade — igual à Anthropic). */
export const proRataCents = (fullPeriodCents: number, fraction: number) => Math.round(fullPeriodCents * fraction);

/**
 * Faixa possível quando os horários não são conhecidos: a diferença entre o
 * horário da renovação e o da compra fica entre −24h e +24h, então o valor fica
 * entre "dias inteiros − 1" e "dias inteiros + 1".
 */
export function proRataDayRange(fullPeriodCents: number, input: ProRataInput) {
  const f = proRataFraction({ ...input, renewalTime: "", purchaseTime: "" });
  if (!f) return null;
  const perDay = 1 / f.periodDays;
  return {
    lowCents: proRataCents(fullPeriodCents, Math.max(0, f.fraction - perDay)),
    highCents: proRataCents(fullPeriodCents, Math.min(1, f.fraction + perDay)),
  };
}

export interface ProRataLicenseLine {
  name: string;
  quantity: number;
  /** Preço por licença/mês no fornecedor (Anthropic: Standard R$ 110, Premium R$ 550), sem IOF. */
  vendorUnitCents: number;
  /** Preço por licença/mês ao cliente (já com o nosso lucro). */
  clientUnitCents: number;
}

/** Fornecedor da licença pelo nome (Claude = Anthropic, ChatGPT = OpenAI). */
export function licenseVendor(name: string) {
  return /^claude/i.test(name.trim()) ? "Anthropic" : /chatgpt|openai/i.test(name) ? "OpenAI" : "Fornecedor";
}

/**
 * Resumo da pro rata: o que pagamos ao fornecedor (Anthropic) e o que o cliente
 * paga (com o nosso lucro), cada linha = quantidade × preço × meses × fração,
 * arredondado no total da linha (como a Anthropic). O suporte é só do cliente.
 * Diferença = cliente − fornecedor (antes de impostos e IOF).
 */
export function proRataSummary(lines: ReadonlyArray<ProRataLicenseLine>, months: number, fraction: number, supportFullCents = 0) {
  const rows = lines
    .filter((l) => l.quantity > 0)
    .map((l) => {
      const vendorFullCents = Math.round(l.quantity * l.vendorUnitCents * months);
      const clientFullCents = Math.round(l.quantity * l.clientUnitCents * months);
      return {
        name: l.name,
        vendor: licenseVendor(l.name),
        quantity: l.quantity,
        vendorUnitCents: l.vendorUnitCents,
        clientUnitCents: l.clientUnitCents,
        vendorFullCents,
        clientFullCents,
        vendorCents: proRataCents(vendorFullCents, fraction),
        clientCents: proRataCents(clientFullCents, fraction),
      };
    });
  const sum = (k: "vendorFullCents" | "clientFullCents" | "vendorCents" | "clientCents") => rows.reduce((s, r) => s + r[k], 0);
  const supportCents = proRataCents(supportFullCents, fraction);
  const vendorCents = sum("vendorCents");
  const clientLicensesCents = sum("clientCents");
  const clientCents = clientLicensesCents + supportCents;
  const vendors = [...new Set(rows.map((r) => r.vendor))];
  return {
    rows,
    vendors,
    vendorFullCents: sum("vendorFullCents"),
    vendorCents,
    clientLicensesCents,
    supportCents,
    clientCents,
    differenceCents: clientCents - vendorCents,
  };
}

// ——— Omnis (proposta "Omnis: a IA que trabalha na operação") ———
/*
 * Preço por usuário por mês, com a IA inclusa. Cada faixa da proposta tem:
 *   Mensalidade = usuários × preço por usuário
 *   12 meses    = mensalidade × 12
 *   Franquia    = usuários × 300 créditos por mês (300 usuários = 90 mil)
 * O preço por usuário vem da tabela de faixas abaixo (só a quantidade de
 * usuários é digitada): o total inteiro usa o preço da faixa em que cai.
 */

/** Contrato do Omnis: 12 meses. */
export const OMNIS_MONTHS = 12;
/** Franquia de IA por usuário por mês, em créditos. */
export const OMNIS_CREDITS_PER_USER = 300;
/**
 * Tabela de preços por usuário/mês. `upTo` = maior quantidade da faixa
 * (null = acima de 600, sem limite).
 *   Até 15: R$ 300 · 16–30: R$ 250 · 31–50: R$ 200 · 51–100: R$ 150
 *   101–300: R$ 115 · 301–600: R$ 99 · acima de 600: R$ 89
 */
export const OMNIS_PRICE_TABLE: readonly { upTo: number | null; priceCents: number }[] = [
  { upTo: 15, priceCents: 300_00 },
  { upTo: 30, priceCents: 250_00 },
  { upTo: 50, priceCents: 200_00 },
  { upTo: 100, priceCents: 150_00 },
  { upTo: 300, priceCents: 115_00 },
  { upTo: 600, priceCents: 99_00 },
  { upTo: null, priceCents: 89_00 },
];

export type OmnisPriceTable = readonly { upTo: number | null; priceCents: number }[];

/**
 * Preço por usuário/mês (centavos) para uma quantidade de usuários; 0 se não houver
 * usuários. `table` = tabela em uso (a padrão ou a editada na tela para uma condição especial).
 */
export function omnisPricePerUserCents(users: number, table: OmnisPriceTable = OMNIS_PRICE_TABLE): number {
  if (!Number.isFinite(users) || users <= 0) return 0;
  const row = table.find((r) => r.upTo === null || users <= r.upTo);
  return row ? Math.max(0, row.priceCents) : 0;
}

/** Posição da faixa da tabela para uma quantidade de usuários (-1 se não houver usuários). */
export function omnisPriceBandIndex(users: number): number {
  if (!Number.isFinite(users) || users <= 0) return -1;
  return OMNIS_PRICE_TABLE.findIndex((r) => r.upTo === null || users <= r.upTo);
}

/**
 * Tabela com os preços editados (mesmas faixas da padrão). Preço ausente ou
 * inválido usa o da tabela padrão.
 */
export function omnisPriceTableWith(prices: ReadonlyArray<number | null | undefined>): OmnisPriceTable {
  return OMNIS_PRICE_TABLE.map((r, i) => {
    const v = prices[i];
    return { upTo: r.upTo, priceCents: typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : r.priceCents };
  });
}

/**
 * Preço por usuário de uma opção da proposta: o valor digitado (condição especial)
 * prevalece; sem ele, sai da tabela pela quantidade de usuários.
 */
export function omnisOptionPriceCents(users: number, overrideCents: number | null = null, table: OmnisPriceTable = OMNIS_PRICE_TABLE) {
  if (overrideCents !== null && Number.isFinite(overrideCents)) return Math.max(0, Math.round(overrideCents));
  return omnisPricePerUserCents(users, table);
}

/** Serviço opcional "AI Solutions Architect": valor padrão (editável na tela). */
export const OMNIS_ARCHITECT_DEFAULT_CENTS = 1_500_00;

/** Nome da faixa da tabela: "Até 15", "16 a 30", …, "Acima de 600". */
export function omnisPriceBandLabel(users: number): string {
  if (!Number.isFinite(users) || users <= 0) return "—";
  let from = 1;
  for (const r of OMNIS_PRICE_TABLE) {
    if (r.upTo === null) return `Acima de ${from - 1}`;
    if (users <= r.upTo) return from === 1 ? `Até ${r.upTo}` : `${from} a ${r.upTo}`;
    from = r.upTo + 1;
  }
  return "—";
}

/** Quantidades-padrão de usuários das opções da proposta (o preço sai da tabela). */
export const OMNIS_DEFAULT_USERS: readonly number[] = [300, 600];
/** Opções-padrão da proposta, com o preço da tabela. */
export const OMNIS_DEFAULT_TIERS: readonly { users: number; priceCents: number }[] = OMNIS_DEFAULT_USERS.map((users) => ({
  users,
  priceCents: omnisPricePerUserCents(users),
}));
/** Crédito adicional: R$ 0,35, vendido em pacotes de 10 mil (R$ 3.500). */
export const OMNIS_EXTRA_CREDIT_CENTS = 35;
export const OMNIS_EXTRA_PACK_CREDITS = 10_000;
/** O administrador recebe aviso quando o consumo passa de 80% da franquia. */
export const OMNIS_ALERT_SHARE = 0.8;
/**
 * Consumo típico fora das automações, por usuário por mês (proposta de referência:
 * 300 usuários → conversas 36,2 mil e AI Engineer 6,5 mil créditos).
 */
export const OMNIS_CHAT_CREDITS_PER_USER = 36_200 / 300;
export const OMNIS_ENGINEER_CREDITS_PER_USER = 6_500 / 300;
/** Créditos por passo de automação (nota da proposta): simples, normal e com raciocínio. */
export const OMNIS_STEP_CREDITS = { simples: 0.1, normal: 1.4, raciocinio: 7.5 } as const;

/** Uma faixa de preço: mensalidade, 12 meses e franquia de créditos. */
export function omnisTier(users: number, priceCents: number) {
  const monthlyCents = users * priceCents;
  return {
    users,
    priceCents,
    monthlyCents,
    annualCents: monthlyCents * OMNIS_MONTHS,
    creditsPerMonth: users * OMNIS_CREDITS_PER_USER,
  };
}

export type OmnisTier = ReturnType<typeof omnisTier>;

/** Índice da faixa com o menor preço por usuário (selo "Menor preço por pessoa"); null com 1 faixa ou empate. */
export function omnisCheapestTier(tiers: ReadonlyArray<Pick<OmnisTier, "priceCents">>) {
  if (tiers.length < 2) return null;
  const min = Math.min(...tiers.map((t) => t.priceCents));
  const idx = tiers.map((t, i) => (t.priceCents === min ? i : -1)).filter((i) => i >= 0);
  return idx.length === 1 ? idx[0] : null;
}

export interface OmnisAutomation {
  itemsPerMonth: number;
  creditsPerItem: number;
}

/** Créditos no mês de uma automação = itens no mês × créditos por item. */
export const omnisAutomationCredits = (a: OmnisAutomation) => a.itemsPerMonth * a.creditsPerItem;

/**
 * Consumo da franquia num mês típico (gráfico "Os quatro casos gastam X% da franquia"):
 * conversas + AI Engineer (proporcionais aos usuários) + automações; folga = o que sobra.
 */
export function omnisUsage(users: number, automations: ReadonlyArray<OmnisAutomation>) {
  const franchise = users * OMNIS_CREDITS_PER_USER;
  const chat = users * OMNIS_CHAT_CREDITS_PER_USER;
  const engineer = users * OMNIS_ENGINEER_CREDITS_PER_USER;
  const items = automations.reduce((s, a) => s + a.itemsPerMonth, 0);
  const cases = automations.reduce((s, a) => s + omnisAutomationCredits(a), 0);
  const used = chat + engineer + cases;
  const share = (credits: number) => (franchise === 0 ? 0 : credits / franchise);
  const doubledShare = share(chat + engineer + 2 * cases);
  return {
    franchise,
    chat,
    engineer,
    items,
    cases,
    slack: Math.max(0, franchise - used),
    over: Math.max(0, used - franchise),
    casesShare: share(cases),
    usedShare: share(used),
    /** "Com o dobro das automações, a franquia fica em X%". */
    doubledShare,
    doubledBelowAlert: doubledShare < OMNIS_ALERT_SHARE,
  };
}

/**
 * Exemplo de mês de pico: usa 1 pacote além da franquia. Custo do pacote e
 * quanto isso dá por usuário naquele mês.
 */
export function omnisExtraExample(users: number) {
  const franchise = users * OMNIS_CREDITS_PER_USER;
  const packCents = OMNIS_EXTRA_PACK_CREDITS * OMNIS_EXTRA_CREDIT_CENTS;
  return {
    franchise,
    peakCredits: franchise + OMNIS_EXTRA_PACK_CREDITS,
    packCredits: OMNIS_EXTRA_PACK_CREDITS,
    packCents,
    perUserCents: users > 0 ? packCents / users : 0,
  };
}