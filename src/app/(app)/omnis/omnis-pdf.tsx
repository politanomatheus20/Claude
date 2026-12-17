/**
 * Proposta Omnis em PDF — recriação da "Proposta Omnis para Unimed" (9 slides
 * 16:9) com @react-pdf/renderer. Roda no navegador (carregado sob demanda),
 * então funciona igual em produção.
 *
 * Textos fixos = texto da proposta de referência. Dados variáveis (cliente,
 * faixas, casos de uso) vêm de src/lib/omnis.ts.
 */

import { Document, Font, Image as PdfImage, Page, Path, StyleSheet, Svg, Text, View, pdf } from "@react-pdf/renderer";
import type { Style } from "@react-pdf/stylesheet";
import { brlShort, intLabel, oneDecimal, thousandsLabel, type OmnisIcon, type OmnisProposalData } from "@/lib/omnis";

// ——— Identidade visual da proposta ———
const NAVY = "#1E3A8A";
const BLUE = "#2563EB";
const TEXT = "#334155";
const MUTED = "#64748B";
const LINE = "#E2E8F0";
const SOFT = "#F8FAFC";
const BLUE_SOFT = "#EFF6FF";
const W = 960;
const H = 540;
const X = 64;
const BODY = "Inter";
const HEAD = "SpaceGrotesk";

let assetBase = "";
const asset = (path: string) => `${assetBase}/proposta/omnis/${path}`;

let fontsReady = false;
function registerFonts() {
  if (fontsReady) return;
  Font.register({
    family: BODY,
    fonts: [400, 500, 600, 700].map((w) => ({ src: asset(`fonts/inter-${w}.woff`), fontWeight: w })),
  });
  Font.register({
    family: HEAD,
    fonts: [
      { src: asset("fonts/space-grotesk-500.woff"), fontWeight: 500 },
      { src: asset("fonts/space-grotesk-700.woff"), fontWeight: 700 },
    ],
  });
  Font.registerHyphenationCallback((word) => [word]);
  fontsReady = true;
}

const s = StyleSheet.create({
  page: { width: W, height: H, fontFamily: BODY, color: TEXT, backgroundColor: SOFT, paddingHorizontal: X, paddingTop: 64, position: "relative" },
  white: { backgroundColor: "#FFFFFF" },
  eyebrow: { fontFamily: BODY, fontWeight: 700, fontSize: 14, color: BLUE, marginBottom: 4 },
  title: { fontFamily: HEAD, fontWeight: 700, fontSize: 30, color: NAVY, letterSpacing: -0.3 },
  footer: { position: "absolute", left: X, right: X, bottom: 32, flexDirection: "row", justifyContent: "space-between", fontSize: 10, color: MUTED },
  card: { backgroundColor: "#FFFFFF", borderWidth: 0.75, borderColor: LINE, borderRadius: 12 },
  h3: { fontFamily: BODY, fontWeight: 700, fontSize: 13.5, color: NAVY },
  p: { fontSize: 11, lineHeight: 1.45, color: TEXT },
});

function Footer({ text, page }: { text: string; page?: number }) {
  return (
    <View style={s.footer} fixed>
      <Text style={{ maxWidth: 780 }}>{text}</Text>
      {page ? <Text>{page}</Text> : null}
    </View>
  );
}

function Title({ eyebrow, children, style }: { eyebrow?: string; children: string; style?: Style }) {
  return (
    <View style={style}>
      {eyebrow ? <Text style={s.eyebrow}>{eyebrow}</Text> : null}
      <Text style={s.title}>{children}</Text>
    </View>
  );
}

function Arrow({ width = 30 }: { width?: number }) {
  return (
    <Svg width={width} height={14} viewBox={`0 0 ${width} 14`}>
      <Path d={`M0 5.2 H${width - 9} V1 L${width} 7 L${width - 9} 13 V8.8 H0 Z`} fill={NAVY} />
    </Svg>
  );
}

const icon = (name: OmnisIcon | "cadeado" | "pessoas" | "check" | "lupa" | "chave") => asset(`icons/${name}.png`);

// ——— 1. Capa ———
function Cover({ d }: { d: OmnisProposalData }) {
  return (
    <Page size={[W, H]} style={[s.page, s.white, { paddingTop: 0 }]}>
      <View style={{ position: "absolute", left: X, top: 64, width: 470 }}>
        <PdfImage src={asset("logo.png")} style={{ width: 136, height: 136 * (139 / 570) }} />
        <Text style={{ marginTop: 30, fontSize: 15, fontWeight: 600, color: BLUE }}>{d.cover.eyebrow}</Text>
        <Text style={{ marginTop: 14, fontFamily: HEAD, fontWeight: 700, fontSize: 54, lineHeight: 1.1, color: NAVY, letterSpacing: -0.8 }}>
          Omnis: a IA que{"\n"}trabalha na{"\n"}operação
        </Text>
        <Text style={{ marginTop: 20, fontSize: 15, lineHeight: 1.45, color: TEXT, width: 400 }}>{d.cover.lead}</Text>
        <Text style={{ marginTop: 26, fontSize: 12, color: MUTED }}>Data Omnis · {d.issuedLabel}</Text>
      </View>

      {/* Avatar no anel */}
      <View style={{ position: "absolute", left: 736 - 160, top: 260 - 160, width: 320, height: 320, borderRadius: 160, backgroundColor: BLUE_SOFT }} />
      <View
        style={{ position: "absolute", left: 736 - 130, top: 260 - 130, width: 260, height: 260, borderRadius: 130, backgroundColor: "#FFFFFF", borderWidth: 1.5, borderColor: LINE }}
      />
      {/* A imagem tem fundo claro quadrado: recorta no círculo para não aparecer no fundo branco. */}
      <View style={{ position: "absolute", left: 736 - 127, top: 260 - 127, width: 254, height: 254, borderRadius: 127, overflow: "hidden" }}>
        <PdfImage src={asset("avatar-circulo.png")} style={{ width: 254, height: 254 }} />
      </View>
      <View style={[s.card, { position: "absolute", left: 521, top: 373, width: 218, paddingVertical: 13, paddingHorizontal: 15 }]}>
        <Text style={{ fontSize: 14.5, lineHeight: 1.45, color: NAVY }}>Eu vigio os prazos.{"\n"}Quem decide é você.</Text>
      </View>
    </Page>
  );
}

// ——— 2. A ferramenta ———
const TOOL_CARDS = (d: OmnisProposalData) => [
  { n: "1", t: "Conversa com os dados", p: "Cada pessoa pergunta em português e recebe a resposta com a fonte de cada número." },
  { n: "2", t: "Monta automações", p: "A área pede o que precisa, e o AI Engineer monta o fluxo: quando roda, o que lê, o que decide e quem avisa." },
  { n: "3", t: "Trabalha nos sistemas", p: d.tool.systems },
  { n: "4", t: "Pede aprovação", p: "Toda ação que escreve num sistema ou responde a alguém espera uma pessoa e deixa recibo." },
];

function Tool({ d }: { d: OmnisProposalData }) {
  return (
    <Page size={[W, H]} style={s.page}>
      <Title eyebrow="A ferramenta">{d.tool.title}</Title>
      <View style={{ flexDirection: "row", marginTop: 26 }}>
        <View style={{ width: 200 }}>
          <PdfImage src={asset("avatar-circulo.png")} style={{ width: 180, height: 180 }} />
          <Text style={{ marginTop: 16, fontSize: 11, lineHeight: 1.5, color: MUTED, width: 160 }}>
            É o mesmo rosto que a equipe vê no app, na Central de Ajuda e na conversa com o AI Engineer.
          </Text>
        </View>
        <View style={{ flex: 1, marginLeft: 23, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
          {TOOL_CARDS(d).map((c) => (
            <View key={c.n} style={[s.card, { width: 298, minHeight: 137, padding: 17, marginBottom: 13 }]}>
              <Text style={{ fontFamily: HEAD, fontWeight: 700, fontSize: 19, color: BLUE }}>{c.n}</Text>
              <Text style={[s.h3, { marginTop: 6, marginBottom: 7 }]}>{c.t}</Text>
              <Text style={s.p}>{c.p}</Text>
            </View>
          ))}
        </View>
      </View>
      <Footer text={d.footer} page={2} />
    </Page>
  );
}

// ——— 3. AI Engineer ———
function Engineer({ d }: { d: OmnisProposalData }) {
  const e = d.engineer;
  const rows = [
    ["Quando", e.quando],
    ["O que lê", e.oQueLe],
    ["O que decide", e.oQueDecide],
    ["Quem avisa", e.quemAvisa],
  ];
  return (
    <Page size={[W, H]} style={s.page}>
      <Title eyebrow="O AI Engineer">Do pedido à automação, sem programar</Title>
      <View style={{ flexDirection: "row", alignItems: "center", marginTop: 32 }}>
        <View style={{ width: 310 }}>
          <Text style={{ fontSize: 10.5, fontWeight: 700, color: MUTED, marginBottom: 10 }}>{e.label}</Text>
          <View style={{ backgroundColor: NAVY, borderRadius: 12, paddingVertical: 14, paddingHorizontal: 14 }}>
            <Text style={{ fontSize: 15, lineHeight: 1.45, color: "#FFFFFF" }}>{e.pedido}</Text>
          </View>
          <Text style={{ marginTop: 10, fontSize: 10.5, lineHeight: 1.5, color: MUTED }}>A área revisa o rascunho e liga a automação. Sem programação e sem fila de TI.</Text>
        </View>
        <View style={{ width: 69, alignItems: "center" }}>
          <Arrow width={36} />
        </View>
        <View style={[s.card, { flex: 1, paddingVertical: 14, paddingHorizontal: 20 }]}>
          <View style={{ flexDirection: "row", alignItems: "center", paddingBottom: 10, borderBottomWidth: 0.75, borderColor: LINE }}>
            <PdfImage src={asset("avatar.png")} style={{ width: 24, height: 24, marginRight: 10 }} />
            <Text style={s.h3}>O rascunho que o AI Engineer monta</Text>
          </View>
          {rows.map(([k, v], i) => (
            <View key={k} style={{ flexDirection: "row", paddingVertical: 10, borderTopWidth: i === 0 ? 0 : 0.75, borderColor: LINE }}>
              <Text style={{ width: 107, fontSize: 10.5, fontWeight: 700, color: "#475569", paddingTop: 2 }}>{k}</Text>
              <Text style={{ flex: 1, fontSize: 14.5, lineHeight: 1.4, color: NAVY }}>{v}</Text>
            </View>
          ))}
        </View>
      </View>
      <Footer text={d.footer} page={3} />
    </Page>
  );
}

// ——— 4. Casos de uso ———
function Cases({ d }: { d: OmnisProposalData }) {
  return (
    <Page size={[W, H]} style={[s.page, s.white]}>
      <Title>{d.cases.title}</Title>
      <Text style={{ marginTop: 10, fontSize: 15, color: TEXT }}>{d.cases.subtitle}</Text>
      <View style={{ marginTop: 18, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
        {d.cases.items.map((c, i) => (
          <View key={i} style={[s.card, { width: 410, minHeight: 140, paddingVertical: 15, paddingHorizontal: 18, marginBottom: 13 }]}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <PdfImage src={icon(c.icone)} style={{ width: 18, height: 18, marginRight: 10 }} />
              <Text style={s.h3}>
                {c.area}: {c.titulo}
              </Text>
            </View>
            <Text style={{ marginTop: 9, fontSize: 14.5, lineHeight: 1.4, color: BLUE }}>“{c.citacao}”</Text>
            <View style={{ flexDirection: "row", marginTop: 8 }}>
              <PdfImage src={asset("avatar.png")} style={{ width: 18, height: 18, marginRight: 10, marginTop: 1 }} />
              <Text style={[s.p, { flex: 1 }]}>{c.comoAjuda}</Text>
            </View>
          </View>
        ))}
      </View>
      <Footer text={d.cases.footnote} page={4} />
    </Page>
  );
}

// ——— 5. Sistemas e proteção ———
function Systems({ d }: { d: OmnisProposalData }) {
  const p = d.systems.protection;
  const items: { icon: Parameters<typeof icon>[0]; t: string; p: string }[] = [
    { icon: "cadeado", t: "Mascarado antes da IA", p: p.mascarado },
    { icon: "pessoas", t: "Cada área vê o que é dela", p: p.areas },
    { icon: "check", t: "Nada escreve sem uma pessoa", p: "Toda ação espera aprovação e deixa recibo." },
    { icon: "lupa", t: "Cada resposta mostra a fonte", p: "O lastro de cada número, para a auditoria." },
    { icon: "chave", t: "A IA não treina com os dados", p: "Os modelos são usados pela API comercial." },
  ];
  return (
    <Page size={[W, H]} style={s.page}>
      <Title>{d.systems.title}</Title>
      <View style={{ flexDirection: "row", marginTop: 20 }}>
        <View style={{ width: 398 }}>
          <Text style={[s.eyebrow, { marginBottom: 12 }]}>{d.systems.connectTitle}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {d.systems.connectors.map((c) => (
              <Text
                key={c}
                style={{ fontSize: 11, color: NAVY, backgroundColor: "#FFFFFF", borderWidth: 0.75, borderColor: LINE, borderRadius: 13, paddingVertical: 6, paddingHorizontal: 12, marginRight: 6, marginBottom: 7 }}
              >
                {c}
              </Text>
            ))}
          </View>
          <View style={{ marginTop: 10, backgroundColor: BLUE_SOFT, borderWidth: 0.75, borderColor: "#DBEAFE", borderRadius: 8, paddingVertical: 11, paddingHorizontal: 10 }}>
            <Text style={{ fontSize: 10.5, lineHeight: 1.5, color: NAVY }}>{d.systems.mcp}</Text>
          </View>
        </View>
        <View style={{ flex: 1, marginLeft: 36 }}>
          <Text style={[s.eyebrow, { marginBottom: 12 }]}>{p.titulo}</Text>
          {items.map((it) => (
            <View key={it.t} style={{ flexDirection: "row", borderTopWidth: 0.75, borderColor: LINE, paddingVertical: 9 }}>
              <PdfImage src={icon(it.icon)} style={{ width: 15, height: 13.3, marginRight: 17, marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13.5, fontWeight: 700, color: NAVY }}>{it.t}</Text>
                <Text style={[s.p, { marginTop: 2 }]}>{it.p}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>
      <Footer text={p.rodape} page={5} />
    </Page>
  );
}

const badgeStyle = { fontSize: 9.5, fontWeight: 700, color: "#BE123C", backgroundColor: "#FCE7EB", borderRadius: 11, paddingVertical: 5, paddingHorizontal: 12 } as const;

// ——— 6. Investimento ———
function Investment({ d }: { d: OmnisProposalData }) {
  const n = d.investment.tiers.length;
  const gap = 20;
  const width = n === 1 ? 420 : (W - 2 * X - gap * (n - 1)) / n;
  const big = n >= 3 ? 40 : 48;
  /** Com 3 faixas os cartões ficam estreitos: selo em linha própria e textos menores. */
  const compact = n >= 3;
  const anyBadge = d.investment.tiers.some((t) => t.cheapest);
  /** Serviço opcional AI Solutions Architect (null = excluído da proposta). */
  const arch = d.investment.architect;
  /** Com a linha do serviço opcional, os cartões ficam mais justos para caber o texto e o rodapé. */
  const tight = arch !== null;
  return (
    <Page size={[W, H]} style={[s.page, s.white]}>
      <Title>{d.investment.title}</Title>
      <View style={{ flexDirection: "row", marginTop: tight ? 16 : 22 }}>
        {d.investment.tiers.map((t, i) => {
          const hi = t.cheapest;
          const rows: [string, string][] = [
            ["Mensalidade", brlShort(t.monthlyCents)],
            ["12 meses", brlShort(t.annualCents)],
            ["Franquia de IA", `${thousandsLabel(t.creditsPerMonth)} créditos${compact ? "/mês" : " por mês"}`],
          ];
          return (
            <View
              key={i}
              style={[
                s.card,
                { width, marginLeft: i === 0 ? 0 : gap, paddingVertical: tight ? 16 : 22, paddingHorizontal: 25 },
                hi ? { backgroundColor: BLUE_SOFT, borderColor: BLUE } : {},
              ]}
            >
              {compact && anyBadge ? (
                // Linha do selo em todos os cartões (vazia nos outros), para os cartões ficarem alinhados.
                <View style={{ height: 22, marginBottom: tight ? 4 : 8, flexDirection: "row" }}>
                  {hi ? <Text style={badgeStyle}>Menor preço por pessoa</Text> : null}
                </View>
              ) : null}
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ fontFamily: BODY, fontWeight: 700, fontSize: 19, color: NAVY }}>{intLabel(t.users)} usuários</Text>
                {hi && !compact ? <Text style={badgeStyle}>Menor preço por pessoa</Text> : null}
              </View>
              <Text style={{ marginTop: tight ? 8 : 14, fontFamily: HEAD, fontWeight: 700, fontSize: big, color: hi ? BLUE : NAVY, letterSpacing: -1 }}>{brlShort(t.priceCents)}</Text>
              <Text style={{ fontSize: 11, color: MUTED, marginTop: 4, marginBottom: tight ? 10 : 14 }}>por usuário por mês, com a IA inclusa</Text>
              {rows.map(([k, v]) => (
                <View key={k} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: 0.75, borderColor: hi ? "#C7D7F5" : LINE, paddingVertical: tight ? 7 : 9 }}>
                  <Text style={{ fontSize: compact ? 12.5 : 14, color: TEXT, flexShrink: 0, marginRight: 8 }}>{k}</Text>
                  <Text style={{ fontSize: compact ? 12 : 13, fontWeight: 700, color: NAVY, flexShrink: 1, textAlign: "right" }}>{v}</Text>
                </View>
              ))}
              {arch && compact ? (
                // Cartão estreito: valor na linha do selo "serviço opcional", nome embaixo.
                <View style={{ borderTopWidth: 0.75, borderStyle: "dashed", borderColor: hi ? "#9DB7E8" : "#C9CED8", paddingTop: 8, paddingBottom: 2 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 2 }}>
                    <Text style={{ fontSize: 8.5, fontWeight: 700, color: BLUE, letterSpacing: 0.6 }}>{arch.tag.toUpperCase()}</Text>
                    <Text style={{ fontSize: 12, fontWeight: 700, color: NAVY }}>{arch.value}</Text>
                  </View>
                  <Text style={{ fontSize: 12.5, color: TEXT }}>{arch.label}</Text>
                </View>
              ) : arch ? (
                // Serviço opcional: abaixo da Franquia de IA, separado por linha tracejada (fora dos totais).
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", borderTopWidth: 0.75, borderStyle: "dashed", borderColor: hi ? "#9DB7E8" : "#C9CED8", paddingTop: 8, paddingBottom: 2 }}>
                  <View style={{ flexShrink: 1, marginRight: 8 }}>
                    <Text style={{ fontSize: 8.5, fontWeight: 700, color: BLUE, letterSpacing: 0.6, marginBottom: 2 }}>{arch.tag.toUpperCase()}</Text>
                    <Text style={{ fontSize: compact ? 12.5 : 14, color: TEXT }}>{arch.label}</Text>
                  </View>
                  <Text style={{ fontSize: compact ? 12 : 13, fontWeight: 700, color: NAVY, flexShrink: 0, textAlign: "right" }}>{arch.value}</Text>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      <Text style={[s.p, { marginTop: tight ? 12 : 20, width: tight ? W - 2 * X : 720 }]}>{d.investment.included}</Text>
      <Footer text={d.investment.footnote} page={6} />
    </Page>
  );
}

// ——— 7. Consumo da franquia ———
function Usage({ d }: { d: OmnisProposalData }) {
  const u = d.usage;
  const cols = [366, 133, 167, 166];
  const head: Style = { fontSize: 14, fontWeight: 700, color: TEXT };
  const cell: Style = { fontSize: 14, color: TEXT };
  const td = (i: number, last = false): Style => ({
    width: cols[i],
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRightWidth: last ? 0 : 0.75,
    borderColor: "#D4D4D4",
    textAlign: i === 0 ? "left" : "right",
  });
  const total = Math.max(u.franchise, u.chat + u.engineer + u.cases);
  const seg = (v: number) => (total > 0 ? (v / total) * (W - 2 * X) : 0);
  const legend: [string, string, string][] = [
    ["#CBD5E1", "Conversas do dia a dia", thousandsLabel(u.chat)],
    ["#94A3B8", "AI Engineer", thousandsLabel(u.engineer)],
    [NAVY, `${u.totalLabel}`, thousandsLabel(u.cases)],
    ["#EFF4FA", u.over > 0 ? "Além da franquia" : "Folga", thousandsLabel(u.over > 0 ? u.over : u.slack)],
  ];
  return (
    <Page size={[W, H]} style={[s.page, s.white]}>
      <Title>{u.title}</Title>
      <View style={{ marginTop: 20, borderWidth: 0.75, borderColor: "#D4D4D4" }}>
        <View style={{ flexDirection: "row", backgroundColor: "#EDEDEB" }}>
          {["Automação", "Itens no mês", "Créditos por item", "Créditos no mês"].map((h, i) => (
            <Text key={h} style={[td(i, i === 3), head]}>
              {h}
            </Text>
          ))}
        </View>
        {u.rows.map((r, j) => (
          <View key={j} style={{ flexDirection: "row", borderTopWidth: 0.75, borderColor: "#D4D4D4" }}>
            <Text style={[td(0), cell]}>{r.name}</Text>
            <Text style={[td(1), cell]}>{intLabel(r.items)}</Text>
            <Text style={[td(2), cell]}>{oneDecimal(r.perItem)}</Text>
            <Text style={[td(3, true), cell]}>{intLabel(r.credits)}</Text>
          </View>
        ))}
        <View style={{ flexDirection: "row", borderTopWidth: 0.75, borderColor: "#D4D4D4" }}>
          <Text style={[td(0), cell, { color: NAVY }]}>{u.totalLabel}</Text>
          <Text style={[td(1), cell, { color: NAVY }]}>{intLabel(u.items)}</Text>
          <Text style={[td(2), cell]}> </Text>
          <Text style={[td(3, true), cell, { color: NAVY }]}>{intLabel(u.cases)}</Text>
        </View>
      </View>

      <Text style={{ marginTop: 14, fontSize: 11.5, fontWeight: 700, color: MUTED }}>{u.chartLabel}</Text>
      <View style={{ marginTop: 8, height: 28, borderRadius: 8, backgroundColor: "#EFF4FA", flexDirection: "row", overflow: "hidden" }}>
        <View style={{ width: seg(u.chat), backgroundColor: "#CBD5E1" }} />
        <View style={{ width: seg(u.engineer), backgroundColor: "#94A3B8", borderLeftWidth: 1, borderColor: "#FFFFFF" }} />
        <View style={{ width: seg(u.cases), backgroundColor: NAVY, borderLeftWidth: 1, borderColor: "#FFFFFF" }} />
      </View>
      <View style={{ flexDirection: "row", marginTop: 9 }}>
        {legend.map(([color, label, value]) => (
          <View key={label} style={{ flexDirection: "row", alignItems: "center", marginRight: 22 }}>
            <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: color, borderWidth: 0.75, borderColor: color === "#EFF4FA" ? "#CBD5E1" : color, marginRight: 6 }} />
            <Text style={{ fontSize: 12, color: TEXT }}>
              {label}: {value}
            </Text>
          </View>
        ))}
      </View>
      <Text style={{ marginTop: 12, fontSize: 16, color: NAVY }}>{u.conclusion}</Text>
      <Footer text={u.footnote} page={7} />
    </Page>
  );
}

// ——— 8. Créditos adicionais ———
function Extra({ d }: { d: OmnisProposalData }) {
  const cards = [
    { big: "80%", p: "O administrador recebe um aviso, com o consumo de cada área no painel de Uso de IA." },
    { big: "100%", p: d.extra.choose },
    { big: d.extra.price, p: d.extra.priceText, hi: true },
    { big: "Dia 1º", p: "A franquia volta inteira. O pacote só é usado depois dela, e o que sobrar segue para os meses seguintes, até o fim do contrato." },
  ];
  return (
    <Page size={[W, H]} style={s.page}>
      <Title>Se precisar de mais: créditos adicionais</Title>
      <View style={{ flexDirection: "row", alignItems: "center", marginTop: 26 }}>
        {cards.map((c, i) => (
          <View key={i} style={{ flexDirection: "row", alignItems: "center" }}>
            {i > 0 ? (
              <View style={{ width: 41, alignItems: "center" }}>
                <Arrow width={21} />
              </View>
            ) : null}
            <View style={[s.card, { width: 178, height: 174, paddingVertical: 16, paddingHorizontal: 17 }, c.hi ? { backgroundColor: BLUE_SOFT, borderColor: BLUE } : {}]}>
              <Text style={{ fontFamily: HEAD, fontWeight: 700, fontSize: 26, color: NAVY }}>{c.big}</Text>
              <Text style={[s.p, { marginTop: 8 }]}>{c.p}</Text>
            </View>
          </View>
        ))}
      </View>
      <View style={[s.card, { marginTop: 22, paddingVertical: 15, paddingHorizontal: 17 }]}>
        <Text style={{ fontSize: 15, lineHeight: 1.45, color: NAVY }}>{d.extra.example}</Text>
      </View>
      <Footer text="Os créditos da franquia não passam para o mês seguinte. Nada é cobrado sem aprovação por escrito." page={8} />
    </Page>
  );
}

// ——— 9. Condições e próximos passos ———
const NEXT_STEPS = [
  "Uma reunião com as áreas para escolher os casos e os sistemas da primeira onda.",
  "A assinatura do contrato.",
  "A implantação da primeira onda, com as áreas.",
  "Uma revisão do uso no terceiro mês, com o consumo da franquia à vista.",
];

function Conditions({ d }: { d: OmnisProposalData }) {
  return (
    <Page size={[W, H]} style={s.page}>
      <Title>Condições e próximos passos</Title>
      <View style={{ flexDirection: "row", marginTop: 26 }}>
        <View style={{ width: 340 }}>
          <Text style={[s.eyebrow, { fontSize: 13, marginBottom: 14 }]}>As condições</Text>
          {d.conditions.map((c) => (
            <View key={c} style={{ borderLeftWidth: 2, borderColor: BLUE, paddingLeft: 12, paddingVertical: 2, marginBottom: 9 }}>
              <Text style={{ fontSize: 14, lineHeight: 1.4, color: TEXT }}>{c}</Text>
            </View>
          ))}
        </View>
        <View style={{ marginLeft: 99, flex: 1 }}>
          <Text style={[s.eyebrow, { fontSize: 13, marginBottom: 14 }]}>Os próximos passos</Text>
          {NEXT_STEPS.map((step, i) => (
            <View key={step} style={{ flexDirection: "row", marginBottom: 11, width: 330 }}>
              <Text style={{ width: 42, fontFamily: HEAD, fontWeight: 700, fontSize: 17, color: BLUE }}>{i + 1}</Text>
              <Text style={{ flex: 1, fontSize: 14, lineHeight: 1.4, color: NAVY }}>{step}</Text>
            </View>
          ))}
        </View>
      </View>
      <PdfImage src={asset("avatar-logo.png")} style={{ position: "absolute", left: X, top: 422, width: 165, height: 165 * (152 / 676) }} />
      <Footer text="Proposta válida por 30 dias. Data Omnis, dataomnis.ai" page={9} />
    </Page>
  );
}

function OmnisDocument({ d }: { d: OmnisProposalData }) {
  return (
    <Document title={`Proposta Omnis — ${d.clientName}`} author="Data Omnis" subject="Proposta Omnis" language="pt-BR">
      <Cover d={d} />
      <Tool d={d} />
      <Engineer d={d} />
      <Cases d={d} />
      <Systems d={d} />
      <Investment d={d} />
      <Usage d={d} />
      <Extra d={d} />
      <Conditions d={d} />
    </Document>
  );
}

/** Gera o PDF (Blob). `origin` = endereço do site, para carregar fontes e imagens de /public. */
export async function renderOmnisPdf(data: OmnisProposalData, origin: string) {
  assetBase = origin;
  registerFonts();
  return pdf(<OmnisDocument d={data} />).toBlob();
}
