import { prisma } from "@/lib/db/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { BOMClient } from "@/components/modules/master-data/BOMClient";

export const dynamic = "force-dynamic";

export default async function BOMPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const [bomItems, products, materials] = await Promise.all([
    prisma.bOMItem.findMany({
      include: {
        product: true,
        material: true,
      },
      orderBy: [{ product: { sku: "asc" } }, { material: { sku: "asc" } }],
    }),
    prisma.item.findMany({
      where: { type: "FINISHED_GOOD", isActive: true },
      orderBy: { sku: "asc" },
    }),
    prisma.item.findMany({
      where: { type: "RAW_MATERIAL", isActive: true },
      orderBy: { sku: "asc" },
    }),
  ]);

  const canEdit = ["ADMIN", "PPIC"].includes(user.role);

  return (
    <BOMClient
      initialBOM={bomItems}
      products={products}
      materials={materials}
      canEdit={canEdit}
    />
  );
}
