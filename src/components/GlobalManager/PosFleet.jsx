import { useEffect, useState } from "react";
import api from "../../setupAxios";
import "./PosFleet.css";

const format = new Intl.DateTimeFormat("es-ES", { dateStyle: "short", timeStyle: "short" });
const zone = format.resolvedOptions().timeZone;
const pageSize = 25;
const icons = {
  terminal: "M5 3h14v14H5z M3 21h18 M9 13h6",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2",
  download: "M12 3v12m-5-5 5 5 5-5 M4 15v5h16v-5",
  refresh: "M20 5v6h-6 M4 19v-6h6 M20 11a8 8 0 0 0-15-3 M4 13a8 8 0 0 0 15 3",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6",
};
function Icon({ name }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]} /></svg>;
}

function Stamp({ value }) {
  return value ? <time dateTime={value}>{format.format(new Date(value))}</time> : "Sin registro";
}

function Update({ device }) {
  if (device.status !== "AUTHORIZED") return "No disponible";
  if (device.update === "current") return <span className="pf-current">Al día</span>;
  if (device.update === "pending") return <span className="pf-pending"><Icon name="download" />{device.assignedVersion}</span>;
  if (device.update === "unknown") return <>Asignada {device.assignedVersion}<small>Instalación sin confirmar</small></>;
  return "Sin asignación";
}

const filters = {
  all: ["Todos los terminales", () => true],
  pending: ["Actualización pendiente", d => d.update === "pending"],
  stale: ["Sin conexión reciente", d => !d.recent],
  missing: ["Sin versión informada", d => d.installedCode == null],
  current: ["Al día", d => d.update === "current"],
};
const normalize = text => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export default function PosFleet() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setError("");
    api.get("/api/pos-fleet", { signal }).then(({ data: result }) => {
      if (signal.aborted) return;
      if (!Array.isArray(result?.devices)) throw new Error();
      setData(result);
    }).catch(err => {
      if (signal.aborted) return;
      if ([401, 403, 404].includes(err.response?.status)) setData(null);
      setError(err.response?.status === 404 ? "Red de POS aún no está disponible en este servidor."
        : err.response?.status === 403 ? "Se requiere acceso de administración global."
        : "No se pudo consultar la red de POS. Vuelve a intentarlo.");
    }).finally(() => { if (!signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision]);

  const devices = data?.devices || [];
  const term = normalize(query.trim());
  const matches = devices.filter(d => filters[filter][1](d) &&
    normalize([d.name, d.model, d.partner, d.store, d.installedVersion, d.assignedVersion].join(" ")).includes(term));
  const pages = Math.ceil(matches.length / pageSize);
  const current = Math.min(page, Math.max(0, pages - 1));
  const rows = matches.slice(current * pageSize, (current + 1) * pageSize);

  return <section className="gm-fleet" aria-labelledby="pf-title">
    <header>
      <div><h2 id="pf-title">Red de POS</h2>
        <p>Terminales registrados en Volta · Horas de {zone}</p></div>
      <div className="pf-refresh">
        {data && <small>Última consulta<br/><Stamp value={data.observedAt} /></small>}
        <button type="button" disabled={loading} onClick={() => setRevision(r => r + 1)}>
          <Icon name="refresh" />{loading ? "Consultando…" : "Actualizar datos"}
        </button>
      </div>
    </header>
    {error && <p role="alert">{error}{data && " Se muestran los últimos datos disponibles."}</p>}
    {data && <>
      <dl>
        {[
          ["terminal", "Terminales", devices.length],
          ["download", "Actualización pendiente", devices.filter(filters.pending[1]).length],
          ["clock", "Sin conexión reciente", devices.filter(filters.stale[1]).length],
        ].map(([icon, label, count]) => <div key={icon}>
          <dt><span><Icon name={icon} /></span>{label}</dt><dd>{count}</dd>
        </div>)}
      </dl>
      <div className="pf-panel">
        <div className="pf-tools">
          <label><Icon name="search" /><input type="search" aria-label="Buscar terminal, negocio o sucursal"
            placeholder="Terminal, negocio o sucursal" value={query} onChange={e => { setQuery(e.target.value); setPage(0); }}/></label>
          <select aria-label="Filtrar terminales" value={filter} onChange={e => { setFilter(e.target.value); setPage(0); }}>
            {Object.entries(filters).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        {rows.length ? <table aria-label="Versiones y conexión de los terminales">
          <thead><tr><th>Terminal</th><th>Última sesión</th><th>Instalada</th><th>Pendiente</th><th>Última conexión</th></tr></thead>
          <tbody>{rows.map(d => <tr key={d.id}>
            <th scope="row">{d.name}
              {d.model && !d.name.includes(d.model) && <small>{d.model}</small>}
              {d.status !== "AUTHORIZED" && <small>{d.status === "REVOKED" ? "Revocado" : "Suspendido"}</small>}
            </th>
            <td data-label="Última sesión">{d.store || "Sin sesión registrada"}{d.partner && <small>{d.partner}</small>}</td>
            <td data-label="Instalada">{d.installedVersion || (d.installedCode != null ? "Código " + d.installedCode : "Sin informar")}
              {d.lastReportAt && <small>Informe <Stamp value={d.lastReportAt}/></small>}</td>
            <td data-label="Pendiente"><Update device={d}/></td>
            <td data-label="Última conexión"><Stamp value={d.lastSeenAt}/>
              <small className={d.recent ? "pf-recent" : ""}>{d.recent ? "Reciente" : "Sin conexión reciente"}</small></td>
          </tr>)}</tbody>
        </table> : <p className="pf-empty" role="status">{devices.length ? "No hay coincidencias con estos filtros." : "Aún no hay terminales registrados."}</p>}
        {pages > 1 && <div className="pf-pages">
          <button type="button" disabled={!current} onClick={() => setPage(current - 1)}>Anterior</button>
          {current + 1} de {pages}
          <button type="button" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>Siguiente</button>
        </div>}
      </div>
      <p className="pf-note">La versión instalada es la última que comunicó el equipo. La conexión se considera reciente si hubo actividad en los últimos {data.recentMinutes} minutos.</p>
    </>}
  </section>;
}
