import { z } from "zod";

export const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .refine((value) => {
    const url = URL.parse(value);
    return url?.protocol === "https:" && !url.username && !url.password;
  }, "Usa una dirección https:// válida");

export function emptyToNull<T extends z.ZodType>(schema: T) {
  return z.preprocess(
    (value) =>
      value == null || (typeof value === "string" && value.trim() === "")
        ? null
        : value,
    schema.nullable(),
  );
}

export const optionalInteger = (min: number, max: number) =>
  emptyToNull(z.coerce.number().int().min(min).max(max));
