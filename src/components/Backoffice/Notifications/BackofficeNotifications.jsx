import { accessDestination } from '../../../auth/webSession';
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import useBackofficeNotifications, { mergeNotificationHistory, notificationKey } from "./useBackofficeNotifications";
import SetupArt from "./SetupArt";
import EmptySmsPump from "./EmptySmsPump";
import { isEmptySmsNotice, localizeNotification, offerSetupModules } from "./notificationContent";
import { createBackofficeTranslator, normalizeBackofficeLanguage } from "../../../constants/i18n";
import "../../../styles/BackofficeNotifications.css";

const destinations = {
  ...Object.fromEntries(Object.keys(offerSetupModules).map(id => [id, "/Backoffice?section=" + id])),
  "sms-credits": "/Backoffice?section=sms-credits",
  communications: "/Backoffice?section=communications",
  settings: "/Backoffice?section=settings",
  "settings-tracking": "/Backoffice?section=settings-tracking",
};

function NoticeIcon({ sms = false }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {sms ? <><path d="M7 5h18a3 3 0 0 1 3 3v13a3 3 0 0 1-3 3H14l-7 5v-5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z" /><path d="M16 10v6m0 4h.01" /></>
        : <><path d="M23 10a7 7 0 0 0-14 0c0 10-4 10-4 13h22c0-3-4-3-4-13ZM13 27h6" /><path d="M16 2V1" /></>}
    </svg>
  );
}

export default function BackofficeNotifications({ partnerId, onNavigate, language = "es", editingOffer = false }) {
  const locale = normalizeBackofficeLanguage(language);
  const t = useMemo(() => createBackofficeTranslator(locale), [locale]);
  const { notifications, read, history, error, updatesUnavailable, loading, markRead, refresh } = useBackofficeNotifications(partnerId);
  const [queue, setQueue] = useState([]);
  const [manualOpen, setManualOpen] = useState(false);
  const [folder, setFolder] = useState('inbox');
  const [selectedKey, setSelectedKey] = useState(null);
  const surfaced = useRef(new Set());
  const setupShown = useRef(false);
  const dialogRef = useRef(null);
  const triggerRef = useRef(null);
  const pending = notifications.filter(item => item.requiresAction || !read.includes(notificationKey(item)));
  const archived = mergeNotificationHistory(history.filter(item => !item.id.startsWith("renew-")), notifications.filter(item => !item.requiresAction && read.includes(notificationKey(item))));
  const current = localizeNotification(manualOpen ? [...notifications, ...archived].find(item => notificationKey(item) === selectedKey)
    : queue.map(key => pending.find(item => notificationKey(item) === key)).find(Boolean), locale, t);
  const setup = Boolean(current && offerSetupModules[current.id]);
  const emptySms = isEmptySmsNotice(current);
  const emptyBalance = notifications.some(isEmptySmsNotice);
  const emptyLabel = "0 " + t("notices.smsAvailable");
  const open = Boolean(current) || manualOpen;
  const pendingCount = pending.length;
  const unreadCount = pending.filter(item => !item.requiresAction).length;

  useEffect(() => {
    const liveKeys = new Set(notifications.map(notificationKey));
    // A resolved operational alert can fire again if the balance drops in this opening.
    surfaced.current = new Set([...surfaced.current].filter((key) => liveKeys.has(key)));
    // Only one setup suggestion opens automatically per visit. All remain in Notices.
    const fresh = notifications.filter(item => {
      const key = notificationKey(item);
      if (surfaced.current.has(key) || (!item.requiresAction && read.includes(key))) return false;
      if (!offerSetupModules[item.id]) return true;
      if (editingOffer || setupShown.current) return false;
      setupShown.current = true;
      return true;
    });
    fresh.forEach((item) => surfaced.current.add(notificationKey(item)));
    if (fresh.length) {
      setManualOpen(false);
      setSelectedKey(null);
    }
    setQueue((previous) => {
      const remaining = previous.filter(key => notifications.some(item => notificationKey(item) === key && (item.requiresAction || !read.includes(key))));
      if (!fresh.length && remaining.length === previous.length) return previous;
      const queued = new Set([...fresh.map(notificationKey), ...remaining]);
      // Preserve the server's priority when a new release arrives during an urgent alert.
      return notifications.map(notificationKey).filter((key) => queued.has(key));
    });
  }, [notifications, read, editingOffer]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return undefined;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      const destination = previousFocus?.isConnected && previousFocus !== document.body ? previousFocus : triggerRef.current;
      destination?.focus();
    };
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog?.open && !dialog.contains(document.activeElement)) {
      dialog.querySelector('button')?.focus();
    }
  }, [open, current?.id, current?.revision, manualOpen, folder]);

  const close = () => { setQueue([]); setManualOpen(false); setSelectedKey(null); };
  const advance = () => {
    if (!current) return;
    if (manualOpen) { setSelectedKey(null); return; }
    markRead(current);
    const remaining = queue.filter(key => key !== notificationKey(current) && pending.some(item => notificationKey(item) === key));
    setQueue(remaining);
    if (!remaining.length && !current.requiresAction && unreadCount === 1) {
      setFolder('inbox');
      setManualOpen(true);
    }
  };
  const openFolder = (next = 'inbox') => {
    setQueue([]); setFolder(next); setSelectedKey(null); setManualOpen(true);
  };
  const openNotices = () => {
    if (!pending.length) { openFolder(); return; }
    setSelectedKey(null);
    setManualOpen(false);
    setQueue(pending.map(notificationKey));
  };
  const renewalId = current?.action?.target === "renew-gift" ? Number(current.action.incentiveId) : null;
  const targetHref = current?.action && destinations[current.action.target] && (
    (accessDestination().partnerSlug ? "/backoffice/" + encodeURIComponent(accessDestination().partnerSlug) +
      "?section=" + encodeURIComponent(current.action.target) : destinations[current.action.target]) +
    (renewalId ? "&incentiveId=" + renewalId : "")
  );
  const navigate = (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    markRead(current);
    close();
    if (renewalId) onNavigate(current.action.target, renewalId);
    else onNavigate(current.action.target);
  };
  const remainingCount = pending.length;
  const keepFocusInDialog = (event) => {
    if (event.key !== "Tab") return;
    const controls = [...event.currentTarget.querySelectorAll("button:not(:disabled), a[href]")];
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault(); last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first?.focus();
    }
  };

  return (
    <>
      <button type="button" ref={triggerRef} className={emptyBalance ? "bo-notices-trigger is-sms-empty" : "bo-notices-trigger"} onClick={openNotices} aria-haspopup="dialog"
        aria-label={`${t("notices.title")}${pendingCount ? `: ${t("notices.pending", { count: pendingCount })}` : ""}${emptyBalance ? ". " + emptyLabel : ""}${error ? `. ${t("notices.checkFailed")}` : ""}`}>
        <NoticeIcon sms={emptyBalance} />
        <span>{t("notices.title")}<small>{emptyBalance && !error ? emptyLabel : t(error ? "notices.checkFailed" : loading ? "notices.checking" : pendingCount ? "notices.somethingNew" : updatesUnavailable ? "notices.updatesPending" : "notices.upToDate")}</small></span>
        {(pendingCount > 0 || error) && <strong className="bo-notices-count">{error ? "!" : pendingCount}</strong>}
      </button>

      {createPortal(
        <dialog ref={dialogRef} className={"bo-notices-dialog" + (emptySms ? " is-sms-empty" : setup ? " is-setup" : "")} lang={locale} aria-labelledby={emptySms ? "bo-empty-sms-count bo-notice-title" : "bo-notice-title"} aria-describedby="bo-notice-message"
          onKeyDown={keepFocusInDialog}
          onCancel={(event) => { event.preventDefault(); close(); }}>
          <div className="bo-notices-header">
            <div className="bo-notices-brand"><img src="/favicon.svg" alt="" /><span>VOLTA<small>{t("notices.tagline")}</small></span></div>
            <button className="bo-notices-close" type="button" onClick={close} aria-label={t("notices.close")}>×</button>
          </div>
          <div className="bo-notices-body">
            {(error || updatesUnavailable) && <div className="bo-notices-error" role="status">
              {error ? `${t("notices.refreshFailed")} ${notifications.length > 0 ? t("notices.staleBalance") : ""}` : t("notices.updatesUnavailable")}{" "}
              <button type="button" onClick={refresh} disabled={loading}>{t(loading ? "notices.checking" : "notices.retry")}</button>
            </div>}
            {manualOpen && folder === 'history' && !current ? <>
              <h2 id="bo-notice-title">{t('notices.history')}</h2>
              <p id="bo-notice-message">{t('notices.historyHelp')}</p>
              <ul className="bo-notices-list">
                {archived.map(item => {
                  const notice = localizeNotification(item, locale, t);
                  return <li key={notificationKey(item)}>
                    <button type="button" className="bo-notices-open-item" onClick={() => setSelectedKey(notificationKey(item))}>
                      <span className={`bo-notices-dot is-${notice.severity}`} /><strong>{notice.title}</strong>
                      <small>{t('notices.read')}</small>
                    </button>
                  </li>;
                })}
              </ul>
              {archived.length === 0 && <p className="bo-notices-list-empty">{t('notices.historyEmpty')}</p>}
            </> : current ? <>
              {setup ? <SetupArt id={current.id} /> : emptySms ? <>
                <EmptySmsPump />
                <div className="bo-empty-count" id="bo-empty-sms-count" role="alert">
                  <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path d="M8.3 3a2 2 0 0 1 3.4 0l7 12a2 2 0 0 1-1.7 3H3a2 2 0 0 1-1.7-3Z" fill="currentColor" />
                    <path d="M10 7v4m0 3v.2" stroke="#ffbac1" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  {emptyLabel}
                </div>
              </> : <>
                <div className="bo-notices-eyebrow"><span className={`bo-notices-dot is-${current.severity}`} />{t(["critical", "urgent", "warning", "info"].includes(current.severity) ? `notices.${current.severity}` : "notices.important")}</div>
                <div className="bo-notices-symbol"><NoticeIcon sms={current.category === "sms"} /></div>
                {current.category === "sms" && <div className="bo-notices-balance"><strong>{new Intl.NumberFormat(locale).format(current.remaining)}</strong><span>{t("notices.smsAvailable")}</span></div>}
              </>}
              <h2 id="bo-notice-title">{current.title}</h2>
              <p id="bo-notice-message">{current.message}</p>
              {current.detail && <p className="bo-notices-detail">{current.detail}</p>}
              {!setup && current.publishedAt && <time className="bo-notices-date" dateTime={current.publishedAt}>
                {new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" }).format(new Date(current.publishedAt))}
                {read.includes(notificationKey(current)) && ` · ${t("notices.read")}`}
              </time>}
              <div className="bo-notices-actions">
                {targetHref && <a className="bo-notices-primary" href={targetHref} onClick={navigate}>
                  {current.action.label}<span aria-hidden="true">↗</span>
                </a>}
                <button className={current.action ? "bo-notices-secondary" : "bo-notices-primary"} type="button" onClick={advance}>
                  {t(manualOpen ? 'notices.backToList' : current.requiresAction ? "notices.remind" : "notices.markRead")}
                </button>
              </div>
            </> : <>
              <div className="bo-notices-symbol"><NoticeIcon /></div>
              <h2 id="bo-notice-title">{t(error ? "notices.errorTitle" : loading ? "notices.checkingTitle" : updatesUnavailable || pendingCount ? "notices.title" : "notices.upToDate")}</h2>
              <p id="bo-notice-message">{t(error ? "notices.errorMessage" : pendingCount ? "notices.pendingRecharge" : loading || updatesUnavailable ? "notices.emptyMessage" : "notices.inboxEmpty")}</p>
              <div className="bo-notices-actions">
                {unreadCount === 0 && archived.length > 0 && <button className="bo-notices-primary" type="button" onClick={() => openFolder('history')}>{t('notices.history')} <span>{archived.length}</span></button>}
                <button className={archived.length > 0 ? "bo-notices-secondary" : "bo-notices-primary"} type="button" onClick={close}>{t("notices.back")}</button>
              </div>
            </>}
          </div>
          <div className="bo-notices-footer"><span>{t(current?.requiresAction ? "notices.pendingRecharge" : "notices.footer")}</span>
            {!manualOpen && remainingCount > 1 && <span>{t(remainingCount === 2 ? "notices.moreOne" : "notices.moreMany", { count: remainingCount - 1 })}</span>}
          </div>
        </dialog>, document.body)}
    </>
  );
}
