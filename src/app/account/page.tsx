import { BuyerAccount } from "@/components/DeliveryWorkspace";
export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ brand?: string }>;
}) {
  const { brand } = await searchParams;
  return (
    <BuyerAccount brandId={typeof brand === "string" ? brand : undefined} />
  );
}
