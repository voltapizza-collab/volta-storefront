import { useEffect, useState } from "react";
import api from "../../setupAxios";
import { funnelCopy } from "./funnelCopy";
import "./StorefrontFunnel.css";

export default function StorefrontFunnel({ partnerId, storeId, language = "es" }) {
  const [days, setDays] = useState("7");
  const [mode, setMode] = useState("");
  const [service, setService] = useState("");
  const [revision, refresh] = useState(0);
  const [result, setResult] = useState(null);
  const request = JSON.stringify({ partnerId, storeId, days, mode, service, revision });
  const t = funnelCopy(language);
  const data = result?.request === request ? result.data : null;
  useEffect(() => {
    const controller = new AbortController();
    const params = { partnerId, days, ...(storeId && { storeId }), ...(mode && { mode }), ...(service && { service }) };
    api.get("/api/storefront-funnel/summary", { params, signal: controller.signal }).then(
      response => { if (!controller.signal.aborted) setResult({ request, data: response.data }); },
      () => { if (!controller.signal.aborted) setResult({ request, data: { error: true } }); }
    );
    return () => controller.abort();
  }, [partnerId, storeId, days, service, mode, request]);

  const rate = row => row.eligible ? (row.exits / row.eligible).toLocaleString(language, {
    style: "percent", maximumFractionDigits: 1,
  }) : "—";
  const current = data?.current;
  const blocks = Object.entries(current?.blocks || {}).sort((a,b) => b[1].seen - a[1].seen);
  return (
    <section className="gmo-panel sf-report" aria-label={t.title}>
      <h3>{t.title}</h3>
      <p>{t.description}</p>
      <div className="sf-report-filters">
        <label>{t.period}
          <select value={days} onChange={e => setDays(e.target.value)}>
            <option value="1">24 h</option><option value="7">7 {t.days}</option><option value="30">30 {t.days}</option>
          </select>
        </label>
        <label>{t.mode}
          <select value={mode} onChange={e => setMode(e.target.value)}>
            <option value="">{t.all}</option><option value="pickup">{t.pickup}</option><option value="delivery">{t.delivery}</option>
          </select>
        </label>
        <label>{t.service}
          <select value={service} onChange={e => setService(e.target.value)}>
            <option value="">{t.all}</option>
            {["open","scheduled","closed","hours_missing"].map(key => <option key={key} value={key}>{t[key]}</option>)}
          </select>
        </label>
        <button type="button" onClick={() => refresh(n => n + 1)} disabled={!data}>{t.refresh}</button>
      </div>
      {!current && <p role="status">{data ? t.error : t.loading}</p>}
      {current && <>
        {!current.journeys ? <p role="status">{t.empty}</p> : <>
          <dl className="sf-report-summary">
            {["journeys","converted","exits","active","pending","unavailable","switched"].map(key =>
              <div key={key}><dt>{t[key]}</dt><dd>{current[key]}</dd></div>)}
          </dl>
          <div className="sf-report-scroll">
            <table aria-label={t.title}>
              <thead><tr>{["step","seen","eligible","exit","before"].map(k => <th key={k}>{t[k]}</th>)}</tr></thead>
              <tbody>
                {Object.entries(current.steps).map(([key,row]) => (
                  <tr key={key}>
                    <th scope="row">{t[key]}</th>
                    <td>{row.seen}</td><td>{row.eligible}</td>
                    <td><span className="sf-exit" style={{ "--share": (row.eligible ? row.exits / row.eligible * 100 : 0) + "%" }}>
                      {row.eligible ? row.exits + " · " + rate(row) : "—"}
                    </span></td>
                    <td>{rate(data.before.steps[key])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {blocks.length > 0 && <div className="sf-report-scroll">
            <table aria-label={t.block}>
              <thead><tr><th>{t.block}</th><th>{t.seen}</th><th>{t.advanced}</th></tr></thead>
              <tbody>{blocks.map(([key,b]) => <tr key={key}><th scope="row">{t[key]}</th><td>{b.seen}</td><td>{b.advanced}</td></tr>)}</tbody>
            </table>
          </div>}
          <dl className="sf-report-summary">
            {["attempts","cash","online","expired","failed","unknown"].map(key =>
              <div key={key}><dt>{t[key]}</dt><dd>{current[key]}</dd></div>)}
          </dl>
          <p>{t.note} {t.help}</p>
        </>}
        <p>{t.unlinked} · <strong>{data.unlinked}</strong></p>
      </>}
    </section>
  );
}
