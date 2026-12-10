import AdminDashboard from "@/components/AdminDashboard";
import AdminLogin from "@/components/AdminLogin";
import { isAdmin } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin · Serial numbers" };

export default async function AdminPage() {
  return <main className="shell">{(await isAdmin()) ? <AdminDashboard /> : <AdminLogin />}</main>;
}
