import { ConfirmEmail } from "@/components/EmailConfirmation";

export default async function ConfirmEmailPage({ searchParams }: {
  searchParams: Promise<{ for?: string }>;
}) {
  const { for: destination } = await searchParams;
  return <ConfirmEmail destination={destination === "sell" ? "sell" : "account"} />;
}
