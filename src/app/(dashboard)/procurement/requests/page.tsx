import { prisma } from "@/lib/db/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { PurchaseRequestsClient } from "@/components/modules/procurement/PurchaseRequestsClient";

export const dynamic = "force-dynamic";

export default async function PurchaseRequestsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const [purchaseRequests, suppliers, rawMaterials] = await Promise.all([
    prisma.purchaseRequest.findMany({
      include: {
        supplier: true,
        productionOrder: true,
        requestedBy: { select: { name: true } },
        approvedBy: { select: { name: true } },
        items: {
          include: { item: true },
        },
        goodsReceipts: {
          include: {
            receivedBy: { select: { name: true } },
            items: { include: { item: true } },
          },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.supplier.findMany({
      where: { isActive: true },
      orderBy: { supplierCode: "asc" },
    }),
    prisma.item.findMany({
      where: { type: "RAW_MATERIAL", isActive: true },
      orderBy: { sku: "asc" },
    }),
  ]);

  return (
    <PurchaseRequestsClient
      purchaseRequests={purchaseRequests}
      suppliers={suppliers}
      rawMaterials={rawMaterials}
      userRole={user.role}
    />
  );
}
