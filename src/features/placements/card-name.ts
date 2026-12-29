export function cardName(mode: "auto" | "selected", products: string[]) {
  if (mode === "auto") return "Todos los productos";
  const [first, second] = products;
  if (!first) return "Sin productos";
  if (!second) return first;
  return products.length === 2
    ? `${first} y ${second}`
    : `${first} y ${products.length - 1} más`;
}
