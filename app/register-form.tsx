"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { validateRegistration, type FieldErrors } from "@/lib/validation";

const FIELDS = [
  { name: "fullName", label: "Full name", type: "text", autoComplete: "name", hint: "" },
  { name: "email", label: "Email address", type: "email", autoComplete: "email", hint: "" },
  { name: "phone", label: "Phone number", type: "tel", autoComplete: "tel", hint: "With country code, for example +234 801 234 5678" },
] as const;

export function RegisterForm() {
  const router = useRouter();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  // Stays disabled until the script is ready, so details are never submitted without it.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  async function submit(submitEvent: React.FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault();
    const form = submitEvent.currentTarget;
    const values = new FormData(form);
    const input = {
      fullName: values.get("fullName"),
      email: values.get("email"),
      phone: values.get("phone"),
      consent: values.get("consent") === "on",
      company_url: values.get("company_url"),
    };
    const check = validateRegistration(input);
    setNotice("");
    setErrors(check.errors);
    if (!check.ok) {
      const first = Object.keys(check.errors)[0];
      (form.elements.namedItem(first) as HTMLInputElement | null)?.focus();
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      if (response.ok) return router.push("/thanks");
      const result = await response.json().catch(() => ({}));
      if (result.errors) setErrors(result.errors);
      else setNotice(result.error ?? "Something went wrong. Please try again.");
    } catch {
      setNotice("Could not reach the server. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <form className="stack" method="post" onSubmit={submit} noValidate>
      {FIELDS.map((field) => {
        const error = errors[field.name];
        return (
          <div key={field.name}>
            <label htmlFor={field.name}>{field.label}</label>
            <input
              id={field.name}
              name={field.name}
              type={field.type}
              autoComplete={field.autoComplete}
              required
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${field.name}-error` : field.hint ? `${field.name}-hint` : undefined}
            />
            {error ? (
              <p className="error" id={`${field.name}-error`} role="alert">{error}</p>
            ) : field.hint ? (
              <p className="hint" id={`${field.name}-hint`}>{field.hint}</p>
            ) : null}
          </div>
        );
      })}

      <div className="trap" aria-hidden="true">
        <input type="text" name="company_url" tabIndex={-1} autoComplete="off" />
      </div>

      <div>
        <label className="check">
          <input type="checkbox" name="consent" required aria-invalid={Boolean(errors.consent)} />
          <span>
            I agree to receive the webinar materials by email. <Link href="/privacy">Privacy note</Link>
          </span>
        </label>
        {errors.consent && <p className="error" role="alert">{errors.consent}</p>}
      </div>

      {notice && <p className="error" role="alert">{notice}</p>}
      <button className="button wide" disabled={!ready || busy}>
        {busy ? "Registering…" : "Register"}
      </button>
    </form>
  );
}
