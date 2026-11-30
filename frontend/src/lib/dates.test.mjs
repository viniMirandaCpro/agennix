// node --test (Node >= 22.18 roda .ts direto). Sem dependencias extras.
import assert from "node:assert/strict";
import { test } from "node:test";

import { addDays, comparisonPeriod, formatPeriod, growth, parseBrl, periodOf, shift } from "./dates.ts";

test("semana vai de segunda a domingo", () => {
  // 2026-10-18 e domingo
  assert.deepEqual(periodOf("semana", "2026-10-18"), { start: "2026-10-12", end: "2026-10-18" });
  assert.deepEqual(periodOf("semana", "2026-10-19"), { start: "2026-10-19", end: "2026-10-25" });
});

test("mes cobre do primeiro ao ultimo dia, inclusive fevereiro", () => {
  assert.deepEqual(periodOf("mes", "2028-02-10"), { start: "2028-02-01", end: "2028-02-29" });
});

test("navegacao atravessa virada de mes e de ano", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(shift("mes", "2026-12-15", 1), "2027-01-01");
  assert.equal(shift("semana", "2026-10-30", 1), "2026-11-06");
});

test("ano cobre de 1/jan a 31/dez", () => {
  assert.deepEqual(periodOf("ano", "2026-11-30"), { start: "2026-01-01", end: "2026-12-31" });
});

test("navegacao por ano", () => {
  assert.equal(shift("ano", "2026-11-30", 1), "2027-01-01");
  assert.equal(shift("ano", "2026-11-30", -1), "2025-01-01");
  assert.equal(formatPeriod("ano", "2026-05-10"), "2026");
});

test("growth sem receita anterior", () => {
  assert.equal(growth("100.00", "0.00"), null);
  assert.ok(Math.abs(growth("110.00", "100.00") - 0.1) < 1e-9);
  assert.equal(growth("50.00", "100.00"), -0.5);
});

test("parseBrl entende milhar e virgula decimal do pt-BR", () => {
  assert.equal(parseBrl("1.500"), "1500");
  assert.equal(parseBrl("1.500,00"), "1500.00");
  assert.equal(parseBrl(" 1.234.567,89 "), "1234567.89");
  assert.equal(parseBrl("150,50"), "150.50");
  assert.equal(parseBrl("150.50"), "150.50");
  assert.equal(parseBrl("45"), "45");
});

test("periodo em andamento compara com o mesmo trecho do anterior", () => {
  assert.deepEqual(comparisonPeriod("mes", "2026-11-05", "2026-11-05"), { start: "2026-10-01", end: "2026-10-05" });
  assert.deepEqual(comparisonPeriod("mes", "2026-03-31", "2026-03-31"), { start: "2026-02-01", end: "2026-02-28" });
  assert.deepEqual(comparisonPeriod("ano", "2026-11-30", "2026-11-30"), { start: "2025-01-01", end: "2025-11-30" });
  assert.deepEqual(comparisonPeriod("dia", "2026-11-30", "2026-11-30"), { start: "2026-11-29", end: "2026-11-29" });
});

test("periodo fechado compara com o anterior inteiro", () => {
  assert.deepEqual(comparisonPeriod("mes", "2026-10-15", "2026-11-05"), { start: "2026-09-01", end: "2026-09-30" });
});
