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
    useNavigate: () => navigate, Link: ({ children }) => children };
}, { virtual: true });

let availability;
let holdAvailability;
let cashEnabled;
const checkoutCalls = () => api.post.mock.calls.filter(([path]) => path === "/api/checkout/session");
const availabilityCalls = () => api.get.mock.calls.filter(([path]) => path.includes("/availability/"));

beforeEach(() => {
  jest.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.scrollTo = jest.fn();
  Element.prototype.scrollTo = jest.fn();
  cashEnabled = true;
  holdAvailability = null;
  availability = { acceptingOrders: true, serviceOpen: true, requiresSchedule: false, days: [], paymentMethods: ["card", "klarna"] };
  window.localStorage.setItem("volta-repeat-cart-draft:test:centro", JSON.stringify({ items: [
    { id: "pizza-1", pizzaId: 1, name: "Margherita", qty: 1, unitPrice: 10, subtotal: 10, source: "menu", size: "M" },
  ] }));
  window.localStorage.setItem("volta-checkout-customer:test", JSON.stringify({ name: "Test", phone: "612345678" }));
  api.get.mockImplementation(async (path) => {
    if (path.includes("/availability/")) return holdAvailability ? holdAvailability : availability;
    if (path === "/partners/test") return { country: "ES", id: 1, slug: "test", name: "Test", currency: "EUR", paymentPolicySettings: { cash: cashEnabled } };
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

test("cash still requires confirmation and submits no online payment method", async () => {
  await openCart();
  fireEvent.click(screen.getByRole("radio", { name: /Efectivo/ }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));
  const confirmation = await screen.findByRole("dialog", { name: "Pagar en efectivo" });
  expect(checkoutCalls()).toHaveLength(0);
  fireEvent.click(within(confirmation).getByRole("button", { name: "Confirmar pedido en efectivo" }));
  await waitFor(() => expect(checkoutCalls()).toHaveLength(1));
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
