import { Fragment, useEffect, useState } from "react";
import api from "../../setupAxios";
import "./PosFleet.css";

const format = new Intl.DateTimeFormat("es-ES", { dateStyle: "short", timeStyle: "short" });
const zone = format.resolvedOptions().timeZone;
const pageSize = 25;
const icons = {
  alert: "M12 3 2 21h20L12 3z M12 9v5 M12 17v.4",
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

const guidance = {
  installation_timeout: ["Instalación sin confirmar", "Android no confirmó la instalación a tiempo. Revisa el instalador en el POS antes de reintentar."],
  installer_failed: ["Instalación detenida", "Revisa el aviso de Android y la versión instalada antes de reenviar el paquete."],
  update_connection_or_validation_failed: ["Fallo del actualizador", "Comprueba la conexión del terminal y la disponibilidad del paquete."],
  update_hash_mismatch: ["Paquete dañado", "Comprueba la integridad del paquete antes de distribuirlo de nuevo."],
  update_signer_mismatch: ["Firma incorrecta", "Revisa la firma del paquete antes de distribuirlo de nuevo."],
  update_storage_unavailable: ["Almacenamiento inaccesible", "Comprueba que el terminal pueda guardar la actualización."],
  insufficient_storage: ["Espacio insuficiente", "Libera espacio en el terminal."],
  battery_below_30: ["Batería baja", "Carga el terminal al menos al 30 %."],
  install_permission_required: ["Falta permiso de Android", "Autoriza a Volta para instalar actualizaciones en el terminal."],
  authorization_expired: ["Autorización caducada", "Elige de nuevo cuándo actualizar desde el POS."],
  update_failed: ["Falló la actualización", "Revisa el aviso en Actualizaciones del terminal."],
};

function Incident({ incident }) {
  const [title, next] = guidance[incident.reason] || guidance.update_failed;
  return <div className={incident.kind === "failure" ? "pf-issue" : "pf-issue pf-action"}>
    <Icon name="alert" />
    <div><strong>{title}</strong> · <Stamp value={incident.at} />
      <p>{incident.approvalExpired && "La autorización también caducó. "}{next}</p>
    </div>
  </div>;
}

function Connection({ device, observedAt }) {
  const minutes = Math.max(0, Math.floor((Date.parse(observedAt) - Date.parse(device.lastSeenAt)) / 60000));
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const age = days ? days + (days === 1 ? " día" : " días") : hours ? hours + " h" : minutes + " min";
  return <>
    <Stamp value={device.lastSeenAt} />
    {device.status === "AUTHORIZED" && <small className={device.recent ? "pf-recent" : "pf-offline"}>
      {device.recent ? "Reciente" : device.lastSeenAt ? "Sin señal desde hace " + age : "Sin primer contacto"}
    </small>}
  </>;
}

const filters = {
  all: ["Todos los terminales", () => true],
  pending: ["Actualización pendiente", d => d.update === "pending"],
  stale: ["Sin conexión reciente", d => d.status === "AUTHORIZED" && !d.recent],
  incidents: ["Incidencias de actualización", d => !!d.incident],
  failures: ["Errores de actualización", d => d.incident?.kind === "failure"],
  action: ["Requieren atención", d => d.incident?.kind === "action"],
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

  // Only watch while this panel is visible. Schedule after completion so a slow
  // request never overlaps a refresh, and leave the last snapshot on screen.
  useEffect(() => {
    if (loading || !data) return;
    const refresh = () => { if (!document.hidden) setRevision(r => r + 1); };
    const timer = window.setTimeout(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [loading, data]);

  const devices = data?.devices || [];
  const term = normalize(query.trim());
  const matches = devices.filter(d => filters[filter][1](d) &&
    normalize([d.name, d.model, d.partner, d.store, d.installedVersion, d.assignedVersion].join(" ")).includes(term));
  const priority = d => d.incident ? (d.incident.kind === "failure" ? 0 : 1) : filters.stale[1](d) ? 2 : 3;
  matches.sort((a, b) => priority(a) - priority(b));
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
      <div className="pf-metrics" role="group" aria-label="Resumen de la red">
        {[
          ["all", "terminal", "Terminales"],
          ["pending", "download", "Actualización pendiente"],
          ["stale", "clock", "Sin señal"],
          ["incidents", "alert", "Incidencias de actualización"],
        ].map(([key, icon, label]) => <button key={key} type="button" className={"pf-metric pf-" + icon}
          aria-pressed={filter === key} onClick={() => {
            setFilter(filter === key ? "all" : key); setQuery(""); setPage(0);
          }}>
          <span><Icon name={icon} /></span>{label}
          <strong>{devices.filter(filters[key][1]).length}</strong>
        </button>)}
      </div>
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
          <tbody>{rows.map(d => <Fragment key={d.id}><tr>
            <th scope="row">{d.name}
              {d.model && !d.name.includes(d.model) && <small>{d.model}</small>}
              {d.status !== "AUTHORIZED" && <small>{d.status === "REVOKED" ? "Revocado" : "Suspendido"}</small>}
            </th>
            <td data-label="Última sesión">{d.store || "Sin sesión registrada"}{d.partner && <small>{d.partner}</small>}</td>
            <td data-label="Instalada">{d.installedVersion || (d.installedCode != null ? "Código " + d.installedCode : "Sin informar")}
              {d.lastReportAt && <small>Informe <Stamp value={d.lastReportAt}/></small>}</td>
            <td data-label="Pendiente"><Update device={d}/>
              {d.lastCheckAt && <small>Consulta <Stamp value={d.lastCheckAt}/></small>}</td>
            <td data-label="Última conexión"><Connection device={d} observedAt={data.observedAt}/></td>
          </tr>
          {d.incident && <tr className="pf-issueRow" aria-label={"Incidencia de " + d.name}>
            <td colSpan={5}><Incident incident={d.incident}/></td>
          </tr>}
          </Fragment>)}</tbody>
        </table> : <p className="pf-empty" role="status">{devices.length ? "No hay coincidencias con estos filtros." : "Aún no hay terminales registrados."}</p>}
        {pages > 1 && <div className="pf-pages">
          <button type="button" disabled={!current} onClick={() => setPage(current - 1)}>Anterior</button>
          {current + 1} de {pages}
          <button type="button" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>Siguiente</button>
        </div>}
      </div>
      <p className="pf-note">Se actualiza cada minuto mientras el panel está visible. «Sin señal» indica que el terminal autorizado no ha contactado en {data.recentMinutes} minutos. La versión instalada es la última que informó el equipo.</p>
    </>}
  </section>;
}
