// Filtros de digitação: descartam caracteres inválidos antes de chegar ao estado.
export const onlyDigits = (v: string) => v.replace(/\D/g, "");
export const onlyMoney = (v: string) => {
  const s = v.replace(/[^\d.,]/g, "");
  const i = s.search(/[.,]/);
  return i < 0 ? s : s.slice(0, i + 1) + s.slice(i + 1).replace(/[.,]/g, "");
};
// Celular no padrão "11 911112222": 11 dígitos, espaço após o DDD.
export const onlyPhone = (v: string) => {
  const d = onlyDigits(v).slice(0, 11);
  return d.length > 2 ? `${d.slice(0, 2)} ${d.slice(2)}` : d;
};
