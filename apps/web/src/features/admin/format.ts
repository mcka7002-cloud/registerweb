/** Price without trailing ".00" (Figma D5: "1,200", "2,500.50"). Receipts keep two decimals (formatBaht). */
export function formatPrice(amount: number): string {
  return new Intl.NumberFormat("th-TH", { maximumFractionDigits: 2 }).format(amount);
}
