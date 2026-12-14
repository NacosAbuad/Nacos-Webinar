import { adminRoute } from "@/lib/auth";
import { query } from "@/lib/db";

// Text starting with = + - @ would run as a formula in Excel, so it is prefixed with a quote.
function cell(value: string) {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const GET = adminRoute(async () => {
  const rows = await query("SELECT full_name, email, phone, created_at FROM registrants ORDER BY id");
  const lines = rows.map((r) =>
    [cell(r.full_name), cell(r.email), `"${r.phone}"`, `"${new Date(r.created_at).toISOString()}"`].join(","),
  );
  return new Response("\ufeff" + ["Name,Email,Phone,Registered (UTC)", ...lines].join("\r\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="registrants.csv"',
      "cache-control": "no-store",
    },
  });
});
