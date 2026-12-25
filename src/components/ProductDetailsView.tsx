import { normalizeProductDetails } from "@/lib/product-details";
import type { Product } from "@/lib/types";

export function ProductDetailsView({
  product,
  activeLabel,
  illustrative = false,
}: {
  product: Product;
  activeLabel?: string;
  illustrative?: boolean;
}) {
  let details;
  try {
    details = normalizeProductDetails(product.details, product.variants);
  } catch {
    return (
      <p className="callout">
        Product specifications and sizing are unavailable. Check with the
        supplier before choosing your gear.
      </p>
    );
  }
  const guide = details.sizeGuide;
  return (
    <div className="product-details-content">
      {details.specifications.length ? (
        <section aria-label="Product specifications">
          <h2>Product specifications</h2>
          <dl className="product-specifications">
            {details.specifications.map((row) => (
              <div key={row.label}>
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      <section
        aria-label="Size and fit"
        id={`size-fit-${product.id}`}
        className="product-size-fit"
      >
        <h2>Size &amp; fit</h2>
        {illustrative ? (
          <p className="callout">
            Illustrative demo details and measurements. These are not a real
            supplier’s specifications or size recommendations.
          </p>
        ) : null}
        {details.fitNotes ? (
          <p className="preserve-lines">{details.fitNotes}</p>
        ) : null}
        {guide ? (
          <>
            <p className="measurement-basis">
              <strong>
                {guide.basis === "body"
                  ? "Body measurements"
                  : "Product measurements"}
              </strong>{" "}
              · Units are shown in each column.
            </p>
            {guide.instructions ? (
              <p className="preserve-lines">{guide.instructions}</p>
            ) : null}
            <div
              className="measurement-table"
              role="region"
              aria-label={`Size guide for ${product.name}`}
              tabIndex={0}
            >
              <table>
                <caption>
                  {illustrative
                    ? "Illustrative demo size guide"
                    : "Supplier-provided size guide"}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Variant</th>
                    {guide.columns.map((column, index) => (
                      <th scope="col" key={index}>
                        {column.name} ({column.unit})
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {guide.rows.map((row) => (
                    <tr
                      key={row.label}
                      data-selected={
                        row.label === activeLabel ? "true" : undefined
                      }
                    >
                      <th scope="row">
                        {row.label}
                        {row.label === activeLabel ? (
                          <span className="selected-size-label"> Selected</span>
                        ) : null}
                      </th>
                      {row.values.map((value, index) => (
                        <td key={index}>{value}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted">
              Compare the measurements for this specific product. A size label
              alone does not confirm the fit.
            </p>
          </>
        ) : (
          <p className="muted">
            No size chart has been provided for this product. Check the
            available variant labels and ask the supplier for confirmed
            measurements.
          </p>
        )}
      </section>
      {details.careInstructions ? (
        <section aria-label="Product care">
          <h2>Care instructions</h2>
          <p className="preserve-lines">{details.careInstructions}</p>
        </section>
      ) : null}
    </div>
  );
}
