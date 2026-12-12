import { storefrontCopy } from "../constants/storefrontCopy";
import { resolveStorefrontLocale } from "./storefrontLocale";
import { storefrontPhone } from "./storefrontPhone";

test("use the first supported preference, falling back to Spanish", () => {
  expect(resolveStorefrontLocale(["de-DE", "fr-CA", "en"])).toBe("fr");
  expect(resolveStorefrontLocale(["de-DE"])).toBe("es");
  expect(resolveStorefrontLocale([])).toBe("es");
});

test("every translation preserves all runtime values", () => {
  for (const [source, translations] of Object.entries(storefrontCopy)) {
    expect(translations).toHaveLength(4);
    for (const value of translations) {
      expect(value.trim()).not.toBe("");
      expect(value.split("{}").length).toBe(source.split("{}").length);
    }
  }
});

test.each([
  ["es-MX", "Ver pedido", "Teléfono", "Pagar ahora", "Recogida en tienda"],
  ["en-GB", "View order", "Phone", "Pay now", "Store pickup"],
  ["it-IT", "Vedi ordine", "Telefono", "Paga ora", "Ritiro in negozio"],
  ["fr-CA", "Voir la commande", "Téléphone", "Payer maintenant", "Retrait sur place"],
  ["pt-BR", "Ver pedido", "Telefone", "Pagar agora", "Recolha em loja"],
])("browser %s keeps the restaurant’s currency, country and destination", (tag, order, phone, pay, mode) => {
  const previous = navigator.languages;
  try {
    Object.defineProperty(navigator, "languages", { configurable: true, value: [tag] });
    jest.isolateModules(() => {
      const { sfText, storefrontLocale } = require("./storefrontLocale");
      const { formatMoney } = require("./storefrontMoney");
      const React = require("react");
      const { renderToStaticMarkup } = require("react-dom/server");
      const Button = require("../components/Storefront/ViewOrderButton").default;
      const Destination = require("../components/Storefront/DeliveryMethodSelector").default;
      expect(storefrontLocale).toBe(tag.slice(0, 2));
      expect(sfText("Teléfono")).toBe(phone);
      expect(sfText("Pagar ahora")).toBe(pay);
      const total = formatMoney(1299, "JPY");
      expect(total).toBe(new Intl.NumberFormat(storefrontLocale, { currency: "JPY", style: "currency" }).format(1299));
      const button = renderToStaticMarkup(React.createElement(Button, { count: 2, total }));
      expect(button).toContain(order);
      expect(button).toContain(total);
      const destination = renderToStaticMarkup(React.createElement(Destination, { serviceMode: "pickup", destination: "Casa Vigo" }));
      expect(destination).toContain(mode);
      expect(destination).toContain("Casa Vigo");
      expect(storefrontPhone("612345678", "España")).toBe("+34612345678");
    });
  } finally {
    Object.defineProperty(navigator, "languages", { configurable: true, value: previous });
  }
});

test("national and explicit international numbers are never sliced", () => {
  expect(storefrontPhone("912345678", "PT")).toBe("+351912345678");
  expect(storefrontPhone("612345678", "Espana")).toBe("+34612345678");
  expect(storefrontPhone("06 12 34 56 78", "FR")).toBe("+33612345678");
  expect(storefrontPhone("0039 06 12345678", "ES")).toBe("+390612345678");
  expect(storefrontPhone("+1 202 555 0101", null)).toBe("+12025550101");
  expect(storefrontPhone("612345678", null)).toBeNull();
  expect(storefrontPhone("6123456789", "ES")).toBeNull();
  expect(storefrontPhone("612345678 ext. 1", "ES")).toBeNull();
});
