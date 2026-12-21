import { SupportDetail } from "@/components/SupportWorkspace";
export default async function SupportCasePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SupportDetail key={id} id={id} />;
}
