import { useFunnel, useFunnelStep } from "./Storefront/FunnelConsent";
import { sfText, storefrontLocale } from "../utils/storefrontLocale";
import { readRecentStores, rememberStore } from "../utils/recentStores";
import { useNavigate } from "react-router-dom";
import { useCallback, useState } from "react";
import PartnerLogo from "./PartnerLogo";
import StorePicker from "./Storefront/StorePicker";
import LiveStoreAvailability from "./Storefront/StoreAvailabilityNotice";
import { buildBrandThemeStyle } from "../constants/branding";
import "../styles/Storefront.css";

export default function StoreGate({ partner, store, ...props }) {
  const business = partner || store?.partner;
  return <BusinessEntrance key={business?.slug} partner={business} store={store} {...props} />;
}

function BusinessEntrance({ partner, store, loading = false, error = "" }) {
  const navigate = useNavigate();
  const [pickedSlug, setPickedSlug] = useState(() => readRecentStores(partner?.slug)[0] || "");
  const name = partner?.name || store?.storeName || partner?.slug || sfText("Pizzería");
  const canOrder = Boolean(partner?.slug && !loading && !error);
  const [availabilityByStore, setAvailabilityByStore] = useState({});
  const rememberAvailability = useCallback((id, availability) => {
    setAvailabilityByStore(previous => ({ ...previous, [id]: availability }));
  }, []);
  const activeStores = (store ? [store] : partner?.stores || []).filter(candidate => candidate.active !== false);
  // orderStatus comes from the partner response. Only the chosen store needs live slot refreshes.
  const configuredStores = activeStores.filter(candidate =>
    candidate.acceptingOrders !== false && (candidate.pickupEnabled !== false || candidate.deliveryEnabled !== false) &&
    !["store_disabled", "reception_closed", "hours_missing"].includes(candidate.orderStatus));
  const availableStores = configuredStores.filter(candidate =>
    availabilityByStore[candidate.id]?.acceptingOrders !== false);
  const openStores = availableStores.filter(candidate =>
    candidate.orderStatus === "open" && availabilityByStore[candidate.id]?.serviceOpen !== false);
  const choices = openStores.length ? openStores : availableStores;
  const singleStore = choices.length === 1 ? choices[0] : null;
  const catalogOnly = !choices.length && activeStores.length === 1 ? activeStores[0] : null;
  const targetStore = singleStore || choices.find(candidate => candidate.slug === pickedSlug) || catalogOnly;
  const choosing = choices.length > 1 && !targetStore;
  const closed = Array.isArray(partner?.stores) && !store && choices.length === 0;
  const allowDeliverySearch = choices.some(candidate => candidate.deliveryEnabled !== false);
  const availability = availabilityByStore[targetStore?.id];
  const canSchedule = !catalogOnly && availability?.acceptingOrders && availability?.requiresSchedule &&
    availability?.days?.some(day => day.slots?.some(slot => Date.parse(slot.scheduledFor) > Date.now()));
  // A branch change is still the same visit to the partner entrance.
  const { track, control } = useFunnel(canOrder ? partner.id : null,
    configuredStores.length === 1 ? configuredStores[0].id : null, null, { compact: true });
  useFunnelStep(track, "entry", canOrder);
  const actionLabel = targetStore
    ? !catalogOnly && availability?.acceptingOrders && availability?.serviceOpen ? sfText("Pedir en línea") : canSchedule ? sfText("Ver carta y programar") : sfText("Ver carta")
    : sfText("Elegir tienda");

  const handleOrder = () => {
    if (!canOrder || choosing || (closed && !catalogOnly)) return;
    const deliveryOnly = !catalogOnly && targetStore?.pickupEnabled === false && targetStore?.deliveryEnabled !== false;
    const directPickup = targetStore?.slug && !deliveryOnly;
    if (directPickup) {
      try { window.sessionStorage.removeItem("volta_storefront_delivery_selection"); } catch {}
    }
    navigate(directPickup ? `/${partner.slug}/${targetStore.slug}` : `/${partner.slug}/order`, {
      state: {
        orderTrail: directPickup ? "store" : "landing",
        partnerName: name,
        ...(directPickup ? {
          storeName: targetStore.storeName, serviceMode: "pickup", pickupOrigin: "automatic",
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
          {loading ? (
            <p className="sf-storeGateStatus" role="status">{sfText("Cargando pizzería…")}</p>
          ) : error ? (
            <p className="sf-storeGateStatus" role="alert">{error}</p>
          ) : (
            <PartnerLogo
              src={partner?.brandLogoUrl}
              name={name}
              className="mcp-logo"
              fallback={<h1 className="sf-storeGateName">{name}</h1>}
            />
          )}
        </div>
        {canOrder && choosing && (
          <StorePicker key={JSON.stringify(choices.map(candidate => candidate.slug))} stores={choices}
            onSelect={candidate => {
              rememberStore(partner.slug, candidate.slug);
              setPickedSlug(candidate.slug);
            }} />
        )}
        {canOrder && targetStore && !catalogOnly && (
          <LiveStoreAvailability key={targetStore.id} store={targetStore} onAvailabilityChange={rememberAvailability} />
        )}
        {canOrder && closed && <p className="sf-storeGateStatus" role="status">
          {catalogOnly?.orderStatus === "hours_missing" ? sfText("Horario pendiente de confirmar") : sfText("Pedidos online cerrados")}
        </p>}
        {!choosing && (!closed || catalogOnly || !canOrder) && (
          <button type="button" className="mcp-orderButton" onClick={handleOrder}
            disabled={!canOrder} aria-label={`${actionLabel} - ${name}`}>
            {actionLabel}
          </button>
        )}
        {canOrder && choices.length > 1 && (targetStore || allowDeliverySearch) && (
          <div className="sf-gateActions">
            {targetStore && <button className="sf-gateLink" type="button" onClick={() => setPickedSlug("")}>
              {sfText("Otras tiendas")}
            </button>}
            {allowDeliverySearch && <button className="sf-gateLink" type="button" onClick={() =>
              navigate(`/${partner.slug}/order`, { state: { orderTrail: "landing", partnerName: name, startServiceMode: "delivery" } })}>
              {sfText("Enviar a casa")}
            </button>}
          </div>
        )}
        {control}
      </section>
    </main>
  );
}
