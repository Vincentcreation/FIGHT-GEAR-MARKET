"use client";

import { alignSizeGuide, MEASUREMENT_UNITS } from "@/lib/product-details";
import type { ProductDetails, ProductSizeGuide } from "@/lib/types";

export function ProductDetailsEditor({
  value,
  onChange,
  labels,
  disabled,
}: {
  value: ProductDetails;
  onChange: (value: ProductDetails) => void;
  labels: string[];
  disabled: boolean;
}) {
  const guide = value.sizeGuide;
  const setGuide = (next: ProductSizeGuide) =>
    onChange({ ...value, sizeGuide: next });
  return (
    <fieldset className="product-details-editor" disabled={disabled}>
      <legend>Specifications, care &amp; sizing</legend>
      <p className="muted">
        Use information you are authorized to publish for this exact product.
        Leave unavailable details blank.
      </p>
      <section aria-labelledby="specifications-editor-title">
        <h2 id="specifications-editor-title">Product specifications</h2>
        <p className="muted">
          Up to eight facts, such as materials, fabric weight, closure or
          construction.
        </p>
        {value.specifications.map((spec, index) => (
          <div className="specification-editor-row" key={index}>
            <label>
              Specification {index + 1} label
              <input
                maxLength={60}
                value={spec.label}
                onChange={(e) =>
                  onChange({
                    ...value,
                    specifications: value.specifications.map((item, i) =>
                      i === index ? { ...item, label: e.target.value } : item,
                    ),
                  })
                }
              />
            </label>
            <label>
              Specification {index + 1} value
              <input
                maxLength={250}
                value={spec.value}
                onChange={(e) =>
                  onChange({
                    ...value,
                    specifications: value.specifications.map((item, i) =>
                      i === index ? { ...item, value: e.target.value } : item,
                    ),
                  })
                }
              />
            </label>
            <button
              type="button"
              className="text-btn"
              aria-label={`Remove specification ${index + 1}`}
              onClick={() =>
                onChange({
                  ...value,
                  specifications: value.specifications.filter(
                    (_, i) => i !== index,
                  ),
                })
              }
            >
              Remove
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn btn-secondary"
          disabled={disabled || value.specifications.length >= 8}
          onClick={() =>
            onChange({
              ...value,
              specifications: [
                ...value.specifications,
                { label: "", value: "" },
              ],
            })
          }
        >
          Add specification
        </button>
      </section>
      <label>
        <span id="product-care-label">Care instructions</span>
        <textarea
          aria-labelledby="product-care-label"
          rows={3}
          maxLength={2000}
          value={value.careInstructions}
          onChange={(e) =>
            onChange({ ...value, careInstructions: e.target.value })
          }
        />
      </label>
      <label>
        <span id="product-fit-label">Fit notes</span>
        <textarea
          aria-labelledby="product-fit-label"
          rows={3}
          maxLength={1500}
          value={value.fitNotes}
          onChange={(e) => onChange({ ...value, fitNotes: e.target.value })}
        />
      </label>
      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={guide !== null}
          onChange={(e) =>
            onChange({
              ...value,
              sizeGuide: e.target.checked
                ? alignSizeGuide(
                    {
                      basis: "body",
                      instructions: "",
                      columns: [{ name: "", unit: "cm" }],
                      rows: [],
                    },
                    labels,
                  )
                : null,
            })
          }
        />
        Add a size guide for this product
      </label>
      {guide ? (
        <div className="size-guide-editor">
          <label>
            <span id="measurement-basis-label">Measurements describe</span>
            <select
              aria-labelledby="measurement-basis-label"
              value={guide.basis}
              onChange={(e) =>
                setGuide({
                  ...guide,
                  basis: e.target.value as ProductSizeGuide["basis"],
                })
              }
            >
              <option value="body">Body measurements</option>
              <option value="product">Product measurements</option>
            </select>
          </label>
          <label>
            <span id="product-measuring-label">How to measure</span>
            <textarea
              aria-labelledby="product-measuring-label"
              rows={3}
              maxLength={1000}
              value={guide.instructions}
              onChange={(e) =>
                setGuide({ ...guide, instructions: e.target.value })
              }
            />
          </label>
          <p className="muted">
            Set one to four measurement columns with explicit units. Values may
            be ranges. Each current variant label needs one row.
          </p>
          {guide.columns.map((column, index) => (
            <div className="measurement-editor-row" key={index}>
              <label>
                Measurement {index + 1} name
                <input
                  maxLength={60}
                  value={column.name}
                  onChange={(e) =>
                    setGuide({
                      ...guide,
                      columns: guide.columns.map((item, i) =>
                        i === index ? { ...item, name: e.target.value } : item,
                      ),
                    })
                  }
                />
              </label>
              <label>
                <span id={`measurement-unit-label-${index}`}>
                  Measurement {index + 1} unit
                </span>
                <select
                  aria-labelledby={`measurement-unit-label-${index}`}
                  value={column.unit}
                  onChange={(e) =>
                    setGuide({
                      ...guide,
                      columns: guide.columns.map((item, i) =>
                        i === index
                          ? {
                              ...item,
                              unit: e.target.value as typeof item.unit,
                            }
                          : item,
                      ),
                    })
                  }
                >
                  {MEASUREMENT_UNITS.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="text-btn"
                disabled={disabled || guide.columns.length === 1}
                aria-label={`Remove measurement ${index + 1}`}
                onClick={() =>
                  setGuide({
                    ...guide,
                    columns: guide.columns.filter((_, i) => i !== index),
                    rows: guide.rows.map((row) => ({
                      ...row,
                      values: row.values.filter((_, i) => i !== index),
                    })),
                  })
                }
              >
                Remove
              </button>
            </div>
          ))}
          <div className="action-row">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={disabled || guide.columns.length >= 4}
              onClick={() =>
                setGuide({
                  ...guide,
                  columns: [...guide.columns, { name: "", unit: "cm" }],
                  rows: guide.rows.map((row) => ({
                    ...row,
                    values: [...row.values, ""],
                  })),
                })
              }
            >
              Add measurement
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setGuide(alignSizeGuide(guide, labels))}
            >
              Use current variant labels
            </button>
          </div>
          <p className="muted">
            Updating labels keeps matching rows, removes obsolete sizes and adds
            blank rows for new sizes.
          </p>
          <div
            className="measurement-table"
            role="region"
            aria-label="Size guide editor"
            tabIndex={0}
          >
            <table>
              <caption>Measurements for each variant</caption>
              <thead>
                <tr>
                  <th scope="col">Variant</th>
                  {guide.columns.map((column, index) => (
                    <th scope="col" key={index}>
                      {column.name || `Measurement ${index + 1}`} ({column.unit}
                      )
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {guide.rows.map((row, rowIndex) => (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    {row.values.map((cell, index) => (
                      <td key={index}>
                        <input
                          aria-label={`${row.label} measurement ${index + 1}`}
                          maxLength={60}
                          value={cell}
                          onChange={(e) =>
                            setGuide({
                              ...guide,
                              rows: guide.rows.map((item, i) =>
                                i === rowIndex
                                  ? {
                                      ...item,
                                      values: item.values.map((value, j) =>
                                        j === index ? e.target.value : value,
                                      ),
                                    }
                                  : item,
                              ),
                            })
                          }
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </fieldset>
  );
}
