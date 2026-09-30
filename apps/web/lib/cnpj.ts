/**
 * Formata CNPJ enquanto o usuário digita. Vive fora do componente porque a
 * tela de cadastro e a de edição precisam da mesma máscara, e o ambiente de
 * teste do web é `node` (sem React) — então a regra fica em função pura,
 * testável, como em `lib/admin-users.ts`.
 */
export function formatCnpj(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12)
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(
    8,
    12
  )}-${d.slice(12)}`;
}

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, "");
}
