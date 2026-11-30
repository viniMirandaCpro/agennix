// Datas como strings "AAAA-MM-DD" no fuso do estabelecimento. A aritmetica usa
// UTC puro para que o fuso do navegador nunca desloque o dia.

export type View = "dia" | "semana" | "mes";
// Financeiro tambem olha o ano inteiro; a agenda segue com View.
export type Period = View | "ano";

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (d: Date) => d.toISOString().slice(0, 10);

export function todayIn(timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
}

export function addDays(iso: string, days: number): string {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}

export function periodOf(view: Period, anchor: string): { start: string; end: string } {
  if (view === "dia") return { start: anchor, end: anchor };
  if (view === "ano") return { start: `${anchor.slice(0, 4)}-01-01`, end: `${anchor.slice(0, 4)}-12-31` };
  const d = toDate(anchor);
  if (view === "semana") {
    const monday = addDays(anchor, -((d.getUTCDay() + 6) % 7));
    return { start: monday, end: addDays(monday, 6) };
  }
  const first = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
  return { start: toIso(first), end: toIso(last) };
}

export function shift(view: Period, anchor: string, direction: 1 | -1): string {
  if (view === "dia") return addDays(anchor, direction);
  if (view === "semana") return addDays(anchor, 7 * direction);
  const d = toDate(anchor);
  if (view === "ano") return toIso(new Date(Date.UTC(d.getUTCFullYear() + direction, 0, 1)));
  return toIso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + direction, 1)));
}

export function formatDay(iso: string, options: Intl.DateTimeFormatOptions = {}): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    ...options,
  }).format(toDate(iso));
}

export function formatPeriod(view: Period, anchor: string): string {
  const { start, end } = periodOf(view, anchor);
  if (view === "dia") return formatDay(start);
  if (view === "ano") return start.slice(0, 4);
  if (view === "mes") return formatDay(start, { weekday: undefined, day: undefined, year: "numeric" });
  const short = { weekday: undefined, month: "short" } as const;
  return `${formatDay(start, short)} – ${formatDay(end, short)}`;
}

export const brl = (value: string | number) =>
  Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Variacao em fracao (0.12 = +12%); null quando nao ha base de comparacao.
export function growth(current: string | number, previous: string | number): number | null {
  const prev = Number(previous);
  return prev === 0 ? null : (Number(current) - prev) / prev;
}

// Periodo em andamento compara com o mesmo trecho do anterior (5 dias de nov x 5 de out),
// senao o mes corrente sempre pareceria em queda.
// ponytail: no "ano" conta dias corridos, entao em ano bissexto o trecho anterior erra por 1 dia.
export function comparisonPeriod(view: Period, anchor: string, today: string): { start: string; end: string } {
  const current = periodOf(view, anchor);
  const previous = periodOf(view, shift(view, anchor, -1));
  if (today < current.start || today > current.end) return previous;
  const elapsed = Math.round((toDate(today).getTime() - toDate(current.start).getTime()) / 86_400_000);
  const end = addDays(previous.start, elapsed);
  return { start: previous.start, end: end < previous.end ? end : previous.end };
}

// Valor digitado em pt-BR: "1.500" e "1.500,00" viram "1500" e "1500.00"; "150.50" fica como esta.
export function parseBrl(input: string): string {
  const v = input.trim();
  return v.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(v) ? v.replace(/\./g, "").replace(",", ".") : v;
}
