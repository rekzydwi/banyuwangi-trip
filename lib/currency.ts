export function formatIDR(
  amount: number | bigint | string | null | undefined
): string {
  if (
    amount === null ||
    amount === undefined ||
    Number.isNaN(Number(amount))
  ) {
    return "Rp0";
  }
  const num = typeof amount === "bigint" ? Number(amount) : Number(amount);
  const rounded = Math.round(num);
  const formatted = rounded.toLocaleString("id-ID");
  return `Rp${formatted}`;
}

export const formatRupiah = formatIDR;

export function parseCurrency(
  input: string | number | null | undefined
): number {
  if (input === null || input === undefined) return 0;
  if (typeof input === "number") {
    return Number.isFinite(input) ? input : 0;
  }
  const cleaned = String(input)
    .replace(/[^0-9.,]/g, "")
    .replace(/\./g, "")
    .replace(",", ".");
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}
