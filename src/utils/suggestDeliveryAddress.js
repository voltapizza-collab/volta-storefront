// A suggestion is never a coverage decision. Only the customer's confirmation
// sends these coordinates to the same endpoint used by Places autocomplete.
function preciseSuggestion(results) {
  if (!Array.isArray(results) || results.length !== 1) return null;
  const result = results[0];
  const address = result?.formatted_address?.trim();
  if (!address || result.partial_match ||
      !result.types?.some(type => ["street_address", "premise", "subpremise"].includes(type))) return null;
  const location = result.geometry?.location;
  if (typeof location?.lat !== "function" || typeof location?.lng !== "function") return null;
  const lat = location.lat();
  const lng = location.lng();
  if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180) return null;
  return { address, coords: { lat, lng }, ...(result.place_id ? { placeId: result.place_id } : {}) };
}

export function suggestDeliveryAddress(address, partnerCountry) {
  const Geocoder = window.google?.maps?.Geocoder;
  if (!Geocoder) return Promise.resolve({ unavailable: true });
  const country = String(partnerCountry || "").trim().toUpperCase();
  const request = { address };
  if (/^[A-Z]{2}$/.test(country)) request.componentRestrictions = { country };
  return new Promise(resolve => {
    const timeout = setTimeout(() => resolve({ unavailable: true }), 8000);
    const finish = result => {
      clearTimeout(timeout);
      resolve(result);
    };
    try {
      new Geocoder().geocode(request, (results, status) => {
        if (status === "OK" || status === "ZERO_RESULTS") {
          finish({ suggestion: status === "OK" ? preciseSuggestion(results) : null });
        } else finish({ unavailable: true });
      });
    } catch {
      finish({ unavailable: true });
    }
  });
}
