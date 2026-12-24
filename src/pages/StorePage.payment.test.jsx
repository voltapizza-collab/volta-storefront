import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import StorePage from "./StorePage";
import api from "../services/api";

jest.mock("../services/api", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));
jest.mock("../utils/seo", () => ({ buildStorefrontSeo: () => ({}), usePublicSeo: () => {} }));
jest.mock("react-router-dom", () => {
  const location = { pathname: "/test/centro/menu", search: "", state: null };
  const navigate = jest.fn();
  return { useParams: () => ({ partnerSlug: "test", storeSlug: "centro" }), useLocation: () => location,
    useNavigate: () => navigate, Link: ({ children, to }) => <a href={to}>{children}</a> };
}, { virtual: true });

let availability;
let holdAvailability;
let cashEnabled;
let cashStoreIds;
const checkoutCalls = () => api.post.mock.calls.filter(([path]) => path === "/api/checkout/session");
const availabilityCalls = () => api.get.mock.calls.filter(([path]) => path.includes("/availability/"));

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(XMLHttpRequest.prototype, "send").mockImplementation(() => {});
  window.history.replaceState({}, "", "/test/centro/menu");
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.scrollTo = jest.fn();
  Element.prototype.scrollTo = jest.fn();
  cashEnabled = true;
  cashStoreIds = [];
  holdAvailability = null;
  availability = { acceptingOrders: true, serviceOpen: true, requiresSchedule: false, days: [], paymentMethods: ["card", "klarna"] };
  window.localStorage.setItem("volta-repeat-cart-draft:test:centro", JSON.stringify({ items: [
    { id: "pizza-1", pizzaId: 1, name: "Margherita", qty: 1, unitPrice: 10, subtotal: 10, source: "menu", size: "M" },
  ] }));
  window.localStorage.setItem("volta-checkout-customer:test", JSON.stringify({ name: "Test", phone: "612345678" }));
  api.get.mockImplementation(async (path) => {
    if (path.includes("/availability/")) return holdAvailability ? holdAvailability : availability;
    if (path === "/partners/test") return { country: "ES", id: 1, slug: "test", name: "Test", currency: "EUR", paymentPolicySettings: { cash: cashEnabled, cashStoreIds } };
    if (path.endsWith("/menu")) return { store: { id: 1, partnerId: 1, storeName: "Centro", tlf: "988 123 456", pickupEnabled: true }, menu: [] };
    return {};
  });
  api.post.mockResolvedValue({});
  jest.spyOn(console, "warn").mockImplementation(() => {});
});
const previousFetch = global.fetch;
const previousCrypto = window.crypto;
afterEach(() => {
  jest.restoreAllMocks();
  global.fetch = previousFetch;
  Object.defineProperty(window, "crypto", { configurable: true, value: previousCrypto });
});

async function openCart() {
  render(<StorePage />);
  const buttons = await screen.findAllByRole("button", { name: "Abrir carrito" }, { timeout: 4000 });
  fireEvent.click(buttons[0]);
  await screen.findByRole("radio", { name: /Tarjeta/ });
  await waitFor(() => expect(availabilityCalls().length).toBeGreaterThan(0));
}
async function openPicker() {
  fireEvent.click(screen.getByRole("radio", { name: /Tarjeta/ }));
  return screen.findByRole("dialog", { name: "¿Cómo quieres pagar?" });
}

test("cart card selector opens locally without awaiting availability or starting checkout", async () => {
  await openCart();
  const callsBefore = availabilityCalls().length;
  holdAvailability = new Promise(() => {});
  const modal = await openPicker();
  expect(within(modal).getByRole("button", { name: /Tarjeta de débito o crédito/ })).toBeEnabled();
  expect(within(modal).getByRole("button", { name: /Klarna/ })).toBeEnabled();
  expect(within(modal).queryByRole("button", { name: /Efectivo/ })).not.toBeInTheDocument();
  expect(modal).not.toHaveTextContent(/Stripe|Link/);
  expect(availabilityCalls()).toHaveLength(callsBefore);
  expect(checkoutCalls()).toHaveLength(0);
  fireEvent.keyDown(document.activeElement, { key: "Escape" });
  expect(await screen.findByRole("radio", { name: /Tarjeta/ })).toBeInTheDocument();
});

test.each([["Tarjeta", "card", "Pagar ahora"], ["Klarna", "klarna", "Pagar con Klarna"]])(
  "selecting %s returns to the cart and only the final pay button submits its method", async (title, paymentMethod, payLabel) => {
    await openCart();
    const modal = await openPicker();
    fireEvent.click(within(modal).getByRole("button", { name: new RegExp(title) }));
    expect(checkoutCalls()).toHaveLength(0);
    fireEvent.click(await screen.findByRole("button", { name: payLabel }));
    await waitFor(() => expect(checkoutCalls()).toHaveLength(1));
    expect(checkoutCalls()[0][1]).toEqual(expect.objectContaining({ paymentMode: "card", paymentMethod, total: 10 }));
  }
);

test("a slow availability check disables checkout and repeated taps create only one request", async () => {
  await openCart();
  let release;
  holdAvailability = new Promise(resolve => { release = resolve; });
  const countBefore = availabilityCalls().length;
  const pay = screen.getByRole("button", { name: "Pagar ahora" });
  fireEvent.click(pay);
  fireEvent.click(pay);
  expect(pay).toBeDisabled();
  expect(availabilityCalls()).toHaveLength(countBefore + 1);
  expect(checkoutCalls()).toHaveLength(0);
  await act(async () => release(availability));
  await waitFor(() => expect(checkoutCalls()).toHaveLength(1));
});

test("Klarna survives scheduling and the contact form", async () => {
  window.localStorage.removeItem("volta-checkout-customer:test");
  window.localStorage.setItem("volta_storefront_terms_2026-12-platform-identity-v4", "accepted");
  global.fetch = jest.fn().mockResolvedValue({});
  Object.defineProperty(window, "crypto", { configurable: true, value: require("crypto").webcrypto });
  const tomorrow = new Date(Date.now() + 86400000);
  tomorrow.setUTCHours(18, 30, 0, 0);
  const slot = { time: "20:30", scheduledFor: tomorrow.toISOString() };
  availability = { ...availability, requiresSchedule: true, serviceOpen: false,
    days: [{ date: tomorrow.toISOString().slice(0, 10), slots: [slot] }] };
  await openCart();
  expect(fetch.mock.calls.filter(([url]) => url.includes("storefront-funnel"))).toHaveLength(0);
  fireEvent.click(screen.getByLabelText(/Opcional\. En esta pestaña/));
  const modal = await openPicker();
  fireEvent.click(within(modal).getByRole("button", { name: /Klarna/ }));
  fireEvent.click(await screen.findByRole("button", { name: "Programar y continuar" }));
  const schedule = await screen.findByRole("dialog", { name: "Programar pedido" });
  fireEvent.click(await within(schedule).findByRole("button", { name: "20:30" }));
  fireEvent.click(within(schedule).getByRole("button", { name: "Confirmar y continuar" }));
  fireEvent.change(await screen.findByLabelText("Nombre"), { target: { value: "Cliente" } });
  const phone = screen.getByLabelText("Teléfono");
  fireEvent.change(phone, { target: { value: "6123456789" } });
  fireEvent.click(screen.getByRole("button", { name: "Continuar al pago" }));
  expect(phone).toHaveValue("6123456789");
  expect(checkoutCalls()).toHaveLength(0);
  expect(screen.getByText(/Revisa tu nombre y teléfono/)).toBeInTheDocument();
  fireEvent.change(phone, { target: { value: "0033 6 12 34 56 78" } });
  expect(screen.queryByText(/Revisa tu nombre y teléfono/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Continuar al pago" }));
  await waitFor(() => expect(checkoutCalls()).toHaveLength(1));
  expect(checkoutCalls()[0][1]).toEqual(expect.objectContaining({ paymentMode: "card", paymentMethod: "klarna", scheduledFor: slot.scheduledFor, locale: "es", customer: expect.objectContaining({ phone: "+33612345678" }) }));
  const events = fetch.mock.calls.filter(([url]) => url.includes("storefront-funnel")).map(([,options]) => JSON.parse(options.body));
  expect(events.map(e => e.step)).toEqual(expect.arrayContaining(["cart","methods","method_selected","schedule","schedule_done","contact","contact_done","submit"]));
  expect(events.some(e => e.reason === "phone")).toBe(true);
  expect(checkoutCalls()[0][1].funnel.token).toBe(events[0].token);
  expect(JSON.stringify(events)).not.toMatch(/Cliente|612345678/);
});

test.each([
  ["cart_price_changed", "price_changed"],
  ["minimum_payment_not_met", "minimum"],
  ["unknown_error", "technical"],
])("reports %s as a distinct submit blocker without sending the line or price", async (error, reason) => {
  window.localStorage.setItem("volta_storefront_terms_2026-12-platform-identity-v4", "accepted");
  global.fetch = jest.fn().mockResolvedValue({});
  Object.defineProperty(window, "crypto", { configurable: true, value: require("crypto").webcrypto });
  api.post.mockImplementation(async path => {
    if (path === "/api/checkout/session") {
      throw { response: { status: 409, data: { error, cartLineId: "private-line", price: 12.34 } } };
    }
    return {};
  });
  await openCart();
  fireEvent.click(screen.getByLabelText(/Opcional\. En esta pestaña/));
  fireEvent.click(screen.getByRole("button", { name: "Pagar ahora" }));
  const events = () => fetch.mock.calls.filter(([url]) => url.includes("storefront-funnel"))
    .map(([,options]) => JSON.parse(options.body)).filter(e => e.step === "submit" && e.reason);
  await waitFor(() => expect(events()).toEqual([expect.objectContaining({ reason })]));
  expect(JSON.stringify(events())).not.toMatch(/private-line|12\.34|612345678/);
});

const receipt = () => ({ saleId: 123, orderCode: "WEB-" + "A".repeat(32), trackingUntil: Date.now() + 86400000 });

test("cash still requires confirmation and submits no online payment method", async () => {
  api.post.mockResolvedValue({ ok: true, paymentMode: "cash", ...receipt() });
  await openCart();
  fireEvent.click(screen.getByRole("radio", { name: /Efectivo/ }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));
  const confirmation = await screen.findByRole("dialog", { name: "Pagar en efectivo" });
  expect(checkoutCalls()).toHaveLength(0);
  fireEvent.click(within(confirmation).getByRole("button", { name: "Confirmar pedido en efectivo" }));
  await waitFor(() => expect(checkoutCalls()).toHaveLength(1));
  await screen.findByText(/Pedido confirmado. Pagarás en efectivo/);
  fireEvent.click(screen.getByRole("button", { name: "Volver a la tienda" }));
  expect(await screen.findByRole("link", { name: /Mi pedido/ })).toHaveAttribute("href", "/seguimiento/" + receipt().orderCode);
  expect(checkoutCalls()[0][1].paymentMode).toBe("cash");
  expect(checkoutCalls()[0][1]).not.toHaveProperty("paymentMethod");
});

test("the selector still opens when card is the only configured method", async () => {
  availability.paymentMethods = ["card"];
  cashEnabled = false;
  await openCart();
  const modal = await openPicker();
  expect(within(modal).getByRole("button", { name: /Tarjeta de débito o crédito/ })).toBeEnabled();
  expect(within(modal).queryByRole("button", { name: /Klarna|Efectivo/ })).not.toBeInTheDocument();
});

test("a stale profile reopens contact and a corrected number drops the stale customer id", async () => {
  localStorage.setItem("volta-checkout-customer:test", JSON.stringify({ id: 8, name: "Test", phone: "612345678" }));
  const failed = { response: { data: { error: "customer_profile_required" } } };
  api.post.mockImplementation(async path => {
    if (path === "/api/checkout/session" && checkoutCalls().length === 1) throw failed;
    return {};
  });
  await openCart();
  fireEvent.click(screen.getByRole("button", { name: "Pagar ahora" }));
  const input = await screen.findByLabelText("Teléfono");
  expect(input).toHaveValue("+34612345678");
  fireEvent.change(input, { target: { value: "+351 912 345 678" } });
  fireEvent.click(screen.getByRole("button", { name: "Continuar al pago" }));
  await waitFor(() => expect(checkoutCalls()).toHaveLength(2));
  expect(checkoutCalls()[1][1].customer).toMatchObject({ id: null, phone: "+351912345678" });
});

test.each([
  ["en-GB", "Open cart", "Pay now", "Name", "Phone", "Continue to payment"],
  ["it-IT", "Apri carrello", "Paga ora", "Nome", "Telefono", "Vai al pagamento"],
  ["fr-CA", "Ouvrir le panier", "Payer maintenant", "Nom", "Téléphone", "Passer au paiement"],
  ["pt-BR", "Abrir carrinho", "Pagar agora", "Nome", "Telefone", "Continuar para pagamento"],
])("checkout in %s sends the browser language independently of country", async (language, cart, pay, name, phone, submit) => {
  const prior = navigator.languages;
  const react = require("react");
  localStorage.removeItem("volta-checkout-customer:test");
  try {
    Object.defineProperty(navigator, "languages", { configurable: true, value: [language] });
    let LocalPage;
    jest.isolateModules(() => {
      jest.doMock("react", () => react);
      jest.doMock("../services/api", () => ({ __esModule: true, default: api }));
      LocalPage = require("./StorePage").default;
    });
    const view = render(<LocalPage />);
    const buttons = await screen.findAllByRole("button", { name: cart }, { timeout: 5000 });
    expect(view.container.querySelector('a[href="tel:+34988123456"]')).toBeTruthy();
    expect(view.container.querySelector('[lang="' + language.slice(0, 2) + '"]')).toBeTruthy();
    fireEvent.click(buttons[0]);
    fireEvent.click(await screen.findByRole("button", { name: pay }));
    fireEvent.change(await screen.findByLabelText(name), { target: { value: "Cliente" } });
    fireEvent.change(screen.getByLabelText(phone), { target: { value: "612 345 678" } });
    fireEvent.click(screen.getByRole("button", { name: submit }));
    await waitFor(() => expect(checkoutCalls()).toHaveLength(1));
    expect(checkoutCalls()[0][1]).toMatchObject({
      locale: language.slice(0, 2), partnerId: 1, currency: "EUR", customer: { phone: "+34612345678" },
    });
  } finally {
    Object.defineProperty(navigator, "languages", { configurable: true, value: prior });
  }
});

const recoveryKey = "volta-payment:test:centro";
const status = (state, extra = {}) => ({ ok: true, partnerId: 1, storeId: 1, status: state, ...extra });
test.each(["PAID", "CASH"])("verified %s recovery restores tracking after a reload without another checkout", async state => {
  localStorage.setItem(recoveryKey, JSON.stringify({ active: true, attemptKey: "b".repeat(64), basket: '[["one",1,10]]' }));
  api.post.mockImplementation(async path => {
    if (path.endsWith("/status")) return status(state, state === "CASH" ? receipt() : { sessionId: "cs_test" });
    if (path.endsWith("/confirm")) return status("PAID", receipt());
    return {};
  });
  const first = render(<StorePage />);
  await screen.findByText(/Pago recibido\. Tu pedido|Pedido confirmado\. Pagarás/);
  first.unmount();
  render(<StorePage />);
  expect(await screen.findByRole("link", { name: /Mi pedido/ })).toHaveAttribute("href", "/seguimiento/" + receipt().orderCode);
  expect(checkoutCalls()).toHaveLength(0);
});

const getAttempt = () => JSON.parse(localStorage.getItem(recoveryKey));
const button = name => screen.findByRole("button", { name }, { timeout: 5000 });

async function returnFromStripe(result) {
  api.post.mockImplementation(async (path, body) => {
    if (path === "/api/checkout/session") return { url: "#away", sessionId: "cs_test" };
    if (path === "/api/checkout/session/resume") return { url: "#same", sessionId: "cs_test" };
    if (path.endsWith("/status")) return result;
    return {};
  });
  await openCart();
  fireEvent.click(await button("Pagar ahora"));
  await waitFor(() => expect(window.location.hash).toBe("#away"));
  const show = new Event("pageshow");
  Object.defineProperty(show, "persisted", { value: true });
  await act(async () => window.dispatchEvent(show));
}

test("browser Back checks the saved attempt and the CTA resumes exactly that checkout", async () => {
  await returnFromStripe(status("OPEN", { paymentMethod: "card" }));
  const attempt = checkoutCalls()[0][1].attemptKey;
  expect(attempt).toMatch(/^[a-f0-9]{64}$/);
  expect(getAttempt().attemptKey).toBe(attempt);
  expect(JSON.stringify(getAttempt())).not.toMatch(/612345678|cs_test|Margherita/);
  expect(api.post).toHaveBeenCalledWith("/api/checkout/session/status", { partnerId: 1, storeId: 1, attemptKey: attempt, measureRecovery: true });
  const resume = await button("Retomar pago");
  fireEvent.click(resume);
  fireEvent.click(resume);
  await waitFor(() => expect(window.location.hash).toBe("#same"));
  expect(checkoutCalls()).toHaveLength(1);
  const resumes = api.post.mock.calls.filter(([path]) => path.endsWith("/resume"));
  expect(resumes).toHaveLength(1);
  expect(resumes[0][1]).toMatchObject({ attemptKey: attempt, paymentMethod: "card" });
});

test("no cash or new checkout during a check, then only configured methods after confirmed closure", async () => {
  cashEnabled = false;
  await returnFromStripe(status("OPEN"));
  let finish;
  api.post.mockImplementation(path => path.endsWith("/close") ? new Promise(resolve => { finish = resolve; }) : Promise.resolve({}));
  fireEvent.click(await button("Cerrar pago y revisar carrito"));
  expect(await button("Comprobar estado")).toBeDisabled();
  expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  await act(async () => finish(status("EXPIRED", { nextKey: "b".repeat(64) })));
  expect(await button("Pagar ahora")).toBeEnabled();
  expect(getAttempt()).toMatchObject({ attemptKey: "b".repeat(64), active: false });
  expect(screen.queryByRole("radio", { name: /Efectivo/ })).not.toBeInTheDocument();
  expect(await openPicker()).toBeInTheDocument();
  expect(checkoutCalls()).toHaveLength(1);
});

test.each(["cancel", "success", "processing"])("reload %s does not trust URL and stops a second payment until verified", async payment => {
  const draftKey = "volta-repeat-cart-draft:test:centro";
  const draft = JSON.parse(localStorage.getItem(draftKey));
  draft.items[0].cartLineId = "one";
  localStorage.setItem(draftKey, JSON.stringify(draft));
  localStorage.setItem(recoveryKey, JSON.stringify({ active: true, attemptKey: "c".repeat(64), basket: '[["one",1,10]]' }));
  window.history.replaceState({}, "", "/test/centro/menu?payment=" + payment + "&session_id=untrusted");
  api.post.mockResolvedValue(status("PENDING"));
  render(<StorePage />);
  const retry = await button("Comprobar estado");
  await waitFor(() => expect(retry).toBeEnabled());
  expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  expect(screen.queryByText("Pagar ahora")).not.toBeInTheDocument();
  api.post.mockImplementation(async path => path.endsWith("/status") ?
    status("PAID", { sessionId: "verified" }) : status("PAID", { orderCode: "ABC" }));
  fireEvent.click(retry);
  await screen.findByText(/Pago recibido. Tu pedido/);
  expect(api.post).toHaveBeenCalledWith("/api/checkout/session/confirm", { sessionId: "verified", partnerId: 1, storeId: 1 });
  expect(getAttempt()).toBeNull();
  expect(localStorage.getItem(draftKey)).toBeNull();
  expect(checkoutCalls()).toHaveLength(0);
});

test("offline or wrong tenant status keeps payment blocked and online checks again", async () => {
  await returnFromStripe(status("EXPIRED", { storeId: 2, nextKey: "c".repeat(64) }));
  expect(await button("Comprobar estado")).toBeEnabled();
  api.post.mockRejectedValueOnce(new Error("offline"));
  fireEvent.click(await button("Comprobar estado"));
  await waitFor(() => expect(screen.getByText(/No pudimos confirmar el pago/)).toBeInTheDocument());
  api.post.mockResolvedValue(status("OPEN"));
  await act(async () => window.dispatchEvent(new Event("online")));
  expect(await button("Retomar pago")).toBeEnabled();
  expect(checkoutCalls()).toHaveLength(1);
});

test("lost creation response checks the original key before allowing another attempt", async () => {
  api.post.mockImplementation(async path => {
    if (path === "/api/checkout/session") throw new Error("offline");
    if (path.endsWith("/status")) return status("PENDING");
    return {};
  });
  await openCart();
  fireEvent.click(await button("Pagar ahora"));
  await screen.findByText(/Pago pendiente de confirmación/);
  expect(getAttempt().attemptKey).toBe(checkoutCalls()[0][1].attemptKey);
  expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  expect(checkoutCalls()).toHaveLength(1);
});

test("confirmation racing an explicit payment change shows tracking instead of opening cash", async () => {
  await returnFromStripe(status("OPEN"));
  api.post.mockImplementation(async path => path.endsWith("/close")
    ? status("PAID", { sessionId: "cs_won" })
    : status("PAID", { orderCode: "ABC" }));
  fireEvent.click(await button("Cerrar pago y revisar carrito"));
  await screen.findByText(/Pago recibido. Tu pedido/);
  expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  expect(screen.queryByText("Pagar ahora")).not.toBeInTheDocument();
  expect(checkoutCalls()).toHaveLength(1);
});

test("reopening an expired checkout without URL restores review with the successor key", async () => {
  const nextKey = "f".repeat(64);
  localStorage.setItem(recoveryKey, JSON.stringify({ active: true, attemptKey: "a".repeat(64) }));
  api.post.mockImplementation(async path => path.endsWith("/status") ?
    status("EXPIRED", { nextKey }) : { url: "#new-session" });
  render(<StorePage />);
  await screen.findByText(/El pago no se completó/, {}, { timeout: 5000 });
  expect(checkoutCalls()).toHaveLength(0);
  fireEvent.click(await button("Pagar ahora"));
  await waitFor(() => expect(checkoutCalls()).toHaveLength(1));
  expect(checkoutCalls()[0][1].attemptKey).toBe(nextKey);
});

test("a different store's saved key is never used by the current cart", async () => {
  const other = JSON.stringify({ active: true, attemptKey: "a".repeat(64) });
  localStorage.setItem("volta-payment:other:centro", other);
  localStorage.setItem("volta-payment:test:otra", other);
  await openCart();
  expect(api.post.mock.calls.some(([path]) => path.endsWith("/status"))).toBe(false);
  expect(screen.getByRole("button", { name: "Pagar ahora" })).toBeEnabled();
});

test("the return never discards an edited cart when an earlier payment is confirmed", async () => {
  localStorage.setItem(recoveryKey, JSON.stringify({ active: true, attemptKey: "c".repeat(64), basket: '[[1,8,80]]' }));
  api.post.mockImplementation(async path => path.endsWith("/status") ?
    status("PAID", { sessionId: "cs_confirmed" }) : status("PAID", { orderCode: "ABC" }));
  render(<StorePage />);
  await screen.findByText(/Pago recibido. Tu pedido/, {}, { timeout: 5000 });
  expect(JSON.parse(localStorage.getItem("volta-repeat-cart-draft:test:centro")).items[0].name).toBe("Margherita");
  expect(checkoutCalls()).toHaveLength(0);
});

test.each([true,false])("enrollment follows the existing study and exclusion, allowed=%s",async allowed=>{
  global.fetch=jest.fn().mockResolvedValue({ok:true,json:async()=>({studyId:11,remainingMs:60000})});
  if(!allowed)localStorage.setItem("volta-study:off:1","1");
  await openCart();
  if (allowed) await screen.findByText("Excluir este navegador");
  fireEvent.click(await button("Pagar ahora"));
  await waitFor(()=>expect(checkoutCalls()).toHaveLength(1));
  expect(checkoutCalls()[0][1].measureRecovery).toBe(allowed);
  expect(checkoutCalls()[0][1].funnel).toBeUndefined();
});

test("failed card offers a different card in the same Stripe session without another order", async () => {
  await returnFromStripe(status("OPEN", { paymentMethod:"card", paymentFailed:true }));
  expect(screen.getByText(/último intento de pago falló/)).toBeInTheDocument();
  const key=getAttempt().attemptKey;
  fireEvent.click(await button("Probar otra tarjeta"));
  await waitFor(() => expect(window.location.hash).toBe("#same"));
  expect(api.post).toHaveBeenCalledWith("/api/checkout/session/resume",expect.objectContaining({attemptKey:key,paymentMethod:"card"}));
  expect(checkoutCalls()).toHaveLength(1);
});

test.each([["Klarna","Pagar con Klarna"],["Efectivo","Confirmar pedido"]])("choosing %s after failure closes only once, then waits for review", async (name, action) => {
  await returnFromStripe(status("OPEN", { paymentMethod:"card", paymentFailed:true }));
  const key=getAttempt().attemptKey;
  const swap=await button("Cambiar a "+name);
  let finish;
  api.post.mockImplementation(path => path.endsWith("/close") ? new Promise(resolve=>{finish=resolve;}) : Promise.resolve({}));
  fireEvent.click(swap);
  fireEvent.click(swap);
  expect(api.post.mock.calls.filter(([p])=>p.endsWith("/close"))).toHaveLength(1);
  expect(api.post).toHaveBeenCalledWith("/api/checkout/session/close",expect.objectContaining({attemptKey:key}));
  expect(await button("Comprobar estado")).toBeDisabled();
  expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  await act(async()=>finish(status("EXPIRED",{nextKey:"d".repeat(64)})));
  expect(await button(action)).toBeEnabled();
  expect(getAttempt()).toMatchObject({attemptKey:"d".repeat(64),active:false});
  expect(checkoutCalls()).toHaveLength(1);
  expect(screen.getByText("Margherita")).toBeInTheDocument();
  if(name==="Efectivo"){
    fireEvent.click(await button(action));
    expect(await button("Confirmar pedido en efectivo")).toBeEnabled();
    expect(checkoutCalls()).toHaveLength(1);
  }
});

test("card-only branch never advertises another method when cash belongs to a different store",async()=>{
  cashStoreIds=[2]; availability.paymentMethods=["card"];
  await returnFromStripe(status("OPEN",{paymentMethod:"card",paymentFailed:true}));
  expect(await button("Probar otra tarjeta")).toBeEnabled();
  expect(screen.queryByRole("group",{name:"Cambiar método de pago"})).not.toBeInTheDocument();
  expect(screen.queryByText(/Cambiar a /)).not.toBeInTheDocument();
});

test("Klarna to card does not open a new checkout if the old payment wins the race",async()=>{
  await returnFromStripe(status("OPEN",{paymentMethod:"klarna",paymentFailed:true}));
  api.post.mockImplementation(async path=>path.endsWith("/close")
    ? status("PAID",{sessionId:"cs_complete"}) : status("PAID",{orderCode:"ABC"}));
  fireEvent.click(await button("Cambiar a Tarjeta"));
  await screen.findByText(/Pago recibido. Tu pedido/);
  expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  expect(getAttempt()).toBeNull();
  expect(checkoutCalls()).toHaveLength(1);
});

test.each(["PENDING","OPEN","UNSTARTED"])("an unconfirmed close (%s) keeps the original attempt blocked",async state=>{
  await returnFromStripe(status("OPEN",{paymentMethod:"card",paymentFailed:true}));
  const key=getAttempt().attemptKey;
  api.post.mockResolvedValue(status(state));
  fireEvent.click(await button("Cambiar a Efectivo"));
  await waitFor(async()=>expect(await button("Comprobar estado")).toBeEnabled());
  expect(getAttempt()).toMatchObject({attemptKey:key,active:true});
  expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  expect(checkoutCalls()).toHaveLength(1);
});

test("excluded browser can review a failed payment without enrolling on status or resume",async()=>{
  localStorage.setItem("volta-study:off:1","1");
  await returnFromStripe(status("OPEN",{paymentMethod:"card",paymentFailed:true}));
  expect(api.post).toHaveBeenCalledWith("/api/checkout/session/status",expect.objectContaining({measureRecovery:false}));
  fireEvent.click(await button("Probar otra tarjeta"));
  await waitFor(()=>expect(window.location.hash).toBe("#same"));
  expect(api.post).toHaveBeenCalledWith("/api/checkout/session/resume",expect.objectContaining({measureRecovery:false}));
});
