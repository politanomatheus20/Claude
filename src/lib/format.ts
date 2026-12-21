import { format, parse } from "date-fns";
import { ptBR } from "date-fns/locale";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const brlCompact = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});
const pct = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });

export const money = (cents: number) => brl.format(cents / 100);
export const moneyCompact = (cents: number) => brlCompact.format(cents / 100);
export const percent = (fraction: number | null) => (fraction === null ? "—" : pct.format(fraction));

/**
 * Texto digitado → número decimal. Entende o padrão brasileiro e o americano:
 * "1.234,56" · "1234,56" · "1234.56" · "1,234.56" · "5,4321" · "5.4321" · "1.000" (mil).
 * O separador que aparece por último é o decimal; um único ponto seguido de
 * exatamente 3 dígitos (sem vírgula) é milhar ("1.000"). Retorna null se inválido.
 */
export function parseDecimal(input: string): number | null {
  const raw = input.replace(/[^\d,.-]/g, "").trim();
  if (!raw || raw === "-") return null;
  const lastComma = raw.lastIndexOf(",");
  const lastDot = raw.lastIndexOf(".");
  let normalized: string;
  if (lastComma >= 0 && lastDot >= 0) {
    // os dois presentes: o último é o decimal
    normalized = lastComma > lastDot ? raw.replace(/\./g, "").replace(",", ".") : raw.replace(/,/g, "");
  } else if (lastComma >= 0) {
    // só vírgula: uma = decimal; várias = milhar ("1,234,567")
    normalized = (raw.match(/,/g) ?? []).length > 1 ? raw.replace(/,/g, "") : raw.replace(",", ".");
  } else if (lastDot >= 0) {
    // só ponto: vários = milhar; um com 3 dígitos depois = milhar; senão decimal
    const dots = (raw.match(/\./g) ?? []).length;
    normalized = dots > 1 || /^-?\d{1,3}\.\d{3}$/.test(raw) ? raw.replace(/\./g, "") : raw;
  } else normalized = raw;
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/** "1.234,56" | "1234.56" | "R$ 1.234" → centavos (inteiro). Retorna null se inválido. */
export function parseMoneyToCents(input: string): number | null {
  const n = parseDecimal(input);
  return n === null ? null : Math.round(n * 100);
}

/** Centavos → "1.234,56" (para preencher inputs). */
export const centsToInput = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const date = (iso: string) => format(parse(iso.slice(0, 10), "yyyy-MM-dd", new Date()), "dd/MM/yyyy");

const TZ = "America/Sao_Paulo";
const dateTimeFmt = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Data e hora sempre no horário de Brasília (o servidor pode estar em UTC). */
export const dateTime = (iso: string) => dateTimeFmt.format(new Date(iso)).replace(", ", " às ");

/** "AAAA-MM-DD" de hoje no horário de Brasília. */
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

export function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** "matheus.gavioli@..." → "Matheus Gavioli" */
export function nameFromEmail(email: string) {
  return email
    .split("@")[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join(" ");
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

// ——— Campos de data e horário digitados (dd/mm/aaaa · hh:mm:ss) ———

const MONTHS_PT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Data existe no calendário (ex.: 31/02 não existe). */
function validYmd(y: number, m: number, d: number) {
  if (y < 1900 || y > 2999 || m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Enquanto digita: só números viram "dd/mm/aaaa" (as barras entram sozinhas). Texto com letras fica como está. */
export function maskDateInput(input: string) {
  if (/[a-zç]/i.test(input)) return input;
  const digits = input.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Data digitada → "AAAA-MM-DD" (ou null se incompleta/inválida). Aceita
 * "28/10/2027", "28102027", "28-10-2027", "2027-10-28", "28/10/27" e o formato
 * da tela da Anthropic: "28 de out. de 2027" / "28 de outubro de 2027".
 */
export function parseDateInput(input: string): string | null {
  const s = input.trim().toLowerCase();
  let y: number, m: number, d: number;
  let r: RegExpExecArray | null;
  if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) [y, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s))) [d, m, y] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = /^(\d{2})(\d{2})(\d{4})$/.exec(s))) [d, m, y] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = /^(\d{1,2})\s*(?:de\s+)?([a-zç]{3})[a-zç]*\.?\s*(?:de\s+)?(\d{4})$/.exec(s))) {
    const idx = MONTHS_PT.indexOf(r[2]);
    if (idx < 0) return null;
    [d, m, y] = [Number(r[1]), idx + 1, Number(r[3])];
  } else return null;
  if (y < 100) y += 2000;
  if (!validYmd(y, m, d)) return null;
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

/** "AAAA-MM-DD" → "dd/mm/aaaa" (vazio se não for data). */
export const isoToDateInput = (iso: string) => {
  const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return r ? `${r[3]}/${r[2]}/${r[1]}` : "";
};

/** "AAAA-MM-DD" → "quinta-feira, 28 de outubro de 2027". */
export const longDate = (iso: string) => format(parse(iso, "yyyy-MM-dd", new Date()), "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR });

/** Enquanto digita: só números viram "hh:mm:ss" (os dois-pontos entram sozinhos). */
export function maskTimeInput(input: string) {
  const digits = input.replace(/\D/g, "").slice(0, 6);
  return digits.match(/.{1,2}/g)?.join(":") ?? "";
}

/** Horário digitado → "HH:MM" ou "HH:MM:SS" (null se incompleto/inválido). Aceita "9:00", "0900", "17:21:30", "172130". */
export function parseTimeInput(input: string): string | null {
  const s = input.trim();
  const r = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s) ?? /^(\d{2})(\d{2})(\d{2})?$/.exec(s);
  if (!r) return null;
  const [h, mi] = [Number(r[1]), Number(r[2])];
  const se = r[3] === undefined ? null : Number(r[3]);
  if (h > 23 || mi > 59 || (se !== null && se > 59)) return null;
  return se === null ? `${pad2(h)}:${pad2(mi)}` : `${pad2(h)}:${pad2(mi)}:${pad2(se)}`;
}

/** Horário de agora em Brasília, "HH:MM:SS". */
export const nowTime = () =>
  new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(new Date());
