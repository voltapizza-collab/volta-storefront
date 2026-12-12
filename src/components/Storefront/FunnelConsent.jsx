import { useCallback, useEffect, useState } from "react";
import { storefrontLocale } from "../../utils/storefrontLocale";
import { consent, optedIn, record } from "../../utils/storefrontFunnel";
import "./FunnelConsent.css";

const labels = {
  es: ["Ayudar a mejorar la compra", "Opcional. En esta pestaña compartes con este negocio los pasos, errores y resultado de la compra, sin datos de contacto. Se conservan hasta 63 días. Desmarca para dejar de compartir."],
  en: ["Help improve checkout", "Optional. In this tab, share steps, errors and order outcomes with this business for up to 63 days, without contact details. Uncheck to stop sharing."],
  it: ["Aiuta a migliorare gli acquisti", "Facoltativo. In questa scheda condividi con questo esercizio passaggi, errori ed esito per un massimo di 63 giorni, senza dati di contatto. Deseleziona per interrompere."],
  fr: ["Aider à améliorer les achats", "Facultatif. Dans cet onglet, partagez les étapes, les erreurs et le résultat avec ce commerce pendant 63 jours au maximum, sans coordonnées. Décochez pour arrêter."],
  pt: ["Ajudar a melhorar a compra", "Opcional. Neste separador, partilhe com este negócio os passos, erros e resultado durante até 63 dias, sem dados de contacto. Desmarque para parar."],
};

export function useFunnel(partnerId, storeId = null, mode = null) {
  const [choice, setChoice] = useState(null);
  const enabled = Boolean(partnerId && (choice?.id === partnerId ? choice.enabled : optedIn(partnerId)));
  const track = useCallback((step, reason) => {
    if (enabled) return record(partnerId, storeId, mode || null, step, reason);
  }, [enabled, partnerId, storeId, mode]);
  function change(value) {
    setChoice({ id: partnerId, enabled: consent(partnerId, value) });
  }
  return { track, control: partnerId ? <FunnelConsent enabled={enabled} change={change} /> : null };
}

export function useFunnelStep(track, step, visible, reason = null) {
  useEffect(() => {
    if (visible) track(step, reason);
  }, [track, step, visible, reason]);
}

function FunnelConsent({ enabled, change }) {
  const [title, detail] = labels[storefrontLocale] || labels.es;
  return (
    <details className="sf-funnelConsent">
      <summary>{title}{enabled ? " ✓" : ""}</summary>
      <label>
        <input type="checkbox" checked={enabled} onChange={event => change(event.target.checked)} />
        <span>{detail}</span>
      </label>
    </details>
  );
}
