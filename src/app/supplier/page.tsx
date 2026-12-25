"use client";

import Link from "next/link";
import { PortalGate } from "@/components/PortalGate";
import { usePortal } from "@/context/PortalContext";
import { OperationsDashboard } from "@/components/OperationsDashboard";
import { SupplierCatalog } from "@/components/SupplierCatalog";

function SupplierDashboard() {
  const { account, signOut, brands } = usePortal();
  const brand = account?.brandId
    ? brands.find((entry) => entry.id === account.brandId)
    : undefined;

  return (
    <div className="portal-page">
      <header className="page-intro">
        <p className="eyebrow">Supplier workspace</p>
        <h1>{brand?.name ?? "Supplier"}</h1>
        <p>
          Build your collection, complete your product details and submit your
          drafts for FGM review. Track publication and stock from here.
        </p>
      </header>

      <div className="workspace-toolbar">
        <div className="action-row supplier-primary-actions">
          <Link href="/supplier/products/new" className="btn btn-primary">
            New product draft
          </Link>
          <Link href="/supplier/import" className="btn btn-secondary">
            Import catalog CSV
          </Link>
        </div>
        <nav className="workspace-navigation" aria-label="Supplier workspace">
          <Link href="/supplier/requests">
            Shipping requests
          </Link>
          <Link href="/supplier/support">
            Support inbox
          </Link>
          {brand ? (
            <Link href={`/brands/${brand.slug}`}>
              View brand profile
            </Link>
          ) : null}
          <button type="button" className="text-btn" onClick={signOut}>
            Sign out
          </button>
          <Link href="/portal">
            Switch account
          </Link>
        </nav>
      </div>

      <SupplierCatalog />
      <OperationsDashboard />
    </div>
  );
}

export default function SupplierPage() {
  return (
    <PortalGate role="supplier">
      <SupplierDashboard />
    </PortalGate>
  );
}
