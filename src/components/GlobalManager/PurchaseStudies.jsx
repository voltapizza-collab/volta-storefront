import { useEffect, useState } from "react";
import api from "../../setupAxios";
import { funnelCopy } from "./funnelCopy";
import StudyComparison, { cartExport, changeLabels, originLabels, selectorLabels, sourceLabels, optionLabel } from "./StudyComparison";
import "./PurchaseStudies.css";

const url = "/api/storefront-studies";
const returns = {return_product:"Desde producto", return_cart:"Desde carrito", return_contact:"Desde contacto"};
const labels = {...funnelCopy("es"), ...returns};
const actionLabels = {...labels, cart:"Carrito sin aviso", submit:"Intentos de envío"};
const date = (value, zone) => new Date(value).toLocaleString("es-ES", {
  timeZone: zone, dateStyle: "short", timeStyle: "short",
});
const number = n => n.toLocaleString("es-ES");
const storeName = (partner, id) => !id ? "Todas las sucursales" :
  partner.stores.find(s => s.id === id)?.storeName || "Sucursal " + id;

export default function PurchaseStudies() {
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, refresh] = useState(0);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    api.get(url, { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setList(data);
    }, (error) => {
      if (!controller.signal.aborted) {
        setList(null);
        setError([403, 404].includes(error?.response?.status)
          ? "Estudios de compra aún no está disponible en este servidor."
          : "No se pudo consultar el estado. Actualiza para comprobarlo.");
      }
    }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [revision]);

  const active = list?.studies.find(s => !s.stoppedAt && s.endsAt > list.now);
  useEffect(() => {
    if (!active) return undefined;
    const timer = setTimeout(() => refresh(n => n + 1),
      Math.min(2147483647, Date.parse(active.endsAt) - Date.parse(list.now) + 200));
    return () => clearTimeout(timer);
  }, [active, list]);

  async function change(body) {
    setBusy(true);
    setError("");
    try {
      const result = await api.post(active ? url + "/" + active.id + "/stop" : url,
        body);
      setSelected(active?.id || result.data.id);
    } catch (e) {
      setError(e.response?.status === 409 ? "El estado ya cambió. Comprueba el estudio actual." :
        "No se pudo confirmar el cambio. Revisa el estado antes de repetirlo.");
    } finally { refresh(n => n + 1); }
  }
  const study = list?.studies.find(s => s.id === selected) || list?.studies[0];
  return <section className="gm-studies">
    <div className="studies-head">
      <div><h2>Estudios de compra</h2><p>Volta · Actividad por pantalla y recorridos con consentimiento</p></div>
      <button disabled={busy} onClick={() => { setError(""); refresh(n => n + 1); }}>Actualizar</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">Comprobando estado…</p>}
    {list && <div className="study-card">
      <Control key={active?.id || 0} {...{active, list, busy, change}} />
    </div>}
    {list && (study ? <div className="study-card">
      <h3>Informe por periodo</h3>
      <label>Estudio
        <select value={study.id} onChange={e => setSelected(Number(e.target.value))}>
          {list.studies.map(s => <option key={s.id} value={s.id}>
            #{s.id} · {date(s.startsAt,list.zone)}
            {active?.id === s.id ? " · En curso" : s.stoppedAt ? " · Detenido" : " · Finalizado"}
          </option>)}
        </select>
      </label>
      <Report key={study.id} study={study} partners={list.partners} revision={list.now} />
    </div> : <div className="study-card">Aún no hay estudios. Elige la duración y activa la medición para empezar.</div>)}
  </section>;
}

function Control({active, list, busy, change}) {
  const [days, duration] = useState("14");
  return <>
    <div className="studies-head">
      <div><h3>Medición general</h3>
        <p>{active ? "En curso · Fin automático el " + date(active.endsAt, list.zone) + " (" + list.zone + ")" :
          "Todas las pizzerías activas y sus sucursales. Se excluyen la demostración y los enlaces de prueba."}</p>
      </div>
      {!active && <label>Duración<select value={days} disabled={busy} onChange={e=>duration(e.target.value)}>
        {list.durations.map(n=><option key={n} value={n}>{n === 1 ? "24 horas" : n + " días"}</option>)}
      </select></label>}
      <button type="button" className="study-switch" role="switch" aria-checked={!!active}
        aria-label="Medición general" disabled={busy} onClick={() => change(active ? {} : {days:Number(days)})}>
        <i />{active ? "Detener estudio" : "Activar estudio"}
      </button>
    </div>
    <small>El interruptor controla los totales diarios de Volta. Los recorridos detallados siguen siendo opcionales y se cuentan por negocio. El historial se conserva hasta 63 días desde el inicio.</small>
    <details><summary>Probar una tienda sin participar en la medición</summary>
      {list.partners.map(p => <a key={p.id} target="_blank" rel="noreferrer" href={"/" + encodeURIComponent(p.slug) + "?volta_qa=1"}>{p.name} ↗</a>)}
    </details>
  </>;
}

function Report({study, partners, revision}) {
  const [filters, set] = useState({});
  const [attempt, retry] = useState(0);
  const [result, receive] = useState(null);
  const partner = partners.find(p => p.id === Number(filters.partnerId));
  const query = JSON.stringify(filters);
  const key = query + revision + attempt;
  const data = result?.key === key ? result.data : null;
  useEffect(() => {
    const controller = new AbortController();
    api.get(url + "/" + study.id + "/report", {params:JSON.parse(query),signal:controller.signal})
      .then(({data}) => { if (!controller.signal.aborted) receive({key,data}); },
        () => { if (!controller.signal.aborted) receive({key,data:{error:true}}); });
    return () => controller.abort();
  }, [key,query,study.id]);
  const filter = name => e => {
    const next = {...filters};
    if (name === "partnerId") delete next.storeId;
    if (e.target.value) next[name] = e.target.value;
    else delete next[name];
    set(next);
  };
  if (!data) return <p role="status">Cargando informe…</p>;
  if (data.error) return <p role="alert">No se pudo consultar el informe. <button onClick={()=>{set({});retry(n => n + 1);}}>Quitar filtros</button></p>;
  const c = data.consented;
  const totals = {}, patterns = new Map(), back = {};
  for (const row of data.daily) {
    const {step} = row;
    if (changeLabels[step] || selectorLabels[step] || (row.cartContext && !labels[step])) continue;
    if (row.reason) {
      const key = step + "/" + row.reason;
      const pattern = patterns.get(key) || {key, step, reason:row.reason, days:new Set(), total:0};
      pattern.days.add(row.localDay);
      pattern.total += row.total;
      patterns.set(key, pattern);
    } else if (returns[step]) {
      back[step] = (back[step] || 0) + row.total;
    } else {
      totals[step] = (totals[step] || 0) + row.total;
    }
  }
  const blocks = [...patterns.values()].sort((a,b) => b.days.size - a.days.size || b.total - a.total);
  const max = Math.max(1,...Object.values(totals));
  const rows = data.steps.filter(step=>totals[step]);
  return <>
    <div className="study-fields">
      <label>Desde<input type="date" min={data.firstDay} max={data.to} value={data.from} onChange={filter("from")} /></label>
      <label>Hasta<input type="date" min={data.from} max={data.lastDay} value={data.to} onChange={filter("to")} /></label>
      <label>Pizzería<select value={filters.partnerId || ""} onChange={filter("partnerId")}>
        <option value="">Todas las pizzerías</option>
        {partners.map(p=><option key={p.id} value={p.id}>{p.name} · /{p.slug}</option>)}
      </select></label>
      {partner && <label>Sucursal del informe<select value={filters.storeId || ""} onChange={filter("storeId")}>
        <option value="">Todas</option>
        {partner.stores.map(s=><option key={s.id} value={s.id}>{s.storeName}</option>)}
      </select></label>}
      <label>Modalidad<select value={filters.mode || ""} onChange={filter("mode")}>
        <option value="">Todas</option><option value="pickup">Recogida</option><option value="delivery">Reparto</option>
      </select></label>
    </div>
    <div className="studies-head"><small>{date(data.start,data.zone)} — {date(data.cutoff,data.zone)} · {data.zone}</small>
      <button onClick={()=>download(data,partner,study,filters)}>Descargar CSV</button></div>
    <div className="study-stats">
      <div>Aperturas de carta<b>{number(totals.menu || 0)}</b></div>
      <div>Añadidos<b>{number(totals.added || 0)}</b></div>
      <div>Carrito sin aviso<b>{number(totals.cart || 0)}</b></div>
      <div>Pedidos web confirmados<b>{number(data.orders)}</b></div>
    </div>
    <small>Los pedidos se cuentan aparte, según su fecha de creación. Las acciones no se vinculan a esos pedidos.</small>
    <PaymentRecovery stats={data.recovery} />
    <StudyComparison data={data} mode={filters.mode} />
    <div className="study-columns">
      <div><h3>Acciones por pantalla</h3>
        <p>Las barras excluyen los avisos y las vueltas a la carta. Una persona puede repetir acciones. La diferencia entre barras no indica abandono.</p>
        {!rows.length && <p>No hay acciones para mostrar en las barras.</p>}
        {rows.map(k=><div key={k} className="study-bar"><span>{actionLabels[k]}</span>
          <div><i style={{width:100*totals[k]/max+"%"}} /></div><b>{number(totals[k])}</b></div>)}
        <h4>Vueltas a la carta</h4>
        {Object.keys(returns).map(k=><div className="studies-head" key={k}>{returns[k]}<b>{number(back[k] || 0)}</b></div>)}
        <h4>Bloqueos por pantalla</h4>
        <p>Primero se muestran los que aparecen en más días del periodo. Un aviso puede resolverse durante la compra.</p>
        {!blocks.length ? <p>Sin bloqueos registrados.</p> :
          <table className="study-blocks" aria-label="Bloqueos por pantalla">
            <thead><tr><th>Paso y motivo</th><th>Días</th><th>Veces</th></tr></thead>
            <tbody>{blocks.map(({key,step,reason,days,total}) =>
              <tr key={key}><th scope="row">{labels[step]}<small>{reason === "minimum" ? "Pedido mínimo" : labels[reason]}</small></th>
                <td>{number(days.size)}</td><td>{number(total)}</td></tr>)}</tbody>
          </table>}
      </div>
      <div className="study-path"><h3>Recorridos con permiso</h3>
        <p>Solo recorridos iniciados en el intervalo, según su estado al cierre del periodo. Los totales de acciones incluyen también a quienes colaboran.</p>
        {!c.journeys ? <strong>Sin recorridos medidos</strong> : <>
          <dl>{["journeys","converted","exits","active","pending","unavailable","switched"].map(k=>
            <div className="studies-head" key={k}><dt>{labels[k]}</dt><dd>{number(c[k])}</dd></div>)}</dl>
          <h4>Último paso antes de salir</h4>
          {!c.exits && <p>Sin salidas estimadas.</p>}
          {Object.entries(c.steps).filter(([,v])=>v.exits).sort((a,b)=>b[1].exits-a[1].exits).map(([k,v])=>
            <div className="studies-head" key={k}>{labels[k]}<b>{v.exits} de {v.eligible}</b></div>)}
          <small>Salidas tras 30 minutos de inactividad entre los recorridos evaluables de cada paso. El último paso no explica el motivo.</small>
        </>}
      </div>
    </div>
  </>;
}

const recoveryLabels = {
  interrupted: "Compras interrumpidas", resumed: "Reanudaciones aceptadas",
  stripe: "Recuperadas en Stripe", sameSession: "En la misma sesión", newSession: "En una nueva sesión",
  cash: "Confirmadas en efectivo", mature: "Con 24 h completas", matureStripe: "Recuperadas en Stripe con 24 h completas",
  unresolved: "Sin confirmación en 24 h", incomplete: "Con menos de 24 h de seguimiento", rate: "Tasa de recuperación en Stripe (%)",
};

const retryLabels = {
  retried: "Compras con reintento", same: "Mismo método", changed: "Con cambio de método",
  unknown: "Método sin determinar", stripeRetries: "Reintentos observados en Stripe", newSessions: "Nuevas sesiones de Stripe",
  recoveredAfterChange: "Recuperadas en Stripe tras cambiar",
  resumedUnconfirmed: "Reanudadas sin confirmar en 24 h",
  failureObserved: "Con fallo de pago observado", recoveredAfterFailure: "Recuperadas en Stripe tras un fallo",
  expired: "Con sesión vencida o cerrada", unknownCause: "Causa desconocida",
};
const methods = { card:"Tarjeta", klarna:"Klarna", cash:"Efectivo", unknown:"Desconocido" };
const outcomes = { stripe:"Stripe", cash:"Efectivo", unresolved:"Sin confirmar", pending:"En curso" };
const pathTitle = p => methods[p.from] + " → " + methods[p.to] +
  (p.kind === "changed" && p.from === p.to ? " (con cambio intermedio)" :
    p.kind === "unknown" && p.from === p.to && p.from !== "unknown" ? " (secuencia incompleta)" : "");

function PaymentRetries({stats}) {
  const r = stats.retries;
  if (!r) return null;
  return <div className="study-retries">
    <h4>Reintentos y cambios de método</h4>
    <div className="study-options">{["retried","same","changed","unknown"].map(k =>
      <div key={k}><b>{number(r[k])}</b>{retryLabels[k]}</div>)}</div>
    {r.paths.length > 0 && <>
      <div className="study-selector-table">
        <table className="study-blocks" aria-label="Resultado por método solicitado">
          <thead><tr><th scope="col">Primer método → último</th>
            {Object.entries(outcomes).map(([k,label])=><th key={k} scope="col">{label}</th>)}</tr></thead>
          <tbody>{r.paths.map(p=><tr key={[p.from,p.to,p.kind].join(":")}>
            <th scope="row">{pathTitle(p)}<small>{number(p.purchases)} {p.purchases === 1 ? "compra" : "compras"}</small></th>
            {Object.entries(outcomes).map(([k,label])=><td key={k} data-title={label}>{number(p[k])}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
      <small>«Sin confirmar» indica 24 h sin confirmación. «En curso» indica que faltan horas de seguimiento y aún no hay confirmación.</small>
    </>}
    <dl>{["stripeRetries","newSessions","resumedUnconfirmed","recoveredAfterChange","recoveredAfterFailure","failureObserved","unknownCause","expired"].map(k =>
      <div key={k}><dt>{retryLabels[k]}</dt><dd>{number(r[k])}</dd></div>)}</dl>
    <small>Una compra puede tener varias sesiones. Una sesión cerrada o vencida también puede tener un fallo. Sin evidencia del fallo, la causa figura como desconocida.</small>
  </div>;
}

function PaymentRecovery({stats}) {
  if (!stats) return <p role="status">La medición de recuperación en Stripe aún no está disponible en este servidor.</p>;
  const { interrupted, mature, rate } = stats;
  return <section className="study-recovery" aria-label="Recuperación en Stripe">
    <div className="studies-head">
      <h3>Recuperación en Stripe</h3>
      <span>Primeras {stats.windowHours} h</span>
    </div>
    {!interrupted ? <p>Sin interrupciones registradas en este periodo. Solo se miden compras nuevas con el estudio activo.</p> :
      <>
        <div className="recovery-summary">
          <div>
            <strong>{number(stats.stripe)} <span>de {number(interrupted)}</span></strong>
            <b>Compras recuperadas en Stripe</b>
            <p>{number(stats.sameSession)} en la misma sesión · {number(stats.newSession)} en una nueva</p>
          </div>
          <div>
            <strong>{rate == null ? "—" : number(rate) + " %"}</strong>
            <b>Tasa de recuperación en Stripe</b>
            {mature ? <>
              <div className="recovery-meter" aria-hidden="true"><i style={{width:rate+"%"}} /></div>
              <p>{number(stats.matureStripe)} de {number(mature)} con 24 h completas</p>
            </> : <p>Aún no hay compras con 24 h completas de seguimiento.</p>}
          </div>
        </div>
        <dl>{["resumed","cash","unresolved","incomplete"].map(k =>
          <div key={k}><dt>{recoveryLabels[k]}</dt><dd>{number(stats[k])}</dd></div>)}</dl>
        <PaymentRetries stats={stats} />
      </>}
    <details><summary>Cómo se cuentan las compras</summary>
      <p>Se cuenta una vez cada compra al retomar o cerrar una sesión, o cuando Stripe comunica que ha vencido o fallado. Una consulta de estado o un pago pendiente por sí solos no cuentan.</p>
      {stats.retries && <>
        <p>Contamos una compra con reintento si se reanuda el pago, se abre otra sesión enlazada o se confirma en efectivo. Para los reintentos en Stripe se suma cada sesión nueva enlazada y la primera reanudación aceptada por sesión. Volta no ve cada intento dentro de Stripe.</p>
        <p>Se compara el método solicitado en Volta. Otra tarjeta sigue siendo tarjeta. Volver al método inicial tras probar otro también cuenta como cambio. Recuperar la compra después de cambiar no demuestra que el cambio causara el pago.</p>
        <p>Los fallos se cuentan cuando Stripe los comunica. Los registros anteriores pueden carecer de esta señal. Un fallo observado puede ir seguido de un pago confirmado.</p>
      </>}
      <p>El periodo y la modalidad corresponden a la primera interrupción. Se siguen sus reintentos en la misma sucursal durante 24 horas, hasta el cierre del estudio. Una compra puede terminar después del último día elegido.</p>
      <p>Solo un pago confirmado en Stripe cuenta como recuperación. Reanudar el pago no garantiza el cobro. El efectivo se muestra aparte. La tasa excluye las compras con menos de 24 horas observadas, aunque ya se hayan recuperado.</p>
    </details>
  </section>;
}

function download(data,partner,study,filters) {
  const scope = [partner?.name || "Volta · Todas",study.id,storeName(partner,Number(filters.storeId)),data.start,data.cutoff,data.zone];
  const rows = [["Negocio","Estudio","Sucursal","Inicio UTC","Fin UTC","Zona","Día local","Modalidad","Grupo","Indicador","Bloqueo","Total","Origen de la recogida","Acceso al selector","Disponibilidad al abrir"]];
  for (const r of data.daily) {
    const cart = cartExport(r);
    const group = cart ? cart[0] : selectorLabels[r.step] ? "Selector de modalidad" : changeLabels[r.step] ? "Cambios de modalidad" : r.reason ? "Bloqueos" : returns[r.step] ? "Vueltas a la carta" : "Acciones";
    rows.push([...scope,r.localDay,labels[r.mode] || "Sin definir",group,
      cart ? cart[1] : r.reason ? labels[r.step] : changeLabels[r.step] || selectorLabels[r.step] || actionLabels[r.step],labels[r.reason] || "",r.total,
      r.mode === "pickup" ? originLabels[r.pickupOrigin || "unknown"] : "",
      sourceLabels[r.selectorSource] || "",optionLabel(r)]);
  }
  const mode = labels[filters.mode] || "Todas";
  rows.push([...scope,"",mode,"Pedidos web","Confirmados","",data.orders]);
  if (data.recovery) {
    for (const [k,label] of Object.entries(recoveryLabels)) {
      rows.push([...scope,"",mode,"Recuperación Stripe · 24 h",label,"",data.recovery[k] ?? ""]);
    }
    const retries = data.recovery.retries;
    if (retries) {
      for (const [k,label] of Object.entries(retryLabels))
        rows.push([...scope,"",mode,"Reintentos · 24 h",label,"",retries[k]]);
      for (const path of retries.paths) {
        const group = "Método solicitado · 24 h · " + pathTitle(path);
        for (const [k,label] of Object.entries({purchases:"Compras",...outcomes}))
          rows.push([...scope,"",mode,group,label,"",path[k]]);
      }
    }
  }
  const c = data.consented;
  for (const k of ["journeys","converted","exits","active","pending","unavailable","switched"])
    rows.push([...scope,"",mode,"Con permiso",labels[k],"",c[k]]);
  for (const [k,v] of Object.entries(c.steps)) {
    if (v.seen) for (const metric of ["seen","eligible","exits"])
      rows.push([...scope,"",mode,"Con permiso · "+labels[metric],labels[k],"",v[metric]]);
  }
  // Order, recovery and opt-in totals have no aggregate pickup provenance.
  for (const row of rows) while (row.length < rows[0].length) row.push("");
  const quote = value => {
    const s = String(value).replace(/[\r\n]/g," ");
    return '"' + (/^\s*[=+@-]/.test(s) ? "'" : "") + s.replace(/"/g,'""') + '"';
  };
  const csv = rows.map(row=>row.map(quote).join(";")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));
  link.download = "volta-estudio-"+study.id+"-"+data.from+"-"+data.to+".csv";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
