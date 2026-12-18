import { useState } from "react";

const metrics = {
  added: "Añadidos",
  cart: "Carrito sin aviso",
  minimum: "Avisos de mínimo en carrito",
  coupon: "Avisos de cupón en carrito",
  checkout: "Continuar",
  submit: "Intentos de envío",
  rejected: "Avisos al enviar",
};
const modes = {pickup:"Recogida", delivery:"Reparto", unknown:"Sin definir"};

export const originLabels = {automatic:"Automática", chosen:"Elegida", unknown:"Sin identificar"};
export const changeLabels = {
  from_auto_pickup:"Recogida automática → reparto",
  from_chosen_pickup:"Recogida elegida → reparto",
  from_pickup:"Recogida sin identificar → reparto",
  from_delivery:"Reparto → recogida",
};

function metricFor({step, reason}) {
  if (!reason) return step;
  if (step === "cart" && (reason === "minimum" || reason === "coupon")) return reason;
  if (step === "submit") return "rejected";
  return null;
}

// Use the report's local dates. A calendar day can last 23 or 25 hours.
function calendar({from, to, start, cutoff, zone}) {
  const local = new Intl.DateTimeFormat("sv-SE", {timeZone:zone, dateStyle:"short"});
  const label = new Intl.DateTimeFormat("es-ES", {timeZone:"UTC", day:"numeric", month:"short"});
  const previous = local.format(Date.parse(start) - 1);
  const end = local.format(Date.parse(cutoff));
  const days = [];
  for (const date = new Date(from); date <= new Date(to); date.setUTCDate(date.getUTCDate()+1)) {
    const key = date.toISOString().slice(0,10);
    if (key === end && local.format(Date.parse(cutoff)-1) !== key) continue;
    days.push({key, label:label.format(date), partial:key === previous || key === end});
  }
  return days;
}

function count(rows, mode, metric) {
  const events = rows.filter(r => (r.mode || "unknown") === mode);
  if (!events.length) return "—";
  return events.reduce((n,r) => n + (metricFor(r) === metric ? r.total : 0), 0).toLocaleString("es-ES");
}

function ModeDetails({rows, mode}) {
  const pickup = rows.filter(r => r.mode === "pickup" && !changeLabels[r.step]);
  const changes = rows.filter(r => changeLabels[r.step]);
  const origins = Object.keys(originLabels).filter(key =>
    key !== "unknown" || pickup.some(r => !r.pickupOrigin));
  const split = {menu:"Aperturas de carta", product:"Fichas de producto", ...metrics};
  const total = events => events.reduce((n,r) => n + r.total, 0).toLocaleString("es-ES");
  return <div className="study-compare-grid study-mode-details">
    {mode !== "delivery" && <div>
      <h4>Origen de la recogida</h4>
      <p>La recogida automática incluye entrar en la carta o elegir solo una tienda. La elegida requiere pulsar la opción de recogida.</p>
      {pickup.length ? <table className="study-blocks" aria-label="Origen de la recogida">
        <thead><tr><th scope="col">Acción</th>
          {origins.map(k => <th key={k} scope="col">{originLabels[k]}</th>)}
        </tr></thead>
        <tbody>{Object.entries(split).map(([key,title]) =>
          <tr key={key}><th scope="row">{title}</th>
            {origins.map(k => {
              const events = pickup.filter(r => (r.pickupOrigin || "unknown") === k);
              return <td key={k}>{events.length ? total(events.filter(r => metricFor(r) === key)) : "—"}</td>;
            })}
          </tr>)}</tbody>
      </table> : <small>Sin acciones de recogida en este periodo.</small>}
      {origins.includes("unknown") && <small>Sin identificar incluye datos anteriores al desglose. No podemos saber si hubo una elección.</small>}
    </div>}
    <div>
      <h4>Cambios de modalidad</h4>
      <p>Solo cambios confirmados. Se cuentan en la sucursal y modalidad de llegada. Cancelar o editar la dirección no suma cambios.</p>
      {changes.length ? <dl>{Object.entries(changeLabels).map(([step,title]) => {
        const events = changes.filter(r => r.step === step);
        return events.length ? <div className="studies-head" key={step}>
          <dt>{title}</dt><dd>{total(events)}</dd>
        </div> : null;
      })}</dl> : <small>Sin cambios registrados en este periodo.</small>}
      <small>Una persona puede cambiar varias veces. Los datos anteriores al desglose no permiten reconstruir los cambios.</small>
    </div>
  </div>;
}

export default function StudyComparison({data, mode}) {
  const [selected, select] = useState("minimum");
  const [fullOnly, toggle] = useState(false);
  const days = calendar(data);
  const complete = days.filter(d => !d.partial);
  const visible = fullOnly ? complete : days;
  const rows = data.daily.filter(r => visible.some(d => d.key === r.localDay));
  const actions = rows.filter(r => !changeLabels[r.step]);
  const columns = mode ? [mode] : ["pickup","delivery"];
  if (!mode && data.daily.some(r => !r.mode && metrics[metricFor(r)])) columns.push("unknown");
  const header = title => <thead><tr><th scope="col">{title}</th>
    {columns.map(k => <th key={k} scope="col">{modes[k]}</th>)}
  </tr></thead>;

  return <section className="study-comparison" aria-label="Comparación por modalidad">
    <div className="studies-head">
      <h3>Del carrito al pedido</h3>
      <label><input type="checkbox" checked={fullOnly} disabled={!complete.length}
        onChange={event => toggle(event.target.checked)} /> Solo días completos ({complete.length})</label>
    </div>
    <p>{!complete.length && "Aún no hay días completos en este periodo. "}
      Los avisos se cuentan aparte. Cada cifra cuenta acciones que pueden repetirse.</p>
    <div className="study-compare-grid">
      <div>
        <table className="study-blocks" aria-label="Acciones por modalidad">
          {header(fullOnly ? "Días completos" : "Periodo elegido")}
          <tbody>{Object.entries(metrics).map(([key,title]) =>
            <tr key={key} className={selected === key ? "study-selected" : undefined}>
              <th scope="row"><button type="button" aria-pressed={selected === key}
                onClick={() => select(key)}>{title}</button></th>
              {columns.map(k => <td key={k}>{count(actions,k,key)}</td>)}
            </tr>)}</tbody>
        </table>
        <small>Elige una fila para ver su evolución diaria. El guion indica que no hubo actividad registrada en esa modalidad.</small>
      </div>
      <div className="study-days" aria-live="polite">
        <h4>{metrics[selected]} por día</h4>
        <table className="study-blocks" aria-label="Detalle por día">
          {header("Día")}
          <tbody>{visible.map(day => <tr key={day.key}>
            <th scope="row">{day.label}{day.partial && <span>Parcial</span>}</th>
            {columns.map(k => <td key={k}>{count(actions.filter(r => r.localDay === day.key),k,selected)}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </div>
    <ModeDetails rows={rows} mode={mode} />
  </section>;
}
