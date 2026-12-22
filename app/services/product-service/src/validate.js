// Merges duplicate lines and sorts by id so concurrent orders lock rows in the same order.
export function normalizeItems(items) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) return null;
  const totals = new Map();
  for (const { productId, quantity } of items.map((i) => i || {})) {
    if (!Number.isInteger(productId) || productId < 1) return null;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) return null;
    totals.set(productId, (totals.get(productId) || 0) + quantity);
  }
  return [...totals].sort((a, b) => a[0] - b[0]).map(([productId, quantity]) => ({ productId, quantity }));
}
