import { useEffect, useRef, useState } from "react";
import { sfText } from "../../utils/storefrontLocale";
import "./StorePicker.css";

const fold = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, "");

function hasCoordinates(store) {
  return [store.latitude, store.longitude].every((v, i) =>
    v != null && String(v).trim() !== "" && Math.abs(Number(v)) <= (i ? 180 : 90));
}

// Rank branches locally. Distance here never determines delivery eligibility.
function nearest(stores, coords) {
  const rad = Math.PI / 180;
  const distance = store => Math.sin((store.latitude - coords.latitude) * rad / 2) ** 2 +
    Math.cos(coords.latitude * rad) * Math.cos(store.latitude * rad) *
    Math.sin((store.longitude - coords.longitude) * rad / 2) ** 2;
  return stores.reduce((best, store) => distance(store) < distance(best) ? store : best);
}

export default function StorePicker({ stores, onSelect }) {
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState("");
  const request = useRef(0);
  useEffect(() => () => { request.current += 1; }, []);
  const search = fold(query);
  const matches = stores.filter(s => [s.zipCode, s.city, s.storeName, s.address].some(value => fold(value).includes(search)));
  const canLocate = typeof navigator !== "undefined" && navigator.geolocation && stores.every(hasCoordinates);
  function locate() {
    const id = ++request.current;
    setLocation("pending");
    const fail = () => { if (id === request.current) setLocation("failed"); };
    try {
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        if (id === request.current) onSelect(nearest(stores, coords));
      }, fail, { timeout: 8000, maximumAge: 60000 });
    } catch { fail(); }
  }
  return <section className="sf-storePicker" aria-label={sfText("Elegir tienda")}>
    <div className="sf-storePicker__heading">
      <strong>{sfText("Elegir tienda")}</strong>
      {canLocate && <button type="button" className="sf-gateLink" disabled={location === "pending"} onClick={locate}>
        {location === "pending" ? sfText("Buscando…") : sfText("Usar mi ubicación")}
      </button>}
    </div>
    {location === "failed" && <span role="status">{sfText("No pudimos localizarte. Elige una tienda de la lista.")}</span>}
    <input type="search" value={query} aria-label={sfText("Código postal, ciudad o tienda")}
      placeholder={sfText("Código postal, ciudad o tienda")} onChange={event => {
        request.current += 1;
        setLocation("");
        setQuery(event.target.value);
      }} />
    <div className="sf-storePicker__results">
      {matches.map(store => <button key={store.slug} type="button" onClick={() => onSelect(store)}>
        <span><strong>{store.storeName || store.slug}</strong>
          <small>{[store.address, store.zipCode, store.city].filter(Boolean).join(" · ")}</small>
        </span>
        <span aria-hidden="true">›</span>
      </button>)}
      {!matches.length && <span role="status">{sfText("Sin coincidencias. Prueba otra ciudad o código postal.")}</span>}
    </div>
  </section>;
}
