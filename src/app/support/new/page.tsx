import { NewSupportCase } from "@/components/SupportWorkspace";
export default async function NewSupportPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const { order } = await searchParams;
  return (
    <NewSupportCase
      key={typeof order === "string" ? order : ""}
      deliveryId={typeof order === "string" ? order : ""}
    />
  );
}
