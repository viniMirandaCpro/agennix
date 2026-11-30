# Dashboard financeiro (historia 5.6)

> Como administrador, eu quero acompanhar a receita bruta, os custos e o
> crescimento do estabelecimento para que eu tome decisoes com base em numeros.
>
> CA1 - Filtros de periodo, do diario ao anual.
> CA2 - Faturamento por tipo de servico e por profissional.
> CA3 - Valores em formato monetario com somatorio.

## Por que

Proxima historia do backlog (README, "Proximo passo"). O administrador precisa
ver quanto o estabelecimento produziu, quanto gastou e se esta crescendo.

## Abordagens

| | Receita vem de | Troca |
|---|---|---|
| **A (escolhida)** | `price_charged` dos atendimentos `concluido` | Nada muda na agenda. Nao registra forma de pagamento nem desconto |
| B | Tabela `payments`, preenchida ao concluir (forma e valor) | Caixa real e por forma de pagamento, mas um passo a mais por atendimento e `payments` nasceria sem `client_package_id` |

Escolhida A: sem pacotes, caixa e producao sao o mesmo numero (modelagem 4.5).
`payments` fica para a historia de pacotes, quando os dois numeros divergem.

## Objetivos

- Tela **Financeiro** (so administrador) com, para o periodo escolhido:
  - **Receita bruta**: soma de `appointments.price_charged` com
    `status = 'concluido'` e `starts_at` no periodo (fuso do estabelecimento).
  - **Custos**: soma de `expenses.amount` com `incurred_on` no periodo.
  - **Resultado** = receita - custos.
  - **Crescimento**: variacao % da receita contra o periodo anterior do mesmo
    tipo; "—" se a receita anterior for zero.
  - **Por servico** e **por profissional**: nome, quantidade, total, e linha
    de total.
  - **Despesas do periodo**: lista com adicionar e excluir.
- Periodos: dia, semana, mes e ano, navegando com ‹ › como na agenda.
- Valores em R$ (`brl` de `lib/dates.ts`).

## Nao objetivos

- Tabela `payments`, forma de pagamento, pacotes.
- Quinzena, trimestre e semestre (o TODO de `resources/finance.py` cita; o CA1
  pede so "do diario ao anual").
- Editar despesa (exclui e lanca de novo).
- Coluna `recurring` em `expenses`: marcacao sem efeito em nenhum calculo. A
  despesa fixa e lancada a cada mes.
- Graficos e nova dependencia no frontend.

## Desenho

**Backend**
- Modelo `Expense` em `models/expense.py`: `category` (CHECK nas categorias da
  modelagem 3.11), `description`, `amount` (`CHECK > 0`), `incurred_on`,
  indice `(tenant_id, incurred_on)`. Migracao Alembic.
- `GET /api/finance?start=&end=` (datas AAAA-MM-DD, inclusivas): `revenue`,
  `expenses`, `result`, `by_service`, `by_professional`. Agregacao em
  `services/finance_service.py`.
- `GET /api/expenses?start=&end=`, `POST /api/expenses`,
  `DELETE /api/expenses/<id>`.
- Tudo com `roles_required("administrador")`, escopo por tenant (`scoped`,
  `get_owned`). Valores monetarios saem como string, como `price` em servicos.

**Frontend**
- `lib/dates.ts`: `periodOf`, `shift` e `formatPeriod` aceitam tambem `"ano"`.
- `financeiro/page.tsx`: seletor de periodo, cartoes, duas tabelas, lista e
  formulario de despesas. O crescimento vem de duas chamadas a `/finance`
  (periodo atual e anterior via `shift`); o backend nao conhece "periodo".
- Menu "Financeiro" para o administrador no layout do painel.

**Testes**
- pytest: so `concluido` conta; limites do periodo; totais por servico e por
  profissional; isolamento entre tenants; 403 para atendente e profissional;
  validacao e exclusao de despesa.
- `dates.test.mjs`: periodo e navegacao de "ano".

**Docs**: `docs/modelagem.md` (expenses sem `recurring`, receita por
`price_charged` ate existir `payments`) e README (status e proximo passo).

## Restricoes

- Branch `dashboard-financeiro` a partir de `origin/main`.
- Seguir os padroes existentes: Flask-RESTful, `schemas/` para entrada e
  saida, `roles_required`, Tailwind e classes `btn`/`input` ja usadas.

## Fica com quem implementar

Layout fino da tela, mensagens de erro, ordem das linhas nas tabelas (sugestao:
maior total primeiro).
