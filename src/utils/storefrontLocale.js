import { storefrontCopy } from "../constants/storefrontCopy";

const supported = new Set(["es", "en", "it", "fr", "pt"]);

export function resolveStorefrontLocale(languages = []) {
  for (const tag of languages) {
    const language = String(tag).toLowerCase().split(/[-_]/)[0];
    if (supported.has(language)) return language;
  }
  return "es";
}

// Read once per navigation, so returning from payment uses the same browser preference.
export const storefrontLocale = resolveStorefrontLocale(
  typeof navigator === "undefined" ? [] : [...(navigator.languages || []), navigator.language]
);

const translationIndex = { en: 0, it: 1, fr: 2, pt: 3 }[storefrontLocale];

// Only application copy passes through this function. Arguments are rendered as text.
export function sfText(source, ...values) {
  const pattern = storefrontCopy[source]?.[translationIndex] ?? source;
  let index = 0;
  return pattern.replace(/\{\}/g, () => String(values[index++] ?? ""));
}
