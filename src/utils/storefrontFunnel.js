import { baseURL } from "../apiBaseUrl";

const key = id => "volta-funnel:v1:" + id;
const timeout = 30 * 60 * 1000;

export function excluded() {
  if (new URLSearchParams(window.location.search).get("volta_qa") === "1") {
    sessionStorage.setItem("volta-funnel:qa", "1");
  }
  return navigator.webdriver || sessionStorage.getItem("volta-funnel:qa") === "1";
}

function read(id) {
  if (!id || excluded()) return null;
  const state = JSON.parse(sessionStorage.getItem(key(id)));
  return state?.consent === true ? state : null;
}

export function optedIn(id) {
  try { return Boolean(read(id)); } catch { return false; }
}

export function consent(id, enabled) {
  try {
    if (!enabled) sessionStorage.removeItem(key(id));
    else if (id && !excluded()) sessionStorage.setItem(key(id), JSON.stringify({ consent: true }));
  } catch { /* Optional, including when storage is disabled. */ }
  return optedIn(id);
}

export function finishJourney(id) {
  if (optedIn(id)) consent(id, true);
}

function randomToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
}

// Only transition codes leave the browser. The order and contact forms never enter this API.
export function record(partnerId, storeId, mode, step, reason = null) {
  try {
    const saved = read(partnerId);
    if (!saved) return undefined;
    const now = Date.now();
    const state = saved.token && now - saved.time < timeout && saved.sequence < 500
      ? saved : { consent: true, token: randomToken(), sequence: 0 };
    const signature = JSON.stringify([storeId, mode, step, reason]);
    if (signature !== state.last || step === "submit" || step === "added") {
      const sequence = state.sequence + 1;
      sessionStorage.setItem(key(partnerId), JSON.stringify({ ...state, sequence, time: now, last: signature }));
      const body = { consent: true, partnerId, storeId, mode, step, reason, token: state.token, sequence };
      const url = new URL("/api/storefront-funnel/events", baseURL);
      void fetch(url.href, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "omit",
        referrerPolicy: "no-referrer", keepalive: true, body: JSON.stringify(body),
      }).catch(() => {});
    }
    return { consent: true, token: state.token };
  } catch { return undefined; }
}
