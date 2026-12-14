import { after } from "next/server";
import { config } from "@/lib/config";
import { query } from "@/lib/db";
import { confirmationEmail, sendEmail } from "@/lib/email";
import { allow, clientIp, fail, sameOrigin } from "@/lib/security";
import { validateRegistration } from "@/lib/validation";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail("Request blocked.", 403);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return fail("Invalid request.");

  // Honeypot: people never see this field. Bots that fill it get a normal-looking answer.
  if (body.company_url) return Response.json({ ok: true });

  if (!(await allow(`register:${clientIp(request)}`, config.registerLimit, 10)))
    return fail("Too many sign-ups from this network. Try again in a few minutes.", 429);

  const { data, errors, ok } = validateRegistration(body);
  if (!ok) return Response.json({ errors }, { status: 422 });

  const [created] = await query(
    "INSERT INTO registrants (full_name, email, phone) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING id",
    [data.fullName, data.email, data.phone],
  );
  if (!created) return fail("You're already registered with this email address.", 409);

  after(() =>
    sendEmail(confirmationEmail(data.email, data.fullName)).catch((error) =>
      console.error("Confirmation email failed:", error.message),
    ),
  );
  return Response.json({ ok: true }, { status: 201 });
}
