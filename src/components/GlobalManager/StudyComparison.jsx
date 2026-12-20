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
const number = n => n.toLocaleString("es-ES");
const modes = {pickup:"Recogida", delivery:"Reparto", unknown:"Sin definir"};

export const originLabels = {automatic:"Automática", chosen:"Elegida", unknown:"Sin identificar"};
export const changeLabels = {
  from_auto_pickup:"Recogida automática → reparto",
  from_chosen_pickup:"Recogida elegida → reparto",
  from_pickup:"Recogida sin identificar → reparto",
  from_delivery:"Reparto → recogida",
};

export const selectorLabels = {
  selector_open:"Abrir selector", selector_same:"Mantener modalidad", selector_cancel:"Cancelar selección",
};
export const sourceLabels = {menu:"Carta", cart:"Carrito"};
export const optionLabels = {
  both:"Recogida y reparto", single:"Una modalidad", catalog:"Solo consulta",
  unknown:"Sin verificar", legacy:"Sin desglose",
};

export function optionLabel(row) {
  if (row.serviceOptions) return optionLabels[row.serviceOptions];
  if (row.step === "menu" && row.pickupOrigin === "automatic") return optionLabels.legacy;
  return "";
}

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
  const pickup = rows.filter(r => r.mode === "pickup" && !changeLabels[r.step] && !selectorLabels[r.step]);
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

const decisions = {selector_open:"Abrir", selector_same:"Mantener", selector_cancel:"Cancelar", changed:"Cambiar"};
const switchOrigins = {from_delivery:"delivery", from_auto_pickup:"automatic", from_chosen_pickup:"chosen", from_pickup:"unknown"};

function IntentDetails({ rows, mode }) {
  const openings = rows.filter(r => r.step === "menu" && r.pickupOrigin === "automatic" && !r.reason);
  const groups = new Map();
  for (const r of rows) {
    if (!r.selectorSource || (!selectorLabels[r.step] && !changeLabels[r.step])) continue;
    // Changes retain the MET-04 destination filter. Group by origin of
    // the decision here, even when pickup was automatic before confirmation.
    const from = changeLabels[r.step]
      ? switchOrigins[r.step]
      : r.mode === "pickup" ? r.pickupOrigin || "unknown" : "delivery";
    const key = [r.selectorSource, from, r.serviceOptions].join("/");
    const group = groups.get(key) || { source:r.selectorSource, from, options:r.serviceOptions,
      selector_open:0, selector_same:0, selector_cancel:0, changed:0 };
    group[changeLabels[r.step] ? "changed" : r.step] += r.total;
    groups.set(key,group);
  }
  return <section className="study-intent" aria-label="Decisiones de modalidad">
    {mode !== "delivery" && <>
      <h4>¿Qué opciones había al abrir en recogida automática?</h4>
      <p>Disponibilidad de la sucursal al abrir la carta, incluida la programación. La cobertura de una dirección se comprueba después.</p>
      <div className="study-options">{Object.entries(optionLabels).map(([key,title]) => {
        const items = openings.filter(r => (r.serviceOptions || "legacy") === key);
        const total = items.reduce((n,r) => n+r.total,0);
        return (total || (openings.some(r=>r.serviceOptions) && ["both","single","catalog"].includes(key))) ?
          <div key={key}>{key === "single" ? "Solo recogida" : title}<b>{number(total)}</b></div> : null;
      })}</div>
      {!openings.length && <small>Sin aperturas automáticas en este periodo.</small>}
      {openings.some(r=>!r.serviceOptions) && <small>Las aperturas sin desglose conservan su clasificación original.</small>}
    </>}
    <h4>Decisiones en el selector</h4>
    <p>Se cuenta el acceso desde la carta o el carrito. Mantener confirma la misma modalidad. Cancelar indica una vuelta explícita sin confirmar.</p>
    {groups.size ? <>
      <div className="study-selector-table">
        <table className="study-blocks" aria-label="Decisiones por acceso y modalidad inicial">
          <thead><tr><th>Acceso y modalidad inicial</th>{Object.values(decisions).map(title=><th key={title}>{title}</th>)}</tr></thead>
          <tbody>{Array.from(groups.entries()).sort(([a],[b])=>a.localeCompare(b)).map(([key,g])=>
            <tr key={key}>
              <th scope="row">{sourceLabels[g.source]} · {g.from === "delivery" ? "Reparto" : "Recogida " + originLabels[g.from].toLowerCase()}
                <small>{optionLabels[g.options]}</small></th>
              {Object.entries(decisions).map(([k,title])=><td key={k} data-title={title}>{number(g[k])}</td>)}
            </tr>)}</tbody>
        </table>
      </div>
      <small>Los cambios se filtran por modalidad y sucursal de llegada. Los accesos anteriores sin desglose solo figuran en los totales generales. Las acciones pueden repetirse o caer en días distintos. La diferencia entre columnas no indica abandonos.</small>
    </> : <small>Sin decisiones con acceso identificado en este periodo.</small>}
  </section>;
}

export default function StudyComparison({data, mode}) {
  const [selected, select] = useState("minimum");
  const [fullOnly, toggle] = useState(false);
  const days = calendar(data);
  const complete = days.filter(d => !d.partial);
  const visible = fullOnly ? complete : days;
  const rows = data.daily.filter(r => visible.some(d => d.key === r.localDay));
  const actions = rows.filter(r => !changeLabels[r.step] && !selectorLabels[r.step]);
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
    <IntentDetails rows={rows} mode={mode} />
  </section>;
}
