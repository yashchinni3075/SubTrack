export const cycles = ["Monthly", "Annual"];
export const categories = [
  "Entertainment",
  "Productivity",
  "Design",
  "Storage",
  "Other",
];
export const iso = (d) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
export function renewal({ date, cycle }, today = iso(new Date())) {
  if (date >= today) return date;
  const [y, m, d] = date.split("-").map(Number);
  const [yy, mm] = today.split("-").map(Number);
  const index = cycle === "Annual" ? m - 1 : mm - 1;
  function occurrence(i) {
    return iso(new Date(yy, i, Math.min(d, new Date(yy, i + 1, 0).getDate())));
  }
  const next = occurrence(index);
  return next >= today
    ? next
    : occurrence(index + (cycle === "Annual" ? 12 : 1));
}
export function annual(items) {
  return (
    items.reduce(
      (sum, i) =>
        sum +
        (i.active
          ? Math.round(i.amount * 100) * (i.cycle === "Annual" ? 1 : 12)
          : 0),
      0,
    ) / 100
  );
}
export function valid(x) {
  return (
    x &&
    typeof x.name === "string" &&
    x.name.trim().length > 0 &&
    x.name.length <= 50 &&
    categories.includes(x.category) &&
    cycles.includes(x.cycle) &&
    typeof x.active === "boolean" &&
    typeof x.amount === "number" &&
    x.amount > 0 &&
    x.amount <= 10000000 &&
    Number(x.amount.toFixed(2)) === x.amount &&
    typeof x.date === "string" &&
    /^[12]\d{3}-\d\d-\d\d$/.test(x.date) &&
    iso(new Date(x.date + "T12:00:00")) === x.date
  );
}
