import { useCallback, useEffect, useRef, useState } from "react";
import { allowed as studyAllowed } from "../components/Storefront/useStudy";
import api from "../services/api";
import { sfText } from "../utils/storefrontLocale";
import { finishJourney } from "../utils/storefrontFunnel";
import { rememberOrder } from "../auth/recentOrders";
import { rememberRepeatReceipt } from "../auth/repeatReceipts";

const pending = () => sfText("Pago pendiente de confirmación. Conservamos tu carrito. Comprueba el cobro antes de volver a pagar.");
const failedPayment = () => sfText("El último intento de pago falló. Conservamos tu carrito.");
const unknown = () => sfText("No pudimos confirmar el pago con Stripe. Comprueba el cobro antes de volver a pagar.");
const validKey = key => typeof key === "string" && /^[a-f0-9]{64}$/.test(key);
const newKey = () => Array.from(window.crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join("");
// Coupon lines can disappear during revalidation when the webhook consumes the coupon.
const basket = cart => JSON.stringify(cart.filter(line => line.source !== "coupon")
  .map(line => [line.cartLineId, line.qty, line.subtotal]));
const matches = (response, partnerId, storeId) =>
  response?.ok === true && response.partnerId === partnerId && response.storeId === storeId;

function read(key) {
  try {
    const record = JSON.parse(localStorage.getItem(key));
    return validKey(record?.attemptKey) ? record : null;
  } catch { return null; }
}

const paymentKey = (partner, store) => "volta-payment:" + partner + ":" + store;

export function activeCheckoutKey(partner, store) {
  const attempt = read(paymentKey(partner, store));
  return attempt?.active ? attempt.attemptKey : undefined;
}

function cleanReturn() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("payment")) return;
  for (const key of ["payment", "session_id", "order_code"]) url.searchParams.delete(key);
  window.history.replaceState(window.history.state, "", url);
}

// Mounted inside the keyed storefront. Never take a redirect URL or paid state from the browser.
export default function useCheckoutRecovery({
  partnerId, storeId, partnerSlug, storeSlug, cart, cartDraftStorageKey,
  checkoutRedirectingRef, checkoutInFlightRef, setCart, setCartOpen, setCheckoutResult, setCheckoutMessage,
  setCheckoutTrackingCode, setCheckoutPaymentMode, setPaymentMethodModalOpen,
  setCashConfirmationOpen, setCheckoutProfileOpen,
}) {
  const storageKey = paymentKey(partnerSlug, storeSlug);
  const [state, setState] = useState(null);
  const current = useRef(null);
  const request = useRef(0);
  const currentBasket = useRef("");
  currentBasket.current = basket(cart);

  const update = useCallback(next => {
    current.current = next;
    setState(next);
  }, []);

  const complete = useCallback((record, response, cash) => {
    if (record && read(storageKey)?.attemptKey !== record.attemptKey) return;
    if (record) localStorage.removeItem(storageKey);
    cleanReturn();
    update(null);
    if (response.status === "CANCELED") {
      setCheckoutTrackingCode(response.orderCode);
      setCheckoutResult("canceled");
      setCheckoutMessage(sfText("Pedido cancelado"));
      return;
    }
    rememberOrder(partnerId, storeId, response);
    setCheckoutTrackingCode(response.orderCode);
    finishJourney(partnerId);
    setCheckoutResult(response.awaitingAcceptance ? (cash ? "waitingCash" : "waitingCard") : cash ? "cash" : "paid");
    if (response.repeatReceipt) rememberRepeatReceipt(partnerSlug, storeSlug, response.repeatReceipt);
    const confirmation = response.awaitingAcceptance ? sfText("Esperando confirmación de la tienda") : cash ? sfText("Pedido confirmado. Pagarás en efectivo al recibir o recoger.")
      : sfText("Pago recibido. Tu pedido está confirmado. Puedes consultar su seguimiento.");
    setCheckoutMessage(response.rewardTitle ? confirmation + " " + sfText("{} GRATIS", response.rewardTitle) : confirmation);
    if (!record || record.basket === currentBasket.current) {
      setCart([]);
      try { localStorage.removeItem(cartDraftStorageKey); } catch { /* private browsing */ }
    }
  }, [cartDraftStorageKey, partnerId, storeId, partnerSlug, setCart, setCheckoutMessage, setCheckoutResult,
    setCheckoutTrackingCode, storageKey, storeSlug, update]);

  const check = useCallback(async (close = false) => {
    if (!partnerId || !storeId) return;
    const record = read(storageKey);
    // Never close another tab's newer attempt or repeat a change already in flight.
    if (close && (!record?.active || current.current?.status !== "open" || current.current.key !== record.attemptKey)) return;
    const params = new URLSearchParams(window.location.search);
    const payment = params.get("payment");
    let sessionId = params.get("session_id");
    if (!record?.active && !payment) {
      // Another tab might have completed checkout while this document was frozen.
      if (checkoutRedirectingRef.current) window.location.reload();
      return;
    }
    const seq = ++request.current;
    const stale = () => seq !== request.current;
    const wait = message => {
      update({ status: "pending" });
      setCheckoutMessage(message);
    };
    checkoutRedirectingRef.current = false;
    setCheckoutResult(null);
    setCheckoutTrackingCode("");
    setPaymentMethodModalOpen(false);
    setCheckoutProfileOpen(false);
    setCashConfirmationOpen(false);
    setCartOpen(true);
    update({ status: "checking" });
    setCheckoutMessage(sfText("Confirmando el pago con Stripe…"));
    try {
      if (record?.active) {
        const path = close ? "/api/checkout/session/close" : "/api/checkout/session/status";
        const result = await api.post(path, { partnerId, storeId, attemptKey: record.attemptKey,
          measureRecovery: studyAllowed(partnerId),
        });
        if (stale() || read(storageKey)?.attemptKey !== record.attemptKey) return;
        if (!matches(result, partnerId, storeId)) return wait(unknown());
        if (result.status === "CANCELED" && result.orderCode) return complete(record, result, false);
        if (result.status === "CASH" && result.orderCode) return complete(record, result, true);
        if (result.status === "OPEN" && !close) {
          const method = result.paymentMethod === "klarna" ? "klarna" : "card";
          setCheckoutPaymentMode(method);
          const failed = result.paymentFailed === true;
          if (failed) setCheckoutResult("rejected");
          setCheckoutMessage(failed ? failedPayment() :
            sfText("Tu pago sigue abierto. Puedes retomarlo o volver al carrito para hacer cambios."));
          return update({ status: "open", method, failed, key: record.attemptKey, same: record.basket === currentBasket.current });
        }
        if ((result.status === "EXPIRED" && validKey(result.nextKey)) ||
            (!close && result.status === "UNSTARTED" && !record.redirected)) {
          const attemptKey = result.status === "EXPIRED" ? result.nextKey : record.attemptKey;
          localStorage.setItem(storageKey, JSON.stringify({ attemptKey, active: false }));
          cleanReturn();
          update(null);
          setCheckoutMessage(close ? sfText("El pago anterior se ha cerrado. Revisa tu carrito antes de continuar.")
            : result.paymentFailed === true ? failedPayment() : sfText("El pago no se completó. Revisa tu carrito antes de continuar."));
          return close && result.status === "EXPIRED";
        }
        if (result.status !== "PAID" || !result.sessionId) return wait(pending());
        sessionId = result.sessionId;
      } else if (payment !== "success") {
        // Returns from the previous storefront have no recovery capability.
        if (payment === "cancel" && !sessionId) {
          update(null);
          return setCheckoutMessage(sfText("Pago cancelado. Puedes seguir comprando o intentarlo de nuevo."));
        }
        if (["rejected", "declined"].includes(payment) && !sessionId) {
          update(null);
          setCheckoutResult("rejected");
          return setCheckoutMessage(sfText("Pago rechazado. Revisa los datos o elige otro método de pago."));
        }
        if (!sessionId) return wait(pending());
      }
      if (!sessionId) return wait(sfText("No pudimos confirmar el pago: falta la referencia de Stripe. Conservamos tu carrito. Si ya pagaste, revisa el enlace de seguimiento antes de volver a pagar."));
      const confirmation = await api.post("/api/checkout/session/confirm", { sessionId, partnerId, storeId });
      if (stale()) return;
      if (!matches(confirmation, partnerId, storeId)) return wait(unknown());
      if (!record?.active && confirmation.status === "EXPIRED") {
        cleanReturn();
        update(null);
        setCheckoutMessage(sfText("El pago no se completó. Revisa tu carrito antes de continuar."));
        return;
      }
      if (confirmation.status === "CANCELED" && confirmation.orderCode) return complete(record, confirmation, false);
      if (confirmation.status !== "PAID" || !confirmation.orderCode) return wait(unknown());
      complete(record?.active ? record : null, confirmation, false);
    } catch (error) {
      if (!stale()) wait((error?.response?.data?.error || error.message) === "payment_not_paid" ? pending() : unknown());
    }
  }, [checkoutRedirectingRef, complete, partnerId, setCartOpen, setCashConfirmationOpen, setCheckoutMessage,
    setCheckoutPaymentMode, setCheckoutProfileOpen, setCheckoutResult, setCheckoutTrackingCode,
    setPaymentMethodModalOpen, storageKey, storeId, update]);

  useEffect(() => {
    const restore = event => {
      if (event.persisted || checkoutRedirectingRef.current) check();
    };
    const online = () => { if (current.current?.status === "pending") check(); };
    const storage = event => {
      if (event.key !== storageKey || checkoutInFlightRef.current) return;
      const record = read(storageKey);
      if (record?.redirected) check();
      else if (record?.active) {
        // A tab may still be sending its first request. Don't reset its key.
        update({ status: "pending" });
        setCheckoutMessage(pending());
      } else if (current.current || checkoutRedirectingRef.current) {
        window.location.reload();
      }
    };
    check();
    window.addEventListener("pageshow", restore);
    window.addEventListener("online", online);
    window.addEventListener("storage", storage);
    return () => {
      ++request.current;
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("online", online);
      window.removeEventListener("storage", storage);
    };
  }, [check, checkoutInFlightRef, checkoutRedirectingRef, setCheckoutMessage, storageKey, update]);

  const begin = useCallback(async resume => {
    const claim = () => {
      const prior = read(storageKey);
      if (resume) return prior?.active && current.current?.key === prior.attemptKey ? prior : null;
      if (prior?.active || current.current) return null;
      const record = { active: true, attemptKey: prior?.attemptKey || newKey(), basket: currentBasket.current };
      localStorage.setItem(storageKey, JSON.stringify(record));
      return record;
    };
    return navigator.locks?.request ? navigator.locks.request(storageKey, claim) : claim();
  }, [storageKey]);

  const finish = useCallback((record, outcome) => {
    if (!record || read(storageKey)?.attemptKey !== record.attemptKey) return;
    if (outcome === "cash") localStorage.removeItem(storageKey);
    else if (outcome === "redirect") localStorage.setItem(storageKey, JSON.stringify({ ...record, redirected: true }));
    else localStorage.setItem(storageKey, JSON.stringify({ attemptKey: record.attemptKey, active: false }));
  }, [storageKey]);

  return { state, check, begin, finish, current };
}
