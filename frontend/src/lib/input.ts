// Filtros de digitação: descartam caracteres inválidos antes de chegar ao estado.
export const onlyDigits = (v: string) => v.replace(/\D/g, "");
export const onlyMoney = (v: string) => {
  const s = v.replace(/[^\d.,]/g, "");
  const i = s.search(/[.,]/);
  return i < 0 ? s : s.slice(0, i + 1) + s.slice(i + 1).replace(/[.,]/g, "");
};
export const onlyPhone = (v: string) => v.replace(/[^\d\s()+-]/g, "");
