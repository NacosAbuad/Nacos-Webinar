import "server-only";
import fsp from "node:fs/promises";
import path from "node:path";
import { config } from "./config";
import { event } from "./event";

export type Email = { to: string; name: string; subject: string; text: string; html: string };

/** `pause` marks problems that would hit every recipient (bad key, daily cap), so sending should stop. */
export class SendError extends Error {
  constructor(message: string, public pause = false) {
    super(message);
  }
}

export function emailProvider() {
  if (process.env.BREVO_API_KEY) return "brevo";
  if (process.env.RESEND_API_KEY) return "resend";
  return config.onVercel ? "none" : "outbox";
}

async function post(url: string, headers: Record<string, string>, body: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    const pause = [401, 402, 403, 429].includes(response.status) || detail.includes("not_enough_credits");
    throw new SendError(`Email provider said ${response.status}: ${detail}`, pause);
  }
}

export async function sendEmail(email: Email) {
  const provider = emailProvider();
  const from = process.env.EMAIL_FROM ?? "";

  if (provider === "outbox") {
    // No email key configured: write the message to disk so the flow can be tested locally.
    const dir = path.resolve(config.dataDir, "outbox");
    await fsp.mkdir(dir, { recursive: true });
    const file = `${Date.now()}-${email.to.replace(/[^a-z0-9]+/gi, "_")}.txt`;
    await fsp.writeFile(path.join(dir, file), `To: ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n`);
    return;
  }
  if (provider === "none" || !from) throw new SendError("Email is not configured (API key and EMAIL_FROM).", true);

  const fromName = process.env.EMAIL_FROM_NAME || event.organizer;
  if (provider === "brevo") {
    await post(
      process.env.BREVO_API_URL || "https://api.brevo.com/v3/smtp/email",
      { "api-key": process.env.BREVO_API_KEY! },
      {
        sender: { email: from, name: fromName },
        to: [{ email: email.to, name: email.name }],
        subject: email.subject,
        htmlContent: email.html,
        textContent: email.text,
      },
    );
  } else {
    await post(
      "https://api.resend.com/emails",
      { authorization: `Bearer ${process.env.RESEND_API_KEY}` },
      { from: `${fromName} <${from}>`, to: [email.to], subject: email.subject, html: email.html, text: email.text },
    );
  }
}

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function layout(body: string) {
  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#1d1d1f;font-size:16px;line-height:1.5;max-width:520px;margin:0 auto;padding:24px">${body}<p style="color:#6e6e73;font-size:13px;margin-top:32px">You get this because you registered for ${escape(event.title)}. <a href="${config.appUrl}/privacy" style="color:#6e6e73">Privacy note</a></p></div>`;
}

export function confirmationEmail(to: string, name: string): Email {
  const details: [string, string][] = [
    ["Date", event.date],
    ["Time", `${event.time}, ${event.timeZone}`],
    ["Where", event.platform],
    ["Speaker", event.speaker],
  ];
  if (event.joinLink) details.push(["Join link", event.joinLink]);
  const intro = `Hi ${name}, you're registered for ${event.title}.`;
  const outro = "The materials will arrive in this inbox after the session.";
  return {
    to,
    name,
    subject: `You're registered: ${event.title}`,
    text: [intro, "", ...details.map(([k, v]) => `${k}: ${v}`), "", outro].join("\n"),
    html: layout(
      `<p>${escape(intro)}</p><p>${details.map(([k, v]) => `${k}: <strong>${escape(v)}</strong>`).join("<br>")}</p><p>${outro}</p>`,
    ),
  };
}

export function materialsEmail(input: {
  to: string;
  name: string;
  subject: string;
  message: string;
  files: { name: string; url: string }[];
}): Email {
  const intro = `Hi ${input.name}, here are the materials from ${event.title}.`;
  const expiry = `These links work for ${config.linkExpiryDays} days.`;
  return {
    to: input.to,
    name: input.name,
    subject: input.subject,
    text: [input.message, intro, ...input.files.map((f) => `${f.name}\n${f.url}`), expiry]
      .filter(Boolean)
      .join("\n\n"),
    html: layout(
      (input.message ? `<p style="white-space:pre-line">${escape(input.message)}</p>` : "") +
        `<p>${escape(intro)}</p>` +
        input.files
          .map((f) => `<p><a href="${escape(f.url)}" style="color:#0b6b2e;font-weight:600">${escape(f.name)}</a></p>`)
          .join("") +
        `<p style="color:#6e6e73;font-size:14px">${expiry}</p>`,
    ),
  };
}
