import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useParams, Link, useLocation } from "react-router-dom";
import api from "../setupAxios";
import { buildBrandThemeStyle } from "../constants/branding";
import PartnerLogo from "../components/PartnerLogo";
import { sfText as t, storefrontLocale } from "../utils/storefrontLocale";
import { formatMoney } from "../utils/storefrontMoney";
import OrderScheduleDialog from "../components/Storefront/OrderScheduleDialog";
import { recentOrders, rememberOrder } from "../auth/recentOrders";
import "../styles/Storefront.css";
import "../styles/OrderTracking.css";

const paths = {
  bolt: "M14 2 4 14h7l-1 8 10-12h-7z",
  clock: "M12 7v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0",
  pin: "M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0 M14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
  chat: "M21 11a8 8 0 0 1-8 8H9l-6 3 1-7a8 8 0 0 1 7-12h2a8 8 0 0 1 8 8 M8 10h8 M8 14h5",
  refresh: "M20 5v6h-6 M20 11a8 8 0 1 0-1.6 6",
  arrow: "M20 12H4 M10 6l-6 6 6 6",
  tick: "M5 12l5 5L20 7",
  bag: "M5 8h14l2 13H3L5 8 M9 10V6a3 3 0 0 1 6 0v4",
};
function Icon({ name }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function orderTime(value, timeZone) {
  if (!value || !Number.isFinite(Date.parse(value))) return "";
  const opts = { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone, timeZoneName: "short" };
  return new Intl.DateTimeFormat(storefrontLocale, opts).format(new Date(value));
}

function Status({ data, refresh, refreshing, onBoost }) {
  const { stage, delivery, displayCode, queuePosition } = data;
  const courier = delivery === "COURIER";
  const progress = ["SCHEDULED", "PREPARING", "READY"].indexOf(stage);
  const title = {
    SCHEDULED: t("Pedido programado"), PREPARING: t("En cocina"),
    READY: courier ? t("Listo para reparto") : delivery === "PICKUP" ? t("Listo para recoger") : t("Pedido listo"),
    AWAITING_ACCEPTANCE: t("Esperando confirmación de la tienda"),
    AWAITING_PAYMENT: t("Pago pendiente"), CANCELED: t("Pedido cancelado"),
  }[stage] || t("Pendiente de confirmación");
  return <section className="ot-status" aria-live="polite">
    <div className="ot-row">
      <span>{t("Pedido")} {displayCode}</span>
      <button type="button" className="ot-refresh" onClick={refresh} disabled={refreshing}
        aria-label={t("Actualizar estado")} title={t("Actualizar estado")}><Icon name="refresh" /></button>
    </div>
    <h1>{title}</h1>
    {stage === "CANCELED" && data.refundStatus && <p>{{
      NONE: t("No se cobrará el pedido."),
      PENDING: t("La devolución está pendiente."),
      SUCCEEDED: t("Reembolso realizado al método de pago original."),
      REVIEW: t("La tienda debe revisar tu reembolso."),
    }[data.refundStatus]}</p>}
    {stage === "PREPARING" && queuePosition > 0 && <p>{t("Posición en la cola · {}", queuePosition)}</p>}
    {stage === "READY" && delivery === "PICKUP" && displayCode && <p>{t("Muestra {} al recoger.", displayCode)}</p>}
    {progress >= 0 && <ol className="ot-steps" aria-label={t("Estado del pedido")}>
      {[t("Confirmado"), t("En cocina"), t("Listo")].map((step, index) =>
        <li key={step} aria-current={index === progress ? "step" : undefined} className={index <= progress ? "is-done" : ""}>
          <div>{index <= progress && <Icon name="tick" />}</div>{step}
        </li>)}
    </ol>}
    {data.boost?.active && (stage === "PREPARING" || stage === "SCHEDULED")
      ? <div className="ot-boostActive"><Icon name="bolt" />Boost · {t("Prioridad activa")}<Icon name="tick" /></div>
      : onBoost && <button type="button" className="ot-boost" onClick={onBoost}>
          <Icon name="bolt" />
          <span>{t("Avanzar con Boost")}<small>{t("Ver posiciones y precios")}</small></span>
          <Icon name="arrow" />
        </button>}
  </section>;
}

function ChangeTime({ data, code, refresh, onRequested }) {
  const change = data.scheduleChange;
  const previous = data.receipt?.scheduledFor || null;
  const title = previous ? t("Solicitar cambio de hora") : t("Solicitar programación");
  const pending = change?.state === "pending";
  const canAsk = data.canRequestSchedule && !pending;
  const [open, setOpen] = useState(false);
  const [availability, setAvailability] = useState(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const dialog = useRef(null);
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt(n => n + 1);
  const active = open && canAsk;
  useEffect(() => {
    if (!active) return;
    let live = true;
    if (!dialog.current?.open) dialog.current?.showModal?.();
    setAvailability(null);
    setError("");
    api.get("/api/checkout/availability/" + data.storeId).then(({ data: slots }) => {
      if (!live) return;
      setAvailability({ ...slots, days: slots.days.map(day => ({
        ...day, slots: day.slots.filter(slot => slot.scheduledFor !== previous),
      })) });
    }).catch(() => { if (live) setError(t("No pudimos consultar los horarios.")); });
    return () => { live = false; };
  }, [active, attempt, data.storeId, previous]);

  const submit = async requestedFor => {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    try {
      const { data: result } = await api.post("/api/sales/seguimiento/" + encodeURIComponent(code) + "/schedule-request",
        { requestedFor, previous });
      setOpen(false);
      onRequested(result.scheduleChange);
      await refresh();
    } catch {
      setError(t("No pudimos confirmar la solicitud. Revisa el pedido y las franjas disponibles."));
      await refresh();
    } finally {
      busy.current = false;
      setSending(false);
    }
  };

  if (!canAsk && !change) return null;
  const requested = orderTime(change?.requestedFor, change?.timeZone);
  const message = {
    pending: t("Has solicitado {}. El pedido sigue igual hasta que la tienda acepte.", requested),
    rejected: t("La tienda no pudo aceptar el cambio. Tu pedido sigue igual."),
    accepted: t("La tienda aceptó el cambio de hora."),
    expired: t("La hora solicitada ya pasó. Tu pedido sigue igual."),
    closed: t("El pedido está listo. No se aplicó el cambio solicitado."),
  }[change?.state];

  return <>
    {message && <div role="status" className={"ot-change " + change.state}>
      {pending && <strong>{t("Pendiente de la tienda")}</strong>}{message}
    </div>}
    {canAsk && <button className="ot-request" type="button" onClick={() => setOpen(true)}>{title}</button>}
    {active && <dialog ref={dialog} className="ot-picker" aria-label={title} onCancel={event => {
      if (busy.current) event.preventDefault();
      else setOpen(false);
    }}>
      <OrderScheduleDialog key={attempt} requestTitle={title} submitting={sending}
        availability={availability} error={error} retry={retry} now={new Date()} confirmed={null}
        onInvalid={retry} onCancel={() => { if (!busy.current) setOpen(false); }} onConfirm={submit} />
    </dialog>}
  </>;
}

function Fulfilment({ data, code, refresh, onRequested }) {
  const { receipt, delivery } = data;
  const courier = delivery === "COURIER";
  const method = courier ? t("A domicilio") : delivery === "PICKUP" ? t("Recogida en tienda") : t("En tienda");
  const scheduled = orderTime(receipt?.scheduledFor, receipt?.timeZone);
  return <section className="ot-panel ot-details">
    <div className="ot-detail"><Icon name="pin" /><div>
      <h2>{method}</h2>
      {receipt && <p>{receipt.address || t("Confirma la dirección con la tienda.")}</p>}
      {receipt?.manualReview && <p>{t("Reparto pendiente de confirmación por la tienda. El total incluye la tarifa base.")}</p>}
    </div></div>
    {scheduled && <div className="ot-detail"><Icon name="clock" /><div>
      <h2>{t("Hora programada")}</h2>
      <p><time dateTime={receipt.scheduledFor}>{scheduled}</time></p>
    </div></div>}
    <ChangeTime onRequested={onRequested} key={data.scheduleChange?.id || "new"} code={code} data={data} refresh={refresh} />
  </section>;
}

function Receipt({ data }) {
  const { receipt, currency } = data;
  const money = amount => formatMoney(amount, currency);
  const payment = { cash_pending: t("Efectivo pendiente"), cash_paid: t("Pagado en efectivo"), card_paid: t("Pago recibido") }[receipt?.paymentStatus];
  return <section className="ot-panel ot-receipt">
    <h2><Icon name="bag" />{t("Tu pedido")}</h2>
    {receipt?.items?.length ? <ul>
      {receipt.items.map((item, index) => <li key={index}>
        <span className="ot-count">{item.quantity}×</span>
        <div>
          {item.reward ? <strong>{t("{} GRATIS", [item.name, item.sizeDescription || item.size].filter(Boolean).join(" — "))}</strong> : <>
            <strong>{item.name || t("Producto")}{item.size && " · " + item.size}</strong>
            {item.sizeDescription && <small>{item.sizeDescription}</small>}
          </>}
          {item.halves?.length > 0 && <small>{item.halves.join(" / ")}</small>}
          {item.contents?.map((part, i) => <small key={i}>{part.quantity}× {part.name} {part.size}{part.sizeDescription && " · " + part.sizeDescription}</small>)}
          {item.ingredients?.length > 0 && <small>{item.ingredients.join(", ")}</small>}
          {item.extras?.length > 0 && <small>{t("Extras")} · {item.extras.join(", ")}</small>}
          {item.without?.length > 0 && <small>{t("Sin {}", item.without.join(", "))}</small>}
        </div>
        {item.subtotal != null && <strong>{money(item.subtotal)}</strong>}
      </li>)}
    </ul> : <p>{t("Detalle de productos no disponible.")}</p>}
    {receipt?.deliveryFee != null && <div className="ot-row"><span>{t("Envío")}</span><span>{money(receipt.deliveryFee)}</span></div>}
    {receipt?.discounts > 0 && <div className="ot-row"><span>{t("Descuento")}</span><span>{money(-receipt.discounts)}</span></div>}
    <div className="ot-row ot-total"><strong>{t("Total")}</strong><strong>{money(data.total)}</strong></div>
    {payment && <small>{payment}</small>}
  </section>;
}

export default function OrderTracking() {
  const { code } = useParams();
  return <TrackingView key={code} code={code} />;
}

function TrackingView({ code }) {
  const location = useLocation();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [data, setData] = useState(null);
  const [boostOpen, setBoostOpen] = useState(false);
  const [boostQuote, setBoostQuote] = useState(null);
  const [boostTarget, setBoostTarget] = useState("1");
  const [boostLoading, setBoostLoading] = useState(false);
  const [boostMessage, setBoostMessage] = useState("");
  const [chatText, setChatText] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const [chatMessage, setChatMessage] = useState("");
  const [chatOpen, setChatOpen] = useState(false);
  const chatRequested = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return params.get("chat") === "1";
  }, [location.search]);

  const latest = useRef(0);
  const fetchStatus = useCallback(async ({ quiet = false } = {}) => {
    const current = ++latest.current;
    if (quiet) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.get("/api/sales/seguimiento/" + encodeURIComponent(code));
      if (current !== latest.current) return;
      setData(res.data);
      const { partnerId, storeId, trackingUntil } = res.data;
      if (res.data.scheduleChange?.state === "accepted" && trackingUntil) {
        const saved = recentOrders(partnerId).find(item => item.storeId === storeId && item.orderCode === code);
        if (saved && saved.trackingUntil !== trackingUntil) rememberOrder(partnerId, storeId, { ...saved, trackingUntil });
      }
      setError(false);
    } catch (e) {
      if (current !== latest.current) return;
      if ([401, 403, 404].includes(e.response?.status)) setData(null);
      setError(true);
    } finally {
      if (current === latest.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [code]);

  useEffect(() => {
    fetchStatus();
    return () => { latest.current++; };
  }, [fetchStatus]);

  useEffect(() => {
    const stage = data?.stage;
    if (!stage || (stage === "CANCELED" && data.refundStatus !== "PENDING") || (stage === "READY" && !chatOpen)) return undefined;
    const poll = () => {
      if (!document.hidden) fetchStatus({ quiet: true });
    };
    const interval = setInterval(poll, 15000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [data?.stage, data?.refundStatus, chatOpen, fetchStatus]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const sessionId = params.get("session_id");
    const boostPayment = params.get("boost_payment");

    if (!sessionId || boostPayment !== "success") return;

    let cancelled = false;
    api
      .post("/api/checkout/session/confirm", { sessionId })
      .then(({ data: confirmation }) => {
        if (!cancelled) {
          if (confirmation?.status !== "CANCELED") setBoostMessage(t("Boost pagado y aplicado."));
          fetchStatus({ quiet: true });
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setBoostMessage(t("No pudimos confirmar el pago de Boost."));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [fetchStatus, location.search]);

  useEffect(() => {
    if (!chatRequested || loading) return;

    setChatOpen(true);
    const timer = window.setTimeout(() => {
      document.getElementById("chat")?.scrollIntoView({ behavior: "smooth", block: "center" });
      document.getElementById("chat-reply")?.focus();
    }, 150);
    return () => clearTimeout(timer);
  }, [chatRequested, loading]);

  const loadBoostQuote = useCallback(async (targetPosition = boostTarget) => {
    if (!code) return null;

    try {
      setBoostLoading(true);
      setBoostMessage("");
      const { data: response } = await api.get("/api/myorders/boosts/quote", {
        params: {
          orderCode: code,
          targetPosition,
        },
      });
      const quote = response?.quote || null;
      setBoostQuote(quote);
      if (quote?.targetPosition) setBoostTarget(String(quote.targetPosition));
      return quote;
    } catch (e) {
      setBoostMessage(t("Boost no disponible para este pedido."));
      setBoostQuote(null);
      return null;
    } finally {
      setBoostLoading(false);
    }
  }, [boostTarget, code]);

  const openBoostModal = async () => {
    setBoostQuote(null);
    setBoostTarget("1");
    setBoostOpen(true);
    await loadBoostQuote("1");
  };

  const activateBoost = async () => {
    if (!boostQuote || boostQuote.positionsToJump <= 0) return;

    try {
      setBoostLoading(true);
      setBoostMessage("");
      const { data: response } = await api.post("/api/myorders/boosts/activate", {
        orderCode: code,
        targetPosition: boostTarget,
        source: "tracking",
        frontendOrigin: window.location.origin,
        returnPath: `/seguimiento/${code}`,
      });

      if (response?.url) {
        window.location.href = response.url;
        return;
      }

      setBoostMessage(t("No pudimos abrir el pago de Boost."));
    } catch {
      setBoostMessage(t("No pudimos abrir el pago de Boost."));
    } finally {
      setBoostLoading(false);
    }
  };

  const sendChatReply = async (event) => {
    event.preventDefault();
    const text = chatText.trim();
    if (text.length < 2 || chatSending) return;

    try {
      setChatSending(true);
      setChatMessage("");
      const { data: response } = await api.post(`/api/sales/seguimiento/${code}/messages`, {
        text,
      });
      latest.current++;
      setRefreshing(false);
      setData((current) => current && ({
        ...current,
        chatMessages: response?.messages || current?.chatMessages || [],
      }));
      setChatText("");
      setChatMessage(t("Mensaje enviado a la tienda."));
    } catch (e) {
      setChatMessage(t("No se pudo enviar el mensaje. Inténtalo de nuevo."));
    } finally {
      setChatSending(false);
    }
  };

  const boostOptions = useMemo(() => {
    const current = Number(boostQuote?.currentPosition || data?.queuePosition || 0);
    if (!Number.isFinite(current) || current <= 1) return [];

    return Array.from({ length: Math.min(current - 1, data?.boost?.maxOptions ?? current - 1) }, (_, index) => index + 1);
  }, [boostQuote?.currentPosition, data?.queuePosition, data?.boost?.maxOptions]);

  const storePath = data?.partnerSlug && data?.storeSlug ? "/" + data.partnerSlug + "/" + data.storeSlug : "/";
  const messages = data?.chatMessages || [];
  const refresh = () => fetchStatus({ quiet: Boolean(data) });
  const canChat = data?.status === "PAID";
  const showBoost = data?.stage === "PREPARING" && data.boost?.available && !data.boost.active && data.queuePosition > 1;

  useEffect(() => {
    if (!showBoost) setBoostOpen(false);
  }, [showBoost]);

  if (!data) return <main className="ot-page" lang={storefrontLocale}>
    <section className="ot-panel ot-empty" role="status">
      <h1>{loading ? t("Consultando tu pedido…") : t("No pudimos cargar el pedido")}</h1>
      {!loading && <><button type="button" className="ot-btn" onClick={refresh}>{t("Reintentar")}</button>
        <Link to="/">{t("Volver")}</Link></>}
    </section>
  </main>;

  return <main className="ot-page" lang={storefrontLocale} style={buildBrandThemeStyle(data.branding || {})}>
    <div className="ot-wrap">
      <header className="ot-row ot-header">
        <div className="ot-brand">
          <PartnerLogo src={data.branding?.brandLogoUrl} name={data.partnerName} />
          <div><strong>{data.partnerName || t("Tienda")}</strong><small>{data.storeName}</small></div>
        </div>
        <Link to={storePath}><Icon name="arrow" />{t("Volver a la tienda")}</Link>
      </header>
      {error && <p role="alert" className="ot-warning">{t("No se pudo actualizar. Estás viendo el último estado disponible.")}</p>}
      <div className="ot-layout">
        <div className="ot-main">
          <Status data={data} refreshing={refreshing} refresh={refresh} onBoost={showBoost ? openBoostModal : null} />
          {data.stage !== "CANCELED" && <Fulfilment data={data} code={code} refresh={refresh}
            onRequested={scheduleChange => setData(current => current?.canRequestSchedule ? { ...current, scheduleChange } : current)} />}
          {canChat && <section className="ot-panel ot-chat" id="chat">
            <button type="button" className="ot-row ot-chatToggle" aria-expanded={chatOpen}
              onClick={() => setChatOpen(open => !open)}>
              <Icon name="chat" /><span>{chatOpen ? t("Cerrar chat") : t("Escribir a la tienda")}</span>
              {messages.length > 0 && <b>{messages.length}</b>}
              <strong aria-hidden="true">{chatOpen ? "−" : "+"}</strong>
            </button>
            {chatOpen && <div className="ot-chatBody">
              <div className="ot-chatThread" role="log" aria-label={t("Mensajes del pedido")}>
                {messages.map(message => <div key={message.id} className={message.sender === "CUSTOMER" ? "ot-mine" : ""}>
                  <small>{message.sender === "CUSTOMER" ? t("Tú") : data.storeName || t("Tienda")} · {orderTime(message.createdAt, data.receipt?.timeZone)}</small>
                  {message.text}
                </div>)}
              </div>
              <form onSubmit={sendChatReply}>
                <textarea id="chat-reply" value={chatText} onChange={event => setChatText(event.target.value)}
                  aria-label={t("Tu mensaje")} placeholder={t("Tu mensaje")} rows={3} maxLength={600} disabled={chatSending} />
                {chatMessage && <p role="status">{chatMessage}</p>}
                <button className="ot-btn" disabled={chatSending || chatText.trim().length < 2}>{chatSending ? t("Enviando…") : t("Enviar mensaje")}</button>
              </form>
            </div>}
          </section>}
          {data.stage !== "CANCELED" && !boostOpen && boostMessage && <p role="status">{boostMessage}</p>}
        </div>
        {data.stage !== "CANCELED" && <Receipt data={data} />}
      </div>
    </div>
    {boostOpen && showBoost && <dialog className="ot-panel ot-boostModal" ref={element => {
      if (element && !element.open) element.showModal();
    }} onCancel={() => setBoostOpen(false)} aria-labelledby="ot-boost-title">
      <div className="ot-row">
        <h2 id="ot-boost-title">{t("Boost para avanzar en la cola")}</h2>
        <button type="button" aria-label={t("Cerrar")} onClick={() => setBoostOpen(false)}>×</button>
      </div>
      {boostQuote && boostQuote.positionsToJump > 0 && <div className="ot-jump">
        <div><small>{t("Posición actual")}</small><strong>#{boostQuote.currentPosition}</strong></div>
        <Icon name="arrow" />
        <div><small>{t("Nueva posición")}</small><strong>#{boostQuote.targetPosition}</strong></div>
      </div>}
      {boostQuote && boostOptions.length > 1 && <div className="ot-boostOptions">
        {boostOptions.map(target => <button type="button" key={target} disabled={boostLoading}
          aria-pressed={String(boostTarget) === String(target)} onClick={() => {
            setBoostTarget(String(target));
            loadBoostQuote(String(target));
          }}>{t("Posición #{}", target)}</button>)}
      </div>}
      {boostQuote && !(boostQuote.positionsToJump > 0) && <p>{t("No hay posiciones disponibles para activar Boost ahora mismo.")}</p>}
      {boostMessage && <p role="status">{boostMessage}</p>}
      <button type="button" className="ot-btn" onClick={activateBoost}
        disabled={boostLoading || !boostQuote || !(boostQuote.positionsToJump > 0)}>
        {boostLoading ? t("Procesando…") : boostQuote ? t("Activar Boost · {}", formatMoney(boostQuote.amount, boostQuote.currency)) : t("Activar Boost")}
      </button>
    </dialog>}
  </main>;
}
