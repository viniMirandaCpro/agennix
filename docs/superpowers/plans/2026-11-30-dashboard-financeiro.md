# Dashboard financeiro - Plano de implementacao

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tela Financeiro (so administrador) com receita bruta, custos, resultado, crescimento e faturamento por servico e por profissional, de dia a ano.

**Architecture:** Receita = `SUM(appointments.price_charged)` dos atendimentos `concluido` no periodo (fuso do estabelecimento). Nova tabela `expenses` com CRUD minimo (listar, criar, excluir). `GET /api/finance?start&end` agrega; o frontend pede o periodo atual e o anterior e calcula o crescimento.

**Tech Stack:** Flask 3.1, Flask-RESTful, Flask-SQLAlchemy, Alembic, PostgreSQL 16, pytest; Next.js 16, React 19, Tailwind 4, `node --test`.

**Spec:** `docs/superpowers/specs/2026-11-30-dashboard-financeiro-design.md`

## Global Constraints

- Branch `dashboard-financeiro` (ja criada de `origin/main`, sem upstream). Nunca push na main.
- Sem dependencia nova no backend nem no frontend.
- Tudo financeiro com `roles_required("administrador")`; queries por `scoped`/`get_owned`.
- Valores monetarios saem da API como string com 2 casas (`"40.00"`), como `price` em servicos.
- Datas de entrada AAAA-MM-DD via `parse_date`; `start` e `end` inclusivos.
- Categorias de despesa: `aluguel`, `produtos`, `salarios`, `comissao`, `marketing`, `impostos`, `outros`.
- Sem coluna `recurring`.
- Periodos na tela: dia, semana, mes, ano.
- Commits em portugues, prefixo `backend:`, `frontend:` ou `docs:`, sem `Co-Authored-By` nem rodape de IA.
- Testes do backend: `docker compose exec backend pytest` (Postgres real, servicos da pasta principal).

## Review Focus

- Atendimento concluido as 23:30 de 31/10 (horario de Sao Paulo, 02:30 UTC de 01/11) entra em outubro, nao em novembro (Task 2, `test_finance_period_uses_tenant_timezone`).
- Servico reajustado depois do atendimento nao muda a receita passada: vale `price_charged` (Task 2, `test_finance_counts_only_concluded`).
- Periodo sem nenhum dado devolve `"0.00"` e listas vazias, nao `null` nem erro (Task 2, `test_finance_empty_period`).
- Periodo anterior sem receita mostra "—" no crescimento, nao `Infinity`/`NaN` (Task 3, `growth sem receita anterior`).
- Despesa do ultimo dia do periodo conta; a do dia seguinte nao (Task 2, `test_finance_expenses_and_result`).

---

### Task 1: Tabela `expenses` e endpoints de despesa

**Files:**
- Modify: `backend/app/models/expense.py`, `backend/app/models/__init__.py`
- Create: `backend/migrations/versions/<rev>_despesas.py` (gerado)
- Modify: `backend/app/schemas/finance.py`, `backend/app/resources/finance.py`, `backend/app/resources/__init__.py`
- Modify: `docs/modelagem.md` (2.3 e 3.11 sem `recurring`; linha no Historico)
- Test: `backend/tests/test_finance.py`

**Interfaces:**
- Produces:
  - `app.models.Expense` (`expenses`): `id` BigInteger PK, `category` String(30), `description` String(255), `amount` Numeric(10,2), `incurred_on` Date, todos `NOT NULL`; `TenantMixin`, `TimestampMixin`. `CATEGORIES` no modulo. Constraints `ck_expenses_category` (IN), `ck_expenses_amount_positive` (`amount > 0`), indice `ix_expenses_tenant_incurred (tenant_id, incurred_on)`.
  - `schemas/finance.py`: `load_expense(data) -> dict`, `dump_expense(e) -> {"id","category","description","amount","incurred_on"}` (`amount` str, `incurred_on` ISO).
  - `GET /api/expenses?start&end` -> lista ordenada por `incurred_on`, `id`; `POST /api/expenses` -> 201 + `dump_expense`; `DELETE /api/expenses/<id>` -> 204 (outro tenant: 404).
  - Fixture/helper de teste em `test_finance.py`: `expense(tenant, day, amount, category="outros")`.

- [ ] **Step 1: Testes que falham** em `backend/tests/test_finance.py` (use `auth_client`, `tenant`; `make_user`, `login_as` de `tests.test_rbac`):
  - `test_expense_create_and_list`: POST `{"category":"aluguel","description":"Aluguel da sala","amount":"1500","incurred_on":"2026-11-05"}` -> 201, `amount == "1500.00"`. GET `?start=2026-11-01&end=2026-11-30` -> 1 item; GET `?start=2026-12-01&end=2026-12-31` -> `[]`.
  - `test_expense_validation`: POST `{}` -> 400 com `fields` contendo os 4 campos; `category:"lazer"` -> 400; `amount:"0"` -> 400; `amount:"abc"` -> 400; `description:"  "` -> 400.
  - `test_expense_delete_is_scoped`: DELETE da propria -> 204 e some da lista; DELETE de despesa de outro tenant -> 404.
  - `test_financial_endpoints_admin_only`: logado como `atendente` e como `profissional`, GET `/api/expenses?...`, POST `/api/expenses`, DELETE `/api/expenses/<id>` -> 403 todos (a Task 2 acrescenta `/api/finance` aqui).
- [ ] **Step 2:** `docker compose exec backend pytest tests/test_finance.py -v` -> FAIL (import de `Expense` / 404).
- [ ] **Step 3:** Implementar o modelo (padrao de `notification.py` para os CHECKs), exportar em `models/__init__.py` (atualizar a docstring: 9 tabelas implementadas), `load_expense` (`require` dos 4 campos; categoria fora de `CATEGORIES` -> "Categoria inválida"; descricao `strip`, vazia -> "Informe a descrição", > 255 -> "Descrição muito longa"; `parse_decimal` e `<= 0` -> "O valor deve ser maior que zero"; `parse_date`), `ExpenseList` e `ExpenseItem` em `resources/finance.py`, rotas `/expenses` e `/expenses/<int:expense_id>`.
- [ ] **Step 4:** `docker compose exec backend flask db migrate -m "despesas"`; conferir que o arquivo gerado tem os dois CHECKs e o indice; `flask db upgrade`, `flask db downgrade`, `flask db upgrade` sem erro.
- [ ] **Step 5:** `docker compose exec backend pytest -q` -> todos passam.
- [ ] **Step 6:** Atualizar `docs/modelagem.md` 2.3 e 3.11 (remover `recurring`) e o Historico.
- [ ] **Step 7:** Commit `backend: tabela de despesas e endpoints de despesa (historia 5.6)`.

### Task 2: Agregacao financeira `GET /api/finance`

**Files:**
- Modify: `backend/app/services/finance_service.py`, `backend/app/schemas/finance.py`, `backend/app/resources/finance.py`, `backend/app/resources/__init__.py`
- Modify: `docs/modelagem.md` 5.6 (receita por `price_charged` de `concluido` ate existir `payments`)
- Test: `backend/tests/test_finance.py`

**Interfaces:**
- Consumes: `Expense` (Task 1); `local_datetime(tenant, day, at)` de `app.services.appointment_service`.
- Produces:
  - `finance_service.summary(tenant, start: date, end: date) -> dict` com `revenue`, `expenses`, `result` (Decimal), `by_service` e `by_professional` (listas de `{"id","name","count","total"}`, `total` Decimal, ordenadas por `total` desc e depois `name`).
  - `schemas/finance.py`: `dump_summary(s, start, end) -> dict` com os mesmos campos, mais `start`/`end` ISO, e todo valor monetario como str `"0.00"`.
  - `GET /api/finance?start&end` (admin) -> `dump_summary`. Sem `start`/`end` -> 400.
  - Helper de teste: `appt(tenant, professional, service, local_dt, status="concluido", price=None)` cria `Appointment` com `ends_at = starts_at + 30 min` e `price_charged = price or service.price` (cliente novo por chamada, celular distinto).

- [ ] **Step 1: Testes que falham** (servico `Corte` 40.00 do conftest; `Barba` 30.00 e profissional `Ana` criados no teste):
  - `test_finance_counts_only_concluded`: no mesmo dia, `concluido` com `price=35.00`, mais `confirmado`, `cancelado`, `nao_compareceu` -> `revenue == "35.00"`, `by_service == [{"id":..,"name":"Corte","count":1,"total":"35.00"}]`.
  - `test_finance_period_uses_tenant_timezone`: concluidos em 2026-10-31 23:30 e 2026-11-01 00:30 (hora local) -> `?start=2026-11-01&end=2026-11-01` da `revenue == "40.00"`; `?start=2026-10-31&end=2026-10-31` da `"40.00"`.
  - `test_finance_groups_by_service_and_professional`: Joao+Corte, Joao+Barba, Ana+Corte, concluidos -> `revenue "110.00"`; `by_service` = Corte (2, "80.00") depois Barba (1, "30.00"); `by_professional` = Joao (2, "70.00") depois Ana (1, "40.00").
  - `test_finance_expenses_and_result`: despesas 100.00 em 2026-11-10, 50.00 em 2026-11-30, 999.00 em 2026-12-01; um concluido de 40.00 em novembro -> `?start=2026-11-01&end=2026-11-30`: `expenses "150.00"`, `result "-110.00"`.
  - `test_finance_empty_period`: sem dados -> `revenue "0.00"`, `expenses "0.00"`, `result "0.00"`, listas `[]`.
  - `test_finance_isolated_by_tenant`: outro tenant com concluido e despesa no mesmo periodo -> nada disso aparece.
  - `test_finance_requires_period`: GET `/api/finance` sem params -> 400.
  - Incluir o GET `/api/finance` no `test_financial_endpoints_admin_only` da Task 1.
- [ ] **Step 2:** `docker compose exec backend pytest tests/test_finance.py -v` -> as novas FAIL (404).
- [ ] **Step 3:** Implementar `summary` com uma query agrupada por servico e outra por profissional (`func.count`, `func.sum`, filtro `tenant_id`, `status == "concluido"`, `starts_at` em `[local_datetime(start, 00:00), local_datetime(end + 1 dia, 00:00))`); `revenue` = soma dos totais por servico; `expenses` = `coalesce(sum(amount), 0)` com `incurred_on` entre `start` e `end`. `dump_summary` e o recurso `FinanceSummary` na rota `/finance`.
- [ ] **Step 4:** `docker compose exec backend pytest -q` -> todos passam.
- [ ] **Step 5:** Atualizar `docs/modelagem.md` 5.6 e o Historico.
- [ ] **Step 6:** Commit `backend: resumo financeiro por periodo, servico e profissional (historia 5.6)`.

### Task 3: Periodo "ano" e crescimento em `lib/dates.ts`

**Files:**
- Modify: `frontend/src/lib/dates.ts`
- Test: `frontend/src/lib/dates.test.mjs`

**Interfaces:**
- Produces:
  - `export type Period = View | "ano"` (`View` continua `"dia" | "semana" | "mes"` para a agenda).
  - `periodOf(view: Period, anchor)`, `shift(view: Period, anchor, direction)`, `formatPeriod(view: Period, anchor)` passam a aceitar `"ano"`.
  - `growth(current: string | number, previous: string | number): number | null` -> fracao (`0.12` = +12%); `null` quando `previous` e 0.

- [ ] **Step 1: Testes que falham** em `dates.test.mjs`:
  - `ano cobre de 1/jan a 31/dez`: `periodOf("ano", "2026-11-30")` -> `{ start: "2026-01-01", end: "2026-12-31" }`.
  - `navegacao por ano`: `shift("ano", "2026-11-30", 1) === "2027-01-01"`; `shift("ano", "2026-11-30", -1) === "2025-01-01"`; `formatPeriod("ano", "2026-05-10") === "2026"`.
  - `growth sem receita anterior`: `growth("100.00", "0.00") === null`; `growth("110.00", "100.00")` ~ `0.1` (`Math.abs(x - 0.1) < 1e-9`); `growth("50.00", "100.00") === -0.5`.
- [ ] **Step 2:** `cd frontend && npm test` -> FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` -> PASS; `npx tsc --noEmit` sem erro (a agenda segue tipada com `View`).
- [ ] **Step 5:** Commit `frontend: periodo anual e calculo de crescimento`.

### Task 4: Tela Financeiro

**Files:**
- Modify: `frontend/src/app/(dashboard)/financeiro/page.tsx`, `frontend/src/app/(dashboard)/layout.tsx`, `frontend/src/lib/types.ts`
- Modify: `README.md` (status e "Proximo passo")

**Interfaces:**
- Consumes: `/api/finance`, `/api/expenses` (Tasks 1-2); `Period`, `periodOf`, `shift`, `formatPeriod`, `growth`, `brl`, `todayIn` (Task 3 e existentes); `Modal`, `api`, `errorMessage`, `useSession`.
- Produces em `types.ts`: `ExpenseCategory` (as 7 categorias), `Expense = { id; category; description; amount: string; incurred_on: string }`, `FinanceLine = { id; name; count; total: string }`, `FinanceSummary = { start; end; revenue; expenses; result: string; by_service; by_professional: FinanceLine[] }`.

- [ ] **Step 1:** Menu: `{ href: "/financeiro", label: "Financeiro", roles: ADMIN }` em `NAV` (antes de Configuracoes). Atendente que abrir `/financeiro` volta para `/agendamentos` pela guarda que ja existe.
- [ ] **Step 2:** Pagina, seguindo a agenda (seletor `role="group"` Dia/Semana/Mes/Ano, botoes ‹ Hoje ›, `formatPeriod`, descarte de resposta velha com `stale`) e servicos (Modal de formulario):
  - Carrega em paralelo `/finance` do periodo, `/finance` do periodo anterior (`periodOf(view, shift(view, anchor, -1))`) e `/expenses` do periodo; recarrega apos criar/excluir despesa.
  - Quatro cartoes: Receita bruta, Custos, Resultado (vermelho se negativo), Crescimento (`+12%`/`-5%` com 0 casas, "—" se `growth` for `null`, legenda "vs período anterior").
  - Tabelas "Por serviço" e "Por profissional": nome, qtd, total (`brl`), linha Total; "Nenhum atendimento concluído neste período." quando vazia.
  - "Despesas do período": data `dd/mm`, categoria com rotulo (`Aluguel`, `Produtos`, `Salários`, `Comissão`, `Marketing`, `Impostos`, `Outros`), descricao, valor, botao Excluir com `confirm("Excluir esta despesa?")`. Botao "Nova despesa" abre Modal com categoria (select), descricao, valor (`replace(",", ".")` como em servicos) e data (padrao: hoje no fuso do estabelecimento).
- [ ] **Step 3:** `cd frontend && npm run lint && npx tsc --noEmit` sem erro.
- [ ] **Step 4:** Conferir no navegador (`http://localhost:3000`, servicos da pasta principal): como administrador, concluir um atendimento na agenda e ver a receita, criar e excluir uma despesa, navegar Dia/Semana/Mes/Ano; como atendente, o menu nao mostra Financeiro e `/financeiro` redireciona.
- [ ] **Step 5:** README: status inclui o dashboard financeiro; "Proximo passo" lista as historias restantes (pacotes com `payments`, planos 5.11, API keys 5.7, landing page 5.10).
- [ ] **Step 6:** Commit `frontend: tela financeira com receita, custos, crescimento e despesas (historia 5.6)` e `docs: README com o dashboard financeiro`.
