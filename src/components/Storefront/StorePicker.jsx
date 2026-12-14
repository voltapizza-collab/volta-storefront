import { useEffect, useRef, useState } from "react";
import { sfText, storefrontLocale } from "../../utils/storefrontLocale";
import "./StorePicker.css";

const PAGE_SIZE = 3;
const distanceFormat = new Intl.NumberFormat(storefrontLocale, { maximumFractionDigits: 1 });
const fold = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, "");

function hasCoordinates(store) {
  return [store.latitude, store.longitude].every((v, i) =>
    v != null && String(v).trim() !== "" && Math.abs(Number(v)) <= (i ? 180 : 90));
}

// Rank branches locally. Distance here never determines delivery eligibility.
function distanceKm(store, coords) {
  const rad = Math.PI / 180;
  const a = Math.sin((store.latitude - coords.latitude) * rad / 2) ** 2 +
    Math.cos(coords.latitude * rad) * Math.cos(store.latitude * rad) *
    Math.sin((store.longitude - coords.longitude) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export default function StorePicker({ stores, onSelect }) {
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState("");
  const [offset, setOffset] = useState(0);
  const [distances, setDistances] = useState(null);
  const request = useRef(0);
  useEffect(() => () => { request.current += 1; }, []);
  const searchable = stores.length > PAGE_SIZE;
  const search = fold(query);
  const matches = stores.filter(s => !search ||
    [s.zipCode, s.city, s.storeName, s.address].some(value => fold(value).includes(search)));
  if (distances) matches.sort((a, b) => (distances.get(a.slug) ?? Infinity) - (distances.get(b.slug) ?? Infinity));
  const visible = matches.slice(offset, offset + PAGE_SIZE);
  const canLocate = searchable && typeof navigator !== "undefined" &&
    navigator.geolocation && stores.some(hasCoordinates);

  function locate() {
    const id = ++request.current;
    setLocation("pending");
    const fail = () => { if (id === request.current) setLocation("failed"); };
    try {
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        if (id !== request.current) return;
        if (!coords || !hasCoordinates(coords)) return fail();
        setDistances(new Map(stores.filter(hasCoordinates).map(store => [store.slug, distanceKm(store, coords)])));
        setLocation("");
        setQuery("");
        setOffset(0);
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
    {searchable && <input type="search" value={query} aria-label={sfText("Código postal, ciudad o tienda")}
      placeholder={sfText("Código postal, ciudad o tienda")} onChange={event => {
        request.current += 1;
        setLocation("");
        setOffset(0);
        setQuery(event.target.value);
      }} />}
    <div className="sf-storePicker__results">
      {visible.map(store => <button key={store.slug} type="button" onClick={() => onSelect(store)}>
        <span><strong>{store.storeName || store.slug}</strong>
          <small>{[store.address, store.zipCode, store.city].filter(Boolean).join(" · ")}</small>
        </span>
        {distances?.has(store.slug) && <span className="sf-storePicker__distance">
          {distanceFormat.format(distances.get(store.slug))} km
        </span>}
        <span aria-hidden="true">›</span>
      </button>)}
      {!matches.length && <span role="status">{sfText("Sin coincidencias. Prueba otra ciudad o código postal.")}</span>}
    </div>
    {matches.length > PAGE_SIZE && <div className="sf-storePicker__pages">
      {offset > 0 && <button type="button" className="sf-gateLink" onClick={() => setOffset(offset - PAGE_SIZE)}>
        {sfText("Anteriores")}
      </button>}
      <span role="status">
        {offset + 1}{visible.length > 1 && `–${offset + visible.length}`} / {matches.length}
      </span>
      {offset + PAGE_SIZE < matches.length && <button type="button" className="sf-gateLink" onClick={() => setOffset(offset + PAGE_SIZE)}>
        {sfText("Ver más tiendas")}
      </button>}
    </div>}
  </section>;
}
