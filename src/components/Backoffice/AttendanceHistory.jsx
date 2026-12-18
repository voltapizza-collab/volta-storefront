import { useEffect, useRef, useState } from 'react';
import api from '../../setupAxios';
import Shift from './AttendanceShift';

const duration = (m) => Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : '');
function initialFilters(zone) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const last = new Date(Date.UTC(Number(p.year), Number(p.month), 0)).getUTCDate();
  return { from: `${p.year}-${p.month}-01`, to: `${p.year}-${p.month}-${last}` };
}
const messageOf = (err) => err.response?.data?.error || 'No se pudo completar la operación.';

function Stamp({ at, zone }) {
  if (!at) return <span>Pendiente</span>;
  const date = new Date(at);
  const day = date.toLocaleDateString('es', { timeZone: zone, day: '2-digit', month: '2-digit', year: 'numeric' });
  const time = date.toLocaleTimeString('es', { timeZone: zone, hour: '2-digit', minute: '2-digit' });
  return <time className="staff-stamp" dateTime={date.toISOString()}>{day} {time}</time>;
}

function IncidentModal({ base, worker, onClose }) {
  const dialog = useRef(null);
  const [rows, setRows] = useState([]), [cursor, setCursor] = useState(null);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => { const element = dialog.current; element.showModal(); return () => element.close(); }, []);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    api.get(base + '/incidents', { params: { workerId: worker.id }, signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) { setRows(data.items); setCursor(data.next); }
    }).catch((e) => { if (!controller.signal.aborted) setError(messageOf(e)); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [base, worker.id, refresh]);
  async function action(fn) {
    if (busy) return false;
    setBusy(true); setError('');
    try { await fn(); return true; } catch (e) { setError(messageOf(e)); return false; } finally { setBusy(false); }
  }
  return <dialog ref={dialog} className="staff-incidents-dialog" aria-labelledby="staff-incidents-title" onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}>
    <header><h3 id="staff-incidents-title">Incidencias · {worker.name}</h3><button type="button" disabled={busy} aria-label="Cerrar incidencias" onClick={onClose}>×</button></header>
    {error && <p role="alert" className="staff-error">{error}</p>}
    {loading && <p role="status">Cargando incidencias…</p>}
    {!loading && !error && !rows.length && <p>No hay incidencias pendientes.</p>}
    {!loading && rows.map((row) => <Shift key={row.id} row={row} busy={busy} review={(payload) => action(async () => {
      await api.post(base + '/shifts/' + row.id + '/reviews', payload); setRefresh((v) => v + 1);
    })} save={(payload) => action(async () => {
      await api.post(base + '/shifts/' + row.id + '/adjustments', payload); setRefresh((v) => v + 1);
    })} />)}
    {cursor && <button type="button" disabled={busy || loading} onClick={() => action(async () => {
      const { data } = await api.get(base + '/incidents', { params: { workerId: worker.id, before: cursor } });
      setRows((current) => [...current, ...data.items]); setCursor(data.next);
    })}>Ver más incidencias</button>}
  </dialog>;
}

function PersonHistory({ base, worker, zone, onBack }) {
  const [draft, setDraft] = useState(() => initialFilters(zone));
  const [filters, setFilters] = useState(draft);
  const [rows, setRows] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const params = { ...filters, workerId: worker.id };
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(''); setRows([]); setCursor(null);
    api.get(base + '/shifts', { params: { ...filters, workerId: worker.id }, signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) { setRows(data.items); setCursor(data.next); }
    }).catch((e) => { if (!controller.signal.aborted) setError(messageOf(e)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [base, worker.id, filters]);
  async function action(fn) {
    if (busy) return false;
    setBusy(true); setError('');
    try { await fn(); return true; } catch (e) { setError(messageOf(e)); return false; } finally { setBusy(false); }
  }
  async function download() {
    const response = await api.get(base + '/export', { params, responseType: 'blob' });
    const href = URL.createObjectURL(response.data), link = document.createElement('a');
    link.href = href; link.download = `fichajes-persona-${worker.id}-${filters.from}-${filters.to}.csv`; link.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
  const change = (key) => (e) => setDraft({ ...draft, [key]: e.target.value });
  return <div className="staff-person-history">
    <button type="button" className="staff-back" disabled={busy} onClick={onBack}>Volver al personal</button>
    <h3>Fichajes de {worker.name}</h3>
    <form className="staff-simple-filters" onSubmit={(e) => { e.preventDefault(); setFilters({ ...draft }); }}>
      <label>Desde<input type="date" required value={draft.from} onChange={change('from')} disabled={busy} /></label>
      <label>Hasta<input type="date" required min={draft.from} value={draft.to} onChange={change('to')} disabled={busy} /></label>
      <button type="submit" disabled={busy}>Aplicar</button>
      <button type="button" disabled={busy || loading} onClick={() => action(download)}>Descargar</button>
    </form>
    {error && <p className="staff-error" role="alert">{error}</p>}
    {loading && <p role="status">Cargando fichajes…</p>}
    {!loading && !error && !rows.length && <p className="staff-empty">Sin fichajes para estos filtros.</p>}
    {rows.length > 0 && <div className="staff-roster-scroll"><table className="staff-punch-table" aria-label="Entradas y salidas">
      <thead><tr><th>Entrada</th><th>Salida</th><th>Horas</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.id}>
        <td><Stamp at={row.enteredAt} zone={row.zone} /></td>
        <td>
          {row.exitedAt ? <Stamp at={row.exitedAt} zone={row.zone} />
            : row.effectiveEnd ? <><Stamp at={row.effectiveEnd} zone={row.zone} /><small className="staff-time-note">Salida regularizada</small></>
            : row.flaggedAt ? <>Cierre provisional<small className="staff-time-note">Desde el <Stamp at={row.flaggedAt} zone={row.zone} /> · Falta confirmar la salida en incidencias</small></>
            : <>Pendiente{row.dueAt && <small className="staff-time-note">Cierre provisional previsto el <Stamp at={row.dueAt} zone={row.zone} /></small>}</>}
        </td>
        <td>{row.recordedMinutes == null ? '—' : duration(row.recordedMinutes)}{row.exitedAt && !row.effectiveEnd && <small className="staff-time-note">{row.exitReview?.status === 'REJECTED' ? 'Salida rechazada' : 'Pendiente de revisión'}</small>}{row.effectiveEnd && row.effectiveEnd !== row.exitedAt && <small className="staff-time-note">Regularizadas: {duration(row.workedMinutes)}</small>}</td>
      </tr>)}</tbody>
    </table></div>}
    {cursor && <button type="button" disabled={busy || loading} onClick={() => action(async () => {
      const { data } = await api.get(base + '/shifts', { params: { ...params, before: cursor } });
      setRows((current) => [...current, ...data.items]); setCursor(data.next);
    })}>Ver más fichajes</button>}
  </div>;
}

export default function AttendanceHistory({ store }) {
  const base = '/api/staff/' + store.id;
  const [workers, setWorkers] = useState([]), [zone, setZone] = useState('');
  const [selected, setSelected] = useState(null), [cursor, setCursor] = useState(null);
  const [incidentWorker, setIncidentWorker] = useState(null);
  const [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [prefix, setPrefix] = useState(''), [query, setQuery] = useState(''), [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError(''); setWorkers([]); setCursor(null);
    api.post(base + '/workers/search', { prefix: query, company: false, incidents: true }, { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) { setWorkers(data.workers); setCursor(data.next); setZone(data.zone); }
    }).catch((e) => { if (!controller.signal.aborted) setError(messageOf(e)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [base, query, refresh]);
  if (selected) return <PersonHistory key={selected.id} base={base} worker={selected} zone={zone} onBack={() => setSelected(null)} />;
  return <div className="staff-history-directory">
    {incidentWorker && <IncidentModal base={base} worker={incidentWorker} onClose={() => { setIncidentWorker(null); setRefresh((v) => v + 1); }} />}
    <form className="staff-search-row" onSubmit={(e) => { e.preventDefault(); setQuery(prefix.trim()); setRefresh((v) => v + 1); }}>
      <label>Buscar persona para consultar<input maxLength={120} value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="Buscar por nombre" /></label><button disabled={loading}>Buscar</button>
    </form>
    {error && <p className="staff-error" role="alert">{error} <button type="button" onClick={() => setRefresh((v) => v + 1)}>Reintentar</button></p>}
    {loading && <p role="status">Cargando personal…</p>}
    {!loading && !error && !workers.length && <p className="staff-empty">No hay personas para esta búsqueda.</p>}
    {workers.length > 0 && <div className="staff-roster-scroll"><table className="staff-history-roster" aria-label="Personal y fichajes">
      <thead><tr><th>Nombre</th><th>Correo</th><th>Incidencias</th><th>Ver</th></tr></thead>
      <tbody>{workers.map((worker) => <tr key={worker.id}><th scope="row">{worker.name}{!worker.assignment?.active && <small className="staff-roster-state">Baja en esta tienda</small>}</th><td>{worker.email || '—'}</td><td>{worker.incidentCount > 0 ? <button className="staff-incident-badge" type="button" aria-label={'Ver incidencias de ' + worker.name + ': ' + worker.incidentCount} onClick={() => setIncidentWorker(worker)}>Ver incidencias <span>{worker.incidentCount}</span></button> : <span className="staff-clear">Sin incidencias</span>}</td><td><button className="staff-eye" type="button" aria-label={'Ver fichajes de ' + worker.name} title="Ver fichajes e incidencias" onClick={() => setSelected(worker)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>
      </button></td></tr>)}</tbody>
    </table></div>}
    {cursor && <button type="button" disabled={loading} onClick={async () => {
      setLoading(true); setError('');
      try { const { data } = await api.post(base + '/workers/search', { prefix: query, company: false, incidents: true, after: cursor }); setWorkers((current) => [...current, ...data.workers]); setCursor(data.next); } catch (e) { setError(messageOf(e)); } finally { setLoading(false); }
    }}>Ver más personas</button>}
  </div>;
}
