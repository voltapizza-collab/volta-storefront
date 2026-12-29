import { useState, useEffect } from "react";
import api from "../../../setupAxios";

// Never apply a response to a different draft, even if requests finish out of order.
export function usePromoCheck(partnerId, visible, version, items) {
  const [result, setResult] = useState(null);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!partnerId || !visible || (items && !items.length)) return;
    const controller = new AbortController();
    const update = () => setRefresh(previous => previous + 1);
    const timer = setTimeout(async () => {
      const url = "/api/promos/availability?partnerId=" + partnerId;
      const config = { signal:controller.signal, timeout:12000 };
      let data;
      try {
        const response = items ? await api.post(url, {items}, config) : await api.get(url, config);
        if (!Array.isArray(response.data?.reports) || (items && !response.data.reports[0])) throw new Error();
        data = response.data;
      } catch {
        data = {error:true};
      }
      if (!controller.signal.aborted) setResult({version, items, refresh, data});
    }, items ? 280 : 0);
    window.addEventListener("focus", update);
    return () => {
      clearTimeout(timer);
      controller.abort();
      window.removeEventListener("focus", update);
    };
  }, [partnerId, visible, version, items, refresh]);
  const current = result && result.version === version && result.items === items && result.refresh === refresh;
  return { data: current ? result.data : null, retry:() => setRefresh(value => value + 1) };
}

function StoreIssues({blocked,t}) {
  return blocked.map(store => (
    <div key={store.storeId} className="cp-blockedStore">
      <strong>{store.storeName}</strong>
      <ul>{store.issues.map((issue,i) => (
        <li key={i}>
          <b>{issue.name || t("promoCheck.missing")}{issue.size && " · " + issue.size}</b>
          {" — "}{issue.choice ? t("promoCheck.count",issue) :
            t("promoCheck." + (issue.products[0]?.reason || "catalog"))}
          {issue.choice && issue.products.map((product,j) =>
            <span key={j}>{product.name} · {t("promoCheck." + product.reason)}</span>)}
        </li>
      ))}</ul>
    </div>
  ));
}

export function PromoAvailability({check, promos, t, onEdit, id}) {
  const {data,retry} = check;
  const draft = !promos;
  if (!data || data.error || !data.storeCount) {
    return <div id={id} role="status" className="cp-checkState">
      {t(!data ? "promoCheck.loading" : data.error ? "promoCheck.error" : "promoCheck.noStores")}
      {data?.error && <button type="button" onClick={retry}>{t("promoCheck.retry")}</button>}
    </div>;
  }
  const reports = data.reports.filter(report => report.blocked.length &&
    (draft || promos.some(p => p.id === report.id && p.status === "ACTIVE" && !(Date.parse(p.expiresAt) <= Date.now()))));
  if (!reports.length) return draft ? <div id={id} className="cp-checkState is-ok" role="status">✓ {t("promoCheck.ok")}</div> : null;
  return <section id={id} className="cp-promoAlert" aria-live="polite">
    <div className="cp-promoAlertHead">
      <span aria-hidden="true">!</span>
      <div><h3>{t(draft ? "promoCheck.warning" : "promoCheck.saved")}</h3>
        <p>{t("promoCheck.help")}</p></div>
    </div>
    {reports.map((report,i) => {
      if (draft) return <StoreIssues key={i} blocked={report.blocked} t={t}/>;
      const promo = promos.find(p => p.id === report.id);
      return <details key={report.id} open={i === 0}>
        <summary>{promo.title} <small>{t("promoCheck.stores",{count:report.blocked.length,total:data.storeCount})}</small></summary>
        <StoreIssues blocked={report.blocked} t={t}/>
        <button type="button" onClick={() => onEdit(promo)}>{t("promoCheck.edit")}</button>
      </details>;
    })}
  </section>;
}
