export type Registration = { fullName: string; email: string; phone: string; consent: boolean };
export type FieldErrors = Partial<Record<keyof Registration, string>>;

const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:.]{2,}$/;

export function validateRegistration(input: Record<string, unknown>) {
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const data: Registration = {
    fullName: text(input.fullName).replace(/\s+/g, " "),
    email: text(input.email).toLowerCase(),
    phone: text(input.phone).replace(/[\s().-]/g, ""),
    consent: input.consent === true,
  };
  const errors: FieldErrors = {};

  if (data.fullName.length < 2 || data.fullName.length > 80)
    errors.fullName = "Enter your full name (2 to 80 characters).";
  if (data.email.length > 254 || !EMAIL.test(data.email))
    errors.email = "Enter a valid email address, like ada@example.com.";
  if (!data.phone.startsWith("+"))
    errors.phone = "Start with your country code, for example +234 801 234 5678.";
  else if (!/^\+[1-9]\d{7,14}$/.test(data.phone) || data.phone.startsWith("+2340"))
    errors.phone = "Check the number. After +234, leave out the first 0.";
  if (!data.consent) errors.consent = "Tick the box so we can email you the materials.";

  return { data, errors, ok: Object.keys(errors).length === 0 };
}
