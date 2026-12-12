import { isSupportedCountry, parsePhoneNumberFromString } from "libphonenumber-js/min";

// Country is the existing Partner.country. A browser language is never a dialling code.
function phoneRegion(country) {
  const name = String(country || "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  if (name === "ESPANA" || name === "SPAIN") return "ES";
  return isSupportedCountry(name) ? name : undefined;
}

export function storefrontPhone(input, country) {
  const value = String(input ?? "").trim();
  if (value.length > 64 || !/^\+?[\d\s().-]+$/.test(value)) return null;
  const region = phoneRegion(country);
  const compact = value.replace(/[\s().-]/g, "").replace(/^00/, "+");
  if (!region && !compact.startsWith("+")) return null;
  const phone = parsePhoneNumberFromString(compact, { defaultCountry: region, extract: false });
  if (!phone?.isPossible() || phone.number.length > 16) return null;
  // Do not let the parser silently discard extra digits or a second country code.
  if (compact.startsWith("+") && compact !== phone.number) return null;
  if (phone.countryCallingCode === "34" && !/^[6789]\d{8}$/.test(phone.nationalNumber)) return null;
  return phone.number;
}
