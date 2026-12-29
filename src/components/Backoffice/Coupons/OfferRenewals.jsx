import { createContext, useContext, useEffect, useRef, useState } from "react";
import api from "../../../setupAxios";
import { createBackofficeTranslator } from "../../../constants/i18n";
import RenewOffer from "./RenewOffer";

const Context = createContext(null);

export function useRenewalVersion() {
  return useContext(Context)?.version || 0;
}

function expired(row, now) {
  return row.status === "ACTIVE" && row.expiresAt && Date.parse(row.expiresAt) <= now;
}

export function RenewButton({ row, disabled }) {
  const ctx = useContext(Context);
  if (!ctx || !expired(row, ctx.now)) return null;
  if (ctx.section === "coupons" && !(row.editable && row.renewable)) return null;
  if (ctx.section === "qr" && !row.usageUnlimited) return null;
  return <button type="button" className="cp-renewBtn" disabled={disabled}
    onClick={() => ctx.open({id:row.id})}>{ctx.t("incentives.renew")}</button>;
}

export function OfferStatus({ row, children, dates = false }) {
  const ctx = useContext(Context);
  if (!ctx) return children;
  const { t, now, language, section } = ctx;
  const state = expired(row, now) ? "expired" : row.status !== "ACTIVE" ? "inactive" :
    Date.parse(row.activeFrom) > now ? "scheduled" : "current";
  const label = state === "inactive" ? children || row.status :
    state === "current" && children ? children :
    t((section === "promos" && ["expired","scheduled"].includes(state) ? "renewal." : "incentives.") + state);
  const date = value => new Date(value).toLocaleString(language === "en" ? "en-GB" : language,
    {day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"});
  return <div className="cp-offerStatus" data-state={state}>
    <strong>{label}</strong>
    {dates && <>
      <small>{row.activeFrom ? t("incentives.from") + " " + date(row.activeFrom) : t("incentives.noStart")}</small>
      <small>{row.expiresAt ? t("incentives.until") + " " + date(row.expiresAt) : t("incentives.noEnd")}</small>
    </>}
  </div>;
}

function Picker({ page, setPage, data, onSelect, close, t, language }) {
  const dialog = useRef(null);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  return <dialog ref={dialog} className="cp-renewDialog cp-renewPicker" aria-labelledby="offer-pick" onCancel={close}>
    <h3 id="offer-pick">{t("renewal.choose")}</h3>
    {data.error ? <p role="alert">{t("incentives.failed")}</p> :
      !data.items.length ? <p>{t("renewal.none")}</p> :
      data.items.map(item => <button key={item.id} type="button" onClick={() => onSelect(item)}>
        <strong>#{item.id} · {item.name}</strong>
        <span>{t("incentives.expiredDate", { date:new Date(item.expiresAt).toLocaleDateString(language) })}</span>
      </button>)}
    <div className="cp-renewActions">
      {page > 1 && <button type="button" onClick={() => setPage(page-1)}>{t("renewal.previous")}</button>}
      {data.more && <button type="button" onClick={() => setPage(page+1)}>{t("renewal.next")}</button>}
      <button type="button" onClick={close}>{t("renewal.close")}</button>
    </div>
  </dialog>;
}

export default function OfferRenewals({ section, language = "es", partnerId, request, children }) {
  const [now, setNow] = useState(Date.now);
  const [version, setVersion] = useState(0);
  const [query, setQuery] = useState(null);
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(null);
  const [saved, setSaved] = useState(false);
  const t = createBackofficeTranslator(language);
  const open = ({ id, page = 1 }) => {
    setSaved(false);
    setData(null);
    setSelected(null);
    setQuery({ id, page });
  };
  useEffect(() => {
    if (request && request.target === "renew-" + section) open({});
  }, [request, section]);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 15000);
    window.addEventListener("focus", tick);
    return () => { clearInterval(timer); window.removeEventListener("focus", tick); };
  }, []);
  useEffect(() => {
    if (!query) return undefined;
    let live = true;
    const params = new URLSearchParams({partnerId,section,page:query.page});
    if (query.id) params.set("id",query.id);
    api.get("/api/coupons/renewals?" + params).then(({data}) => {
      if (!live) return;
      if (!data.ok || !Array.isArray(data.items)) throw new Error("unavailable");
      if (query.page === 1 && !data.more && data.items.length === 1) setSelected(data.items[0]);
      else setData(data);
    }).catch(() => { if (live) setData({error:true}); });
    return () => { live=false; };
  }, [query, section, partnerId]);
  const close = () => { setSelected(null); setQuery(null); setData(null); };
  const finish = () => {
    close();
    setVersion(n => n+1);
    setNow(Date.now());
    setSaved(true);
    window.dispatchEvent(new Event("volta:offer-created"));
  };
  useEffect(() => {
    if (!saved) return undefined;
    const timer = setTimeout(()=>setSaved(false),4000);
    return () => clearTimeout(timer);
  },[saved]);
  return <Context.Provider value={{section,language,now,t,open,version}}>
    {children}
    {saved && <div role="status" className="cp-renewDone">{t("renewal.done")}</div>}
    {selected ? <RenewOffer offer={selected} section={section} partnerId={partnerId}
      language={language} onClose={close} onSaved={finish}/> :
      data && <Picker t={t} language={language} page={query.page} data={data} close={close}
        onSelect={setSelected} setPage={page => open({page})}/>}
  </Context.Provider>;
}
