"use client";

import { motion } from "motion/react";
import { CalendarDays, Clock, RotateCcw, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ANNUAL_LICENSE_REFERENCE,
  DEFAULT_FX_RATE_CENTS,
  IOF_RATE,
  LICENSE_CALC_MONTHS,
  MONTHLY_LICENSE_REFERENCE,
  NF_TAX_RATE,
  computeLicenseRow,
  licenseProposalSummary,
  proRataDayRange,
  proRataFraction,
  proRataFractionFromQuote,
  proRataRenewalFromQuote,
  proRataSummary,
  type ProRataLicenseLine,
  sumLicenseRows,
  type LicenseCalcResult,
  type LicenseReference,
} from "@/lib/calc";
import { Stat } from "@/components/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  centsToInput,
  date as dateLabel,
  isoToDateInput,
  longDate,
  maskDateInput,
  maskTimeInput,
  money,
  nowTime,
  parseDateInput,
  parseDecimal,
  parseMoneyToCents,
  parseTimeInput,
  percent,
  today,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { ProposalBuilder } from "./proposal-builder";

type Mode = "mensal" | "anual";

/**
 * Entradas de uma linha. Os campos de custo (E, F, G) são "fórmula ou valor
 * digitado": null = usa a fórmula; texto = valor fixo que prevalece.
 */
interface RowInputs {
  usdCost: string; // C
  unitCost: string | null; // E — null = C × D
  iof: string | null; // F — null = E × 3,5%
  licenseCost: string | null; // G — null = E + F
  quantity: string; // H (laranja)
  unitPrice: string; // J (laranja)
}

type Field = keyof RowInputs;

/** Ao editar um campo de custo, os campos calculados a partir dele voltam à fórmula. */
const DOWNSTREAM: Partial<Record<Field, Field[]>> = {
  usdCost: ["unitCost", "iof", "licenseCost"],
  unitCost: ["iof", "licenseCost"],
  iof: ["licenseCost"],
};

const defaultRow = (ref: LicenseReference): RowInputs => ({
  usdCost: centsToInput(ref.usdCostCents),
  unitCost: ref.unitCostCents === null ? null : centsToInput(ref.unitCostCents),
  iof: null,
  licenseCost: null,
  quantity: "",
  unitPrice: centsToInput(ref.zeroMarginCents),
});

/** Valores em reais: nunca negativos (um "-" digitado por engano vira 0). */
const toCents = (v: string) => Math.max(0, parseMoneyToCents(v) ?? 0);
/**
 * Valor do dólar: até 4 casas (ex.: 5,4321 ou 5.4321), sem arredondar para centavos.
 * Aqui o ponto é SEMPRE decimal — câmbio nunca tem milhar ("5.432" = 5,432, não 5 mil).
 */
const toFxCents = (v: string) => {
  const t = v.trim();
  const n = /^\d+\.\d+$/.test(t) ? Number(t) : parseDecimal(t);
  return Math.max(0, n ?? 0) * 100;
};
/** Campo fórmula/valor: null ou vazio = fórmula. */
const toOverrideCents = (v: string | null) => {
  if (v === null || v.trim() === "") return null;
  const c = parseMoneyToCents(v);
  return c === null ? null : Math.max(0, c);
};
/** Quantidade de licenças: só inteiro ("1,5" ou "2.5" não viram 15/25 — arredonda para baixo). */
const toInt = (v: string) => {
  const n = parseDecimal(v);
  return n === null || n < 0 ? 0 : Math.floor(n);
};

const MODES = {
  mensal: { reference: MONTHLY_LICENSE_REFERENCE, months: 1 },
  anual: { reference: ANNUAL_LICENSE_REFERENCE, months: LICENSE_CALC_MONTHS },
} as const;

/**
 * Calculadora de proposta — réplica das abas "Mensal" e "Anual" de
 * Calculadora_De_Licencas (lógica em src/lib/calc.ts). Ferramenta de
 * simulação: não lê nem grava nada no banco.
 */
export function LicenseCalculator() {
  const [mode, setMode] = useState<Mode>("mensal");
  const [rowsByMode, setRowsByMode] = useState<Record<Mode, RowInputs[]>>(() => ({
    mensal: MONTHLY_LICENSE_REFERENCE.map(defaultRow),
    anual: ANNUAL_LICENSE_REFERENCE.map(defaultRow),
  }));

  /** Valor do dólar (D): um só por aba, vale para todas as licenças. */
  const [fxByMode, setFxByMode] = useState<Record<Mode, string>>(() => ({
    mensal: centsToInput(DEFAULT_FX_RATE_CENTS),
    anual: centsToInput(DEFAULT_FX_RATE_CENTS),
  }));

  /**
   * Suporte mensal digitado à mão (por aba). null = automático pela quantidade
   * total de licenças (faixas de supportFeeFor em src/lib/calc.ts).
   */
  const [supportByMode, setSupportByMode] = useState<Record<Mode, string | null>>(() => ({ mensal: null, anual: null }));

  /** Pro rata (só na aba Anual): cobrança proporcional até a próxima fatura, igual à Anthropic. */
  const [proRata, setProRata] = useState<ProRataState>(() => ({
    on: false,
    mode: "datas",
    renewalDate: "",
    renewalTime: "",
    purchaseDate: today(),
    purchaseTime: "",
    quoteFull: "",
    quoteCharged: "",
  }));

  // A data/hora da renovação é da assinatura do cliente: fica salva neste navegador.
  useEffect(() => {
    if (!proRata.renewalDate) return;
    try {
      localStorage.setItem(PRO_RATA_KEY, JSON.stringify({ renewalDate: proRata.renewalDate, renewalTime: proRata.renewalTime }));
    } catch {
      // sem armazenamento: segue sem salvar
    }
  }, [proRata.renewalDate, proRata.renewalTime]);

  function toggleProRata(on: boolean) {
    setProRata((p) => (on && !p.renewalDate ? { ...p, on, ...readSavedRenewal() } : { ...p, on }));
  }

  const { reference, months } = MODES[mode];
  const rows = rowsByMode[mode];
  const fxRate = fxByMode[mode];
  const fxRateCents = toFxCents(fxRate);

  function updateRow(index: number, fn: (r: RowInputs) => RowInputs) {
    setRowsByMode((s) => ({ ...s, [mode]: s[mode].map((r, i) => (i === index ? fn(r) : r)) }));
  }

  function patch(index: number, field: Field, value: string | null) {
    updateRow(index, (r) => {
      let next: RowInputs = { ...r, [field]: value };
      for (const f of DOWNSTREAM[field] ?? []) next = { ...next, [f]: null };
      return next;
    });
  }

  /** Novo valor do dólar: o custo de todas as licenças volta à fórmula (C × D → IOF → custo). */
  function changeFx(value: string) {
    setFxByMode((s) => ({ ...s, [mode]: value }));
    setRowsByMode((s) => ({ ...s, [mode]: s[mode].map((r) => ({ ...r, unitCost: null, iof: null, licenseCost: null })) }));
  }

  function resetDefaults() {
    setRowsByMode((s) => ({ ...s, [mode]: reference.map(defaultRow) }));
    setFxByMode((s) => ({ ...s, [mode]: centsToInput(DEFAULT_FX_RATE_CENTS) }));
    setSupportByMode((s) => ({ ...s, [mode]: null }));
  }

  const computed = useMemo(
    () =>
      rows.map((r, i) =>
        computeLicenseRow(
          {
            name: reference[i].name,
            usdCostCents: toCents(r.usdCost),
            fxRateCents,
            unitCostOverrideCents: toOverrideCents(r.unitCost),
            iofOverrideCents: toOverrideCents(r.iof),
            licenseCostOverrideCents: toOverrideCents(r.licenseCost),
            quantity: toInt(r.quantity),
            unitPriceCents: toCents(r.unitPrice),
          },
          months,
        ),
      ),
    [rows, reference, months, fxRateCents],
  );

  const quantities = useMemo(() => rows.map((r) => toInt(r.quantity)), [rows]);
  const totals = useMemo(() => sumLicenseRows(computed, quantities), [computed, quantities]);
  /** Licenças da aba atual, para a proposta automatizada. */
  const proposalLicenses = useMemo(
    () => rows.map((r, i) => ({ name: reference[i].name, quantity: quantities[i], unitPriceCents: toCents(r.unitPrice) })),
    [rows, reference, quantities],
  );
  const supportOverride = supportByMode[mode];
  const summary = licenseProposalSummary(totals.clientTotalCents, totals.quantity, months, toOverrideCents(supportOverride));
  const autoSupport = licenseProposalSummary(0, totals.quantity, 1);
  const period = mode === "mensal" ? "mensal" : "anual";
  /** Pro rata: preço no fornecedor (valor unitário em reais, sem IOF) × preço ao cliente, por licença. */
  const proRataLines: ProRataLicenseLine[] = rows.map((r, i) => ({
    name: reference[i].name,
    quantity: quantities[i],
    vendorUnitCents: computed[i].unitCostCents,
    clientUnitCents: toCents(r.unitPrice),
  }));

  return (
    <div className="grid grid-cols-1 gap-4">
      <Card className="animate-fade-up min-w-0">
        <CardHeader
          title="Calculadora de proposta — licenças de IA"
          description={
            mode === "mensal"
              ? "Valores por mês. Mesma lógica da planilha Calculadora_De_Licencas."
              : `Valores de ${LICENSE_CALC_MONTHS} meses (mensal × ${LICENSE_CALC_MONTHS}). Mesma lógica da planilha Calculadora_De_Licencas.`
          }
          action={<ModeToggle mode={mode} onChange={setMode} />}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 text-xs text-mist/50">
          <label className="flex items-center gap-2 text-mist/70">
            Valor do dólar
            <NumInput value={fxRate} onChange={changeFx} prefix="R$" ariaLabel="Valor do dólar" title="Vale para todas as licenças desta aba. Aceita até 4 casas (ex.: 5,4321)." />
          </label>
          <Legend />
          <Button type="button" size="sm" variant="ghost" className="h-7 gap-1.5 px-2 text-xs" onClick={resetDefaults}>
            <RotateCcw className="size-3.5" aria-hidden />
            Restaurar padrões desta aba
          </Button>
        </div>

        <div className="overflow-x-auto px-3 py-4 sm:px-4">
          <CalcTable
            mode={mode}
            reference={reference}
            rows={rows}
            computed={computed}
            totals={totals}
            onPatch={patch}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-white/[0.06] px-5 py-4 sm:grid-cols-3">
          <div>
            <Stat label={`Valor total cliente ${period}`} value={money(summary.clientTotalCents)} hint="somente licenças" />
            {mode === "anual" ? (
              <label className="flex w-fit cursor-pointer items-center gap-2 px-5 text-[13px] text-mist/80 hover:text-mist">
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--color-jelly-teal,#35e8c8)]"
                  checked={proRata.on}
                  onChange={(e) => toggleProRata(e.target.checked)}
                  aria-label="Calcular pro rata"
                />
                Pro rata (até a próxima fatura)
              </label>
            ) : null}
          </div>
          <SupportField
            override={supportOverride}
            autoMonthlyCents={autoSupport.supportMonthlyCents}
            usedMonthlyCents={summary.supportMonthlyCents}
            periodCents={summary.supportCents}
            months={months}
            quantity={totals.quantity}
            onChange={(v) => setSupportByMode((s) => ({ ...s, [mode]: v }))}
          />
          <Stat label={`Total ${period} (licenças + suporte)`} value={money(summary.grandTotalCents)} tone="positive" />
        </div>
        {mode === "anual" && proRata.on ? (
          <ProRataPanel
            state={proRata}
            onChange={(patch) => setProRata((p) => ({ ...p, ...patch }))}
            lines={proRataLines}
            supportCents={summary.supportCents}
          />
        ) : null}
      </Card>

      <ReferencePanel reference={reference} onApply={(i, cents) => patch(i, "unitPrice", centsToInput(cents))} />

      <ProposalBuilder billing={mode} licenses={proposalLicenses} supportMonthlyCents={summary.supportMonthlyCents} />
    </div>
  );
}

const PRO_RATA_KEY = "calculadora-pro-rata-v1";

/** Última data/hora de renovação usada (salva no navegador). */
function readSavedRenewal(): { renewalDate: string; renewalTime: string } {
  try {
    const saved = JSON.parse(localStorage.getItem(PRO_RATA_KEY) ?? "{}");
    const renewalDate = typeof saved.renewalDate === "string" ? (parseDateInput(saved.renewalDate) ?? "") : "";
    const renewalTime = renewalDate && typeof saved.renewalTime === "string" ? (parseTimeInput(saved.renewalTime) ?? "") : "";
    return { renewalDate, renewalTime };
  } catch {
    return { renewalDate: "", renewalTime: "" };
  }
}

interface ProRataState {
  on: boolean;
  /** "datas" = pela data da compra e da próxima fatura · "anthropic" = pela proporção que a Anthropic mostrou. */
  mode: "datas" | "anthropic";
  renewalDate: string;
  renewalTime: string;
  purchaseDate: string;
  purchaseTime: string;
  /** Valor cheio do ano na Anthropic — vazio = automático pela calculadora. */
  quoteFull: string;
  /** "Total a pagar hoje" mostrado pela Anthropic (ex.: 5.629,86). */
  quoteCharged: string;
}

const fieldBox =
  "flex h-10 items-center rounded-lg border bg-abyss-deep/60 text-sm text-mist transition focus-within:border-jelly-teal/60 focus-within:ring-2 focus-within:ring-jelly-teal/15";
const fieldButton =
  "flex h-full shrink-0 items-center gap-1 px-2.5 text-xs text-mist/55 transition hover:text-jelly-teal focus-visible:text-jelly-teal focus-visible:outline-none";

/**
 * Data digitada em dd/mm/aaaa (máscara automática; aceita colar "28 de out. de
 * 2027") + botão que abre o calendário. Guarda "AAAA-MM-DD" ("" = sem data).
 */
function DateField({
  label,
  ariaLabel,
  value,
  onChange,
  shortcut,
}: {
  label: string;
  ariaLabel: string;
  value: string;
  onChange: (iso: string) => void;
  shortcut?: { label: string; onClick: () => void };
}) {
  const [text, setText] = useState(() => isoToDateInput(value));
  const [prev, setPrev] = useState(value);
  const [focused, setFocused] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  // Valor mudou por fora (calendário, atalho): o texto acompanha.
  if (value !== prev) {
    setPrev(value);
    if ((parseDateInput(text) ?? "") !== value) setText(isoToDateInput(value));
  }
  const parsed = parseDateInput(text);
  const invalid = !focused && text.trim() !== "" && parsed === null;

  function change(raw: string) {
    const t = maskDateInput(raw);
    setText(t);
    onChange(parseDateInput(t) ?? "");
  }

  function openPicker() {
    const el = picker.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
      el.click();
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs text-mist/60">{label}</span>
      <div className={cn(fieldBox, "relative", invalid ? "border-danger/70" : "border-white/10")}>
        <input
          aria-label={ariaLabel}
          aria-invalid={invalid || undefined}
          inputMode="numeric"
          autoComplete="off"
          placeholder="dd/mm/aaaa"
          value={text}
          onChange={(e) => change(e.target.value)}
          onFocus={(e) => {
            setFocused(true);
            e.target.select();
          }}
          onBlur={() => {
            setFocused(false);
            if (parsed) setText(isoToDateInput(parsed));
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && e.altKey) openPicker();
          }}
          className="h-full w-full min-w-0 bg-transparent pl-3 tabular tracking-wide outline-none placeholder:text-mist/30"
        />
        {shortcut ? (
          <button type="button" onClick={shortcut.onClick} className={fieldButton}>
            {shortcut.label}
          </button>
        ) : null}
        <button type="button" onClick={openPicker} className={cn(fieldButton, "border-l border-white/10")} aria-label={`Abrir calendário — ${ariaLabel}`} title="Abrir calendário">
          <CalendarDays className="size-4" />
        </button>
        {/* Calendário nativo do navegador, aberto pelo botão. */}
        <input
          ref={picker}
          type="date"
          tabIndex={-1}
          aria-hidden
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setText(isoToDateInput(e.target.value));
          }}
          className="pointer-events-none absolute bottom-0 left-0 h-0 w-full opacity-0 [color-scheme:dark]"
        />
      </div>
      <span className={cn("min-h-4 text-[11px]", invalid ? "text-danger" : "text-mist/40")}>
        {invalid ? "Data inválida — use dd/mm/aaaa" : value ? longDate(value) : "dd/mm/aaaa"}
      </span>
    </div>
  );
}

/** Horário digitado em hh:mm:ss (máscara automática; segundos opcionais). Guarda "HH:MM[:SS]" ("" = sem horário). */
function TimeField({
  label,
  ariaLabel,
  value,
  onChange,
  shortcut,
}: {
  label: string;
  ariaLabel: string;
  value: string;
  onChange: (time: string) => void;
  shortcut?: { label: string; onClick: () => void };
}) {
  const [text, setText] = useState(value);
  const [prev, setPrev] = useState(value);
  const [focused, setFocused] = useState(false);
  if (value !== prev) {
    setPrev(value);
    if ((parseTimeInput(text) ?? "") !== value) setText(value);
  }
  const parsed = parseTimeInput(text);
  const invalid = !focused && text.trim() !== "" && parsed === null;

  function change(raw: string) {
    const t = maskTimeInput(raw);
    setText(t);
    onChange(parseTimeInput(t) ?? "");
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs text-mist/60">{label}</span>
      <div className={cn(fieldBox, invalid ? "border-danger/70" : "border-white/10")}>
        <Clock className="ml-3 size-4 shrink-0 text-mist/35" aria-hidden />
        <input
          aria-label={ariaLabel}
          aria-invalid={invalid || undefined}
          inputMode="numeric"
          autoComplete="off"
          placeholder="hh:mm:ss"
          value={text}
          onChange={(e) => change(e.target.value)}
          onFocus={(e) => {
            setFocused(true);
            e.target.select();
          }}
          onBlur={() => {
            setFocused(false);
            if (parsed) setText(parsed);
          }}
          className="h-full w-full min-w-0 bg-transparent pl-2 tabular tracking-wide outline-none placeholder:text-mist/30"
        />
        {text ? (
          <button type="button" onClick={() => change("")} className={fieldButton} aria-label={`Limpar ${ariaLabel}`} title="Limpar">
            <X className="size-3.5" />
          </button>
        ) : shortcut ? (
          <button type="button" onClick={shortcut.onClick} className={fieldButton}>
            {shortcut.label}
          </button>
        ) : null}
      </div>
      <span className={cn("min-h-4 text-[11px]", invalid ? "text-danger" : "text-mist/40")}>
        {invalid ? "Horário inválido — use hh:mm ou hh:mm:ss" : value ? "conta até o segundo" : "sem horário: conta o dia inteiro"}
      </span>
    </div>
  );
}

/**
 * Pro rata (só na aba Anual): o que pagamos à Anthropic e o que o cliente paga
 * (com o nosso lucro), cada um = valor do ano × tempo que falta até a renovação
 * ÷ duração do período — a mesma conta da Anthropic (regras em src/lib/calc.ts).
 */
function ProRataPanel({
  state,
  onChange,
  lines,
  supportCents,
}: {
  state: ProRataState;
  onChange: (patch: Partial<ProRataState>) => void;
  lines: ProRataLicenseLine[];
  supportCents: number;
}) {
  const months = LICENSE_CALC_MONTHS;
  const byDates = state.mode === "datas";
  const input = {
    renewalDate: state.renewalDate,
    renewalTime: state.renewalTime,
    purchaseDate: state.purchaseDate,
    purchaseTime: state.purchaseTime,
    periodMonths: months,
  };
  const full = proRataSummary(lines, months, 1, supportCents);
  const f = byDates ? proRataFraction(input) : null;
  // Modo Anthropic: o valor cheio vem da calculadora (Anthropic) se não for digitado.
  const quoteFull = state.quoteFull.trim() ? parseMoneyToCents(state.quoteFull) : full.vendorFullCents;
  const quoteCharged = parseMoneyToCents(state.quoteCharged);
  const fraction = byDates
    ? (f?.fraction ?? null)
    : quoteFull !== null && quoteCharged !== null
      ? proRataFractionFromQuote(quoteCharged, quoteFull)
      : null;
  const s = fraction === null ? null : proRataSummary(lines, months, fraction, supportCents);
  const noTimes = !state.renewalTime && !state.purchaseTime;
  const vendorRange = byDates && f && noTimes && full.vendorFullCents > 0 ? proRataDayRange(full.vendorFullCents, input) : null;
  const vendorName = full.vendors.length === 1 ? full.vendors[0] : full.vendors.length === 0 ? "Anthropic" : "fornecedores";
  const pct = (x: number) => `${(x * 100).toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}%`;

  return (
    <div className="border-t border-white/[0.06] px-5 py-4" role="region" aria-label="Pro rata">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium">Pro rata — cobrança proporcional até a próxima fatura</p>
          <p className="text-xs text-mist/50">
            Mesma conta da Anthropic: valor do ano × tempo que falta até a renovação ÷ duração do período (12 meses).
          </p>
        </div>
        <div className="inline-grid grid-cols-2 rounded-lg border border-white/10 bg-abyss-deep/60 p-1 text-xs" role="radiogroup" aria-label="Como calcular a pro rata">
          {(
            [
              ["datas", "Pelas datas"],
              ["anthropic", "Igual à Anthropic"],
            ] as const
          ).map(([v, label]) => (
            <label key={v} className={cn("cursor-pointer rounded-md px-3 py-1.5 text-center transition", state.mode === v ? "bg-mist text-abyss-deep" : "text-mist/60 hover:text-mist")}>
              <input type="radio" name="proRataMode" value={v} checked={state.mode === v} onChange={() => onChange({ mode: v })} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
      </div>

      {byDates ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <fieldset className="rounded-xl border border-white/[0.07] p-3.5">
            <legend className="px-1 text-xs font-medium text-mist/70">Próxima fatura (renovação)</legend>
            <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
              <DateField label="Data" ariaLabel="Data da próxima fatura" value={state.renewalDate} onChange={(v) => onChange({ renewalDate: v })} />
              <TimeField label="Horário (opcional)" ariaLabel="Horário da renovação" value={state.renewalTime} onChange={(v) => onChange({ renewalTime: v })} />
            </div>
          </fieldset>
          <fieldset className="rounded-xl border border-white/[0.07] p-3.5">
            <legend className="px-1 text-xs font-medium text-mist/70">Compra</legend>
            <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
              <DateField
                label="Data"
                ariaLabel="Data da compra"
                value={state.purchaseDate}
                onChange={(v) => onChange({ purchaseDate: v })}
                shortcut={{ label: "Hoje", onClick: () => onChange({ purchaseDate: today() }) }}
              />
              <TimeField
                label="Horário (opcional)"
                ariaLabel="Horário da compra"
                value={state.purchaseTime}
                onChange={(v) => onChange({ purchaseTime: v })}
                shortcut={{ label: "Agora", onClick: () => onChange({ purchaseTime: nowTime() }) }}
              />
            </div>
          </fieldset>
          <p className="text-xs text-mist/45 lg:col-span-2">
            Digite só os números (as barras e os dois-pontos entram sozinhos) ou use o calendário. A data também pode ser colada como aparece na Anthropic (&quot;28 de out. de 2027&quot;). Os horários são opcionais: a Anthropic conta o tempo até o segundo; sem eles, a conta é por dias inteiros.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-xs text-mist/60">
            Valor cheio do ano na Anthropic
            <MoneyField
              ariaLabel="Valor cheio na Anthropic"
              value={state.quoteFull}
              onChange={(v) => onChange({ quoteFull: v })}
              placeholder={full.vendorFullCents > 0 ? centsToInput(full.vendorFullCents) : "ex.: 6.600,00"}
            />
            <span className="text-mist/40">
              {state.quoteFull.trim() ? "Valor digitado." : `Automático pela calculadora: ${money(full.vendorFullCents)} (assentos × preço Anthropic × 12).`}
            </span>
          </label>
          <label className="flex flex-col gap-1.5 text-xs text-mist/60">
            &quot;Total a pagar hoje&quot; na Anthropic
            <MoneyField
              ariaLabel="Total a pagar hoje na Anthropic"
              value={state.quoteCharged}
              onChange={(v) => onChange(state.quoteCharged.trim() || state.purchaseTime ? { quoteCharged: v } : { quoteCharged: v, purchaseDate: today(), purchaseTime: nowTime() })}
              placeholder="ex.: 5.629,86"
            />
            <span className="text-mist/40">O valor da tela &quot;Confirmar alterações&quot; da Anthropic.</span>
          </label>

          <fieldset className="rounded-xl border border-white/[0.07] p-3.5 sm:col-span-2">
            <legend className="px-1 text-xs font-medium text-mist/70">Descobrir o horário da renovação (para as próximas simulações baterem no centavo)</legend>
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_11rem]">
              <DateField label="Próxima fatura" ariaLabel="Data da próxima fatura" value={state.renewalDate} onChange={(v) => onChange({ renewalDate: v })} />
              <DateField
                label="Dia em que viu o valor"
                ariaLabel="Data em que viu o valor"
                value={state.purchaseDate}
                onChange={(v) => onChange({ purchaseDate: v })}
                shortcut={{ label: "Hoje", onClick: () => onChange({ purchaseDate: today() }) }}
              />
              <TimeField
                label="Hora em que viu"
                ariaLabel="Hora em que viu o valor"
                value={state.purchaseTime}
                onChange={(v) => onChange({ purchaseTime: v })}
                shortcut={{ label: "Agora", onClick: () => onChange({ purchaseTime: nowTime() }) }}
              />
            </div>
            <RenewalDiscovery state={state} quoteFull={quoteFull} quoteCharged={quoteCharged} onChange={onChange} />
          </fieldset>
        </div>
      )}

      <div className="mt-4 rounded-xl border border-white/[0.07] bg-abyss-deep/40 px-4 py-3 text-[13px]" aria-live="polite">
        {full.rows.length === 0 ? (
          <p className="text-mist/55">Informe a quantidade de licenças na calculadora acima.</p>
        ) : s === null || fraction === null ? (
          <p className="text-mist/55">
            {byDates
              ? "Informe a data da próxima fatura (e confira a data da compra) para calcular."
              : "Informe o total a pagar hoje que a Anthropic mostrou (não pode passar do valor cheio)."}
          </p>
        ) : (
          <>
            <p className="mb-3 text-xs text-mist/55">
              {byDates && f ? (
                <>
                  Período {dateLabel(f.periodStart)} → {dateLabel(state.renewalDate)} ({f.periodDays.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} dias) · faltam {f.remainingDays} {f.remainingDays === 1 ? "dia" : "dias"}
                  {f.remainingHours || f.remainingMins || f.remainingSecs
                    ? ` ${f.remainingHours}h${String(f.remainingMins).padStart(2, "0")}min${f.remainingSecs ? `${String(f.remainingSecs).padStart(2, "0")}s` : ""}`
                    : ""}{" "}
                  · {pct(fraction)} do ano
                  {f.outside === "antes" ? " · compra antes do início do período: cobra o ano inteiro" : f.outside === "depois" ? " · compra na renovação ou depois: nada a cobrar" : ""}
                </>
              ) : (
                <>Proporção da Anthropic: {pct(fraction)} do ano</>
              )}
            </p>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-[13px]" aria-label="Resumo da pro rata">
                <thead>
                  <tr className="text-xs text-mist/50">
                    <th className="pb-2 font-normal">Licença</th>
                    <th className="pb-2 text-right font-normal">Preço {vendorName} (mês)</th>
                    <th className="pb-2 text-right font-normal">{vendorName} — nós pagamos</th>
                    <th className="pb-2 text-right font-normal">Preço cliente (mês)</th>
                    <th className="pb-2 text-right font-normal">Cliente paga</th>
                  </tr>
                </thead>
                <tbody className="tabular">
                  {s.rows.map((r) => (
                    <tr key={r.name} className="border-t border-white/[0.05]">
                      <td className="py-1.5">
                        {r.quantity} × {r.name}
                        {full.vendors.length > 1 ? <span className="ml-1 text-xs text-mist/40">({r.vendor})</span> : null}
                      </td>
                      <td className="py-1.5 text-right text-mist/70">{money(r.vendorUnitCents)}</td>
                      <td className="py-1.5 text-right">
                        {money(r.vendorCents)}
                        <span className="block text-[11px] text-mist/40">ano {money(r.vendorFullCents)}</span>
                      </td>
                      <td className="py-1.5 text-right text-mist/70">{money(r.clientUnitCents)}</td>
                      <td className="py-1.5 text-right">
                        {money(r.clientCents)}
                        <span className="block text-[11px] text-mist/40">ano {money(r.clientFullCents)}</span>
                      </td>
                    </tr>
                  ))}
                  {s.supportCents > 0 ? (
                    <tr className="border-t border-white/[0.05]">
                      <td className="py-1.5">Suporte</td>
                      <td className="py-1.5 text-right text-mist/40">—</td>
                      <td className="py-1.5 text-right text-mist/40">—</td>
                      <td className="py-1.5 text-right text-mist/70">{money(supportCents / months)}</td>
                      <td className="py-1.5 text-right">
                        {money(s.supportCents)}
                        <span className="block text-[11px] text-mist/40">ano {money(supportCents)}</span>
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>

            <dl className="mt-3 grid gap-3 border-t border-white/[0.07] pt-3 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-mist/55">Total {vendorName} — nós pagamos hoje</dt>
                <dd className="tabular text-lg font-semibold" data-testid="pro-rata-vendor">{money(s.vendorCents)}</dd>
                <dd className="text-[11px] text-mist/40">ano cheio {money(s.vendorFullCents)}</dd>
              </div>
              <div>
                <dt className="text-xs text-mist/55">Total a pagar hoje — cliente</dt>
                <dd className="tabular text-lg font-semibold text-jelly-teal" data-testid="pro-rata-total">{money(s.clientCents)}</dd>
                <dd className="text-[11px] text-mist/40">licenças {money(s.clientLicensesCents)}{s.supportCents > 0 ? ` + suporte ${money(s.supportCents)}` : ""}</dd>
              </div>
              <div>
                <dt className="text-xs text-mist/55">Diferença (nosso lucro bruto)</dt>
                <dd className={cn("tabular text-lg font-semibold", s.differenceCents < 0 ? "text-danger" : "")} data-testid="pro-rata-diff">{money(s.differenceCents)}</dd>
                <dd className="text-[11px] text-mist/40">cliente − {vendorName}, antes de impostos e IOF</dd>
              </div>
            </dl>

            {byDates && state.renewalTime && !state.purchaseTime ? (
              <p className="mt-3 text-xs text-warn/90">
                Falta o horário da compra: a Anthropic conta até o segundo. Use o botão <b>Agora</b> no horário da compra para bater no centavo.
              </p>
            ) : null}
            {vendorRange ? (
              <p className="mt-3 text-xs text-warn/90">
                Sem os horários, a conta é por dias inteiros. Conforme o horário da compra e da renovação, a Anthropic cobraria entre {money(vendorRange.lowCents)} e {money(vendorRange.highCents)}. Para bater no centavo: em &quot;Igual à Anthropic&quot;, digite um valor que a Anthropic mostrou e use &quot;Descobrir o horário da renovação&quot;; depois informe o horário da compra (botão Agora).
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

/** Mostra o horário da renovação descoberto pelo valor da Anthropic e aplica nas datas. */
function RenewalDiscovery({
  state,
  quoteFull,
  quoteCharged,
  onChange,
}: {
  state: ProRataState;
  quoteFull: number | null;
  quoteCharged: number | null;
  onChange: (patch: Partial<ProRataState>) => void;
}) {
  const missing = !state.renewalDate ? "a data da próxima fatura" : !state.purchaseDate || !state.purchaseTime ? "o dia e a hora em que viu o valor" : quoteCharged === null ? "o total a pagar hoje" : null;
  if (missing) return <p className="mt-3 text-xs text-mist/45">Informe {missing} para descobrir o horário exato da renovação.</p>;
  const r =
    quoteFull !== null && quoteCharged !== null
      ? proRataRenewalFromQuote({ renewalDate: state.renewalDate, purchaseDate: state.purchaseDate, purchaseTime: state.purchaseTime, periodMonths: LICENSE_CALC_MONTHS }, quoteCharged, quoteFull)
      : null;
  if (!r) return <p className="mt-3 text-xs text-warn/90">Não deu para descobrir: confira os valores (o total a pagar hoje precisa ser maior que zero e menor que o valor cheio).</p>;
  const apply = () => onChange({ mode: "datas", renewalDate: r.date, renewalTime: r.time });
  return (
    <div className={cn("mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-[13px]", r.matchesDate ? "border-jelly-teal/30 bg-jelly-teal/[0.06]" : "border-warn/40 bg-warn/[0.06]")} data-testid="renewal-discovery">
      <div className="min-w-0">
        {r.matchesDate ? (
          <p>
            Renovação desta assinatura: <b className="tabular">{dateLabel(r.date)} às {r.time}</b> <span className="text-xs text-mist/50">(± {r.uncertaintySeconds} s)</span>
          </p>
        ) : (
          <p className="text-warn">
            A data da próxima fatura digitada ({dateLabel(state.renewalDate)}) não bate com o valor da Anthropic: pelo valor, a renovação é em{" "}
            <b className="tabular">{dateLabel(r.date)} às {r.time}</b>. Confira a data na tela da Anthropic.
          </p>
        )}
        <p className="text-xs text-mist/45">Com o horário da renovação, a simulação &quot;Pelas datas&quot; com o horário da compra (Agora) bate com a Anthropic.</p>
      </div>
      <button
        type="button"
        onClick={apply}
        className="h-8 shrink-0 rounded-md bg-mist px-3 text-xs font-medium text-abyss-deep transition hover:bg-white"
      >
        {r.matchesDate ? "Usar nas datas" : `Corrigir para ${dateLabel(r.date)} e usar`}
      </button>
    </div>
  );
}

function MoneyField({ ariaLabel, value, onChange, placeholder }: { ariaLabel: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative w-48">
      <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-xs text-mist/45">R$</span>
      <input
        aria-label={ariaLabel}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full rounded-md border border-white/10 bg-abyss-deep/60 pr-2 pl-8 text-right text-[13px] tabular text-mist outline-none focus:border-jelly-teal/60"
      />
    </div>
  );
}

/**
 * Suporte mensal: mostra o valor automático (pela quantidade de licenças) e
 * aceita um valor digitado, que prevalece no total e na proposta. ↺ volta ao automático.
 */
function SupportField({
  override,
  autoMonthlyCents,
  usedMonthlyCents,
  periodCents,
  months,
  quantity,
  onChange,
}: {
  override: string | null;
  autoMonthlyCents: number;
  usedMonthlyCents: number;
  periodCents: number;
  months: number;
  quantity: number;
  onChange: (v: string | null) => void;
}) {
  const manual = override !== null;
  const licencas = `${quantity} ${quantity === 1 ? "licença" : "licenças"}`;
  return (
    <div className="flex flex-col gap-1.5 px-5 py-4">
      <label htmlFor="support-monthly" className="text-xs text-mist/50">
        Suporte mensal {manual ? <span className="text-warn">(valor digitado)</span> : "(automático)"}
      </label>
      <div className="flex items-center gap-2">
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-mist/45">R$</span>
          <input
            id="support-monthly"
            inputMode="decimal"
            value={override ?? centsToInput(autoMonthlyCents)}
            onChange={(e) => onChange(e.target.value)}
            onFocus={(e) => e.target.select()}
            onBlur={() => {
              // Campo apagado ou inválido volta ao automático.
              if (override !== null && toOverrideCents(override) === null) onChange(null);
            }}
            title="Calculado pela quantidade de licenças. Digite para usar outro valor."
            className={cn(
              "h-9 w-40 rounded-md border bg-abyss-deep/60 pr-2 pl-9 text-right text-lg font-semibold tabular outline-none transition focus:shadow-[0_0_0_2px_rgb(53_232_200/0.12)]",
              manual ? "border-warn/50 text-warn focus:border-warn" : "border-white/10 text-mist focus:border-jelly-teal/60",
            )}
          />
        </div>
        {manual ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 gap-1.5 px-2 text-xs"
            onClick={() => onChange(null)}
            title={`Voltar ao valor automático (${money(autoMonthlyCents)}/mês)`}
          >
            <RotateCcw className="size-3.5" aria-hidden />
            Automático
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-mist/40">
        {months > 1 ? `${money(usedMonthlyCents)} × ${months} = ${money(periodCents)} no ano · ` : ""}
        {manual
          ? `automático seria ${money(autoMonthlyCents)} (${licencas})`
          : `${licencas}${autoMonthlyCents === 0 ? " · a partir de 5" : ""}`}
      </p>
    </div>
  );
}

function ModeToggle({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  return (
    <div className="inline-grid grid-cols-2 rounded-lg border border-white/10 bg-abyss-deep/60 p-1" role="radiogroup" aria-label="Modo de cobrança">
      {(["mensal", "anual"] as const).map((t) => (
        <label
          key={t}
          className={cn(
            "relative flex h-8 cursor-pointer items-center justify-center rounded-md px-5 text-sm capitalize transition",
            mode === t ? "text-abyss-deep" : "text-mist/60 hover:text-mist",
          )}
        >
          {mode === t ? (
            <motion.span layoutId="calc-mode-pill" className="absolute inset-0 rounded-md bg-mist" transition={{ type: "spring", stiffness: 400, damping: 32 }} />
          ) : null}
          <input type="radio" name="calcMode" value={t} checked={mode === t} onChange={() => onChange(t)} className="sr-only" />
          <span className="relative font-medium">{t}</span>
        </label>
      ))}
    </div>
  );
}

const ORANGE = "border-orange-400/50 bg-orange-400/10 focus:border-orange-300";
const YELLOW_CELL = "bg-yellow-300/[0.06]";
/** Nome da licença fixo à esquerda quando a tabela rola na horizontal. */
const STICKY = "sticky left-0 z-20 bg-abyss";

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-sm border border-orange-400/60 bg-orange-400/30" /> preencher
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-sm border border-white/15 bg-abyss-deep" /> fixo (editável)
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-sm bg-yellow-300/40" /> automático
      </span>
      <span className="flex items-center gap-1.5">
        <span className="font-medium text-warn">R$</span> valor digitado no lugar da fórmula
      </span>
    </div>
  );
}

function NumInput({
  value,
  onChange,
  prefix,
  align = "right",
  title,
  size = "money",
  tone = "fixed",
  manual,
  ariaLabel,
  onBlur,
  prefixNode,
}: {
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  prefix?: string;
  /** Substitui o prefixo (ex.: botão ↺ quando o valor foi digitado). */
  prefixNode?: React.ReactNode;
  align?: "right" | "center";
  title?: string;
  /** "money" cabe R$ 99.999,99; "small" para valores curtos (IOF); "short" para quantidade. */
  size?: "money" | "small" | "short";
  /** "input" = laranja (campo a preencher); "fixed" = valor fixo editável. */
  tone?: "input" | "fixed";
  /** Valor digitado no lugar da fórmula. */
  manual?: boolean;
  ariaLabel: string;
}) {
  return (
    <div className="relative w-fit">
      {prefixNode ??
        (prefix ? <span className="pointer-events-none absolute inset-y-0 left-1.5 z-10 flex items-center text-[10px] text-mist/45">{prefix}</span> : null)}
      <input
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={onBlur}
        title={title}
        aria-label={ariaLabel}
        className={cn(
          "h-8 rounded-md border text-[13px] tabular outline-none transition focus:shadow-[0_0_0_2px_rgb(53_232_200/0.12)]",
          tone === "input" ? ORANGE : "border-white/10 bg-abyss-deep/60 focus:border-jelly-teal/60",
          manual ? "text-warn" : "text-mist",
          size === "short" ? "w-12" : size === "small" ? "w-[4.75rem]" : prefix === "US$" ? "w-[5.75rem]" : "w-[5.5rem]",
          prefix ? (prefix === "US$" ? "pr-1.5 pl-8" : "pr-1.5 pl-6") : "px-1.5",
          align === "center" ? "text-center" : "text-right",
        )}
      />
    </div>
  );
}

/**
 * Campo "fórmula ou valor": mostra sempre o valor em uso. Digitar fixa o valor
 * (destacado); o botão ↺ volta à fórmula.
 */
function FormulaInput({
  override,
  formulaCents,
  onChange,
  formula,
  ariaLabel,
  size,
}: {
  override: string | null;
  formulaCents: number;
  onChange: (v: string | null) => void;
  formula: string;
  ariaLabel: string;
  size?: "money" | "small";
}) {
  const manual = override !== null;
  return (
    <NumInput
      value={override ?? centsToInput(formulaCents)}
      onChange={(v) => onChange(v)}
      onBlur={() => {
        // Campo apagado ou inválido volta à fórmula ao sair.
        if (override !== null && toOverrideCents(override) === null) onChange(null);
      }}
      prefix="R$"
      prefixNode={
        manual ? (
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label={`Voltar ${ariaLabel} à fórmula`}
            title={`Voltar à fórmula (${formula})`}
            className="absolute inset-y-0 left-0.5 z-10 my-auto grid size-6 place-items-center rounded text-warn/80 transition hover:bg-white/10 hover:text-warn"
          >
            <RotateCcw className="size-3" aria-hidden />
          </button>
        ) : undefined
      }
      manual={manual}
      size={size}
      ariaLabel={ariaLabel}
      title={manual ? `Valor fixo. Fórmula: ${formula} (↺ volta à fórmula)` : `Fórmula: ${formula}. Digite para fixar outro valor.`}
    />
  );
}

function Th({ children, className, yellow }: { children: React.ReactNode; className?: string; yellow?: boolean }) {
  return (
    <th className={cn("px-1 py-2 text-right align-bottom font-medium leading-tight", yellow && "bg-yellow-300/[0.10] text-yellow-200/80", className)}>
      {children}
    </th>
  );
}

function Td({ children, className, colSpan }: { children?: React.ReactNode; className?: string; colSpan?: number }) {
  return (
    <td colSpan={colSpan} className={cn("px-1 py-2 align-top", className)}>
      {children}
    </td>
  );
}

/**
 * Estrutura única de toda célula: linha de altura fixa (campo ou valor) +
 * linha reservada para a observação — assim todos os campos ficam alinhados.
 */
function Slot({ children, hint, align = "start", title }: { children?: React.ReactNode; hint?: React.ReactNode; align?: "start" | "center" | "end"; title?: string }) {
  const justify = align === "end" ? "justify-end text-right" : align === "center" ? "justify-center text-center" : "justify-start text-left";
  return (
    <div className="whitespace-nowrap">
      <div className={cn("flex h-8 items-center", justify)}>{children}</div>
      <p className={cn("mt-0.5 h-4 text-[11px] leading-4 font-normal text-mist/40", justify)} title={title}>
        {hint}
      </p>
    </div>
  );
}

function MoneyCell({ cents, hint, strong, signed }: { cents: number; hint?: string; strong?: boolean; signed?: boolean }) {
  return (
    <Slot align="end" hint={hint}>
      <span className={cn("tabular", strong && "font-medium", signed && cents < 0 ? "text-danger" : "text-mist")}>{money(cents)}</span>
    </Slot>
  );
}

function CalcTable({
  mode,
  reference,
  rows,
  computed,
  totals,
  onPatch,
}: {
  mode: Mode;
  reference: readonly LicenseReference[];
  rows: RowInputs[];
  computed: LicenseCalcResult[];
  totals: ReturnType<typeof sumLicenseRows>;
  onPatch: (index: number, field: Field, value: string | null) => void;
}) {
  const anual = mode === "anual";
  const tax = `${Math.round(NF_TAX_RATE * 100)}%`;
  const iofPct = `${(IOF_RATE * 100).toLocaleString("pt-BR")}%`;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-xs text-mist/45">
          <Th className={cn("text-left", STICKY)}>Licença</Th>
          <Th className="text-left">Custo dólar</Th>
          <Th className="text-left">Valor unit.</Th>
          <Th className="text-left">IOF</Th>
          <Th className="text-left">Custo licença</Th>
          <Th className="text-center">Qtd</Th>
          <Th className="text-left">Valor unitário{anual ? " (mês)" : ""}</Th>
          <Th yellow>Valor total cliente {anual ? "anual" : "mensal"}</Th>
          <Th yellow>Valor líquido <span className="font-normal opacity-70">(−{tax})</span></Th>
          <Th yellow>Resultado</Th>
          <Th>Margem</Th>
        </tr>
      </thead>
      <tbody className="divide-y divide-white/[0.05]">
        {rows.map((r, i) => {
          const c = computed[i];
          const name = reference[i].name;
          return (
            <tr key={name}>
              <Td className={cn("min-w-[6rem]", STICKY)}>
                <div className="flex h-8 items-center text-[13px] leading-tight font-medium">{name}</div>
              </Td>
              <Td>
                <Slot>
                  <NumInput value={r.usdCost} onChange={(v) => onPatch(i, "usdCost", v)} prefix="US$" ariaLabel={`Custo dólar ${name}`} />
                </Slot>
              </Td>
              <Td>
                <Slot>
                <FormulaInput
                  override={r.unitCost}
                  formulaCents={c.unitCostCents}
                  onChange={(v) => onPatch(i, "unitCost", v)}
                  formula="custo dólar × valor do dólar"
                  ariaLabel={`Valor unitário em reais ${name}`}
                />
                </Slot>
              </Td>
              <Td>
                <Slot>
                <FormulaInput
                  override={r.iof}
                  formulaCents={c.iofCents}
                  onChange={(v) => onPatch(i, "iof", v)}
                  formula={`valor unit. × ${iofPct}`}
                  size="small"
                  ariaLabel={`IOF ${name}`}
                />
                </Slot>
              </Td>
              <Td>
                <Slot
                  hint={`total ${money(c.totalCostCents)}`}
                  title={`Total custo${anual ? ` (${LICENSE_CALC_MONTHS} meses)` : ""}`}
                >
                <FormulaInput
                  override={r.licenseCost}
                  formulaCents={c.licenseCostCents}
                  onChange={(v) => onPatch(i, "licenseCost", v)}
                  formula="valor unit. + IOF"
                  ariaLabel={`Custo da licença ${name}`}
                />
                </Slot>
              </Td>
              <Td>
                <Slot align="center">
                <NumInput
                  value={r.quantity}
                  onChange={(v) => onPatch(i, "quantity", v)}
                  align="center"
                  size="short"
                  tone="input"
                  ariaLabel={`Quantidade ${name}`}
                />
                </Slot>
              </Td>
              <Td>
                <Slot hint={`líq. ${money(c.netUnitCents)}`}>
                  <NumInput value={r.unitPrice} onChange={(v) => onPatch(i, "unitPrice", v)} prefix="R$" tone="input" ariaLabel={`Valor unitário ao cliente ${name}`} />
                </Slot>
              </Td>
              <Td className={YELLOW_CELL}>
                <MoneyCell cents={c.clientTotalCents} strong />
              </Td>
              <Td className={YELLOW_CELL}>
                <MoneyCell cents={c.netTotalCents} hint={`imp. ${money(c.taxCents)}`} />
              </Td>
              <Td className={YELLOW_CELL}>
                <MoneyCell cents={c.resultCents} strong signed />
              </Td>
              <Td>
                <Slot align="end">
                  <span className="tabular">{percent(c.margin)}</span>
                </Slot>
              </Td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr className="border-t border-white/[0.08] font-medium">
          <Td className={STICKY}>
            <Slot>
              <span className="text-xs text-mist/45">Total {anual ? "anual" : "mensal"}</span>
            </Slot>
          </Td>
          <Td colSpan={4}>
            <Slot align="end">
              <span className="mr-1 text-[11px] font-normal text-mist/40">custo total</span>
              <span className="tabular">{money(totals.totalCostCents)}</span>
            </Slot>
          </Td>
          <Td>
            <Slot align="center">
              <span className="tabular">{totals.quantity}</span>
            </Slot>
          </Td>
          <Td />
          <Td className={YELLOW_CELL}>
            <MoneyCell cents={totals.clientTotalCents} strong />
          </Td>
          <Td className={YELLOW_CELL}>
            <MoneyCell cents={totals.netTotalCents} hint={`imp. ${money(totals.taxCents)}`} />
          </Td>
          <Td className={YELLOW_CELL}>
            <MoneyCell cents={totals.resultCents} strong signed />
          </Td>
          <Td>
            <Slot align="end">
              <span className="tabular">{percent(totals.margin)}</span>
            </Slot>
          </Td>
        </tr>
      </tfoot>
    </table>
  );
}

function ReferencePanel({
  reference,
  onApply,
}: {
  reference: readonly LicenseReference[];
  onApply: (index: number, cents: number) => void;
}) {
  return (
    <div className="grid h-fit min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      <Card className="animate-fade-up [animation-delay:60ms]">
        <CardHeader title="Tabela de apoio" description="Referência fixa — zero margem (valor padrão da calculadora)" />
        <ul className="divide-y divide-white/[0.05] text-sm">
          {reference.map((r, i) => (
            <li key={r.name} className="flex items-center justify-between gap-3 px-5 py-3">
              <span className="min-w-0 break-words">{r.name}</span>
              <div className="flex shrink-0 items-center gap-1">
                <span className="tabular font-medium">{money(r.zeroMarginCents)}</span>
                <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => onApply(i, r.zeroMarginCents)}>
                  Usar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="animate-fade-up [animation-delay:100ms]">
        <CardHeader title="Licitação - 20%" description="Tabela de apoio — preço de referência para editais" />
        <ul className="divide-y divide-white/[0.05] text-sm">
          {reference.map((r, i) => (
            <li key={r.name} className="flex items-center justify-between gap-3 px-5 py-3">
              <span className="min-w-0 break-words text-mist/70">{r.name}</span>
              <div className="flex shrink-0 items-center gap-1">
                <span className="tabular text-mist/70">{money(r.biddingCents)}</span>
                <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => onApply(i, r.biddingCents)}>
                  Usar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="animate-fade-up px-5 py-4 text-xs text-mist/45 [animation-delay:140ms]">
        IOF 3,5% e imposto 12% entram automaticamente. A margem é calculada só sobre as licenças — o suporte não entra.
        &ldquo;Usar&rdquo; preenche o valor unitário da licença correspondente.
      </Card>
    </div>
  );
}
