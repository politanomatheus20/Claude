import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  brlShort,
  buildOmnisProposal,
  normalizeOmnisContent,
  OMNIS_DEFAULT_CONTENT,
  OMNIS_REFERENCE_CONTENT,
  omnisContentSchema,
  omnisFileName,
  omnisArchitectLine,
  omnisProblems,
  ofWhom,
  thousandsLabel,
} from "./omnis";

const unimed = () =>
  buildOmnisProposal({
    clientName: " Unimed ",
    issuedAt: "2026-12-08",
    tiers: [
      { users: 300, priceCents: 99_00 },
      { users: 600, priceCents: 89_00 },
    ],
    content: OMNIS_REFERENCE_CONTENT,
  });

describe("Proposta Omnis — textos", () => {
  it("reproduz os textos da proposta da Unimed", () => {
    const d = unimed();
    assert.equal(d.clientName, "Unimed");
    assert.equal(d.cover.eyebrow, "Proposta para a Unimed");
    assert.equal(d.cover.lead, "Conversa com os dados da cooperativa, monta automações a partir de um pedido em português e trabalha nos sistemas que a Unimed já usa.");
    assert.equal(d.tool.title, "O que o Omnis faz pela cooperativa");
    assert.equal(d.cases.title, "Quatro casos para começar na Unimed");
    assert.equal(d.systems.title, "Nos sistemas da Unimed, com o dado protegido");
    assert.equal(d.investment.title, "O investimento, em duas faixas");
    assert.equal(d.usage.title, "Os quatro casos gastam 15% da franquia");
    assert.equal(d.usage.conclusion, "Com o dobro das automações, a franquia fica em 78%, abaixo do aviso de 80%.");
    assert.equal(d.engineer.label, "O pedido da gerente de contas médicas");
    assert.equal(d.conditions[1], "O mínimo da faixa, 300 ou 600 usuários, pago nos 12 meses.");
    assert.equal(d.issuedLabel, "dezembro de 2026");
    assert.deepEqual(
      d.investment.tiers.map((t) => t.cheapest),
      [false, true],
    );
    assert.ok(d.extra.example.includes("100 mil créditos, 10 mil além da franquia de 90 mil"));
    assert.ok(d.extra.example.endsWith("cerca de R$ 11,70 por usuário."));
  });

  it("cliente e termo no masculino, uma faixa", () => {
    const d = buildOmnisProposal({
      clientName: "Itaú",
      issuedAt: "2026-12-08",
      tiers: [{ users: 150, priceCents: 109_90 }],
      content: { ...OMNIS_DEFAULT_CONTENT, artigoCliente: "o", termo: "banco", generoTermo: "m" },
    });
    assert.equal(d.cases.title, "Quatro casos para começar no Itaú");
    assert.equal(d.tool.title, "O que o Omnis faz pelo banco");
    assert.equal(d.investment.title, "O investimento");
    assert.ok(d.investment.included.startsWith("Incluso: "));
    assert.equal(d.conditions[1], "O mínimo de 150 usuários, pago nos 12 meses.");
    assert.ok(d.extra.choose.startsWith("O banco escolhe"));
    assert.equal(d.investment.tiers[0].cheapest, false);
  });

  it("formatos", () => {
    assert.equal(brlShort(99_00), "R$ 99");
    assert.equal(brlShort(109_90), "R$ 109,90");
    assert.equal(brlShort(356_400_00), "R$ 356.400");
    assert.equal(thousandsLabel(36_201), "36,2 mil");
    assert.equal(thousandsLabel(90_000), "90 mil");
    assert.equal(thousandsLabel(712), "712");
    assert.equal(ofWhom("a gerente financeira"), "da gerente financeira");
    assert.equal(ofWhom("O diretor"), "do diretor");
    assert.equal(ofWhom("Ana"), "de Ana");
    assert.equal(omnisFileName("Unimed: BH", "2026-12-08"), "Proposta Omnis - Unimed BH - 20261208.pdf");
  });

  it("pendências", () => {
    const ok = { clientName: "X", issuedAt: "2026-12-08", tiers: [{ users: 10, priceCents: 1 }], content: OMNIS_DEFAULT_CONTENT };
    assert.deepEqual(omnisProblems(ok), []);
    assert.ok(omnisProblems({ ...ok, clientName: " " }).length > 0);
    assert.ok(omnisProblems({ ...ok, tiers: [] }).length > 0);
    assert.ok(omnisProblems({ ...ok, tiers: [{ users: 0, priceCents: 1 }] }).length > 0);
    assert.ok(omnisProblems({ ...ok, tiers: [{ users: 10, priceCents: 0 }] }).length > 0);
  });

  it("normaliza o retorno da IA: 4 casos, sem aspas, números válidos", () => {
    const c = normalizeOmnisContent({
      ...OMNIS_REFERENCE_CONTENT,
      casos: [{ ...OMNIS_REFERENCE_CONTENT.casos[0], citacao: "“Pedido.”", itensMes: 10.6, creditosItem: 1.44 }],
    });
    assert.equal(c.casos.length, 4);
    assert.equal(c.casos[0].citacao, "Pedido.");
    assert.equal(c.casos[0].itensMes, 11);
    assert.equal(c.casos[0].creditosItem, 1.4);
    assert.ok(omnisContentSchema.safeParse(c).success);
  });
});

describe("Proposta Omnis — serviço opcional AI Solutions Architect", () => {
  const input = {
    clientName: "Unimed",
    issuedAt: "2026-12-08",
    tiers: [
      { users: 300, priceCents: 115_00 },
      { users: 600, priceCents: 99_00 },
    ],
    content: OMNIS_REFERENCE_CONTENT,
  };

  it("padrão: aparece com R$ 1.500/mês, fora dos totais", () => {
    const d = buildOmnisProposal({ ...input, architect: { included: true, cents: 1_500_00, recurrence: "mensal" } });
    assert.deepEqual(d.investment.architect, { label: "AI Solutions Architect", tag: "Serviço opcional", value: "R$\u00A01.500/mês" });
    assert.match(d.investment.included, /AI Solutions Architect é opcional, cobrado à parte/);
    // não entra na mensalidade nem nos 12 meses
    assert.equal(d.investment.tiers[0].monthlyCents, 34_500_00);
    assert.equal(d.investment.tiers[0].annualCents, 414_000_00);
  });

  it("valor editado e valor único", () => {
    assert.equal(omnisArchitectLine({ included: true, cents: 2_250_50, recurrence: "mensal" })?.value, "R$\u00A02.250,50/mês");
    assert.equal(omnisArchitectLine({ included: true, cents: 9_000_00, recurrence: "unico" })?.value, "R$\u00A09.000 (único)");
  });

  it("excluído (ou ausente): não aparece em lugar nenhum", () => {
    for (const architect of [undefined, { included: false, cents: 1_500_00, recurrence: "mensal" as const }]) {
      const d = buildOmnisProposal({ ...input, architect });
      assert.equal(d.investment.architect, null);
      assert.doesNotMatch(d.investment.included, /Architect/);
      assert.deepEqual(omnisProblems({ ...input, architect }), []);
    }
  });

  it("incluído sem valor é pendência; excluído sem valor não é", () => {
    assert.ok(omnisProblems({ ...input, architect: { included: true, cents: 0, recurrence: "mensal" } }).some((p) => p.includes("AI Solutions Architect")));
    assert.deepEqual(omnisProblems({ ...input, architect: { included: false, cents: 0, recurrence: "mensal" } }), []);
  });
});
