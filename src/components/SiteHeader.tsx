"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { useMarketplace } from "@/context/MarketplaceContext";
import { usePortal } from "@/context/PortalContext";

const links = [
  { href: "/catalog", label: "Catalog" },
  { href: "/brands", label: "Brands" },
  { href: "/sell", label: "Sell on FGM" },
  { href: "/help", label: "How it works" },
  { href: "/account", label: "Account" },
  { href: "/portal", label: "Portal" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { itemCount, hydrated } = useMarketplace();
  const { account } = usePortal();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const portalHref =
    account?.role === "admin"
      ? "/admin"
      : account?.role === "supplier"
        ? "/supplier"
        : "/portal";

  return (
    <header
      className="site-header"
      onKeyDown={(event) => {
        if (event.key === "Escape" && menuOpen) {
          setMenuOpen(false);
          menuButton.current?.focus();
        }
      }}
    >
      <div className="site-header__inner">
        <BrandLogo priority className="site-header__logo" />

        <div className="site-header__actions">
          <button
            ref={menuButton}
            type="button"
            className="menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="site-nav"
            onClick={() => setMenuOpen((open) => !open)}
          >
            Menu
          </button>

          <nav
            id="site-nav"
            className={`site-nav${menuOpen ? " is-open" : ""}`}
            aria-label="Primary"
          >
            {links.map((link) => {
              const href = link.href === "/portal" ? portalHref : link.href;
              const active =
                link.href === "/portal"
                  ? pathname.startsWith("/portal") ||
                    pathname.startsWith("/supplier") ||
                    pathname.startsWith("/admin")
                  : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={href}
                  className={active ? "is-active" : undefined}
                  aria-current={active ? "page" : undefined}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <Link
            href="/cart"
            className={`cart-link${pathname.startsWith("/cart") ? " is-active" : ""}`}
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <path d="M5 7h14l1 14H4L5 7Z" />
              <path d="M8 8V6a4 4 0 0 1 8 0v2" />
            </svg>
            Cart
            <span className="cart-count" aria-live="polite">
              {hydrated ? itemCount : 0}
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
