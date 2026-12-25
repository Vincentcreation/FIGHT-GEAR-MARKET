import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <div>
          <p className="site-footer__name">Fight Gear Market</p>
          <p className="site-footer__tagline">
            Thailand-based suppliers. Gear for every discipline.
          </p>
          <p className="site-footer__note">
            {process.env.NEXT_PUBLIC_FGM_DATA_MODE === "supabase"
              ? "Pilot marketplace."
              : "Local demo."}{" "}
            One brand per simulated order.
          </p>
        </div>
        <div className="site-footer__links">
          <Link href="/catalog">Browse catalog</Link>
          <Link href="/brands">Explore brands</Link>
          <Link href="/about">About FGM</Link>
          <Link href="/help">Delivery &amp; returns</Link>
          <Link href="/requests">My requests</Link>
          <Link href="/support">My support cases</Link>
          <Link href="/sell">Become a supplier</Link>
          <Link href="/commission">Commission calculator</Link>
        </div>
      </div>
    </footer>
  );
}
