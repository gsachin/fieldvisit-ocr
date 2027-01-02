import {
  beforeApprovalOnHand,
  minimumLevelLabel,
  negativeProjectionAria,
  proposedProjection,
  signedQuantityLabel,
  type ImpactStockData,
} from "@/lib/inventory-impact";

export function StockImpactStrip({
  kind,
  stock,
  signedQuantity,
}: {
  kind: "proposed" | "approved" | "rejected";
  stock: ImpactStockData;
  signedQuantity: number;
}) {
  if (kind === "proposed") {
    const projected = proposedProjection(stock.onHand, signedQuantity);
    const negative = projected < 0;
    return (
      <>
        <div
          className="impact-flow"
          role="group"
          aria-label={`Stock impact: on hand ${stock.onHand} ${stock.unit}; this movement ${signedQuantityLabel(signedQuantity, stock.unit)}; projected after approval ${projected} ${stock.unit}`}
        >
          <div className="impact-cell">
            <span className="impact-label">On hand</span>
            <span className="impact-val">
              {stock.onHand} {stock.unit}
            </span>
          </div>
          <span className="impact-arrow" aria-hidden="true">
            →
          </span>
          <div className="impact-cell impact-cell--move">
            <span className="impact-label">This movement</span>
            <span className="impact-val">
              {signedQuantityLabel(signedQuantity, stock.unit)}
            </span>
          </div>
          <span className="impact-arrow" aria-hidden="true">
            →
          </span>
          <div
            className={`impact-cell ${
              negative ? "impact-cell--negative" : "impact-cell--projected"
            }`}
            aria-label={
              negative
                ? negativeProjectionAria(projected, stock.unit)
                : undefined
            }
          >
            <span className="impact-label">
              Projected after approval
              {negative ? " · Negative" : ""}
            </span>
            <span className="impact-val">
              {negative ? <span aria-hidden="true">▲ </span> : null}
              {projected} {stock.unit}
            </span>
          </div>
        </div>
        <div className="impact-hint">
          Available = on hand {stock.onHand} − proposed {stock.proposed} − held{" "}
          {stock.held}. Pending incoming is not counted until approved.
          {stock.effectiveMinimum !== null
            ? ` Minimum ${minimumLevelLabel(
                stock.effectiveMinimum,
                stock.unit,
                stock.minimumSource,
              )}.`
            : " No minimum set."}
        </div>
      </>
    );
  }

  if (kind === "approved") {
    const before = beforeApprovalOnHand(stock.onHand, signedQuantity);
    const negative = stock.onHand < 0;
    return (
      <>
        <div className="impact-result impact-result--ok">
          <span>Stock updated from this approved movement</span>
          <strong>
            {before} → {stock.onHand} {stock.unit}
          </strong>
        </div>
        <div
          className="impact-flow"
          role="group"
          aria-label={`Stock impact after approval: before approval ${before} ${stock.unit}; movement applied ${signedQuantityLabel(signedQuantity, stock.unit)}; now on hand ${stock.onHand} ${stock.unit}`}
        >
          <div className="impact-cell">
            <span className="impact-label">Before approval</span>
            <span className="impact-val">
              {before} {stock.unit}
            </span>
          </div>
          <span className="impact-arrow" aria-hidden="true">
            →
          </span>
          <div className="impact-cell impact-cell--move">
            <span className="impact-label">Movement applied</span>
            <span className="impact-val">
              {signedQuantityLabel(signedQuantity, stock.unit)}
            </span>
          </div>
          <span className="impact-arrow" aria-hidden="true">
            →
          </span>
          <div
            className={`impact-cell ${
              negative ? "impact-cell--negative" : "impact-cell--projected"
            }`}
          >
            <span className="impact-label">
              Now on hand{negative ? " · Negative" : ""}
            </span>
            <span className="impact-val">
              {negative ? <span aria-hidden="true">▲ </span> : null}
              {stock.onHand} {stock.unit}
            </span>
          </div>
        </div>
        <div className="impact-hint">
          Stock changed only after approval. Movement history records who
          approved it, when, and any note.
        </div>
      </>
    );
  }

  return (
    <>
      <div className="impact-result">
        <span>No stock change — movement rejected</span>
        <strong>
          {stock.onHand} {stock.unit} on hand
        </strong>
      </div>
      <div
        className="impact-flow"
        role="group"
        aria-label={`Rejected stock impact: on hand ${stock.onHand} ${stock.unit}; movement not applied; available ${stock.available} ${stock.unit}`}
      >
        <div className="impact-cell">
          <span className="impact-label">On hand</span>
          <span className="impact-val">
            {stock.onHand} {stock.unit}
          </span>
        </div>
        <span className="impact-arrow" aria-hidden="true">
          →
        </span>
        <div className="impact-cell impact-cell--move">
          <span className="impact-label">This movement</span>
          <span className="impact-val">Not applied</span>
        </div>
        <span className="impact-arrow" aria-hidden="true">
          →
        </span>
        <div className="impact-cell impact-cell--projected">
          <span className="impact-label">Available</span>
          <span className="impact-val">
            {stock.available} {stock.unit}
          </span>
        </div>
      </div>
      <div className="impact-hint">
        Rejecting releases the proposed quantity back to available. On hand
        was never reduced.
      </div>
    </>
  );
}
