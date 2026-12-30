// Puts names people type and names in the data into the same form. No imports, so scripts can use it too.
export const normalize = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/['’.]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9,]+/g, " ")
    .replace(/\bsaint\b/g, "st").replace(/\bmount\b/g, "mt")
    .replace(/\s*,[\s,]*/g, ", ").replace(/^[\s,]+|[\s,]+$/g, "");
