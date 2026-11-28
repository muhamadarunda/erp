import { prisma } from "@/lib/db/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { QCInspectionsClient } from "@/components/modules/quality/QCInspectionsClient";

export const dynamic = "force-dynamic";

export default async function QCInspectionsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const [waitingOrders, completedInspections] = await Promise.all([
    prisma.productionOrder.findMany({
      where: { status: "WAITING_QC" },
      include: {
        product: true,
        productionLogs: true,
        qualityInspections: true,
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.qualityInspection.findMany({
      include: {
        productionOrder: {
          include: {
            product: true,
            productionLogs: true,
          },
        },
        inspectedBy: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const canInspect = ["ADMIN", "QC"].includes(user.role);

  return (
    <QCInspectionsClient
      waitingOrders={waitingOrders}
      completedInspections={completedInspections}
      canInspect={canInspect}
    />
  );
}
