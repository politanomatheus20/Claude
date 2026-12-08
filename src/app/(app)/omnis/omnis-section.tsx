"use client";

import { Download, Eye, KeyRound, LoaderCircle, Plus, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { toast } from "sonner";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import {
  OMNIS_CREDITS_PER_USER,
  OMNIS_DEFAULT_USERS,
  OMNIS_PRICE_TABLE,
  omnisPriceBandLabel,
  omnisPricePerUserCents,
  OMNIS_MONTHS,
  omnisAutomationCredits,
  omnisTier,
  omnisUsage,
} from "@/lib/calc";
import { money, parseDecimal, today } from "@/lib/format";
import {
  buildOmnisProposal,
  intLabel,
  OMNIS_DEFAULT_CONTENT,
  OMNIS_ICONS,
  omnisContentSchema,
  omnisFileName,
  omnisProblems,
  thousandsLabel,
  type OmnisCase,
  type OmnisContent,
  type OmnisIcon,
} from "@/lib/omnis";
import { cn } from "@/lib/utils";
import { removeAnthropicKey, researchOmnis, saveAnthropicKey } from "./omnis-actions";

/** Só a quantidade de usuários é digitada; o preço sai da tabela (src/lib/calc.ts). */
interface TierState {
  users: string;
}

const defaultTiers = (): TierState[] => OMNIS_DEFAULT_USERS.map((users) => ({ users: String(users) }));
const MAX_TIERS = 3;
const STORAGE_KEY = "omnis-proposta-v1";

const ICON_LABELS: Record<OmnisIcon, string> = { livro: "Livro (jurídico)", grafico: "Gráfico (análise)", conversa: "Balão (atendimento)", barras: "Barras (financeiro)" };

/** "1.234" → 1234 (só inteiros ≥ 0). */
const parseCount = (s: string) => {
  const n = Number(s.replace(/\D/g, ""));
  return Number.isFinite(n) ? n : 0;
};

/**
 * Proposta Omnis: faixas de usuários (conta direta), casos de uso pesquisados
 * com a chave da API do Claude do usuário e PDF no padrão "Proposta Omnis".
 */
interface Draft {
  clientName: string;
  tiers: TierState[];
  content: OmnisContent;
  sources: { title: string; url: string }[];
  researchedFor: string | null;
  focus: string;
}

/** Rascunho salvo neste navegador (não se perde ao recarregar a página). */
function readDraft(): Draft {
  const draft: Draft = { clientName: "", tiers: defaultTiers(), content: OMNIS_DEFAULT_CONTENT, sources: [], researchedFor: null, focus: "" };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return draft;
    const saved = JSON.parse(raw);
    if (typeof saved.clientName === "string") draft.clientName = saved.clientName;
    if (Array.isArray(saved.tiers) && saved.tiers.length > 0) {
      draft.tiers = saved.tiers
        .slice(0, MAX_TIERS)
        .map((t: Partial<TierState>) => ({ users: String(t.users ?? "").replace(/D/g, "") }));
    }
    const parsed = omnisContentSchema.safeParse(saved.content);
    if (parsed.success) draft.content = parsed.data;
    if (Array.isArray(saved.sources)) draft.sources = saved.sources.filter((x: { url?: unknown }) => typeof x?.url === "string");
    if (typeof saved.researchedFor === "string") draft.researchedFor = saved.researchedFor;
    if (typeof saved.focus === "string") draft.focus = saved.focus;
  } catch {
    // armazenamento indisponível ou rascunho inválido: começa do padrão
  }
  return draft;
}

const noopSubscribe = () => () => {};
/** true só no navegador (o rascunho vive no localStorage). */
const useIsClient = () => useSyncExternalStore(noopSubscribe, () => true, () => false);

export function OmnisSection({ keyHint }: { keyHint: string | null }) {
  const isClient = useIsClient();
  return (
    <div className="grid grid-cols-1 gap-4">
      <ApiKeyCard initialHint={keyHint} />
      {isClient ? <OmnisForm hasKey={keyHint !== null} /> : <Card className="h-96 animate-pulse" aria-hidden />}
    </div>
  );
}

function OmnisForm({ hasKey }: { hasKey: boolean }) {
  const [draft] = useState(readDraft);
  const [clientName, setClientName] = useState(draft.clientName);
  const [issuedAt, setIssuedAt] = useState(() => today());
  const [tiers, setTiers] = useState<TierState[]>(draft.tiers);
  const [content, setContent] = useState<OmnisContent>(draft.content);
  const [sources, setSources] = useState(draft.sources);
  const [researchedFor, setResearchedFor] = useState(draft.researchedFor);
  const [focus, setFocus] = useState(draft.focus);
  const [researching, setResearching] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState<"download" | "preview" | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ clientName, tiers, content, sources, researchedFor, focus }));
    } catch {
      // sem armazenamento: segue sem rascunho
    }
  }, [clientName, tiers, content, sources, researchedFor, focus]);

  useEffect(() => {
    if (!researching) return;
    const started = Date.now();
    const id = setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(id);
  }, [researching]);

  const tierInputs = tiers.map((t) => {
    const users = parseCount(t.users);
    return { users, priceCents: omnisPricePerUserCents(users) };
  });
  const computedTiers = tierInputs.map((t) => omnisTier(t.users, t.priceCents));
  const baseUsers = tierInputs[0]?.users ?? 0;
  const usage = omnisUsage(
    baseUsers,
    content.casos.map((c) => ({ itemsPerMonth: c.itensMes, creditsPerItem: c.creditosItem })),
  );
  const input = { clientName, issuedAt, tiers: tierInputs, content };
  const problems = omnisProblems(input);

  function setTier(i: number, patch: Partial<TierState>) {
    setTiers((ts) => ts.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  }

  function setCase(i: number, patch: Partial<OmnisCase>) {
    setContent((c) => ({ ...c, casos: c.casos.map((k, j) => (j === i ? { ...k, ...patch } : k)) }));
  }

  async function research() {
    const name = clientName.trim();
    if (!name || researching) return;
    setResearching(true);
    setElapsed(0);
    try {
      const res = await researchOmnis(name, focus, baseUsers);
      if (!res.ok) {
        toast.error("Pesquisa não concluída", { description: res.message });
        return;
      }
      setContent(res.content);
      setSources(res.sources);
      setResearchedFor(name);
      toast.success("Proposta preenchida pela IA", { description: `Conteúdo pesquisado para ${name}. Confira e gere o PDF.` });
    } catch (err) {
      console.error(err);
      toast.error("Não foi possível pesquisar", { description: "A conexão caiu ou a pesquisa passou do tempo. Tente de novo." });
    } finally {
      setResearching(false);
    }
  }

  async function generate(kind: "download" | "preview") {
    if (problems.length > 0 || busy) return;
    const previewWindow = kind === "preview" ? window.open("", "_blank") : null;
    setBusy(kind);
    try {
      const data = buildOmnisProposal(input);
      const { renderOmnisPdf } = await import("./omnis-pdf");
      const blob = await renderOmnisPdf(data, window.location.origin);
      const url = URL.createObjectURL(blob);
      if (previewWindow) {
        previewWindow.location.href = url;
      } else {
        const a = document.createElement("a");
        a.href = url;
        a.download = omnisFileName(clientName, issuedAt);
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast.success("Proposta Omnis gerada", { description: a.download });
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      previewWindow?.close();
      console.error(err);
      toast.error("Não foi possível gerar a proposta", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(null);
    }
  }

  const casesShare = Math.round(usage.casesShare * 100);

  return (
      <>
        {/* Cliente + faixas */}
        <Card className="min-w-0">
          <CardHeader title="Cliente e investimento" description={`Digite só a quantidade de usuários: o preço por usuário sai da tabela de faixas e a conta vai direto para a proposta. Contrato de ${OMNIS_MONTHS} meses; franquia de ${OMNIS_CREDITS_PER_USER} créditos por usuário por mês.`} />
          <div className="grid gap-4 px-5 pt-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Field label="Cliente *" htmlFor="om-client" hint='Substitui "Unimed" em toda a proposta.'>
              <Input id="om-client" value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Ex.: Unimed" autoComplete="off" />
            </Field>
            <Field label="Data da proposta" htmlFor="om-date" hint="Validade: 30 dias">
              <Input id="om-date" type="date" value={issuedAt} onChange={(e) => setIssuedAt(e.target.value)} className="[color-scheme:dark]" />
            </Field>
          </div>

          <div className="overflow-x-auto px-3 py-4 sm:px-4">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead>
                <tr className="text-xs text-mist/50">
                  <th className="px-2 py-2 text-left font-medium">Opção</th>
                  <th className="w-32 px-2 py-2 text-left font-medium">Usuários</th>
                  <th className="px-2 py-2 text-left font-medium">Faixa</th>
                  <th className="px-2 py-2 text-right font-medium">Valor por usuário</th>
                  <th className="px-2 py-2 text-right font-medium">Mensalidade</th>
                  <th className="px-2 py-2 text-right font-medium">{OMNIS_MONTHS} meses</th>
                  <th className="px-2 py-2 text-right font-medium">Franquia de IA</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {tiers.map((t, i) => {
                  const c = computedTiers[i];
                  return (
                    <tr key={i}>
                      <td className="px-2 py-2 text-mist/60">{i + 1}ª</td>
                      <td className="px-2 py-2">
                        <Input
                          aria-label={`Usuários — opção ${i + 1}`}
                          inputMode="numeric"
                          value={t.users}
                          onChange={(e) => setTier(i, { users: e.target.value.replace(/\D/g, "") })}
                          className="h-9 bg-orange-400/[0.08] text-right tabular"
                        />
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap text-mist/60">{omnisPriceBandLabel(tierInputs[i].users)}</td>
                      <td className="px-2 py-2 text-right whitespace-nowrap tabular">{c.priceCents > 0 ? money(c.priceCents) : "—"}</td>
                      <td className="px-2 py-2 text-right whitespace-nowrap tabular">{money(c.monthlyCents)}</td>
                      <td className="px-2 py-2 text-right font-medium whitespace-nowrap tabular">{money(c.annualCents)}</td>
                      <td className="px-2 py-2 text-right whitespace-nowrap text-mist/70 tabular">{thousandsLabel(c.creditsPerMonth)} créditos/mês</td>
                      <td className="px-1 py-2 text-right">
                        {tiers.length > 1 ? (
                          <Button type="button" size="icon" variant="ghost" className="size-8" aria-label={`Remover opção ${i + 1}`} onClick={() => setTiers((ts) => ts.filter((_, j) => j !== i))}>
                            <Trash2 aria-hidden />
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="mt-2 flex flex-wrap gap-2 px-1">
              {tiers.length < MAX_TIERS ? (
                <Button type="button" size="sm" variant="ghost" onClick={() => setTiers((ts) => [...ts, { users: "" }])}>
                  <Plus aria-hidden /> Adicionar opção
                </Button>
              ) : null}
              <Button type="button" size="sm" variant="ghost" onClick={() => setTiers(defaultTiers())}>
                <RotateCcw aria-hidden /> Opções padrão (300 e 600 usuários)
              </Button>
            </div>
            <details className="mt-3 px-1">
              <summary className="cursor-pointer text-xs font-medium text-mist/60 hover:text-mist">Tabela de preços por faixa de usuários</summary>
              <table className="mt-2 w-full max-w-xl text-xs">
                <thead>
                  <tr className="text-mist/45">
                    <th className="py-1 text-left font-medium">Faixa de usuários</th>
                    <th className="py-1 text-right font-medium">Valor por usuário/mês</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {OMNIS_PRICE_TABLE.map((r) => {
                    const used = tierInputs.some((t) => t.users > 0 && t.priceCents === r.priceCents);
                    const sample = r.upTo ?? Number.MAX_SAFE_INTEGER;
                    return (
                      <tr key={r.priceCents} className={cn(used ? "text-jelly-teal" : "text-mist/60")}>
                        <td className="py-1">{omnisPriceBandLabel(sample)}</td>
                        <td className="py-1 text-right tabular">{money(r.priceCents)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </details>
          </div>
        </Card>

        {/* Casos de uso: um campo só; a IA preenche o resto */}
        <Card className="min-w-0">
          <CardHeader
            title="Casos de uso"
            description={
              researchedFor
                ? `Preenchidos pela IA para ${researchedFor}. Se quiser mudar algo, pesquise de novo ou ajuste lá embaixo.`
                : "Diga o que a IA deve procurar sobre a empresa e clique em pesquisar. Ela preenche a proposta inteira."
            }
          />

          <div className="grid gap-3 px-5 py-5">
            <Field
              label="O que a IA deve procurar sobre a empresa?"
              htmlFor="om-focus"
              hint="Opcional. Em branco, a IA decide sozinha. Ela preenche tudo: casos de uso, volumes, AI Engineer, proteção de dados e rodapés."
            >
              <Textarea
                id="om-focus"
                rows={3}
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
                placeholder="Ex.: foco no atendimento ao beneficiário e nos prazos da ANS; eles usam TOTVS e Salesforce; quero um caso de faturamento hospitalar."
                maxLength={1500}
                disabled={researching}
              />
            </Field>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="brand" onClick={research} disabled={!hasKey || !clientName.trim() || researching}>
                {researching ? <LoaderCircle className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
                {researching ? `Pesquisando… ${elapsed}s` : `Pesquisar ${clientName.trim() || "a empresa"} com IA`}
              </Button>
              {!hasKey ? (
                <span className="text-xs text-warn">Cadastre a sua chave da API do Claude acima.</span>
              ) : !clientName.trim() ? (
                <span className="text-xs text-warn">Informe o nome do cliente acima.</span>
              ) : researching ? (
                <span className="text-xs text-mist/60" role="status">
                  O Claude está pesquisando na web e escrevendo a proposta. Leva de 1 a 3 minutos.
                </span>
              ) : null}
            </div>
          </div>

          {/* Resultado (somente leitura) */}
          <div className={cn("grid gap-3 px-5 pb-5 lg:grid-cols-2", researching && "opacity-50")}>
            {content.casos.map((k, i) => (
              <div key={i} className="rounded-xl border border-white/[0.07] bg-abyss-deep/30 p-4 text-[13px]">
                <p className="text-xs font-medium tracking-wide text-jelly-teal uppercase">
                  {k.area} · {k.titulo}
                </p>
                <p className="mt-1.5 italic">&ldquo;{k.citacao}&rdquo;</p>
                <p className="mt-1.5 text-mist/60">{k.comoAjuda}</p>
                <p className="mt-2 text-xs text-mist/45 tabular">
                  {intLabel(k.itensMes)} itens/mês × {String(k.creditosItem).replace(".", ",")} créditos ={" "}
                  {thousandsLabel(omnisAutomationCredits({ itemsPerMonth: k.itensMes, creditsPerItem: k.creditosItem }))} créditos
                </p>
              </div>
            ))}
          </div>

          <div className="mx-5 mb-5 rounded-xl border border-white/[0.07] bg-abyss-deep/40 px-4 py-3 text-[13px]">
            <p className="font-medium">
              {content.casos.length === 4 ? "Os quatro casos" : "Os casos"} gastam {casesShare}% da franquia de {intLabel(baseUsers)} usuários ({thousandsLabel(usage.franchise)} créditos)
            </p>
            <p className="mt-1 text-mist/55">
              Conversas {thousandsLabel(usage.chat)} · AI Engineer {thousandsLabel(usage.engineer)} · casos {thousandsLabel(usage.cases)} ·{" "}
              {usage.over > 0 ? <span className="text-warn">passa {thousandsLabel(usage.over)} da franquia</span> : <>folga {thousandsLabel(usage.slack)}</>} · com o dobro das automações:{" "}
              <span className={cn(!usage.doubledBelowAlert && "text-warn")}>{Math.round(usage.doubledShare * 100)}%</span>
            </p>
          </div>

          <details className="border-t border-white/[0.06] px-5 py-4">
            <summary className="cursor-pointer text-[13px] font-medium text-mist/70 hover:text-mist">Ajustar manualmente o que a IA preencheu</summary>
            <div className="mt-4 flex justify-end">
              <Button type="button" size="sm" variant="ghost" onClick={() => { setContent(OMNIS_DEFAULT_CONTENT); setSources([]); setResearchedFor(null); }} disabled={researching}>
                <RotateCcw aria-hidden /> Voltar aos casos genéricos
              </Button>
            </div>
            <div className="grid gap-4 py-4 sm:grid-cols-3">
              <Field label="Artigo do cliente" htmlFor="om-art" hint={`"${content.artigoCliente === "a" ? "na" : "no"} ${clientName.trim() || "Cliente"}"`}>
                <Select id="om-art" value={content.artigoCliente} onChange={(e) => setContent((c) => ({ ...c, artigoCliente: e.target.value as "a" | "o" }))}>
                  <option value="a">a (feminino)</option>
                  <option value="o">o (masculino)</option>
                </Select>
              </Field>
              <Field label="Como chamar o cliente" htmlFor="om-term" hint='Ex.: "cooperativa", "empresa", "hospital"'>
                <Input id="om-term" value={content.termo} onChange={(e) => setContent((c) => ({ ...c, termo: e.target.value }))} autoComplete="off" />
              </Field>
              <Field label="Gênero da palavra" htmlFor="om-term-g" hint={`"${content.generoTermo === "f" ? "pela" : "pelo"} ${content.termo || "empresa"}"`}>
                <Select id="om-term-g" value={content.generoTermo} onChange={(e) => setContent((c) => ({ ...c, generoTermo: e.target.value as "f" | "m" }))}>
                  <option value="f">feminino</option>
                  <option value="m">masculino</option>
                </Select>
              </Field>
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              {content.casos.map((k, i) => (
                <CaseEditor key={i} index={i} value={k} onChange={(patch) => setCase(i, patch)} />
              ))}
            </div>
            <p className="mt-6 mb-3 text-[13px] font-medium text-mist/70">Outros textos da proposta (AI Engineer, proteção de dados, rodapés)</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Subtítulo dos casos" value={content.casosSubtitulo} onChange={(v) => setContent((c) => ({ ...c, casosSubtitulo: v }))} />
              <TextField label="Rodapé dos casos" value={content.casosRodape} onChange={(v) => setContent((c) => ({ ...c, casosRodape: v }))} />
              <TextField label="AI Engineer — quem pede" value={content.engenheiro.quemPede} onChange={(v) => setContent((c) => ({ ...c, engenheiro: { ...c.engenheiro, quemPede: v } }))} />
              <TextField label="AI Engineer — o pedido" value={content.engenheiro.pedido} onChange={(v) => setContent((c) => ({ ...c, engenheiro: { ...c.engenheiro, pedido: v } }))} />
              <TextField label="Quando" value={content.engenheiro.quando} onChange={(v) => setContent((c) => ({ ...c, engenheiro: { ...c.engenheiro, quando: v } }))} />
              <TextField label="O que lê" value={content.engenheiro.oQueLe} onChange={(v) => setContent((c) => ({ ...c, engenheiro: { ...c.engenheiro, oQueLe: v } }))} />
              <TextField label="O que decide" value={content.engenheiro.oQueDecide} onChange={(v) => setContent((c) => ({ ...c, engenheiro: { ...c.engenheiro, oQueDecide: v } }))} />
              <TextField label="Quem avisa" value={content.engenheiro.quemAvisa} onChange={(v) => setContent((c) => ({ ...c, engenheiro: { ...c.engenheiro, quemAvisa: v } }))} />
              <TextField label="Proteção — título" value={content.protecao.titulo} onChange={(v) => setContent((c) => ({ ...c, protecao: { ...c.protecao, titulo: v } }))} />
              <TextField label="Mascarado antes da IA" value={content.protecao.mascarado} onChange={(v) => setContent((c) => ({ ...c, protecao: { ...c.protecao, mascarado: v } }))} />
              <TextField label="Cada área vê o que é dela" value={content.protecao.areas} onChange={(v) => setContent((c) => ({ ...c, protecao: { ...c.protecao, areas: v } }))} />
              <TextField label="Nota legal (rodapé)" value={content.protecao.rodape} onChange={(v) => setContent((c) => ({ ...c, protecao: { ...c.protecao, rodape: v } }))} />
            </div>
          </details>

          {sources.length > 0 ? (
            <div className="border-t border-white/[0.06] px-5 py-4 text-xs text-mist/50">
              <p className="mb-1.5 font-medium text-mist/60">Fontes da pesquisa</p>
              <ul className="grid gap-1 sm:grid-cols-2">
                {sources.map((s) => (
                  <li key={s.url} className="truncate">
                    <a href={s.url} target="_blank" rel="noreferrer noopener" className="hover:text-jelly-teal hover:underline">
                      {s.title}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>

        {/* Gerar */}
        <Card className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="min-w-0 text-[13px]">
            <p className="font-medium">Proposta Omnis para {clientName.trim() || "o cliente"}</p>
            <p className="text-mist/50">
              9 páginas no padrão da &quot;Proposta Omnis&quot;
              {computedTiers.length > 0 ? ` · ${computedTiers.map((t) => `${intLabel(t.users)} usuários: ${money(t.annualCents)}/ano`).join(" · ")}` : ""}
            </p>
            {problems.length > 0 ? (
              <ul className="mt-1.5 space-y-0.5 text-xs text-warn">
                {problems.map((p) => (
                  <li key={p}>• {p}</li>
                ))}
              </ul>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" onClick={() => generate("preview")} disabled={problems.length > 0 || busy !== null}>
              {busy === "preview" ? <LoaderCircle className="animate-spin" aria-hidden /> : <Eye aria-hidden />}
              Pré-visualizar
            </Button>
            <Button type="button" onClick={() => generate("download")} disabled={problems.length > 0 || busy !== null}>
              {busy === "download" ? <LoaderCircle className="animate-spin" aria-hidden /> : <Download aria-hidden />}
              Baixar PDF
            </Button>
          </div>
        </Card>
      </>
  );
}

function ApiKeyCard({ initialHint }: { initialHint: string | null }) {
  const [hint, setHint] = useState(initialHint);
  const [value, setValue] = useState("");
  const [editing, setEditing] = useState(!initialHint);
  const [pending, startTransition] = useTransition();

  function save() {
    startTransition(async () => {
      const res = await saveAnthropicKey(value);
      if (!res.ok) {
        toast.error("Chave não cadastrada", { description: res.message });
        return;
      }
      setHint(res.hint);
      setValue("");
      setEditing(false);
      toast.success("Chave cadastrada", { description: "Testada e guardada criptografada. Só você usa." });
    });
  }

  function remove() {
    startTransition(async () => {
      await removeAnthropicKey();
      setHint(null);
      setEditing(true);
      toast.success("Chave removida");
    });
  }

  return (
    <Card className="min-w-0">
      <CardHeader
        title="Chave da API do Claude"
        description="Usada só na pesquisa dos casos de uso, com a sua conta. Fica guardada criptografada e só você a usa."
        action={<KeyRound className="size-5 text-mist/40" aria-hidden />}
      />
      <div className="flex flex-wrap items-end gap-3 px-5 py-4">
        {hint && !editing ? (
          <>
            <p className="text-sm">
              <span className="mr-2 inline-block size-2 rounded-full bg-jelly-teal align-middle" aria-hidden />
              Chave cadastrada <span className="font-mono text-mist/60">sk-ant-…{hint}</span>
            </p>
            <div className="ml-auto flex gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(true)} disabled={pending}>
                Trocar
              </Button>
              <Button type="button" size="sm" variant="danger" onClick={remove} disabled={pending}>
                Remover
              </Button>
            </div>
          </>
        ) : (
          <form
            className="flex w-full flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (value.trim()) save();
            }}
          >
            <Field label="Chave (sk-ant-…)" htmlFor="om-key" className="min-w-64 flex-1" hint="Crie em console.anthropic.com → Settings → API Keys. Uma assinatura do Claude/Claude Code não serve: precisa ser chave da API.">
              <Input id="om-key" type="password" value={value} onChange={(e) => setValue(e.target.value)} placeholder="sk-ant-api03-…" autoComplete="off" spellCheck={false} />
            </Field>
            <div className="flex gap-2 pb-[22px]">
              {hint ? (
                <Button type="button" variant="ghost" onClick={() => setEditing(false)} disabled={pending}>
                  Cancelar
                </Button>
              ) : null}
              <Button type="submit" disabled={pending || !value.trim()}>
                {pending ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
                Testar e salvar
              </Button>
            </div>
          </form>
        )}
      </div>
    </Card>
  );
}

function CaseEditor({ index, value, onChange }: { index: number; value: OmnisCase; onChange: (patch: Partial<OmnisCase>) => void }) {
  const credits = omnisAutomationCredits({ itemsPerMonth: value.itensMes, creditsPerItem: value.creditosItem });
  const id = `om-case-${index}`;
  return (
    <div className="grid gap-3 rounded-xl border border-white/[0.07] bg-abyss-deep/30 p-4">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_10rem]">
        <Field label={`Caso ${index + 1} — área`} htmlFor={`${id}-area`}>
          <Input id={`${id}-area`} value={value.area} onChange={(e) => onChange({ area: e.target.value })} />
        </Field>
        <Field label="Assunto" htmlFor={`${id}-tit`}>
          <Input id={`${id}-tit`} value={value.titulo} onChange={(e) => onChange({ titulo: e.target.value })} placeholder="a NIP" />
        </Field>
        <Field label="Ícone" htmlFor={`${id}-ico`}>
          <Select id={`${id}-ico`} value={value.icone} onChange={(e) => onChange({ icone: e.target.value as OmnisIcon })}>
            {OMNIS_ICONS.map((ic) => (
              <option key={ic} value={ic}>
                {ICON_LABELS[ic]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Pedido da área (entre aspas no PDF)" htmlFor={`${id}-cit`}>
        <Textarea id={`${id}-cit`} rows={2} className="min-h-0" value={value.citacao} onChange={(e) => onChange({ citacao: e.target.value })} />
      </Field>
      <Field label="O que o Omnis faz" htmlFor={`${id}-how`}>
        <Textarea id={`${id}-how`} rows={2} className="min-h-0" value={value.comoAjuda} onChange={(e) => onChange({ comoAjuda: e.target.value })} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,0.8fr)]">
        <Field label="Automação (tabela de consumo)" htmlFor={`${id}-aut`}>
          <Input id={`${id}-aut`} value={value.automacao} onChange={(e) => onChange({ automacao: e.target.value })} />
        </Field>
        <Field label="Itens no mês" htmlFor={`${id}-itens`}>
          <Input
            id={`${id}-itens`}
            inputMode="numeric"
            className="text-right tabular"
            value={value.itensMes ? intLabel(value.itensMes) : ""}
            onChange={(e) => onChange({ itensMes: parseCount(e.target.value) })}
          />
        </Field>
        <Field label="Créditos por item" htmlFor={`${id}-cred`} hint={`${thousandsLabel(credits)} no mês`}>
          <DecimalInput id={`${id}-cred`} value={value.creditosItem} onChange={(n) => onChange({ creditosItem: n })} />
        </Field>
      </div>
    </div>
  );
}

/** Número decimal com vírgula ("8,9"), editável sem perder o que está sendo digitado. */
function DecimalInput({ id, value, onChange }: { id: string; value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(() => String(value).replace(".", ","));
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    if (parseDecimal(text) !== value) setText(String(value).replace(".", ","));
  }
  return (
    <Input
      id={id}
      inputMode="decimal"
      className="text-right tabular"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = parseDecimal(e.target.value);
        if (n !== null && n >= 0) {
          setLastValue(n);
          onChange(n);
        }
      }}
    />
  );
}

function TextField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-medium text-mist/80">{label}</span>
      <Textarea rows={2} className="min-h-0" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
