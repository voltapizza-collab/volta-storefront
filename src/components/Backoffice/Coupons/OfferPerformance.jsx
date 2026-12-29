import { useEffect, useState } from "react";
import api from "../../../setupAxios";

const labels = {
  coupons: ["Cupones canjeados", "Origen y tipo", "Descuento aplicado"],
  qr: ["Canjes por QR", "Campaña QR", "Descuento aplicado"],
  promos: ["Promos vendidas", "Promo", "Importe en pedidos"],
  deals: ["Unidades con Top Deal", "Top Deal", "Importe en pedidos"],
  incentives: ["Regalos en pedidos", "Incentivo", "Valor de los regalos"],
};
const spans = { today: "Hoy", week: "Esta semana", month: "Últimos 30 días" };
const count = value => new Intl.NumberFormat("es-ES", { useGrouping: true }).format(value);
const day = date => date.slice(8) + "/" + date.slice(5, 7);

function DailyChart({ daily, label }) {
  const max = Math.max(...daily.map(entry => entry.units), 1);
  const sparse = daily.length > 10;
  return (
    <section className="op-block">
      <h4>{label} · Evolución diaria</h4>
      <div className="op-chart" tabIndex={0} role="group" aria-label="Actividad diaria">
        {daily.map(({date, units}, index) => (
          <div className="op-bar" key={date} title={day(date) + " · " + count(units)}>
            <b>{units ? count(units) : "0"}</b>
            <i style={{ height: Math.max(2, units / max * 100) + "px" }} data-zero={!units} />
            <small>{!sparse || index % 3 === 0 || index === daily.length - 1 ? day(date) : ""}</small>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function OfferPerformance({ partnerId, section }) {
  const [period, setPeriod] = useState("week");
  const [report, setReport] = useState(null);
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let current = true;
    const controller = new AbortController();
    setError(false);
    setReport(null);
    async function load() {
      try {
        const { data } = await api.get("/api/coupons/performance?partnerId=" + partnerId + "&section=" + section,
          { signal: controller.signal, timeout: 30000 });
        if (!data?.ok || data.report?.section !== section || !data.report?.periods) throw new Error("Missing report");
        if (current) setReport(data.report);
      } catch {
        if (current) setError(true);
      }
    }
    load();
    return () => { current = false; controller.abort(); };
  }, [partnerId, section, refresh]);

  const reload = () => setRefresh(value => value + 1);
  if (error) return <div role="alert" className="op-block">No se pudo cargar el seguimiento. <button type="button" onClick={reload}>Reintentar</button></div>;
  if (!report || report.section !== section) return <div role="status" className="op-block">Consultando la actividad…</div>;

  const [label, group, valueLabel] = labels[section];
  const selected = report.periods[period];
  const money = new Intl.NumberFormat("es-ES", { style: "currency", currency: report.currency || "EUR" });
  const stamp = new Intl.DateTimeFormat("es-ES", {
    timeZone: report.timeZone, hour: "2-digit", minute: "2-digit", day: "numeric", month: "short",
  }).format(new Date(report.asOf));
  const stats = [
    ["Pedidos", count(selected.orders)],
    [valueLabel, money.format(selected.amount)],
  ];
  if (section === "coupons") stats.push(["Cupones creados", count(selected.issued)]);
  if (section === "qr") stats.push(["Cupones emitidos por QR", count(selected.issued)], ["Aperturas históricas", count(report.views)]);
  const days = report.daily.filter(d => d.date >= selected.start);
  return (
    <div className="op-performance">
      <div className="op-heading">
        <h3>{label}</h3>
        <button type="button" onClick={reload}>↻ Actualizar</button>
      </div>
      <div className="op-spans" role="group" aria-label="Periodo de seguimiento">
        {Object.entries(spans).map(([id,title]) => (
          <button key={id} type="button" aria-pressed={id === period} onClick={() => setPeriod(id)}>
            <span>{title}</span>
            <strong>{count(report.periods[id].units)}</strong>
            <small>{day(report.periods[id].start)}{id !== "today" && " – " + day(report.today)}</small>
          </button>
        ))}
      </div>
      <section className="op-block" aria-live="polite">
        <div className="cp-kicker">{spans[period]}</div>
        <dl className="op-stats">
          {stats.map(([title,value]) => <div key={title}><dt>{title}</dt><dd>{value}</dd></div>)}
        </dl>
      </section>
      {selected.units === 0 && !selected.rows.length ? (
        <p className="op-block">Sin actividad en este periodo. Prueba con otro intervalo.</p>
      ) : <>
        {days.length > 1 && <DailyChart daily={days} label={label} />}
        <section className="op-block">
          <h4>{section === "qr" ? "Desglose por campaña QR" : "Desglose por " + group.toLowerCase()}</h4>
          <div className="op-table">
            <table><thead><tr><th>{group}</th>{section === "qr" && <><th>Aperturas históricas</th><th>Emitidos</th></>}<th>{label}</th><th>{valueLabel}</th></tr></thead>
              <tbody>{selected.rows.map((row,index) => <tr key={index}>
                <th scope="row">{row.name}</th>{section === "qr" && <><td>{count(row.views || 0)}</td><td>{count(row.issued || 0)}</td></>}<td>{count(row.units)}</td><td>{money.format(row.amount)}</td>
              </tr>)}</tbody>
            </table>
          </div>
          {selected.totalGroups > selected.rows.length && <small>Se muestran los 50 primeros resultados de {count(selected.totalGroups)}.</small>}
        </section>
      </>}
      <div className="op-notes">
        <p>Actualizado el {stamp} · {report.timeZone}. La semana empieza el lunes. Se excluyen los pedidos cancelados y los que esperan pago.</p>
        {section === "qr" && <p>Los canjes incluyen el uso directo del token y los cupones obtenidos por QR. Las aperturas se acumulan desde la creación de cada token y pueden repetirse.</p>}
        {section === "coupons" && <p>Cada canje cuenta cuando el cupón se usa en un pedido. Incluye todos los orígenes, también los canjes por QR.</p>}
        {["promos", "deals"].includes(section) && <p>El importe suma solo las líneas de la oferta, antes de aplicar cupones al pedido.</p>}
        {section === "incentives" && <p>El valor corresponde al precio registrado de los productos regalados.</p>}
      </div>
    </div>
  );
}
