"use client";

import Link from "next/link";
import { useRef, useState, type ChangeEvent } from "react";
import { PortalGate } from "@/components/PortalGate";
import { usePortal } from "@/context/PortalContext";
import { CATEGORY_LABELS } from "@/lib/types";
import { formatUsd } from "@/lib/money";
import { ProductInputError } from "@/lib/product-validation";
import type { PortalListing } from "@/lib/portal";
import {
  MAX_IMPORT_BYTES,
  parseCatalogCsv,
  prepareImportedDrafts,
  assertImportConflicts,
  type CatalogImportPreview,
} from "@/lib/catalog-import";

function CatalogImporter() {
  const {
    account,
    importCatalog,
    listingsForCurrentSupplier,
    catalogProducts,
    error,
  } = usePortal();
  const [csv, setCsv] = useState("");
  const [filename, setFilename] = useState("");
  const [preview, setPreview] = useState<CatalogImportPreview | null>(null);
  const [imported, setImported] = useState<PortalListing[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [fileError, setFileError] = useState("");
  const [failed, setFailed] = useState(false);
  const operation = useRef(false);
  const inputVersion = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);

  function replaceCsv(text: string, name = "") {
    inputVersion.current += 1;
    if (fileInput.current) fileInput.current.value = "";
    setCsv(text);
    setFilename(name);
    setPreview(null);
    setImported(null);
    setFailed(false);
    setFileError("");
  }

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const version = ++inputVersion.current;
    setPreview(null);
    setImported(null);
    setFailed(false);
    setCsv("");
    setFilename(file.name);
    if (!/\.(csv|tsv)$/i.test(file.name) || file.size > MAX_IMPORT_BYTES) {
      setFileError(
        "Choose a UTF-8 CSV or TSV file smaller than 512 KB. Export Excel workbooks as CSV first.",
      );
      return;
    }
    setFileError("");
    try {
      const text = await file.text();
      if (version === inputVersion.current) setCsv(text);
    } catch {
      if (version === inputVersion.current)
        setFileError(
          "This file could not be read. Choose it again or paste the CSV contents.",
        );
    }
  }

  async function review() {
    if (operation.current || !account?.brandId) return;
    operation.current = true;
    setBusy(true);
    setFailed(false);
    const version = inputVersion.current;
    try {
      const result = parseCatalogCsv(csv);
      if (!result.issues.length) {
        try {
          const drafts = await prepareImportedDrafts(
            account.brandId,
            result.products,
          );
          assertImportConflicts(drafts, [
            ...listingsForCurrentSupplier,
            ...catalogProducts.filter(
              (product) => product.brandId === account.brandId,
            ),
          ]);
        } catch (error) {
          result.issues.push({
            message:
              error instanceof ProductInputError
                ? error.message
                : "Could not validate this import. Refresh this page and try again.",
          });
        }
      }
      if (version === inputVersion.current) setPreview(result);
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  async function save() {
    if (operation.current || !preview || preview.issues.length || imported)
      return;
    operation.current = true;
    setBusy(true);
    setFailed(false);
    try {
      const result = await importCatalog(preview.products);
      if (result) setImported(result);
      else setFailed(true);
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="portal-page catalog-import">
      <header className="page-intro">
        <p className="eyebrow">Supplier catalog</p>
        <h1>Bring your gear to FGM.</h1>
        <p>
          Import several products and their variants together. Review the file
          first, then create private drafts for your brand.
        </p>
      </header>
      <div className="action-row">
        <a
          href="/templates/fgm-catalog-template.csv"
          download
          className="btn btn-secondary"
        >
          Download CSV template
        </a>
        <Link href="/supplier" className="section-link">
          Back to supplier workspace
        </Link>
      </div>
      <details className="import-instructions">
        <summary>CSV format and limits</summary>
        <ul>
          <li>
            Use the template column names. Add one row per size, glove weight or
            wrap length.
          </li>
          <li>
            Repeat the same product_key and product details for every variant of
            a product. Each variant needs its own label and SKU.
          </li>
          <li>
            Categories: gloves, shorts, hand-wraps, shin-guards, gis,
            rashguards.
          </li>
          <li>
            Prices use USD and a decimal point, such as 98.00. Stock is a whole
            number; zero means out of stock.
          </li>
          <li>
            Import up to 25 products and 250 variant rows per file, with up to
            100 variants per product. Files must be UTF-8 and no larger than 512
            KB. Commas, semicolons and tabs are supported.
          </li>
          <li>
            Imports create new drafts. Reusing a product key for this brand is
            blocked. Open an existing listing to change its stock, prices or
            variants.
          </li>
          <li>
            Photos are added in each draft after import. Products still need to
            be submitted for marketplace review.
          </li>
        </ul>
      </details>

      {imported ? (
        <section className="callout import-result" aria-label="Import result">
          <h2>
            {imported.length} {imported.length === 1 ? "draft" : "drafts"}{" "}
            created
          </h2>
          <p role="status">
            Your products are private. Add their photos, check the details and
            submit each draft for review.
          </p>
          <ul>
            {imported.map((listing) => (
              <li key={listing.id}>
                <Link
                  href={`/supplier/products/${listing.id}`}
                  className="section-link"
                >
                  Open {listing.name}
                </Link>
              </li>
            ))}
          </ul>
          <div className="action-row">
            <Link href="/supplier" className="btn btn-primary">
              View supplier workspace
            </Link>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                replaceCsv("");
                if (fileInput.current) fileInput.current.value = "";
              }}
            >
              Import another file
            </button>
          </div>
        </section>
      ) : (
        <>
          <section
            className="import-source"
            aria-label="Catalog import source"
            aria-busy={busy}
          >
            <label htmlFor="catalog-file">Choose a CSV file</label>
            <input
              id="catalog-file"
              ref={fileInput}
              type="file"
              accept=".csv,.tsv,text/csv,text/tab-separated-values"
              disabled={busy}
              onChange={(event) => void readFile(event)}
            />
            {filename ? (
              <p className="muted">Selected file: {filename}</p>
            ) : null}
            <label htmlFor="catalog-csv">CSV content</label>
            <p className="muted" id="csv-help">
              You can also paste CSV contents here. The template contains sample
              products to replace with your own catalog.
            </p>
            <textarea
              id="catalog-csv"
              aria-describedby="csv-help"
              rows={9}
              value={csv}
              disabled={busy}
              spellCheck={false}
              maxLength={MAX_IMPORT_BYTES}
              onChange={(event) => replaceCsv(event.target.value)}
            />
            {fileError ? (
              <p className="form-error" role="alert">
                {fileError}
              </p>
            ) : null}
            <div className="action-row">
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || !csv.trim()}
                onClick={() => void review()}
              >
                {busy ? "Working…" : "Preview import"}
              </button>
            </div>
          </section>

          {preview ? (
            <section
              className="import-preview"
              aria-label="Catalog import preview"
            >
              <h2>Review your import</h2>
              {preview.issues.length ? (
                <div className="callout import-errors" role="alert">
                  <h3>Fix the file before importing</h3>
                  <p>
                    No drafts have been created from this preview. Data row
                    numbers exclude the header; quoted multiline fields count as
                    one row.
                  </p>
                  <ul>
                    {preview.issues.map((issue, index) => (
                      <li key={index}>
                        {issue.row ? `Data row ${issue.row}: ` : ""}
                        {issue.message}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p role="status">
                  {preview.products.length}{" "}
                  {preview.products.length === 1 ? "product" : "products"} ·{" "}
                  {preview.variantCount}{" "}
                  {preview.variantCount === 1 ? "variant" : "variants"} · Prices
                  in USD
                </p>
              )}
              {preview.products.map((product) => (
                <details key={product.key} className="import-product">
                  <summary>
                    {product.name} · {product.variants.length}{" "}
                    {product.variants.length === 1 ? "variant" : "variants"}
                  </summary>
                  <p className="muted">
                    {CATEGORY_LABELS[product.category]} · Product key:{" "}
                    {product.key}
                  </p>
                  {product.summary ? <p>{product.summary}</p> : null}
                  {product.description ? (
                    <p className="import-description">{product.description}</p>
                  ) : null}
                  <div
                    className="import-table"
                    tabIndex={0}
                    role="region"
                    aria-label={`Variants for ${product.name}`}
                  >
                    <table>
                      <thead>
                        <tr>
                          <th scope="col">Variant</th>
                          <th scope="col">SKU</th>
                          <th scope="col">Price (USD)</th>
                          <th scope="col">Stock</th>
                        </tr>
                      </thead>
                      <tbody>
                        {product.variants.map((variant) => (
                          <tr key={variant.id}>
                            <th scope="row">{variant.label}</th>
                            <td>{variant.sku}</td>
                            <td>{formatUsd(variant.priceUsd)}</td>
                            <td>{variant.stock}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              ))}
              {!preview.issues.length ? (
                <div className="import-confirm">
                  <p>
                    All products will be saved as private drafts for your brand.
                    Existing listings are never overwritten by this import.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => void save()}
                  >
                    {busy
                      ? "Importing…"
                      : `Create ${preview.products.length} ${preview.products.length === 1 ? "draft" : "drafts"}`}
                  </button>
                </div>
              ) : null}
              {failed ? (
                <p className="form-error" role="alert">
                  {error ||
                    "Import could not be confirmed. Refresh your workspace before retrying with the same product keys."}
                </p>
              ) : null}
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

export default function SupplierImportPage() {
  return (
    <PortalGate role="supplier" showError={false}>
      <CatalogImporter />
    </PortalGate>
  );
}
