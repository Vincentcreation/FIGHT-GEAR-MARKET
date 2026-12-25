import Link from "next/link";

const items = [
  [
    "Account access",
    "Prepared locally",
    "Test profile settings and password recovery. Configure and verify hosted email delivery, exact redirect URLs, link expiry and Auth policies before real accounts.",
  ],
  [
    "Operations dashboard",
    "Simulated",
    "Review quote-based demo orders, frozen-rate gross estimates, supplier rollups and all-date work queues. Configure real accounting and settlement before live sales.",
  ],
  [
    "Storefront",
    "Prepared locally",
    "Review the home, catalog, product, cart and mobile layouts.",
  ],
  [
    "Supplier workflows",
    "Prepared locally",
    "Test applications, admin approval, product review, photos and stock.",
  ],
  [
    "Shipping workflow",
    "Simulated",
    "Test buyer requests, supplier quotes, expiry, demo acceptance and tracking in Delivery oversight.",
  ],
  [
    "Real supplier catalog",
    "Sample data",
    "Replace fictional brands, illustrations and sample measurements. Complete product facts, care and product-specific size guides in supplier drafts with authorized supplier data.",
  ],
  [
    "Commercial agreements",
    "To confirm",
    "Agree selling rights, territories, pricing, commission, fees and settlement with each pilot supplier.",
  ],
  [
    "Shipping",
    "To confirm",
    "Get packaged weights, destination quotes, tracking and import-charge responsibilities; complete a test shipment.",
  ],
  [
    "Payments",
    "Simulated",
    "Confirm the selling entity and payment flow before enabling collection or supplier settlement.",
  ],
  [
    "Returns and support",
    "Simulated",
    "Test private cases, replies, return authorization and FGM review. Confirm official contacts, eligibility, time limits, addresses and costs before live sales.",
  ],
  [
    "Business and privacy",
    "To confirm",
    "Complete business, tax and privacy documentation for the selected launch markets with appropriate professional advice.",
  ],
  [
    "Hosted services",
    "Not activated",
    "Configure the dedicated database, email confirmation, domain and production environment, then run end-to-end checks.",
  ],
];
export function LaunchPreparation() {
  return (
    <details className="launch-preparation">
      <summary>Launch preparation</summary>
      <p>
        The preview can demonstrate the customer and supplier journeys. The
        following items must be confirmed before real sales. This list is a
        preparation guide, not a live readiness certification.
      </p>
      <div
        className="launch-table"
        role="region"
        aria-label="Launch preparation checklist"
        tabIndex={0}
      >
        <table>
          <thead>
            <tr>
              <th>Area</th>
              <th>Current status</th>
              <th>Next action</th>
            </tr>
          </thead>
          <tbody>
            {items.map(([area, status, action]) => (
              <tr key={area}>
                <th scope="row">{area}</th>
                <td>{status}</td>
                <td>{action}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="action-row">
        <Link href="/help" className="btn btn-secondary">
          Review customer information
        </Link>
        <Link href="/sell" className="btn btn-secondary">
          Review supplier application
        </Link>
      </div>
    </details>
  );
}
