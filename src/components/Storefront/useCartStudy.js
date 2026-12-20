import { useEffect, useRef } from "react";
import { useFunnelStep } from "./FunnelConsent";

// Keep voluntary journeys and historical totals unchanged. Only the anonymous
// counter gets an extra dimension, in the same row as the original action.
function useContextStep({ count, aggregateMode, recordStep }, step, visible, reason, context) {
  useFunnelStep(recordStep, step, visible, reason);
  // A refresh may briefly fail after a schedule is already open. Keep the
  // technical warning without treating the successful refresh as a new opening.
  const opened = useRef(false);
  useEffect(() => { opened.current = false; }, [count, aggregateMode, visible]);
  useEffect(() => {
    if (!visible) return;
    if (step === "schedule" && !reason) {
      if (opened.current) return;
      opened.current = true;
    }
    count(aggregateMode, step, context || reason);
  }, [count, aggregateMode, step, visible, reason, context]);
}

export default function useCartStudy(catalog, {
  measuring, cartOpen, cartBlock, viewingProduct, suggestionOpen, suggestionsVisible,
  minimum, hasItems, validatingCoupon, scheduleOpen, scheduleError, scheduleContext,
}) {
  const { count, aggregateMode, recordStep } = catalog;
  const notice = cartBlock === "minimum";
  const suggestion = suggestionOpen ? "suggestion" : null;
  useContextStep(catalog, "product", measuring && viewingProduct, null, suggestion);
  useContextStep(catalog, "cart", measuring && cartOpen, cartBlock, notice ? "minimum_notice" : null);
  useContextStep(catalog, "schedule", measuring && scheduleOpen, scheduleError ? "technical" : null,
    scheduleError ? null : scheduleContext);

  // The notice may remain open underneath a product or schedule dialog.
  // Remember it through a return to the menu, but never across stores/modes.
  const offered = useRef(false);
  const blocked = useRef(false);
  const fromSuggestion = useRef(false);
  useEffect(() => {
    blocked.current = offered.current = fromSuggestion.current = false;
  }, [count, aggregateMode, minimum.minimumPaymentAmount]);
  useEffect(() => {
    if (!measuring || !hasItems || !minimum.minimumPaymentAmount || minimum.pickupExempt) {
      blocked.current = offered.current = fromSuggestion.current = false;
      return;
    }
    if (!cartOpen || !notice) offered.current = false;
    if (cartOpen && notice && !suggestionOpen && !scheduleOpen) {
      blocked.current = true;
      if (suggestionsVisible && !offered.current) {
        offered.current = true;
        count(aggregateMode, "minimum_offer");
      }
    }
    // Never use a transient total while the product discount is being checked.
    if (validatingCoupon) return;
    if (blocked.current && minimum.met) {
      count(aggregateMode, "minimum_met", fromSuggestion.current ? "suggestion" : null);
      blocked.current = false;
    }
    fromSuggestion.current = false;
  }, [count, aggregateMode, measuring, hasItems, minimum.minimumPaymentAmount, minimum.pickupExempt,
    minimum.met, cartOpen, notice, suggestionOpen, scheduleOpen, suggestionsVisible, validatingCoupon]);

  function added() {
    fromSuggestion.current = suggestionOpen;
    count(aggregateMode, "added", suggestion);
    recordStep("added");
  }

  function scheduleAction(step) {
    if (step === "schedule_done") {
      count(aggregateMode, step, scheduleContext);
      recordStep(step);
    } else if (measuring && scheduleContext) count(aggregateMode, step, scheduleContext);
  }

  return { added, scheduleAction };
}
