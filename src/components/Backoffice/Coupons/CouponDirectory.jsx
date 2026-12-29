import { RenewButton, OfferStatus, useRenewalVersion } from "./OfferRenewals";
import { useEffect, useState } from "react";
import api from "../../../setupAxios";

const dateField = value => value ? value.slice(0, 16) : "";
const clock = value => value == null ? "" : [Math.floor(value / 60), value % 60].map(n => String(n).padStart(2, "0")).join(":");
const minutes = value => value ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : null;
const stateLabel = row => row.status === "USED" ? "Canjeado" : row.status === "EXPIRED" ? "Vencido" :
  row.status !== "ACTIVE" ? "Inactivo" : row.visibility !== "PUBLIC" ? "Privado" : row.editable ? "Público" : "Reservado";

function EditCoupon({ row, partnerId, done, cancel }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const percent = row.type === "FIXED_PERCENT";
  const fixed = percent || row.type === "FIXED_AMOUNT";
  const original = {
    value: fixed ? String(percent ? row.percent : row.amount) : "",
    activeFrom: dateField(row.activeFrom), expiresAt: dateField(row.expiresAt),
    start: clock(row.windowStart), end: clock(row.windowEnd === 1440 ? 0 : row.windowEnd),
  };
  const submit = async event => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const changes = {};
    if (fixed && Number(form.value) !== Number(original.value)) changes.value = Number(form.value);
    for (const key of ["activeFrom", "expiresAt"]) {
      if (form[key] !== original[key]) changes[key] = form[key] ? form[key] + ":00.000Z" : null;
    }
    if (form.start !== original.start || form.end !== original.end) {
      if (Boolean(form.start) !== Boolean(form.end) || (form.start && form.start === form.end)) {
        setError("Indica dos horas distintas o deja ambos campos vacíos."); return;
      }
      changes.windowStart = minutes(form.start);
      changes.windowEnd = minutes(form.end);
    }
    if (!Object.keys(changes).length) { setError("No has cambiado ningún campo."); return; }
    setBusy(true);
    try {
      await api.patch("/api/coupons/manage", { partnerId, id:row.id, revision:row.revision, ...changes });
      done();
    } catch (requestError) {
      setError(requestError.response?.status === 409 ? "El cupón ha cambiado o ya está reservado. Actualiza la lista." :
        "No se pudo guardar. Revisa el descuento y las fechas.");
      setBusy(false);
    }
  };
  return <form className="cp-card cp-form" onSubmit={submit}>
    <h3>Editar cupón · {row.code}</h3>
    <p>Los cambios afectan solo a este código. Se conservan el público, los días activos y las zonas.</p>
    <div className="cp-formGrid">
      {fixed && <label className="cp-field">{percent ? "Descuento (%)" : "Importe fijo"}
        <input name="value" type="number" min={percent ? 1 : 0.01} max={percent ? 90 : 99999999.99}
          step={percent ? 1 : 0.01} defaultValue={original.value} required />
      </label>}
      <label className="cp-field">Activo desde<input name="activeFrom" type="datetime-local" defaultValue={original.activeFrom} /></label>
      <label className="cp-field">Vence<input name="expiresAt" type="datetime-local" defaultValue={original.expiresAt} /></label>
      <label className="cp-field">Hora de inicio<input name="start" type="time" defaultValue={original.start} /></label>
      <label className="cp-field">Hora de fin<input name="end" type="time" defaultValue={original.end} /></label>
    </div>
    {error && <p role="alert">{error}</p>}
    <div className="cp-actions"><button type="button" className="cp-pill" disabled={busy} onClick={cancel}>Cancelar</button>
      <button className="cp-primaryBtn" type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar cambios"}</button></div>
  </form>;
}

export default function CouponDirectory({ partnerId, pool, onClose, onSaved }) {
  const renewalVersion = useRenewalVersion();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [data, setData] = useState(null);
  const [edit, setEdit] = useState(null);
  const [feedback, setFeedback] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let current = true;
    const params = new URLSearchParams({ partnerId, page, search });
    if (pool) {
      params.set("type", pool.type);
      params.set("key", pool.key);
      if (pool.gameId) params.set("gameId",pool.gameId);
    }
    setData(null);
    api.get("/api/coupons/manage?" + params.toString()).then(response => {
      if (current) setData(response.data?.ok ? response.data : { error:true });
    }).catch(() => { if (current) setData({error:true}); });
    return () => { current = false; };
  },[partnerId, page, search, pool, refresh, renewalVersion]);

  if (edit) return <EditCoupon row={edit} partnerId={partnerId} cancel={() => setEdit(null)} done={() => {
    window.dispatchEvent(new Event("volta:offer-created")); setEdit(null); setFeedback("Cambios guardados."); setRefresh(n => n+1); onSaved?.();
  }} />;
  return <section className="op-block">
    <div className="op-heading">
      <h3>{pool ? "Cupones de " + pool.title : "Cupones existentes"}</h3>
      {onClose && <button type="button" onClick={onClose}>Volver a la galería</button>}
    </div>
    <p>Solo se pueden modificar los cupones públicos sin asignar, canjear ni reservar.</p>
    <form className="op-search" onSubmit={event => {
      event.preventDefault(); setSearch(event.currentTarget.elements.query.value.trim());
      setPage(1); setFeedback(""); setRefresh(n => n+1);
    }}>
      <input type="search" aria-label="Buscar por código o número" placeholder="Código o número del cupón" name="query" defaultValue={search} />
      <button type="submit">Buscar</button>
    </form>
    {feedback && <p role="status">{feedback}</p>}
    {!data ? <p role="status">Cargando cupones…</p> : data.error ?
      <p role="alert">No se pudo cargar la lista. <button type="button" onClick={() => setRefresh(n => n+1)}>Reintentar</button></p> : <>
      {!data.items.length ? <p>No hay cupones para esta búsqueda.</p> : <div className="op-table"><table>
        <thead><tr><th>Código</th><th>Descuento</th><th>Estado</th><th>Vence</th><th>Acción</th></tr></thead>
        <tbody>{data.items.map(row => <tr key={row.id}><th scope="row">#{row.id} · {row.code}</th><td>{row.title}</td>
          <td><OfferStatus row={row}>{stateLabel(row)}</OfferStatus></td><td>{row.expiresAt ? new Date(row.expiresAt).toLocaleString("es-ES",{dateStyle:"short",timeStyle:"short"}) : "Sin fecha"}</td>
          <td><RenewButton row={row}/>{row.editable ? <button type="button" onClick={() => setEdit(row)}>Editar</button> : "Solo lectura"}</td>
        </tr>)}</tbody>
      </table></div>}
      <div className="op-heading"><button type="button" disabled={page === 1} onClick={() => setPage(n => n-1)}>Anterior</button>
        <span>Página {page} · {data.total} cupones</span>
        <button type="button" disabled={page * data.size >= data.total} onClick={() => setPage(n => n+1)}>Siguiente</button></div>
    </>}
  </section>;
}
