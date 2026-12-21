import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  ANNUAL_LICENSE_REFERENCE,
  computeContract,
  computeLicenseRow,
  DEFAULT_FX_RATE_CENTS,
  consulting,
  licenseProposalSummary,
  MONTHLY_LICENSE_REFERENCE,
  OMNIS_DEFAULT_TIERS,
  omnisAutomationCredits,
  omnisCheapestTier,
  omnisPriceBandLabel,
  omnisPricePerUserCents,
  omnisPriceTableWith,
  omnisPriceBandIndex,
  omnisOptionPriceCents,
  OMNIS_ARCHITECT_DEFAULT_CENTS,
  omnisExtraExample,
  omnisTier,
  omnisUsage,
  sumLicenseRows,
  supportFeeFor,
  supportMonthlyFor,
  minusMonths,
  proRataCents,
  proRataDayRange,
  proRataFraction,
  wallClockSeconds,
  proRataFractionFromQuote,
  proRataSummary,
  proRataRenewalFromQuote,
  licenseVendor,
  type ContractValues,
  type LicenseCalcRowInput,
  type LicenseReference,
} from "./calc";

/**
 * Valores fictícios, mas seguindo exatamente os padrões de fórmula da planilha.
 * A conferência com os dados reais é feita por `npm run import:planilha -- --check`.
 */

const base: ContractValues = {
  paymentType: "mensal",
  licensesMonthlyCents: null,
  licensesAnnualOverrideCents: null,
  taxOverrideCents: null,
  claudeMonthlyCents: null,
  claudeAnnualOverrideCents: null,
  iofOverrideCents: null,
  licenseTotalOverrideCents: null,
  supportCents: 0,
  trainingCents: 0,
  installments: null,
  installmentOverrideCents: null,
  receivedCents: 0,
  endAt: null,
};

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

describe("linha padrão (L = K×12, P = O×12)", () => {
  // K 1.000,00 · O 800,00 · suporte mensal 300,00
  const c = computeContract({ ...base, licensesMonthlyCents: 1_000_00, claudeMonthlyCents: 800_00, supportCents: 300_00 });

  it("L = K × 12", () => close(c.annual, 12_000_00));
  it("M = L × 12%", () => close(c.tax, 1_440_00));
  it("N = L − M", () => close(c.net, 10_560_00));
  it("P = O × 12", () => close(c.claudeAnnual, 9_600_00));
  it("Q = P × 3,5%", () => close(c.iof, 336_00));
  it("R = P + Q", () => close(c.licenseTotal, 9_936_00));
  it("S = suporte mensal × 12", () => close(c.consulting, 3_600_00));
  it("T = N − R + S", () => close(c.result, 10_560_00 - 9_936_00 + 3_600_00));
});

describe("valores digitados na planilha substituem a fórmula", () => {
  it("L digitado → K = L ÷ 12", () => {
    const c = computeContract({ ...base, licensesAnnualOverrideCents: 6_000_00 });
    close(c.monthly, 500_00);
    close(c.annual, 6_000_00);
  });

  it("M, P, Q e R digitados", () => {
    const c = computeContract({
      ...base,
      paymentType: "anual",
      licensesAnnualOverrideCents: 10_000_00,
      taxOverrideCents: 1_000_00,
      claudeAnnualOverrideCents: 7_000_00,
      iofOverrideCents: 300_00,
      licenseTotalOverrideCents: 7_500_00,
    });
    close(c.tax, 1_000_00);
    close(c.claudeAnnual, 7_000_00);
    close(c.iof, 300_00);
    close(c.licenseTotal, 7_500_00); // não é P + Q: vale o digitado
    close(c.result, 9_000_00 - 7_500_00);
  });

  it("não arredonda no meio do cálculo (igual ao Sheets)", () => {
    const c = computeContract({ ...base, paymentType: "anual", licensesAnnualOverrideCents: 1_112_83 });
    close(c.tax, 1_112_83 * 0.12); // 13.353,96 centavos, com fração
  });
});

describe("consultoria (S)", () => {
  it("anual: suporte informado no ano entra inteiro", () => {
    const c = { paymentType: "anual" as const, supportCents: 12_000_00, trainingCents: 0 };
    close(consulting(c), 12_000_00);
  });

  it("treinamento soma na consultoria", () => {
    const c = { paymentType: "mensal" as const, supportCents: 0, trainingCents: 6_000_00 };
    close(consulting(c), 6_000_00);
  });

  it("licenças não entram na consultoria", () => {
    const c = computeContract({ ...base, licensesMonthlyCents: 99_999_00 });
    close(c.consulting, 0);
  });
});

describe("financeiro e vigência", () => {
  it("AA = L ÷ Z e AC = AA × Z − recebido", () => {
    const c = computeContract({ ...base, licensesMonthlyCents: 1_000_00, installments: 12, receivedCents: 2_000_00 });
    close(c.installmentValue, 1_000_00);
    close(c.balanceDue, 10_000_00);
    assert.equal(c.financialStatus, "a_receber");
  });

  it("parcela digitada (com desconto) prevalece", () => {
    const c = computeContract({ ...base, licensesMonthlyCents: 1_000_00, installments: 12, installmentOverrideCents: 750_00 });
    close(c.balanceDue, 9_000_00);
  });

  it("anual sem nº de parcelas = 1 parcela", () => {
    const c = computeContract({ ...base, paymentType: "anual", licensesAnnualOverrideCents: 5_000_00 });
    assert.equal(c.installments, 1);
    close(c.balanceDue, 5_000_00);
  });

  it("dias até vencer e situação da vigência", () => {
    const today = new Date(2026, 10, 17);
    assert.equal(computeContract({ ...base, endAt: "2026-11-27" }, today).daysToExpire, 10);
    assert.equal(computeContract({ ...base, endAt: "2026-11-27" }, today).termStatus, "a_vencer");
    assert.equal(computeContract({ ...base, endAt: "2027-11-17" }, today).termStatus, "ativo");
    assert.equal(computeContract({ ...base, endAt: "2026-11-01" }, today).termStatus, "vencido");
    assert.equal(computeContract(base, today).termStatus, "sem_data");
  });
});

/** Linha com os valores padrão da planilha (C, D, E fixos) + quantidade e valor unitário. */
const sheetRow = (ref: LicenseReference, quantity: number, extra: Partial<LicenseCalcRowInput> = {}): LicenseCalcRowInput => ({
  name: ref.name,
  usdCostCents: ref.usdCostCents,
  fxRateCents: DEFAULT_FX_RATE_CENTS,
  unitCostOverrideCents: ref.unitCostCents,
  quantity,
  unitPriceCents: ref.zeroMarginCents,
  ...extra,
});

describe("calculadora de licenças — mensal (= aba Mensal da planilha)", () => {
  // Planilha: Standard 4 × R$ 171, Premium 1 × R$ 849, ChatGPT 0.
  const [stdRef, premRef, gptRef] = MONTHLY_LICENSE_REFERENCE;
  const std = computeLicenseRow(sheetRow(stdRef, 4), 1);
  const prem = computeLicenseRow(sheetRow(premRef, 1), 1);
  const gpt = computeLicenseRow(sheetRow(gptRef, 0), 1);
  const totals = sumLicenseRows([std, prem, gpt], [4, 1, 0]);

  it("E fixo da planilha (138) · F = E × 3,5% · G = E + F", () => {
    close(std.unitCostCents, 138_00);
    close(std.iofCents, 4_83);
    close(std.licenseCostCents, 142_83);
  });
  it("I = G × H", () => close(std.totalCostCents, 571_32));
  it("K = J × 12% · L = J − K", () => {
    close(std.taxUnitCents, 20_52);
    close(std.netUnitCents, 150_48);
  });
  it("M = H × J (valor total cliente mensal)", () => close(std.clientTotalCents, 684_00));
  it("N = H × L (valor líquido)", () => close(std.netTotalCents, 601_92));
  it("O = N − I (resultado)", () => close(std.resultCents, 30_60));
  it("P = O ÷ M (margem)", () => close(std.margin!, 0.044736842105263));

  it("Premium igual à planilha", () => {
    close(prem.licenseCostCents, 712_08);
    close(prem.clientTotalCents, 849_00);
    close(prem.netTotalCents, 747_12);
    close(prem.resultCents, 35_04);
  });

  it("ChatGPT: E = C × D quando não há valor fixo", () => {
    close(gpt.unitCostCents, 100_00);
    close(gpt.licenseCostCents, 103_50);
  });

  it("quantidade zero → tudo zerado e margem vazia", () => {
    assert.equal(gpt.totalCostCents, 0);
    assert.equal(gpt.clientTotalCents, 0);
    assert.equal(gpt.netTotalCents, 0);
    assert.equal(gpt.resultCents, 0);
    assert.equal(gpt.margin, null);
  });

  it("totais = linha 9 da planilha (margem só das licenças)", () => {
    assert.equal(totals.quantity, 5);
    close(totals.totalCostCents, 1_283_40);
    close(totals.clientTotalCents, 1_533_00);
    close(totals.netTotalCents, 1_349_04);
    close(totals.resultCents, 65_64);
    close(totals.margin!, 0.042818003913894);
  });

  it("anual (12 meses) = mensal × 12 (colunas Q e R)", () => {
    const a = computeLicenseRow(sheetRow(stdRef, 4), 12);
    close(a.clientTotalCents, 8_208_00);
    close(a.resultCents, 367_20);
    close(a.margin!, std.margin!);
  });

  it("indicadores: valor cliente + suporte (pela quantidade) = total", () => {
    const s = licenseProposalSummary(totals.clientTotalCents, totals.quantity, 1);
    close(s.clientTotalCents, 1_533_00);
    assert.equal(s.supportCents, 490_00);
    close(s.grandTotalCents, 2_023_00);
  });
});

describe("calculadora de licenças — valores fixos editáveis", () => {
  const ref = MONTHLY_LICENSE_REFERENCE[0];

  it("sem valor fixo em E, câmbio novo recalcula E, IOF e custo", () => {
    const r = computeLicenseRow(sheetRow(ref, 2, { unitCostOverrideCents: null, fxRateCents: 5_40 }), 1);
    close(r.unitCostCents, 135_00);
    close(r.iofCents, 135_00 * 0.035);
    close(r.licenseCostCents, 135_00 * 1.035);
    close(r.totalCostCents, 135_00 * 1.035 * 2);
  });

  it("câmbio com 4 casas sem arredondar", () => {
    const r = computeLicenseRow(sheetRow(ref, 1, { unitCostOverrideCents: null, fxRateCents: 543.21 }), 1);
    close(r.unitCostCents, 25 * 543.21);
  });

  it("IOF digitado prevalece e entra no custo da licença", () => {
    const r = computeLicenseRow(sheetRow(ref, 4, { iofOverrideCents: 5_00 }), 1);
    close(r.iofCents, 5_00);
    close(r.licenseCostCents, 143_00);
    close(r.totalCostCents, 572_00);
    close(r.resultCents, 601_92 - 572_00);
  });

  it("custo licença digitado prevalece sobre E + F", () => {
    const r = computeLicenseRow(sheetRow(ref, 4, { licenseCostOverrideCents: 150_00 }), 1);
    close(r.licenseCostCents, 150_00);
    close(r.totalCostCents, 600_00);
    close(r.resultCents, 1_92);
  });

  it("valor unitário zero com quantidade → margem vazia (sem divisão por zero)", () => {
    const r = computeLicenseRow(sheetRow(ref, 3, { unitPriceCents: 0 }), 1);
    assert.equal(r.clientTotalCents, 0);
    assert.equal(r.margin, null);
    close(r.resultCents, -142_83 * 3);
  });
});

describe("calculadora de licenças — anual (= aba Anual da planilha)", () => {
  // Planilha: Standard 6 × R$ 136/mês, 12 meses.
  const [stdRef, premRef, gptRef] = ANNUAL_LICENSE_REFERENCE;
  const std = computeLicenseRow(sheetRow(stdRef, 6), 12);

  it("E fixo (110) · F · G", () => {
    close(std.unitCostCents, 110_00);
    close(std.iofCents, 3_85);
    close(std.licenseCostCents, 113_85);
  });
  it("J = G × 12 × qtd (custo anual)", () => close(std.totalCostCents, 8_197_20));
  it("N = J × 12 × qtd (valor cliente anual)", () => close(std.clientTotalCents, 9_792_00));
  it("O = N × 12% · P = N − O (líquido)", () => {
    close(std.taxCents, 1_175_04);
    close(std.netTotalCents, 8_616_96);
  });
  it("Q = P − J (resultado)", () => close(std.resultCents, 419_76));
  it("R = Q ÷ N (margem)", () => close(std.margin!, 0.042867647058824));

  it("totais e indicadores anuais (suporte × 12)", () => {
    const prem = computeLicenseRow(sheetRow(premRef, 0), 12);
    const gpt = computeLicenseRow(sheetRow(gptRef, 0), 12);
    const totals = sumLicenseRows([std, prem, gpt], [6, 0, 0]);
    close(totals.clientTotalCents, 9_792_00);
    close(totals.resultCents, 419_76);
    const s = licenseProposalSummary(totals.clientTotalCents, totals.quantity, 12);
    assert.equal(s.supportCents, 490_00 * 12);
    close(s.grandTotalCents, 9_792_00 + 5_880_00);
  });
});

describe("suporte por faixa de quantidade", () => {
  it("taxa fixa por faixa de quantidade total de licenças", () => {
    assert.equal(supportFeeFor(0), 0);
    assert.equal(supportFeeFor(4), 0);
    assert.equal(supportFeeFor(5), 490_00);
    assert.equal(supportFeeFor(10), 490_00);
    assert.equal(supportFeeFor(11), 990_00);
    assert.equal(supportFeeFor(20), 990_00);
    assert.equal(supportFeeFor(21), 1_500_00);
    assert.equal(supportFeeFor(40), 1_500_00);
    assert.equal(supportFeeFor(41), 2_800_00);
    assert.equal(supportFeeFor(50), 2_800_00);
    assert.equal(supportFeeFor(51), 4_500_00);
    assert.equal(supportFeeFor(200), 4_500_00);
  });

  it("valor digitado prevalece sobre a faixa; null = automático", () => {
    assert.equal(supportMonthlyFor(12), 990_00);
    assert.equal(supportMonthlyFor(12, null), 990_00);
    assert.equal(supportMonthlyFor(12, 750_00), 750_00);
    assert.equal(supportMonthlyFor(3, 300_00), 300_00); // abaixo de 5 licenças também dá para cobrar
    assert.equal(supportMonthlyFor(12, 0), 0); // zero digitado = sem suporte
    assert.equal(supportMonthlyFor(12, -50_00), 0);
    assert.equal(supportMonthlyFor(12, Number.NaN), 990_00);
  });

  it("indicadores com suporte digitado: mensal e anual (× 12)", () => {
    const m = licenseProposalSummary(1_000_00, 12, 1, 750_00);
    assert.equal(m.supportMonthlyCents, 750_00);
    assert.equal(m.supportCents, 750_00);
    assert.equal(m.grandTotalCents, 1_750_00);
    const a = licenseProposalSummary(12_000_00, 12, 12, 750_00);
    assert.equal(a.supportMonthlyCents, 750_00);
    assert.equal(a.supportCents, 9_000_00);
    assert.equal(a.grandTotalCents, 21_000_00);
    const auto = licenseProposalSummary(1_000_00, 12, 1);
    assert.equal(auto.supportMonthlyCents, 990_00);
    assert.equal(auto.supportCents, 990_00);
  });
});

describe("leitura de números digitados", () => {
  it("formatos brasileiro e americano", async () => {
    const { parseDecimal, parseMoneyToCents } = await import("./format");
    assert.equal(parseMoneyToCents("R$ 1.234,56"), 123456);
    assert.equal(parseMoneyToCents("1234,56"), 123456);
    assert.equal(parseMoneyToCents("1234.56"), 123456);
    assert.equal(parseMoneyToCents("1,234.56"), 123456);
    assert.equal(parseMoneyToCents("1.000"), 100000);
    assert.equal(parseMoneyToCents("1.000.000"), 100000000);
    assert.equal(parseDecimal("5,4321"), 5.4321);
    assert.equal(parseDecimal("5.4321"), 5.4321);
    assert.equal(parseMoneyToCents("abc"), null);
    assert.equal(parseMoneyToCents("1.2.3,4,5"), null);
  });
});

describe("datas no horário de Brasília", () => {
  it("today() no formato certo", async () => {
    const { today } = await import("./format");
    assert.match(today(), /^\d{4}-\d{2}-\d{2}$/);
  });
});


describe("Omnis — proposta (números da proposta de referência)", () => {
  it("faixas: mensalidade, 12 meses e franquia", () => {
    const a = omnisTier(300, 99_00);
    assert.equal(a.monthlyCents, 29_700_00);
    assert.equal(a.annualCents, 356_400_00);
    assert.equal(a.creditsPerMonth, 90_000);
    const b = omnisTier(600, 89_00);
    assert.equal(b.monthlyCents, 53_400_00);
    assert.equal(b.annualCents, 640_800_00);
    assert.equal(b.creditsPerMonth, 180_000);
  });

  it("tabela de preços: o preço por usuário sai da quantidade", () => {
    const cases: [number, number][] = [
      [1, 300_00], [15, 300_00], [16, 250_00], [30, 250_00], [31, 200_00], [50, 200_00],
      [51, 150_00], [100, 150_00], [101, 115_00], [300, 115_00], [301, 99_00], [600, 99_00],
      [601, 89_00], [1000, 89_00],
    ];
    for (const [users, cents] of cases) assert.equal(omnisPricePerUserCents(users), cents, `${users} usuários`);
    assert.equal(omnisPricePerUserCents(0), 0);
    assert.equal(omnisPricePerUserCents(-3), 0);
  });

  it("tabela de preços: receitas da tabela (maior quantidade de cada faixa)", () => {
    const rows: [number, number, number][] = [
      [15, 4_500_00, 54_000_00],
      [30, 7_500_00, 90_000_00],
      [50, 10_000_00, 120_000_00],
      [100, 15_000_00, 180_000_00],
      [300, 34_500_00, 414_000_00],
      [600, 59_400_00, 712_800_00],
      [1000, 89_000_00, 1_068_000_00],
    ];
    for (const [users, monthly, annual] of rows) {
      const t = omnisTier(users, omnisPricePerUserCents(users));
      assert.equal(t.monthlyCents, monthly, `mensal ${users}`);
      assert.equal(t.annualCents, annual, `anual ${users}`);
    }
  });

  it("tabela editada (condição especial): mesmas faixas, preços novos", () => {
    const t = omnisPriceTableWith([280_00, null, undefined, 140_00, Number.NaN, -1, 85_00]);
    assert.deepEqual(
      t.map((r) => r.priceCents),
      [280_00, 250_00, 200_00, 140_00, 115_00, 99_00, 85_00],
    );
    assert.deepEqual(t.map((r) => r.upTo), [15, 30, 50, 100, 300, 600, null]);
    assert.equal(omnisPricePerUserCents(10, t), 280_00);
    assert.equal(omnisPricePerUserCents(80, t), 140_00);
    assert.equal(omnisPricePerUserCents(700, t), 85_00);
    assert.equal(omnisPricePerUserCents(200, t), 115_00);
    // tabela padrão não muda
    assert.equal(omnisPricePerUserCents(10), 300_00);
  });

  it("preço da opção: digitado prevalece; sem ele, sai da tabela", () => {
    assert.equal(omnisOptionPriceCents(300), 115_00);
    assert.equal(omnisOptionPriceCents(300, null), 115_00);
    assert.equal(omnisOptionPriceCents(300, 105_00), 105_00);
    assert.equal(omnisOptionPriceCents(300, -5), 0);
    assert.equal(omnisOptionPriceCents(300, Number.NaN), 115_00);
    const t = omnisPriceTableWith([null, null, null, null, 110_00]);
    assert.equal(omnisOptionPriceCents(300, null, t), 110_00);
    assert.equal(omnisTier(300, omnisOptionPriceCents(300, 105_00)).annualCents, 378_000_00);
  });

  it("posição da faixa pela quantidade", () => {
    assert.equal(omnisPriceBandIndex(0), -1);
    assert.equal(omnisPriceBandIndex(1), 0);
    assert.equal(omnisPriceBandIndex(15), 0);
    assert.equal(omnisPriceBandIndex(16), 1);
    assert.equal(omnisPriceBandIndex(300), 4);
    assert.equal(omnisPriceBandIndex(601), 6);
  });

  it("AI Solutions Architect: valor padrão R$ 1.500,00", () => {
    assert.equal(OMNIS_ARCHITECT_DEFAULT_CENTS, 1_500_00);
  });

  it("tabela de preços: nome da faixa", () => {
    assert.equal(omnisPriceBandLabel(10), "Até 15");
    assert.equal(omnisPriceBandLabel(16), "16 a 30");
    assert.equal(omnisPriceBandLabel(300), "101 a 300");
    assert.equal(omnisPriceBandLabel(601), "Acima de 600");
    assert.equal(omnisPriceBandLabel(0), "—");
  });

  it("opções-padrão usam o preço da tabela", () => {
    assert.deepEqual(OMNIS_DEFAULT_TIERS, [
      { users: 300, priceCents: 115_00 },
      { users: 600, priceCents: 99_00 },
    ]);
  });

  it("selo de menor preço por pessoa", () => {
    assert.equal(omnisCheapestTier([{ priceCents: 99_00 }, { priceCents: 89_00 }]), 1);
    assert.equal(omnisCheapestTier([{ priceCents: 99_00 }]), null);
    assert.equal(omnisCheapestTier([{ priceCents: 89_00 }, { priceCents: 89_00 }]), null);
  });

  it("os quatro casos gastam 15% da franquia e o dobro fica em 78%", () => {
    const cases = [
      { itemsPerMonth: 80, creditsPerItem: 8.9 },
      { itemsPerMonth: 4_000, creditsPerItem: 1.4 },
      { itemsPerMonth: 1_000, creditsPerItem: 2.8 },
      { itemsPerMonth: 3_200, creditsPerItem: 1.4 },
    ];
    assert.equal(Math.round(omnisAutomationCredits(cases[0])), 712);
    const u = omnisUsage(300, cases);
    assert.equal(u.franchise, 90_000);
    assert.equal(u.items, 8_280);
    assert.equal(Math.round(u.cases), 13_592);
    assert.equal(Math.round(u.chat), 36_200);
    assert.equal(Math.round(u.engineer), 6_500);
    assert.equal(Math.round(u.slack / 100) / 10, 33.7);
    assert.equal(Math.round(u.casesShare * 100), 15);
    assert.equal(Math.round(u.doubledShare * 100), 78);
    assert.equal(u.doubledBelowAlert, true);
  });

  it("folga nunca negativa; excedente aparece em `over`", () => {
    const u = omnisUsage(10, [{ itemsPerMonth: 10_000, creditsPerItem: 1.4 }]);
    assert.equal(u.slack, 0);
    assert.ok(u.over > 0);
    assert.equal(u.doubledBelowAlert, false);
    assert.equal(omnisUsage(0, []).casesShare, 0);
  });

  it("créditos adicionais: pacote de 10 mil por R$ 3.500, ~R$ 11,70 por usuário em 300", () => {
    const e = omnisExtraExample(300);
    assert.equal(e.peakCredits, 100_000);
    assert.equal(e.packCents, 3_500_00);
    assert.equal(Math.round(e.perUserCents / 10) * 10, 11_70);
    assert.equal(omnisExtraExample(0).perUserCents, 0);
  });
});

describe("pro rata (igual à cobrança da Anthropic)", () => {
  // Print real da Anthropic (21/12/2026): 70 → 75 assentos Standard anuais, R$ 1.320,00/assento,
  // próxima fatura 28/10/2027, "Total a pagar hoje" R$ 5.629,86.
  const real = { renewalDate: "2027-10-28", purchaseDate: "2026-12-21", periodMonths: 12 };
  const full = 5 * 1_320_00;

  it("caso real: R$ 6.600,00 → R$ 5.629,86 com 311 dias, 8h21min e 11–58s restantes", () => {
    assert.equal(full, 6_600_00);
    const f = proRataFraction({ ...real, purchaseTime: "09:00:00", renewalTime: "17:21:30" })!;
    assert.equal(f.periodStart, "2026-10-28");
    assert.equal(f.periodDays, 365);
    assert.equal(f.remainingDays, 311);
    assert.equal(f.remainingHours, 8);
    assert.equal(f.remainingMins, 21);
    assert.equal(f.remainingSecs, 30);
    assert.equal(proRataCents(full, f.fraction), 5_629_86);
    // limites: 8h21min11s e 8h21min58s também dão 5.629,86; 10s e 59s não
    const at = (renewalTime: string) => proRataCents(full, proRataFraction({ ...real, purchaseTime: "09:00:00", renewalTime })!.fraction);
    assert.equal(at("17:21:11"), 5_629_86);
    assert.equal(at("17:21:58"), 5_629_86);
    assert.notEqual(at("17:21:10"), 5_629_86);
    assert.notEqual(at("17:21:59"), 5_629_86);
    // nenhum minuto inteiro reproduz o valor (a Anthropic conta segundos)
    assert.notEqual(at("17:21"), 5_629_86);
    assert.notEqual(at("17:22"), 5_629_86);
  });

  it("modo 'igual à Anthropic': fração do print aplicada a qualquer preço", () => {
    const f = proRataFractionFromQuote(5_629_86, 6_600_00)!;
    assert.equal(proRataCents(6_600_00, f), 5_629_86); // mesmo preço → exato
    // preço do cliente diferente (ex.: R$ 171,00/mês × 12 × 5 = R$ 10.260,00)
    assert.equal(proRataCents(10_260_00, f), Math.round(10_260_00 * 5_629_86 / 6_600_00));
    assert.equal(proRataFractionFromQuote(1, 0), null);
    assert.equal(proRataFractionFromQuote(7_000_00, 6_600_00), null);
    assert.equal(proRataFractionFromQuote(0, 6_600_00), 0);
  });

  it("caso real sem horário: 311 dias = R$ 5.623,56, e a faixa contém o valor da Anthropic", () => {
    const f = proRataFraction(real)!;
    assert.equal(f.remainingDays, 311);
    assert.equal(proRataCents(full, f.fraction), 5_623_56);
    const r = proRataDayRange(full, real)!;
    assert.equal(r.lowCents, 5_605_48); // 310 dias
    assert.equal(r.highCents, 5_641_64); // 312 dias
    assert.ok(r.lowCents <= 5_629_86 && 5_629_86 <= r.highCents);
  });

  it("arredonda o total (não por assento), como a Anthropic", () => {
    const f = proRataFraction({ ...real, purchaseTime: "09:00:00", renewalTime: "17:21:30" })!;
    const porAssento = Math.round(1_320_00 * f.fraction) * 5;
    assert.equal(porAssento, 5_629_85); // por assento daria 1 centavo a menos
    assert.equal(proRataCents(full, f.fraction), 5_629_86);
  });

  it("período mensal: renovação − 1 mês; ano bissexto tem 366 dias", () => {
    const m = proRataFraction({ renewalDate: "2027-01-28", purchaseDate: "2027-01-13", periodMonths: 1 })!;
    assert.equal(m.periodStart, "2026-12-28");
    assert.equal(m.periodDays, 31);
    assert.equal(m.remainingDays, 15);
    assert.equal(proRataCents(110_00, m.fraction), Math.round(110_00 * 15 / 31));
    const b = proRataFraction({ renewalDate: "2028-03-01", purchaseDate: "2027-03-01", periodMonths: 12 })!;
    assert.equal(b.periodDays, 366);
    assert.equal(b.fraction, 1);
  });

  it("limites: compra antes do período cobra tudo; na renovação ou depois, nada", () => {
    const antes = proRataFraction({ ...real, purchaseDate: "2026-10-01" })!;
    assert.equal(antes.fraction, 1);
    assert.equal(antes.outside, "antes");
    const no = proRataFraction({ ...real, purchaseDate: "2027-10-28" })!;
    assert.equal(no.fraction, 0);
    assert.equal(no.outside, "depois");
    const depois = proRataFraction({ ...real, purchaseDate: "2027-11-30" })!;
    assert.equal(depois.fraction, 0);
    assert.equal(proRataFraction({ ...real, purchaseDate: "2027-10-27", purchaseTime: "23:59" })!.outside, null);
  });

  it("datas e horários inválidos", () => {
    assert.equal(proRataFraction({ ...real, renewalDate: "" }), null);
    assert.equal(proRataFraction({ ...real, purchaseDate: "2027-02-31" }), null);
    assert.equal(proRataFraction({ ...real, purchaseTime: "25:00" }), null);
    assert.equal(wallClockSeconds("2026-12-21", ""), wallClockSeconds("2026-12-21", "00:00"));
    assert.equal(wallClockSeconds("2026-12-21", "10:00:60"), null);
    assert.equal(wallClockSeconds("2026-12-21", "10:00:05")! - wallClockSeconds("2026-12-21", "10:00")!, 5);
  });

  it("subtrair meses respeita o fim do mês", () => {
    assert.equal(minusMonths("2027-03-31", 1), "2027-02-28");
    assert.equal(minusMonths("2028-03-31", 1), "2028-02-29");
    assert.equal(minusMonths("2027-01-15", 1), "2026-12-15");
    assert.equal(minusMonths("2027-10-28", 12), "2026-10-28");
    assert.equal(minusMonths("2028-02-29", 12), "2027-02-28");
  });
});

describe("pro rata — Anthropic (nós pagamos) × cliente (com lucro)", () => {
  const real = { renewalDate: "2027-10-28", purchaseDate: "2026-12-21", periodMonths: 12 };
  const f = proRataFraction({ ...real, purchaseTime: "09:00:00", renewalTime: "17:21:30" })!.fraction;
  const lines = [
    { name: "Claude Team Standard", quantity: 5, vendorUnitCents: 110_00, clientUnitCents: 136_00 },
    { name: "Claude Team Premium", quantity: 0, vendorUnitCents: 550_00, clientUnitCents: 689_00 },
    { name: "ChatGPT Business", quantity: 0, vendorUnitCents: 100_00, clientUnitCents: 168_00 },
  ];

  it("caso real: 5 Standard a R$ 110 → Anthropic R$ 6.600 no ano e R$ 5.629,86 hoje", () => {
    const s = proRataSummary(lines, 12, f, 0);
    assert.equal(s.rows.length, 1);
    assert.equal(s.vendorFullCents, 6_600_00);
    assert.equal(s.vendorCents, 5_629_86);
    // cliente: 5 × 136 × 12 = 8.160,00 × f
    assert.equal(s.rows[0].clientFullCents, 8_160_00);
    assert.equal(s.clientCents, Math.round(8_160_00 * f));
    assert.equal(s.differenceCents, s.clientCents - 5_629_86);
    assert.deepEqual(s.vendors, ["Anthropic"]);
  });

  it("Premium a R$ 550 e suporte só do lado do cliente", () => {
    const s = proRataSummary([{ ...lines[1], quantity: 2 }], 12, 0.5, 490_00 * 12);
    assert.equal(s.vendorFullCents, 13_200_00);
    assert.equal(s.vendorCents, 6_600_00);
    assert.equal(s.clientLicensesCents, 8_268_00);
    assert.equal(s.supportCents, 2_940_00);
    assert.equal(s.clientCents, 11_208_00);
    assert.equal(s.differenceCents, 11_208_00 - 6_600_00);
  });

  it("fornecedor pelo nome da licença", () => {
    assert.equal(licenseVendor("Claude Team Standard"), "Anthropic");
    assert.equal(licenseVendor("ChatGPT Business"), "OpenAI");
    assert.equal(licenseVendor("Outra"), "Fornecedor");
  });
});

describe("pro rata — descobrir o horário da renovação pelo valor da Anthropic", () => {
  const base = { renewalDate: "2027-10-28", purchaseDate: "2026-12-21", periodMonths: 12 };
  const charge = (renewalTime: string, purchaseTime: string) =>
    proRataCents(6_600_00, proRataFraction({ ...base, renewalTime, purchaseTime })!.fraction);

  it("caso real: R$ 5.629,86 visto às 09:00:00 → renovação 28/10/2027 por volta das 17:21:30", () => {
    const r = proRataRenewalFromQuote({ ...base, purchaseTime: "09:00:00" }, 5_629_86, 6_600_00)!;
    assert.equal(r.date, "2027-10-28");
    assert.equal(r.matchesDate, true);
    assert.equal(r.uncertaintySeconds, 24);
    // o horário descoberto reproduz o valor da Anthropic
    assert.equal(charge(r.time, "09:00:00"), 5_629_86);
    const [h, m] = r.time.split(":").map(Number);
    assert.equal(h, 17);
    assert.equal(m, 21);
  });

  it("depois de descobrir o horário, outro momento bate no centavo (o valor cai com o tempo)", () => {
    const { time } = proRataRenewalFromQuote({ ...base, purchaseTime: "09:00:00" }, 5_629_86, 6_600_00)!;
    // 3h27min depois a Anthropic mostra R$ 5.627,26 (segunda tela do cliente)
    assert.equal(charge(time, "12:27:00"), 5_627_26);
    // um dia depois, cai cerca de R$ 18,08
    assert.equal(proRataCents(6_600_00, proRataFraction({ ...base, purchaseDate: "2026-12-22", purchaseTime: "09:00:00", renewalTime: time })!.fraction), 5_611_78);
  });

  it("data da próxima fatura digitada errada (21/10) é detectada: o valor indica 28/10", () => {
    const r = proRataRenewalFromQuote({ ...base, renewalDate: "2027-10-21", purchaseTime: "12:27:00" }, 5_627_26, 6_600_00)!;
    assert.equal(r.matchesDate, false);
    assert.equal(r.date, "2027-10-28");
  });

  it("sem horário da compra, valor inválido ou datas inválidas → null", () => {
    assert.equal(proRataRenewalFromQuote({ ...base, purchaseTime: "" }, 5_629_86, 6_600_00), null);
    assert.equal(proRataRenewalFromQuote({ ...base, purchaseTime: "09:00:00" }, 7_000_00, 6_600_00), null);
    assert.equal(proRataRenewalFromQuote({ ...base, purchaseTime: "09:00:00" }, 0, 6_600_00), null);
    assert.equal(proRataRenewalFromQuote({ ...base, renewalDate: "2027-02-31", purchaseTime: "09:00:00" }, 5_629_86, 6_600_00), null);
  });
});
