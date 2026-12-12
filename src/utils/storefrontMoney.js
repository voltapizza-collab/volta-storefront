import { storefrontLocale } from "./storefrontLocale";

// Partner.currency remains the source of truth; EUR is the existing legacy default.
export const storefrontCurrency = currency => String(currency || "EUR").trim().toUpperCase() || "EUR";

export const formatMoney = (value, currency) => new Intl.NumberFormat(storefrontLocale, {
  style: "currency",
  currency: storefrontCurrency(currency),
}).format(Number(value || 0));
