import { useCallback, useEffect, useRef, useState } from "react";
import { baseURL } from "../../apiBaseUrl";
import { excluded } from "../../utils/storefrontFunnel";

const endpoint = new URL("/api/storefront-studies/", baseURL).href;
const options = { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" };
const optOutKey = partnerId => "volta-study:off:" + partnerId;

export function allowed(partnerId) {
  try {
    return !!partnerId && !excluded() && !navigator.globalPrivacyControl &&
      navigator.doNotTrack !== "1" && !localStorage.getItem(optOutKey(partnerId));
  } catch { return false; }
}

// The only in-memory context is the current business/store and its shared study.
// Do not use the MET-01 token, sequence, contact fields or purchase identifiers.
export default function useStudy(partnerId, storeId) {
  const scope = partnerId + "/" + storeId;
  const [notice, setNotice] = useState(null);
  const ref = useRef(null);

  useEffect(() => {
    setNotice(null);
    if (!allowed(partnerId) || typeof fetch !== "function") return;
    const state = { scope, last: null, pending: [], stopped: false };
    ref.current = state;
    const url = new URL("active", endpoint);
    url.searchParams.set("partnerId", partnerId);
    if (storeId) url.searchParams.set("storeId", storeId);

    function clear() {
      state.studyId = null;
      state.pending = [];
      clearTimeout(state.timer);
      if (ref.current === state) setNotice(null);
    }
    async function send(hit) {
      if (!state.studyId || Date.now() >= state.until || !allowed(partnerId)) return;
      const { studyId } = state;
      try {
        const res = await fetch(endpoint + "count", {
          // Allow Chrome to reuse CORS permission. The API never caches counts.
          ...options, cache: "default", method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ studyId, partnerId, storeId, ...hit }),
        });
        if (res.status === 409 && state.studyId === studyId) clear();
      } catch { /* Optional, never interrupt checkout. */ }
    }
    async function check() {
      if (state.loading || !allowed(partnerId)) return;
      state.loading = true;
      state.checked = Date.now();
      try {
        const res = await fetch(url.href, options);
        const data = res.ok && await res.json();
        if (state.stopped && !state.pending.length) return;
        if (!data.studyId || !(data.remainingMs > 0) || !allowed(partnerId)) return clear();
        state.studyId = data.studyId;
        state.until = state.checked + data.remainingMs;
        // Changing mode navigates immediately. Finish explicit actions in
        // their original scope, without updating the page that replaced it.
        if (state.stopped) {
          state.pending.splice(0).forEach(send);
          return;
        }
        setNotice(scope);
        clearTimeout(state.timer);
        if (data.remainingMs <= 2147483647) state.timer = setTimeout(clear, data.remainingMs);
        state.pending.splice(0).forEach(send);
      } catch { clear(); }
      finally { state.loading = false; }
    }

    state.track = (mode, step, reason) => {
      if (state.stopped || !allowed(partnerId)) return;
      // Opting into MET-01 replays the visible step. A return already counted that menu.
      const signature = JSON.stringify([mode, step.startsWith("return_") ? "menu" : step, reason]);
      // Closing a suggestion returns to the same cart without another screen hit.
      const reopenedSuggestion = step === "product" && reason === "suggestion";
      if (signature === state.last && !reopenedSuggestion && !["added", "submit"].includes(step)) return;
      state.last = signature;
      const hit = { mode, step, reason };
      if (Date.now() - state.checked > 60000) void check();
      if (state.loading) {
        if (state.pending.length < 20) state.pending.push(hit);
      } else send(hit);
    };
    void check();
    return () => {
      state.stopped = true;
      ref.current = null;
      clearTimeout(state.timer);
      state.pending = state.pending.filter(hit => hit.step === "selector_open");
    };
  }, [partnerId, storeId, scope]);

  const count = useCallback((mode, step, reason = null) => {
    if (ref.current?.scope === scope) ref.current.track(mode, step, reason);
  }, [scope]);
  function optOut() {
    if (ref.current) {
      ref.current.stopped = true;
      ref.current.pending = [];
    }
    setNotice(null);
    try { localStorage.setItem(optOutKey(partnerId), "1"); } catch { /* Stop on this page regardless. */ }
  }
  return { count, active: notice === scope, optOut };
}
