import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import StorePage from "./StorePage";
import api from "../services/api";

jest.mock("../services/api", () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock("../utils/seo", () => ({ buildStorefrontSeo: () => ({}), usePublicSeo: () => {} }));
let storefrontMode = 'commercial-light';
let currency = 'EUR';
jest.mock("react-router-dom", () => {
  const location = { pathname: "/test/centro", search: "", hash: "", state: null };
  const navigate = jest.fn();
  return { useParams: () => ({ partnerSlug: "test", storeSlug: "centro" }), useLocation: () => location,
    useNavigate: () => navigate, Link: ({ children }) => children };
}, { virtual: true });

afterEach(() => jest.restoreAllMocks());
beforeEach(() => {
  jest.spyOn(XMLHttpRequest.prototype, "send").mockImplementation(() => {});
  storefrontMode = 'commercial-light';
  currency = "EUR";
  jest.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.localStorage.setItem("volta_storefront_terms_2026-12-platform-identity-v4", "accepted");
  window.scrollTo = jest.fn();
  Element.prototype.scrollTo = jest.fn();
  window.localStorage.setItem("volta-repeat-cart-draft:test:centro", JSON.stringify({ items: [
    { id: "pizza-1", pizzaId: 1, name: "Margherita", qty: 1, unitPrice: 10, subtotal: 10, source: "menu", size: "M" },
  ] }));
  api.get.mockImplementation(async path => {
    if (path === "/partners/test") return { id: 1, slug: "test", name: "Test", currency, storefrontMode };
    if (path.endsWith("/menu")) return { store: { id: 1, partnerId: 1, storeName: "Centro", pickupEnabled: true, deliveryEnabled: true }, menu: [] };
    return {};
  });
  api.post.mockResolvedValue({ valid: false, status: "not_found", message: "No encontramos ese cupón." });
});

async function openCouponEntry() {
  render(<StorePage />);
  const trigger = await screen.findByRole("button", { name: "Cupones: introducir o validar código" }, { timeout: 4000 });
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "Introduce tu cupón" });
  return { trigger, dialog, input: within(dialog).getByRole("textbox", { name: "Código del cupón" }) };
}

const validCoupon = {
  valid: true, status: "valid", message: "Descuento aplicado.", discount: 2,
  coupon: { id: 20, code: "PROMO20", kind: "PERCENT", type: "FIXED_PERCENT", percent: 20 },
};

test.each(["empty_cart", "waiting_for_cart"])("%s saves the coupon and returns to the menu without an extra click", async status => {
  localStorage.removeItem("volta-repeat-cart-draft:test:centro");
  api.post.mockResolvedValue({
    status, valid: false, discount: 0, message: "Cupón guardado. Añade productos sin oferta.",
    coupon: { id: 21, code: "VOLTA", kind: "AMOUNT", amount: 5, expiresAt: "2027-12-31T19:24:00Z" },
  });
  const { dialog, input, trigger } = await openCouponEntry();
  fireEvent.change(input, { target: { value: "volta" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Validar cupón" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(screen.getByText("Cupón guardado").closest('[role="status"]')).toHaveTextContent("Añade productos sin oferta");
  expect(screen.queryByText("Cupón aplicado")).not.toBeInTheDocument();
  expect(trigger).toHaveTextContent("Guardado");
  expect(trigger).toHaveFocus();
  expect(document.querySelector(".sf-cartModal")).toBeNull();
  fireEvent.click(trigger);
  const review = screen.getByRole("dialog");
  expect(within(review).getByRole("textbox")).toHaveValue("VOLTA");
  expect(within(review).queryByRole("button", { name: "Validar cupón" })).not.toBeInTheDocument();
  expect(within(review).getByText("Condiciones del cupón").closest("details")).not.toHaveAttribute("open");
  fireEvent.click(within(review).getByRole("button", { name: "Elegir productos" }));
  expect(review).not.toBeInTheDocument();
  expect(api.post.mock.calls.filter(([path]) => path === "/api/coupons/validate")).toHaveLength(1);
});

test.each(["min_not_met", "no_eligible_products", "no_delivery_fee"])(
  "%s keeps the coupon details open while a condition is pending", async status => {
    api.post.mockResolvedValue({ ...validCoupon, status, valid: false, discount: 0, message: "Condición pendiente." });
    const { dialog, input } = await openCouponEntry();
    fireEvent.change(input, { target: { value: "promo20" } });
    fireEvent.submit(input.closest("form"));
    expect(await within(dialog).findByText("Condición pendiente.")).toBeInTheDocument();
    expect(dialog).toBeInTheDocument();
    expect(document.querySelector(".sf-cartModal")).toBeNull();
  }
);

test("a late validation cannot close the form while the customer edits a new code", async () => {
  let complete;
  api.post.mockImplementation(path => path === "/api/coupons/validate"
    ? new Promise(resolve => { complete = resolve; }) : Promise.resolve({}));
  const { dialog, input } = await openCouponEntry();
  fireEvent.change(input, { target: { value: "promo20" } });
  fireEvent.submit(input.closest("form"));
  await waitFor(() => expect(complete).toBeDefined());
  fireEvent.change(input, { target: { value: "nuevo" } });
  await act(async () => complete(validCoupon));
  expect(dialog).toBeInTheDocument();
  expect(input).toHaveValue("NUEVO");
  expect(document.querySelector(".sf-cartModal")).toBeNull();
});

test.each(['commercial-light', 'commercial-dark', 'sepia'])("%s: footer opens code entry, applies and retains the coupon", async mode => {
  storefrontMode = mode;
  api.post.mockResolvedValue(validCoupon);
  const { trigger, dialog, input } = await openCouponEntry();
  expect(trigger.closest('.sf-shell')).toHaveClass('sf-shell--mode-commercial-light');
  if (mode === 'commercial-dark') {
    expect(trigger.closest('.sf-shell')).toHaveClass('sf-shell--mode-commercial-dark');
    expect(trigger.closest('.sf-shell').style.getPropertyValue('--sf-theme-text')).toBe('#f2ece1');
  }
  if (mode === 'sepia') {
    expect(trigger.closest('.sf-shell')).toHaveClass('sf-shell--mode-sepia');
    expect(trigger.closest('.sf-shell').style.getPropertyValue('--sf-theme-text')).toBe('#3f3026');
  }
  expect(api.post).not.toHaveBeenCalledWith("/api/coupons/validate", expect.anything());
  expect(input).toHaveFocus();
  expect(within(dialog).getByRole("button", { name: "Validar cupón" })).toBeDisabled();
  fireEvent.change(input, { target: { value: " promo20 " } });
  fireEvent.submit(input.closest("form"));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/coupons/validate", expect.objectContaining({ code: "PROMO20", storeId: 1 })));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(screen.getByText("Cupón aplicado").closest('[role="status"]')).toHaveTextContent("−20%");
  expect(document.querySelector(".sf-cartModal")).toBeNull();
  expect(trigger).toHaveTextContent("−20%");
  expect(screen.queryByRole("dialog", { name: "Condiciones de la oferta" })).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
  fireEvent.click(trigger);
  expect(screen.getByRole("dialog", { name: "Condiciones de la oferta" })).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Código del cupón" })).toHaveValue("PROMO20");
  expect(api.post.mock.calls.filter(([path]) => path === "/api/coupons/validate")).toHaveLength(1);
});

test.each([
  ["RANDOM_PERCENT", { kind: "PERCENT", variant: "RANGE", percent: 27, percentMin: 5, percentMax: 50, maxAmount: 2 }, /−27%/],
  ["FIXED_AMOUNT", { kind: "AMOUNT", variant: "FIXED", amount: 2 }, /−2,00\s*€/],
  ["SURPRISE_AMOUNT", { kind: "AMOUNT", variant: "FIXED", amount: 2 }, /−2,00\s*€/],
])("%s uses the assigned benefit in the notice and footer", async (type, benefit, expected) => {
  api.post.mockResolvedValue({ ...validCoupon, coupon: { id: 20, code: "PROMO", type, ...benefit } });
  const { dialog, input, trigger } = await openCouponEntry();
  fireEvent.change(input, { target: { value: "promo" } });
  fireEvent.submit(input.closest("form"));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  const notice = screen.getByText("Cupón aplicado").closest('[role="status"]');
  expect(notice).toHaveTextContent(expected);
  expect(trigger).toHaveTextContent(expected);
  expect(notice).not.toHaveTextContent(type === "RANDOM_PERCENT" ? "€" : "%");
  expect(document.querySelector(".sf-cartModal")).toBeNull();
});

test.each([
  ["delivery", 2.5],
  ["delivery", 0],
  ["pickup", 0],
])("Delivery Free with %s and fee %s distinguishes activation from saving", async (serviceMode, fee) => {
  if (serviceMode === "delivery") {
    sessionStorage.setItem("volta_storefront_delivery_selection", JSON.stringify({
      partnerSlug: "test", storeSlug: "centro", serviceMode, deliveryAddress: "Calle de prueba 1",
      deliveryResolution: { deliveryFee: fee },
    }));
  }
  api.post.mockResolvedValue({
    valid: fee > 0, status: fee > 0 ? "valid" : "no_delivery_fee", discount: fee,
    coupon: { id: 21, code: "ENVIO", type: "DELIVERY_FREE", kind: "AMOUNT", amount: 0 },
  });
  const { dialog, input, trigger } = await openCouponEntry();
  fireEvent.change(input, { target: { value: "envio" } });
  fireEvent.submit(input.closest("form"));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(api.post).toHaveBeenCalledWith("/api/coupons/validate", expect.objectContaining({ deliveryFee: fee }));
  const notice = document.querySelector(".sf-cartAdditionNotice");
  expect(notice).toHaveTextContent(fee ? "¡Envío gratis activado!" : "Cupón guardado");
  expect(notice).not.toHaveTextContent(/[€%0-9]/);
  expect(trigger).toHaveTextContent(fee ? "Envío gratis" : "Guardado");
  if (!fee) {
    expect(notice).toHaveTextContent("Se aplicará cuando el pedido tenga gastos de envío compatibles.");
    expect(notice).not.toHaveTextContent("activado");
    fireEvent.click(trigger);
    expect(screen.getByRole("textbox", { name: "Código del cupón" })).toHaveValue("ENVIO");
    expect(screen.getByText(/Cupón de envío guardado/)).toBeInTheDocument();
  }
  expect(document.querySelector(".sf-cartModal")).toBeNull();
});

test("a successful retry leaves the catalog open and briefly confirms the discount in the store currency", async () => {
  currency = "USD";
  let attempts = 0;
  api.post.mockImplementation(async path => {
    if (path !== "/api/coupons/validate") return {};
    if (++attempts === 1) throw new Error("offline");
    return { ...validCoupon, coupon: { id: 20, code: "PROMO20", type: "FIXED_AMOUNT", kind: "AMOUNT", amount: 2 } };
  });
  const { dialog, input, trigger } = await openCouponEntry();
  fireEvent.change(input, { target: { value: "promo20" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Validar cupón" }));
  const retry = await within(dialog).findByRole("button", { name: "Reintentar" });
  jest.useFakeTimers();
  try {
    await act(async () => fireEvent.click(retry));
    expect(dialog).not.toBeInTheDocument();
    expect(document.querySelector(".sf-cartModal")).toBeNull();
    const notice = screen.getByText("Cupón aplicado").closest('[role="status"]');
    expect(notice).toHaveTextContent(/2,00\s*(US\$|\$|USD)/);
    act(() => jest.advanceTimersByTime(2999));
    expect(notice).toHaveTextContent("Cupón aplicado");
    act(() => jest.advanceTimersByTime(1));
    expect(screen.queryByText("Cupón aplicado")).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent(/−2,00\s*(US\$|\$|USD)/);
    expect(attempts).toBe(2);
  } finally { jest.useRealTimers(); }
});

test("an invalid code can be edited and closing the modal preserves the draft", async () => {
  const { trigger, dialog, input } = await openCouponEntry();
  fireEvent.change(input, { target: { value: "incorrecto" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Validar cupón" }));
  expect(await screen.findByText("No encontramos ese cupón.")).toBeInTheDocument();
  fireEvent.change(input, { target: { value: "nuevo" } });
  expect(screen.queryByText("No encontramos ese cupón.")).not.toBeInTheDocument();
  fireEvent.keyDown(input, { key: "Escape" });
  expect(screen.queryByRole("dialog", { name: "Introduce tu cupón" })).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
  fireEvent.click(trigger);
  expect(screen.getByRole("textbox", { name: "Código del cupón" })).toHaveValue("NUEVO");
  expect(api.post.mock.calls.filter(([path]) => path === "/api/coupons/validate")).toHaveLength(1);
});

test("reloading a reserved coupon checks it against this store's own open payment", async () => {
  const attemptKey = "a".repeat(64);
  localStorage.setItem("volta-payment:test:centro", JSON.stringify({ active: true, attemptKey }));
  const key = "volta-repeat-cart-draft:test:centro";
  const cart = JSON.parse(localStorage.getItem(key));
  cart.items.push({ type: "COUPON", source: "coupon", couponId: 7, couponCode: "SAVE", cartLineId: "coupon-SAVE",
    coupon: { id: 7, code: "SAVE" }, name: "SAVE", qty: 1, price: -2, subtotal: -2 });
  localStorage.setItem(key, JSON.stringify(cart));
  api.post.mockImplementation(async path => path.endsWith("/status")
    ? { ok: true, partnerId: 1, storeId: 1, status: "OPEN", paymentMethod: "card" }
    : { valid: true, status: "valid", coupon: { id: 7, code: "SAVE" }, discount: 2 });
  render(<StorePage />);
  await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/coupons/validate",
    expect.objectContaining({ partnerId: 1, storeId: 1, code: "SAVE", attemptKey })), { timeout: 5000 });
  expect(api.post.mock.calls.some(([path]) => path === "/api/checkout/session")).toBe(false);
});
