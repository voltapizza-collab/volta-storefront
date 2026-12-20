import { useCallback, useEffect, useRef, useState } from "react";
import { storefrontLocale } from "../../utils/storefrontLocale";
import { consent, optedIn, record } from "../../utils/storefrontFunnel";
import useStudy from "./useStudy";
import "./FunnelConsent.css";

const studyText = {
  es: ["Esta tienda cuenta acciones por pantalla y día sin identificar visitas. Conserva los totales hasta 63 días.", "Excluir este navegador"],
  en: ["This store counts actions by page and day without identifying visits. Totals are kept for up to 63 days.", "Exclude this browser"],
  it: ["Il negozio conta le azioni per pagina e giorno senza identificare le visite. I totali sono conservati fino a 63 giorni.", "Escludi questo browser"],
  fr: ["Ce commerce compte les actions par page et par jour sans identifier les visites. Les totaux sont conservés jusqu’à 63 jours.", "Exclure ce navigateur"],
  pt: ["Esta loja conta ações por página e por dia sem identificar visitas. Os totais são guardados até 63 dias.", "Excluir este navegador"],
};

const labels = {
  es: ["Ayudar a mejorar la compra", "Opcional. En esta pestaña compartes con este negocio los pasos, errores y resultado de la compra, sin datos de contacto. Se conservan hasta 63 días. Desmarca para dejar de compartir."],
  en: ["Help improve checkout", "Optional. In this tab, share steps, errors and order outcomes with this business for up to 63 days, without contact details. Uncheck to stop sharing."],
  it: ["Aiuta a migliorare gli acquisti", "Facoltativo. In questa scheda condividi con questo esercizio passaggi, errori ed esito per un massimo di 63 giorni, senza dati di contatto. Deseleziona per interrompere."],
  fr: ["Aider à améliorer les achats", "Facultatif. Dans cet onglet, partagez les étapes, les erreurs et le résultat avec ce commerce pendant 63 jours au maximum, sans coordonnées. Décochez pour arrêter."],
  pt: ["Ajudar a melhorar a compra", "Opcional. Neste separador, partilhe com este negócio os passos, erros e resultado durante até 63 dias, sem dados de contacto. Desmarque para parar."],
};

const privacy = {
  es: "En estudios temporales de Volta se cuentan acciones por pantalla y día, sin cookies de seguimiento ni identificadores de visitante. También se cuenta cuántos pagos interrumpidos se recuperan, sin asociarlos con esas acciones. Los datos del estudio se conservan hasta 63 días. Puedes excluir este navegador en el aviso de la tienda. Guardamos esa preferencia para esta pizzería. Vincular pasos con el resultado del pedido requiere activar «Ayudar a mejorar la compra» por separado.",
  en: "During temporary Volta studies, actions are counted by page and day without tracking cookies or visitor IDs. We also count recovered payments separately from those actions. Study data is kept for up to 63 days. You can exclude this browser in the store notice. We save that choice for this store. Linking steps to an order outcome requires opting into “Help improve checkout” separately.",
  fr: "Pendant les études temporaires de Volta, les actions sont comptées par page et par jour sans cookies de suivi ni identifiants de visiteur. Les paiements récupérés sont comptés séparément de ces actions. Les données de l’étude sont conservées jusqu’à 63 jours. Vous pouvez exclure ce navigateur dans l’avis de la boutique. Ce choix est enregistré pour cette boutique. Relier les étapes au résultat de la commande nécessite un accord distinct.",
  it: "Durante gli studi temporanei di Volta le azioni vengono contate per pagina e giorno senza cookie di tracciamento o identificativi dei visitatori. I pagamenti recuperati vengono contati separatamente da queste azioni. I dati dello studio sono conservati fino a 63 giorni. Puoi escludere questo browser nell’avviso del negozio. Salviamo la scelta per questo negozio. Collegare i passaggi all’esito dell’ordine richiede un consenso separato.",
  pt: "Durante os estudos temporários da Volta, as ações são contadas por página e dia sem cookies de rastreio nem identificadores de visitantes. Os pagamentos recuperados são contabilizados separadamente dessas ações. Os dados do estudo são guardados até 63 dias. Pode excluir este navegador no aviso da loja. Guardamos essa opção para esta loja. Associar os passos ao resultado do pedido exige consentimento separado.",
};

export const studyPrivacy = privacy[storefrontLocale] || privacy.es;

export function useFunnel(partnerId, storeId = null, mode = null, { compact = false, pickupOrigin, modeChange, selector } = {}) {
  const { count, active, optOut } = useStudy(partnerId, storeId);
  // Only the aggregate study splits pickup. Consented journeys retain the service mode.
  const aggregateMode = mode !== "pickup" ? mode || null :
    pickupOrigin === "automatic" ? "pickup_auto" : pickupOrigin === "chosen" ? "pickup_user" : "pickup";
  useEffect(() => {
    const confirmed = mode === "delivery"
      ? ["from_auto_pickup", "from_chosen_pickup", "from_pickup"].includes(modeChange)
      : mode === "pickup" && modeChange === "from_delivery";
    if (!partnerId || !storeId) return;
    if (confirmed) count(aggregateMode, modeChange, selector?.context);
    else if (!modeChange && selector && ["selector_same", "selector_cancel"].includes(selector.result)) {
      // Reconfirming automatic pickup makes it chosen for subsequent actions.
      count(selector.mode, selector.result, selector.context);
    }
  }, [count, modeChange, selector, partnerId, storeId, aggregateMode, mode]);
  function openSelector(source, options) {
    const context = source + "_" + (options || "unknown");
    count(aggregateMode, "selector_open", context);
    return { mode: aggregateMode, context };
  }
  const [choice, setChoice] = useState(null);
  const enabled = Boolean(partnerId && (choice?.id === partnerId ? choice.enabled : optedIn(partnerId)));
  const recordStep = useCallback((step, reason) => {
    if (enabled) return record(partnerId, storeId, mode || null, step, reason);
  }, [enabled, partnerId, storeId, mode]);
  const track = useCallback((step, reason, action = step) => {
    count(aggregateMode, action, reason);
    return recordStep(step, reason);
  }, [count, aggregateMode, recordStep]);
  function change(value) {
    setChoice({ id: partnerId, enabled: consent(partnerId, value) });
  }
  return { track, openSelector, catalog: { count, aggregateMode, recordStep }, studyActive: active, control: partnerId ? <FunnelConsent compact={compact} enabled={enabled} change={change} active={active} optOut={optOut} /> : null };
}

export function useFunnelStep(track, step, visible, reason = null) {
  useEffect(() => {
    if (visible) track(step, reason);
  }, [track, step, visible, reason]);
}

// Pin availability to the opening. Background refreshes and crossing a
// closing time must never turn one opening into several different counters.
export function useCatalogStep({ count, aggregateMode, recordStep }, step, visible, options) {
  // Voluntary journeys do not wait for availability or receive its context.
  useFunnelStep(recordStep, step, visible);
  const automatic = aggregateMode === "pickup_auto" && step === "menu";
  const context = automatic ? options : null;
  const sent = useRef(false);
  useEffect(() => {
    sent.current = false;
  }, [visible, step, aggregateMode, count]);
  useEffect(() => {
    if (!visible || sent.current) return;
    const emit = value => {
      sent.current = true;
      count(aggregateMode, step, value);
    };
    if (automatic && !context) {
      const timer = setTimeout(() => emit("unknown"), 2500);
      return () => clearTimeout(timer);
    }
    emit(context);
  }, [visible, step, aggregateMode, count, automatic, context]);
}

function FunnelConsent({ enabled, change, active, optOut, compact }) {
  const [info, exclude] = studyText[storefrontLocale] || studyText.es;
  const [title, detail] = labels[storefrontLocale] || labels.es;
  const studyInfo = active && <div className="sf-studyInfo">{info} <button type="button" onClick={optOut}>{exclude}</button></div>;
  return (
    <div className="sf-funnelConsent">
      {!compact && studyInfo}
      <details>
        <summary>{title}{enabled ? " ✓" : ""}</summary>
        {compact && studyInfo}
        <label>
          <input type="checkbox" checked={enabled} onChange={event => change(event.target.checked)} />
          <span>{detail}</span>
        </label>
      </details>
    </div>
  );
}
