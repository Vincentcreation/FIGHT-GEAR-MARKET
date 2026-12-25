import { NewDeliveryRequest } from "@/components/DeliveryWorkspace";
export default async function NewRequestPage({
  searchParams,
}: {
  searchParams: Promise<{ brand?: string }>;
}) {
  const { brand } = await searchParams;
  return (
    <NewDeliveryRequest
      key={typeof brand === "string" ? brand : ""}
      brandId={typeof brand === "string" ? brand : ""}
    />
  );
}
