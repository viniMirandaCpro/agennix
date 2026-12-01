"use client";

// Painel financeiro (Historia 5.6), so administrador: receita dos atendimentos
// concluidos, custos, resultado e crescimento contra o periodo anterior.
import { useEffect, useState } from "react";

import { useSession } from "@/components/dashboard/session";
import Modal from "@/components/ui/Modal";
import { api, errorMessage } from "@/lib/api";
import { brl, comparisonPeriod, formatPeriod, growth, parseBrl, periodOf, shift, todayIn, type Period } from "@/lib/dates";
import type { Expense, ExpenseCategory, FinanceLine, FinanceSummary } from "@/lib/types";
import { onlyMoney } from "@/lib/input";

const PERIODS: { value: Period; label: string }[] = [
  { value: "dia", label: "Dia" },
  { value: "semana", label: "Semana" },
  { value: "mes", label: "Mês" },
  { value: "ano", label: "Ano" },
];

const CATEGORIES: Record<ExpenseCategory, string> = {
  aluguel: "Aluguel",
  produtos: "Produtos",
  salarios: "Salários",
  comissao: "Comissão",
  marketing: "Marketing",
  impostos: "Impostos",
  outros: "Outros",
};

type Data = { query: string; current: FinanceSummary; previous: FinanceSummary; expenses: Expense[] };
type Form = { category: ExpenseCategory; description: string; amount: string; incurred_on: string };

const dayMonth = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function percent(value: number | null): string {
  if (value === null) return "—";
  const rounded = Math.round(value * 100);
  return `${rounded > 0 ? "+" : ""}${rounded}%`;
}

function Card({ label, value, hint, negative }: { label: string; value: string; hint?: string; negative?: boolean }) {
  return (
    <div className="card p-4">
      <p className="text-sm text-gray-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${negative ? "text-red-600" : ""}`}>{value}</p>
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

function Breakdown({ title, label, rows, total }: { title: string; label: string; rows: FinanceLine[]; total: string }) {
  const count = rows.reduce((n, r) => n + r.count, 0);
  return (
    <section className="card">
      <h2 className="border-b border-gray-100 px-4 py-3 font-medium">{title}</h2>
      {rows.length === 0 ? (
        <p className="p-4 text-sm text-gray-500">Nenhum atendimento concluído neste período.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500">
            <tr>
              <th className="px-4 py-2 font-normal">{label}</th>
              <th className="px-4 py-2 text-right font-normal">Qtd</th>
              <th className="px-4 py-2 text-right font-normal">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-2">{r.name}</td>
                <td className="px-4 py-2 text-right">{r.count}</td>
                <td className="px-4 py-2 text-right">{brl(r.total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-gray-200 font-medium">
            <tr>
              <td className="px-4 py-2">Total</td>
              <td className="px-4 py-2 text-right">{count}</td>
              <td className="px-4 py-2 text-right">{brl(total)}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </section>
  );
}

export default function FinanceiroPage() {
  const { tenant } = useSession();
  const today = todayIn(tenant.timezone);
  const [view, setView] = useState<Period>("mes");
  const [anchor, setAnchor] = useState(today);
  const [data, setData] = useState<Data | null>(null);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);

  const period = periodOf(view, anchor);
  const ongoing = view !== "dia" && period.start <= today && today <= period.end;
  const query = new URLSearchParams(period).toString();
  const previousQuery = new URLSearchParams(comparisonPeriod(view, anchor, today)).toString();
  const reload = () => setVersion((v) => v + 1);

  useEffect(() => {
    let stale = false; // troca rapida de periodo: a resposta da consulta antiga e descartada
    Promise.all([
      api<FinanceSummary>(`/finance?${query}`),
      api<FinanceSummary>(`/finance?${previousQuery}`),
      api<Expense[]>(`/expenses?${query}`),
    ])
      .then(([current, previous, expenses]) => {
        if (!stale) { setData({ query, current, previous, expenses }); setError(""); }
      })
      .catch((e) => { if (!stale) setError(errorMessage(e)); });
    return () => { stale = true; };
  }, [query, previousQuery, version]);

  const shown = data?.query === query ? data : null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError("");
    try {
      await api("/expenses", { method: "POST", body: { ...form, amount: parseBrl(form.amount) } });
      setForm(null);
      reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove(expense: Expense) {
    if (!confirm("Excluir esta despesa?")) return;
    try {
      await api(`/expenses/${expense.id}`, { method: "DELETE" });
      reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Financeiro</h1>

      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-md border border-gray-300" role="group" aria-label="Período">
          {PERIODS.map((p) => (
            <button key={p.value} onClick={() => setView(p.value)} aria-pressed={view === p.value}
              className={`px-3 py-1.5 text-sm first:rounded-l-md last:rounded-r-md ${
                view === p.value ? "bg-indigo-600 text-white" : "bg-white text-gray-700 hover:bg-gray-50"
              }`}>
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button className="btn px-2" aria-label="Anterior" onClick={() => setAnchor(shift(view, anchor, -1))}>‹</button>
          <button className="btn" onClick={() => setAnchor(today)}>Hoje</button>
          <button className="btn px-2" aria-label="Próximo" onClick={() => setAnchor(shift(view, anchor, 1))}>›</button>
        </div>
        <p className="text-sm font-medium text-gray-700 first-letter:uppercase">{formatPeriod(view, anchor)}</p>
      </div>

      {error && !form && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {!shown && !error && <p className="text-sm text-gray-500">Carregando...</p>}

      {shown && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card label="Receita bruta" value={brl(shown.current.revenue)} />
            <Card label="Custos" value={brl(shown.current.expenses)} />
            <Card label="Resultado" value={brl(shown.current.result)} negative={Number(shown.current.result) < 0} />
            <Card label="Crescimento" value={percent(growth(shown.current.revenue, shown.previous.revenue))}
              hint={ongoing ? "vs mesmo trecho do período anterior" : "vs período anterior"} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Breakdown title="Por serviço" label="Serviço" rows={shown.current.by_service} total={shown.current.revenue} />
            <Breakdown title="Por profissional" label="Profissional" rows={shown.current.by_professional}
              total={shown.current.revenue} />
          </div>

          <section className="card">
            <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
              <h2 className="font-medium">Despesas do período</h2>
              <button className="btn-primary"
                onClick={() => { setError(""); setForm({ category: "aluguel", description: "", amount: "", incurred_on: today }); }}>
                Nova despesa
              </button>
            </div>
            {shown.expenses.length === 0 ? (
              <p className="p-4 text-sm text-gray-500">Nenhuma despesa neste período.</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {shown.expenses.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                    <span className="w-12 text-gray-500">{dayMonth(e.incurred_on)}</span>
                    <span className="w-24">{CATEGORIES[e.category]}</span>
                    <span className="flex-1 truncate">{e.description}</span>
                    <span className="font-medium">{brl(e.amount)}</span>
                    <button className="btn py-1" onClick={() => remove(e)}>Excluir</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {form && (
        <Modal title="Nova despesa" onClose={() => setForm(null)}>
          <form onSubmit={save} className="space-y-4">
            <div>
              <label htmlFor="category" className="label">Categoria</label>
              <select id="category" className="input" value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}>
                {Object.entries(CATEGORIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="description" className="label">Descrição</label>
              <input id="description" className="input" required maxLength={255} value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="amount" className="label">Valor (R$)</label>
                <input id="amount" inputMode="decimal" className="input" required placeholder="150,00"
                  value={form.amount} onChange={(e) => setForm({ ...form, amount: onlyMoney(e.target.value) })} />
              </div>
              <div>
                <label htmlFor="incurred_on" className="label">Data</label>
                <input id="incurred_on" type="date" className="input" required value={form.incurred_on}
                  onChange={(e) => setForm({ ...form, incurred_on: e.target.value })} />
              </div>
            </div>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setForm(null)}>Cancelar</button>
              <button type="submit" className="btn-primary" disabled={saving}>Salvar</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
