import { StrictMode } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import StorePage from "./StorePage";
import api from "../services/api";
import { setTestRoute } from "react-router-dom";

jest.mock("../services/api", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));
jest.mock("../utils/seo", () => ({ buildStorefrontSeo: () => ({}), usePublicSeo: () => {} }));
jest.mock("react-router-dom", () => {
  let params = { partnerSlug: "test", storeSlug: "centro" };
  const location = { pathname: "/test/centro", search: "", state: null };
  return {
    setTestRoute: (partnerSlug = "test", storeSlug = "centro", state = null) => {
      params = { partnerSlug, storeSlug }; location.pathname = `/${partnerSlug}/${storeSlug}`; location.state = state;
    },
    useParams: () => params, useLocation: () => location, useNavigate: () => jest.fn(), Link: ({ children }) => children,
  };
}, { virtual: true });

const key = (partner = "test", store = "centro") => `volta-repeat-cart-draft:${partner}:${store}`;
const draft = (name = "Margherita") => ({ items: [{ id: "pizza-1", pizzaId: 1, name, qty: 1, unitPrice: 10, subtotal: 10, source: "menu", size: "M" }] });
const saved = (partner, store) => JSON.parse(localStorage.getItem(key(partner, store)));
const validConfirmation = { ok: true, status: "PAID", orderCode: "SERVER-CODE", partnerId: 1, storeId: 1 };
const ready = () => screen.findAllByRole("button", { name: "Abrir carrito" }, { timeout: 5000 });
const confirmations = () => api.post.mock.calls.filter(([path]) => path === "/api/checkout/session/confirm");

beforeEach(() => {
  jest.spyOn(XMLHttpRequest.prototype, "send").mockImplementation(() => {});
  jest.clearAllMocks(); setTestRoute(); localStorage.clear(); sessionStorage.clear();
  window.history.replaceState({}, "", "/test/centro");
  window.scrollTo = jest.fn(); Element.prototype.scrollTo = jest.fn();
  localStorage.setItem(key(), JSON.stringify(draft()));
  localStorage.setItem("volta-checkout-customer:test", JSON.stringify({ name: "Cliente A", phone: "612345678" }));
  api.get.mockImplementation(async path => {
    if (path.includes("/availability/")) return { acceptingOrders: true, serviceOpen: true, days: [], paymentMethods: ["card"] };
    if (path.startsWith("/partners/")) return { country: "ES", id: path === "/partners/test" ? 1 : 2, slug: path.split("/").pop(), name: "Restaurante", currency: "EUR" };
    if (path.endsWith("/menu")) return { store: { id: path.includes("/test/") ? 1 : 2, partnerId: path.includes("/test/") ? 1 : 2, storeName: "Centro", pickupEnabled: true }, menu: [] };
    return {};
  });
  api.post.mockResolvedValue(validConfirmation);
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { jest.restoreAllMocks(); window.history.replaceState({}, "", "/"); });

test.each([false, true])("A → B → A preserves each cart (B has draft: %s)", async hasDraft => {
  if (hasDraft) localStorage.setItem(key("other"), JSON.stringify(draft("Pizza B")));
  const view = render(<StorePage />); await ready();
  setTestRoute("other"); view.rerender(<StorePage />); await ready();
  expect(saved("other")?.items[0].name).toBe(hasDraft ? "Pizza B" : undefined);
  expect(saved().items[0].name).toBe("Margherita");
  setTestRoute(); view.rerender(<StorePage />); await ready();
  expect(saved().items[0].name).toBe("Margherita");
  expect(saved("other")?.items[0].name).toBe(hasDraft ? "Pizza B" : undefined);
});

test("switching branches restores the branch draft and keeps the original", async () => {
  localStorage.setItem(key("test", "norte"), JSON.stringify(draft("Pizza Norte")));
  const view = render(<StorePage />); await ready();
  setTestRoute("test", "norte"); view.rerender(<StorePage />); await ready();
  expect(saved("test", "norte").items[0].name).toBe("Pizza Norte");
  expect(saved().items[0].name).toBe("Margherita");
});

test("StrictMode hydrates the existing draft before persistence", async () => {
  render(<StrictMode><StorePage /></StrictMode>); await ready();
  expect(saved().items[0].name).toBe("Margherita");
});

test("B never inherits A's contact form", async () => {
  localStorage.setItem(key("other"), JSON.stringify(draft("Pizza B")));
  const view = render(<StorePage />); await ready();
  setTestRoute("other"); view.rerender(<StorePage />);
  fireEvent.click((await ready())[0]);
  fireEvent.click(await screen.findByRole("button", { name: "Pagar ahora" }));
  expect(await screen.findByLabelText("Nombre")).toHaveValue("");
  expect(screen.getByLabelText("Teléfono")).toHaveValue("");
  expect(localStorage.getItem("volta-checkout-customer:other")).toBeNull();
});

test("foreign resume and unscoped persisted delivery are ignored", async () => {
  setTestRoute("other", "centro", { checkoutResume: { ...draft(), sourcePartnerSlug: "test", open: true } });
  sessionStorage.setItem("volta_storefront_delivery_selection", JSON.stringify({ serviceMode: "delivery", deliveryAddress: "Dirección A" }));
  render(<StorePage />); await ready();
  expect(saved("other")).toBeNull();
  expect(screen.queryByRole("button", { name: /Dirección A/ })).not.toBeInTheDocument();
});

test.each(["?payment=success", "?payment=success&order_code=UNTRUSTED"])("missing session keeps cart: %s", async search => {
  window.history.replaceState({}, "", `/test/centro${search}`);
  render(<StorePage />);
  expect(await screen.findByText(/falta la referencia de Stripe/, {}, { timeout: 5000 })).toBeInTheDocument();
  expect(confirmations()).toHaveLength(0);
  expect(saved().items[0].name).toBe("Margherita");
  expect(screen.queryByText(/Pago recibido/)).not.toBeInTheDocument();
});

test.each([
  {}, { ...validConfirmation, status: "BOOST_PAID" }, { ...validConfirmation, status: "AWAITING_PAYMENT" },
  { ...validConfirmation, partnerId: 2 }, { ...validConfirmation, storeId: 2 },
])("incomplete or foreign confirmation keeps the cart: %j", async response => {
  window.history.replaceState({}, "", "/test/centro?payment=success&session_id=cs_test");
  api.post.mockResolvedValue(response);
  render(<StorePage />);
  await screen.findByText(/No pudimos confirmar el pago con Stripe/, {}, { timeout: 5000 });
  expect(saved().items[0].name).toBe("Margherita");
  expect(screen.queryByText(/Pago recibido/)).not.toBeInTheDocument();
});

test("only a server-confirmed payment for this storefront clears its cart", async () => {
  localStorage.setItem(key("other"), JSON.stringify(draft("Pizza B")));
  window.history.replaceState({}, "", "/test/centro?payment=success&session_id=cs_test&order_code=UNTRUSTED");
  render(<StorePage />);
  await screen.findByText("Pago recibido. Tu pedido está confirmado. Puedes consultar su seguimiento.", { exact: false }, { timeout: 2500 });
  expect(api.post).toHaveBeenCalledWith("/api/checkout/session/confirm", { sessionId: "cs_test", partnerId: 1, storeId: 1 });
  expect(saved()).toBeNull(); expect(saved("other").items[0].name).toBe("Pizza B");
  expect(screen.queryByText("UNTRUSTED")).not.toBeInTheDocument();
});

test.each(["payment_not_paid", "network_error"])("confirmation error %s preserves the order", async error => {
  window.history.replaceState({}, "", "/test/centro?payment=success&session_id=cs_test");
  api.post.mockRejectedValue(new Error(error)); render(<StorePage />);
  await screen.findByText(error === "payment_not_paid" ? /Pago pendiente de confirmación/ : /No pudimos confirmar el pago con Stripe/, {}, { timeout: 5000 });
  expect(saved().items[0].name).toBe("Margherita");
});

test("late payment response from A cannot clear either cart after navigating to B", async () => {
  let finish; api.post.mockImplementation(path => path === "/api/checkout/session/confirm" ? new Promise(resolve => { finish = resolve; }) : Promise.resolve({}));
  window.history.replaceState({}, "", "/test/centro?payment=success&session_id=cs_test");
  const view = render(<StorePage />);
  await waitFor(() => expect(confirmations()).toHaveLength(1));
  window.history.replaceState({}, "", "/other/centro");
  localStorage.setItem(key("other"), JSON.stringify(draft("Pizza B")));
  setTestRoute("other"); view.rerender(<StorePage />); await ready();
  await act(async () => finish(validConfirmation));
  expect(saved().items[0].name).toBe("Margherita");
  expect(saved("other").items[0].name).toBe("Pizza B");
  expect(screen.queryByText(/Pago recibido/)).not.toBeInTheDocument();
});

test("cancelling payment keeps the cart", async () => {
  window.history.replaceState({}, "", "/test/centro?payment=cancel"); render(<StorePage />);
  await screen.findByText(/Pago cancelado/, {}, { timeout: 5000 });
  expect(saved().items[0].name).toBe("Margherita"); expect(confirmations()).toHaveLength(0);
});

test.each(["success", "cancel", "failed"])("empty cart never labels an unconfirmed %s return as paid", async status => {
  localStorage.removeItem(key());
  window.history.replaceState({}, "", `/test/centro?payment=${status}`); render(<StorePage />);
  await screen.findByText("Revisa tu pedido", {}, { timeout: 5000 });
  expect(screen.queryByText("Pago recibido")).not.toBeInTheDocument();
  expect(screen.queryByText("Pedido confirmado")).not.toBeInTheDocument();
});

test("leaving A during the availability check cannot start its payment from B", async () => {
  let finish;
  const view = render(<StorePage />);
  fireEvent.click((await ready())[0]);
  const pay = await screen.findByRole("button", { name: "Pagar ahora" });
  const get = api.get.getMockImplementation();
  api.get.mockImplementation(path => path.includes("/availability/") ? new Promise(resolve => { finish = resolve; }) : get(path));
  fireEvent.click(pay);
  await waitFor(() => expect(finish).toBeDefined());
  api.get.mockImplementation(get);
  setTestRoute("other"); view.rerender(<StorePage />); await ready();
  await act(async () => finish({ acceptingOrders: true, serviceOpen: true, days: [] }));
  expect(api.post.mock.calls.filter(([path]) => path === "/api/checkout/session")).toHaveLength(0);
  expect(saved().items[0].name).toBe("Margherita");
});

test.each([["pending", /Pago pendiente/], ["declined", /Pago rechazado/], ["cancel", /Pago cancelado/]])("payment return %s keeps the cart", async (status, message) => {
  window.history.replaceState({}, "", "/test/centro?payment=" + status);
  render(<StorePage />);
  expect(await screen.findByText(message, {}, { timeout: 5000 })).toBeInTheDocument();
  expect(saved().items[0].name).toBe("Margherita");
  expect(confirmations()).toHaveLength(0);
  expect(screen.queryByText(/Pago recibido/)).not.toBeInTheDocument();
});
