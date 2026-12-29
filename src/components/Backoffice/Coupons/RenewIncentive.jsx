import { useEffect, useRef, useState } from "react";
import api from "../../../setupAxios";
import { createBackofficeTranslator } from "../../../constants/i18n";
import SetupArt from "../Notifications/SetupArt";

const localMinute = date => new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export default function RenewIncentive({ incentive, partnerId, language, onClose, onSaved, onEdit }) {
  const t = createBackofficeTranslator(language);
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
    if (saving || !incentive.rewardVariant) return;
    const from = new Date(start), until = new Date(end);
    if (!(until > from && +until > Date.now()) || localMinute(from) !== start || localMinute(until) !== end) {
      setError(t("incentives.invalid"));
      return;
    }
    setSaving(true);
    setError("");
    try {
      await api.patch("/api/incentives/" + incentive.id + "/renew", {
        partnerId, startsAt: from.toISOString(), endsAt: until.toISOString(), updatedAt: incentive.updatedAt,
      });
      onSaved();
    } catch (error) {
      const data = error.response?.data;
      const key = { incentive_changed:"changed", incentive_not_found:"changed", schedule_conflict:"conflict",
        no_valid_window:"noSlot", invalid_dates:"invalid", reward_variant_unavailable:"repair" }[data?.error];
      setError(t("incentives." + (key || "failed"), { name:data?.conflict }));
      setSaving(false);
    }
  };

  return (
    <dialog ref={dialog} className="cp-renewDialog" aria-labelledby="renew-title"
      onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}>
      <form onSubmit={submit}>
        <SetupArt id="renew-gift" />
        <h3 id="renew-title">{t("incentives.renewGift")}</h3>
        <div className="cp-renewSummary">
          <strong>{incentive.name}</strong>
          <span>{t("incentives.expiredDate", { date: new Intl.DateTimeFormat(language, {
            dateStyle:"medium", timeStyle:"short",
          }).format(new Date(incentive.endsAt)) })}</span>
        </div>
        {incentive.rewardVariant ? <>
          <p>{t("incentives.renewHelp")}</p>
          <label className="cp-field">{t("incentives.newStart")}
            <input required type="datetime-local" value={start} disabled={saving} onChange={e => setStart(e.target.value)} />
          </label>
          <label className="cp-field">{t("incentives.newEnd")}
            <input required type="datetime-local" value={end} disabled={saving} onChange={e => setEnd(e.target.value)} />
          </label>
          <small>{Intl.DateTimeFormat().resolvedOptions().timeZone}</small>
          {incentive.availabilityWarning && <p>{incentive.availabilityWarning}</p>}
        </> : <p role="alert">{t("incentives.repair")}</p>}
        {error && <p role="alert">{error}</p>}
        <div className="cp-renewActions">
          <button type="button" disabled={saving} onClick={onClose}>{t("incentives.cancel")}</button>
          {incentive.rewardVariant ? (
            <button type="submit" disabled={saving}>{saving ? "…" : t("incentives.confirm")}</button>
          ) : <button type="button" onClick={onEdit}>{t("incentives.edit")}</button>}
        </div>
      </form>
    </dialog>
  );
}
