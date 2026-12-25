import { ProductDetailsView } from "./ProductDetailsView";
import type { ListingContent } from "@/lib/listing-changes";
import type { PortalListing } from "@/lib/portal";

export function ListingContentPreview({
  listing,
  content,
  label,
  reference,
}: {
  listing: PortalListing;
  content: ListingContent;
  label: string;
  reference: string;
}) {
  return (
    <section className="content-update-preview" aria-label={label}>
      <p className="eyebrow">{label}</p>
      <h3>{content.name}</h3>
      <p className="preserve-lines">
        {content.summary || "No summary provided."}
      </p>
      <p className="preserve-lines">
        {content.description || "No description provided."}
      </p>
      <ProductDetailsView
        product={{ ...listing, ...content, id: `${listing.id}-${reference}` }}
      />
    </section>
  );
}
