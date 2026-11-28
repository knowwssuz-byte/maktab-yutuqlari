import Portal from "../portal";
import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { db } from "@/lib/server";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const { path = [] } = await params;
  if (path.length > 1 || !["", "maktablar", "admin"].includes(path[0] || ""))
    notFound();
  const token = (await cookies()).get("portal_access")?.value;
  if (path.length && !token) redirect("/");
  if (path[0] === "admin" && token) {
    const client = db(token);
    const {
      data: { user },
    } = await client.auth.getUser(token);
    if (user) {
      const { data } = await client
        .from("maktab_accounts")
        .select("role,must_change")
        .eq("id", user.id)
        .maybeSingle();
      if (!data || data.role !== "admin" || data.must_change)
        redirect("/maktablar?holat=ruxsat");
    }
  }
  return <Portal initialLogin={!token} />;
}
