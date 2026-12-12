import { useFunnel, useFunnelStep } from "./Storefront/FunnelConsent";
import { sfText, storefrontLocale } from "../utils/storefrontLocale";
import { useNavigate } from "react-router-dom";
import { useCallback, useState } from "react";
import PartnerLogo from "./PartnerLogo";
import LiveStoreAvailability from "./Storefront/StoreAvailabilityNotice";
import { buildBrandThemeStyle } from "../constants/branding";
import "../styles/Storefront.css";

export default function StoreGate({ partner: suppliedPartner, store, loading = false, error = "" }) {
  const navigate = useNavigate();
  const partner = suppliedPartner || store?.partner;
  const name = partner?.name || store?.storeName || partner?.slug || sfText("Pizzería");
  const canOrder = Boolean(partner?.slug && !loading && !error);
  const [availabilityByStore, setAvailabilityByStore] = useState({});
  const rememberAvailability = useCallback((id, availability) => {
    setAvailabilityByStore(previous => ({ ...previous, [id]: availability }));
  }, []);
  const activeStores = (partner?.stores || []).filter(candidate => candidate.active !== false);
  const availableStores = activeStores.filter(candidate => candidate.acceptingOrders !== false &&
    (candidate.pickupEnabled !== false || candidate.deliveryEnabled !== false));
  const targetStore = store || (availableStores.length === 1 ? availableStores[0] : activeStores.length === 1 ? activeStores[0] : null);
  const availability = availabilityByStore[targetStore?.id];
  const canSchedule = availability?.acceptingOrders && availability?.requiresSchedule &&
    availability?.days?.some(day => day.slots?.some(slot => Date.parse(slot.scheduledFor) > Date.now()));
  const { track, control } = useFunnel(canOrder ? partner.id : null, targetStore?.id);
  useFunnelStep(track, "entry", canOrder);
  const actionLabel = targetStore
    ? availability?.acceptingOrders && availability?.serviceOpen ? sfText("Pedir en línea") : canSchedule ? sfText("Ver carta y programar") : sfText("Ver carta")
    : sfText("Elegir tienda");

  const handleOrder = () => {
    if (!canOrder) return;
    const deliveryOnly = targetStore?.pickupEnabled === false && targetStore?.deliveryEnabled !== false;
    const directPickup = targetStore?.slug && !deliveryOnly;
    if (directPickup) {
      try { window.sessionStorage.removeItem("volta_storefront_delivery_selection"); } catch {}
    }
    navigate(directPickup ? `/${partner.slug}/${targetStore.slug}` : `/${partner.slug}/order`, {
      state: {
        orderTrail: directPickup ? "store" : "landing",
        partnerName: name,
        ...(directPickup ? {
          storeName: targetStore.storeName, serviceMode: "pickup",
          deliveryAddress: "", deliveryAddressLine2: "", deliveryResolution: null,
        } : {}),
        ...(deliveryOnly ? { startServiceMode: "delivery", currentStoreSlug: targetStore.slug } : {}),
      },
    });
  };

  return (
    <main lang={storefrontLocale} className="mcp-landing" aria-label={name} aria-busy={loading}
      style={buildBrandThemeStyle(!loading && !error ? partner || {} : {})}>
      <section className="mcp-landing__stage">
        <div className="mcp-logoStage">
          <span className="mcp-logoRipples" aria-hidden="true" />
          {loading ? (
            <p className="sf-storeGateStatus" role="status">{sfText("Cargando pizzería…")}</p>
          ) : error ? (
            <p className="sf-storeGateStatus" role="alert">{error}</p>
          ) : (
            <PartnerLogo
              src={partner?.brandLogoUrl}
              name={name}
              className="mcp-logo mcp-logo--base"
              fallback={<h1 className="sf-storeGateName">{name}</h1>}
            />
          )}
        </div>
        {!loading && !error && <div className="sf-availabilityList">
          {(store ? [store] : partner?.stores || []).filter(candidate => candidate.active !== false).map(candidate =>
            <LiveStoreAvailability key={`${partner?.slug}:${candidate.id}`} store={candidate} onAvailabilityChange={rememberAvailability} />)}
        </div>}
        <button type="button" className="mcp-orderButton" onClick={handleOrder}
          disabled={!canOrder} aria-label={`${actionLabel} - ${name}`}>
          {actionLabel}
        </button>
        {control}
      </section>
    </main>
  );
}
