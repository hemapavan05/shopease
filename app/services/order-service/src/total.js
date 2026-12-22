export const totalCents = (items) => items.reduce((sum, i) => sum + i.priceCents * i.quantity, 0);
