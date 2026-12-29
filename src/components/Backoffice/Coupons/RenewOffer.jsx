import { useEffect, useRef, useState } from "react";
import api from "../../../setupAxios";
import { createBackofficeTranslator } from "../../../constants/i18n";
import SetupArt from "../Notifications/SetupArt";

const localMinute = date => new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export default function RenewOffer({ offer, section = "incentives", partnerId, language, onClose, onSaved, onEdit }) {
  const t = createBackofficeTranslator(language);
  const gift = section === "incentives";
  const canRenew = !gift || Boolean(offer.rewardVariant);
  const dialog = useRef(null);
  const [start, setStart] = useState(() => localMinute(new Date()));
  const [end, setEnd] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  const submit = async event => {
    event.preventDefault();
    if (saving || !canRenew) return;
    const from = new Date(start), until = new Date(end);
    if (!(until > from && +until > Date.now()) || localMinute(from) !== start || localMinute(until) !== end) {
      setError(t("incentives.invalid"));
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (gift) await api.patch("/api/incentives/" + offer.id + "/renew", {
        partnerId, startsAt: from.toISOString(), endsAt: until.toISOString(), updatedAt: offer.updatedAt,
      });
      else await api.patch("/api/coupons/renewals", {
        partnerId, section, id:offer.id, previousExpiry:offer.expiresAt, updatedAt:offer.updatedAt,
        activeFrom:from.toISOString(), expiresAt:until.toISOString(),
      });
      onSaved();
    } catch (error) {
      const data = error.response?.data;
      const key = { offer_changed:"offerChanged", incentive_changed:"changed", incentive_not_found:"changed", schedule_conflict:"conflict",
        no_valid_window:"noSlot", invalid_dates:"invalid", reward_variant_unavailable:"repair" }[data?.error];
      setError(t("incentives." + (key || "failed"), { name:data?.conflict }));
      setSaving(false);
    }
  };

  return (
    <dialog ref={dialog} className="cp-renewDialog" aria-labelledby="renew-title"
      onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}>
      <form onSubmit={submit}>
        <SetupArt id={gift ? "renew-gift" : "renew-" + section} />
        <h3 id="renew-title">{t(gift ? "incentives.renewGift" : "renewal." + section)}</h3>
        <div className="cp-renewSummary">
          <strong>{offer.name}</strong>
          <span>{t("incentives.expiredDate", { date: new Intl.DateTimeFormat(language, {
            dateStyle:"medium", timeStyle:"short",
          }).format(new Date(gift ? offer.endsAt : offer.expiresAt)) })}</span>
        </div>
        {canRenew ? <>
          <p>{t(gift ? "incentives.renewHelp" : "renewal.help")}</p>
          <label className="cp-field">{t("incentives.newStart")}
            <input required type="datetime-local" value={start} disabled={saving} onChange={e => setStart(e.target.value)} />
          </label>
          <label className="cp-field">{t("incentives.newEnd")}
            <input required type="datetime-local" value={end} disabled={saving} onChange={e => setEnd(e.target.value)} />
          </label>
          <small>{Intl.DateTimeFormat().resolvedOptions().timeZone}</small>
          {offer.availabilityWarning && <p>{offer.availabilityWarning}</p>}
        </> : <p role="alert">{t("incentives.repair")}</p>}
        {error && <p role="alert">{error}</p>}
        <div className="cp-renewActions">
          <button type="button" disabled={saving} onClick={onClose}>{t("incentives.cancel")}</button>
          {canRenew ? (
            <button type="submit" disabled={saving}>{saving ? "…" : t("incentives.confirm")}</button>
          ) : <button type="button" onClick={onEdit}>{t("incentives.edit")}</button>}
        </div>
      </form>
    </dialog>
  );
}
