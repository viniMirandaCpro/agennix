// Link publico de cancelamento: /c/{codigo}. Sem login.
// Suspense obrigatorio: com cacheComponents, useParams numa rota dinamica suspende no prerender.
import { Suspense } from "react";

import CancelFlow from "@/components/booking/CancelFlow";

export default function CancelarPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4 sm:py-10">
      <p className="text-sm font-semibold text-indigo-600">Agennix</p>
      <Suspense fallback={<p className="text-sm text-gray-500">Carregando...</p>}>
        <CancelFlow />
      </Suspense>
    </main>
  );
}
