import { DeliveryDetail } from "@/components/DeliveryWorkspace";
export default async function RequestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <DeliveryDetail key={id} id={id} />;
}
