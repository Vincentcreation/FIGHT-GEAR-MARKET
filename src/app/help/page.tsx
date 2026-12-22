import Link from "next/link";

const questions = [
  [
    "Can I place a real order?",
    "FGM is currently a marketplace preview. All checkout actions are simulated: no payment is collected and no products are shipped. The current pilot brands, prices, quantities and product illustrations are sample content.",
  ],
  [
    "Where will orders ship from?",
    "FGM is being built around suppliers based in Thailand, with all live orders planned to ship directly from Thailand. North America is our first target market; other destinations will be confirmed with supplier partners. No products are shipped in this preview.",
  ],
  [
    "Does shipped from Thailand mean made in Thailand?",
    "Shipped from Thailand describes where a parcel is dispatched, not where the item was manufactured. We will describe a product as made in Thailand only when its manufacturing origin has been confirmed for that specific product.",
  ],
  [
    "How do I find the right equipment?",
    "Browse by striking, grappling or training, then narrow the collection by category and brand. You can search product names, brands and SKUs, sort prices and show products with available stock.",
  ],
  [
    "How do sizes and glove weights work?",
    "Each product lists its available sizes, weights or lengths. Size labels vary between brands. Live collections will need supplier-specific size charts; the sample options in this preview are not a confirmed fit recommendation.",
  ],
  [
    "Why is there one brand per order?",
    "Each supplier has its own inventory and dispatch process. The preview groups your cart by brand so you can review and simulate each brand order separately. Items from other brands remain in your cart.",
  ],
  [
    "Which countries will FGM ship to?",
    "The launch plan is direct shipping from Thailand to North America and other confirmed destinations. Availability, carriers, tracking, shipping prices and delivery estimates will be confirmed for each route before live sales. The $18 shipping amount used in the preview is a simulation value, not a live shipping quote. No worldwide delivery guarantee is offered in this preview.",
  ],
  [
    "Can I try a shipping quote?",
    "Add gear to the cart and select Request demo shipping quote for a brand. Sign in as a buyer, enter a sample country and city, and the supplier can add a shipping price, estimated business days, quote validity and import charges note. Accepting creates a demo order; no payment, reserved stock or real shipment is created. Follow recorded updates in My requests. The $18 flat rate belongs to the separate quick checkout simulation.",
  ],
  [
    "How will duties and taxes be handled?",
    "The live purchase process will need to identify the seller, the importing party and who pays any taxes or import charges before an order is accepted. Those commercial arrangements are still being prepared.",
  ],
  [
    "What is the returns policy?",
    "No physical goods are sold in this preview. Before live sales open, each supplier's return conditions, eligibility, time limits, return address and responsibility for return shipping must be confirmed and displayed to customers.",
  ],
  [
    "How can I try returns and support?",
    "Open a confirmed demo order in My requests and select Get help / request a return. Ask an order question, or request a return after marking the order received. Your supplier can request details, record demo return instructions and resolve the case. You can ask the FGM team to review it. Only one active case is allowed per order. These conversations and outcomes are simulated: no email, return label, refund or replacement is issued.",
  ],
  [
    "How can my brand join?",
    "Our launch is for suppliers based in Thailand that can dispatch FGM orders from Thailand. Open the supplier application, introduce your brand and submit its contact details for marketplace review. Approval provides a supplier workspace. Product listings go through a separate review before they appear publicly.",
  ],
  [
    "What happens to preview information?",
    "In demo mode, applications, listings, carts and simulated orders stay in this browser; uploaded demo photos use browser storage too. This preview is intended for sample information. A configured connected portal uses authenticated access and a shared database. The final business privacy notice must be completed before collecting real customer information.",
  ],
];
export default function HelpPage() {
  return (
    <div className="information-page">
      <header className="page-intro">
        <p className="eyebrow">Shopping on Fight Gear Market</p>
        <h1>Good gear. Clear information.</h1>
        <p>
          How the preview works, and what will be confirmed before live sales.
        </p>
      </header>
      <div className="help-questions">
        {questions.map(([question, answer], index) => (
          <details key={question} open={index === 0}>
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
      <div className="action-row">
        <Link href="/catalog" className="btn btn-primary">
          Explore the collection
        </Link>
        <Link href="/sell" className="btn btn-secondary">
          Apply as a supplier
        </Link>
      </div>
    </div>
  );
}
