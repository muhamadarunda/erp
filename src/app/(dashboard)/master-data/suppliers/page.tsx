import { prisma } from "@/lib/db/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { SuppliersClient } from "@/components/modules/master-data/SuppliersClient";

export const dynamic = "force-dynamic";

export default async function SuppliersPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const suppliers = await prisma.supplier.findMany({
    orderBy: { supplierCode: "asc" },
  });

  const canEdit = ["ADMIN", "PURCHASING"].includes(user.role);

  return <SuppliersClient initialSuppliers={suppliers} canEdit={canEdit} />;
}
