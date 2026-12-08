"use client";

// Cancelamento pelo link /c/{codigo} enviado por e-mail/SMS. Sem login: o codigo e a credencial.
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import { api, ApiError, errorMessage } from "@/lib/api";
import { formatDay } from "@/lib/dates";

type Summary = {
  date: string;
  time: string;
  service: string;
  professional: string;
  tenant: string;
  status: string;
  cancel_min_hours: number;
};

export default function CancelFlow() {
  const { code } = useParams<{ code: string }>();
  const [data, setData] = useState<Summary | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<Summary>(`/cancel/${code}`)
      .then(setData)
      .catch((e) => (e instanceof ApiError && e.status === 404 ? setNotFound(true) : setError(errorMessage(e))));
  }, [code]);

  async function cancel() {
    setError("");
    setSaving(true);
    try {
      setData(await api<Summary>(`/cancel/${code}`, { method: "POST" }));
    } catch (e) {
      setError(errorMessage(e)); // 409: ja passou ou fora da antecedencia minima
    } finally {
      setSaving(false);
    }
  }

  if (notFound) return <p className="p-8 text-center text-gray-600">Agendamento não encontrado.</p>;
  if (!data) return <p className="p-8 text-center text-sm text-gray-500">{error || "Carregando..."}</p>;

  const cancelled = data.status === "cancelado";

  return (
    <div className="card space-y-3 p-6 text-center">
      <h2 className="text-xl font-semibold">{cancelled ? "Agendamento cancelado" : "Cancelar agendamento?"}</h2>
      <p className="text-gray-700 first-letter:uppercase">
        {formatDay(data.date)}, às {data.time}
      </p>
      <p className="text-sm text-gray-500">
        {data.service} com {data.professional} · {data.tenant}
      </p>
      {!cancelled && (
        <button className="btn-primary w-full" disabled={saving} onClick={cancel}>
          {saving ? "Cancelando..." : "Cancelar agendamento"}
        </button>
      )}
      {cancelled && <p className="text-sm text-gray-500">O horário foi liberado. Você pode agendar outro quando quiser.</p>}
      {error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
