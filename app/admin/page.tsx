import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/auth";
import { Dashboard } from "./dashboard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin", robots: { index: false } };

export default async function AdminPage() {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/login");
  return <Dashboard email={admin.email} />;
}
