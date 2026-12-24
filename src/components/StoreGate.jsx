import { isStorePaused, serviceOptions, storeAllowsDelivery, takesOnlineOrders } from "../utils/storefrontServiceModes";
import { MethodIcon } from "./Storefront/DeliveryMethodSelector";
import { useFunnel, useFunnelStep } from "./Storefront/FunnelConsent";
import { sfText, storefrontLocale } from "../utils/storefrontLocale";
import { readRecentStores, rememberStore } from "../utils/recentStores";
import { useNavigate } from "react-router-dom";
import { useCallback, useState } from "react";
import PartnerLogo from "./PartnerLogo";
import RecentOrders from "./Storefront/RecentOrders";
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
  const configuredStores = activeStores.filter(takesOnlineOrders);
  const pausedStores = activeStores.filter(candidate => isStorePaused(availabilityByStore[candidate.id] || candidate));
  const availableStores = activeStores.filter(candidate => {
    const live = availabilityByStore[candidate.id];
    return live ? live.acceptingOrders && !isStorePaused(live) &&
      (takesOnlineOrders(candidate) || isStorePaused(candidate)) : takesOnlineOrders(candidate);
  });
  const openStores = availableStores.filter(candidate =>
    availabilityByStore[candidate.id]?.serviceOpen ?? (candidate.orderStatus === "open"));
  const choices = openStores.length ? openStores : availableStores;
  const singleStore = choices.length === 1 ? choices[0] : null;
  const catalogOnly = !choices.length
    ? pausedStores.find(candidate => candidate.slug === pickedSlug) || pausedStores[0] ||
      (activeStores.length === 1 ? activeStores[0] : null) : null;
  const pausedCatalog = pausedStores.includes(catalogOnly);
  const targetStore = singleStore || choices.find(candidate => candidate.slug === pickedSlug) || catalogOnly;
  const choosing = choices.length > 1 && !targetStore;
  const closed = Array.isArray(partner?.stores) && !store && choices.length === 0;
  const allowDeliverySearch = choices.some(storeAllowsDelivery);
  const availability = availabilityByStore[targetStore?.id];
  const { available, deliveryOnly, showModes } = serviceOptions(targetStore, availability);
  const singleModeLabel = available && !showModes && sfText(deliveryOnly ? "Solo reparto" : "Solo recogida");
  // A branch change is still the same visit to the partner entrance.
  const { track, control } = useFunnel(canOrder ? partner.id : null,
    configuredStores.length === 1 ? configuredStores[0].id : null, null, { compact: true });
  useFunnelStep(track, "entry", canOrder);
  const actionLabel = !targetStore ? sfText("Elegir tienda")
    : !available ? sfText("Ver carta")
    : availability.serviceOpen ? sfText("Pedir en línea") : sfText("Ver carta y programar");

  const handleOrder = (mode = null) => {
    if (!canOrder || choosing || (closed && !catalogOnly)) return;
    const askAddress = mode === "delivery" || (deliveryOnly && available);
    const directMenu = targetStore?.slug && !askAddress;
    if (directMenu) {
      try { window.sessionStorage.removeItem("volta_storefront_delivery_selection"); } catch {}
    }
    navigate(directMenu ? `/${partner.slug}/${targetStore.slug}` : `/${partner.slug}/order`, {
      state: {
        orderTrail: directMenu ? "store" : "landing",
        partnerName: name,
        ...(directMenu ? {
          storeName: targetStore.storeName,
          serviceMode: deliveryOnly ? "delivery" : "pickup",
          ...(!deliveryOnly ? { pickupOrigin: mode === "pickup" ? "chosen" : "automatic" } : {}),
          deliveryAddress: "", deliveryAddressLine2: "", deliveryResolution: null,
        } : {}),
        ...(askAddress ? { startServiceMode: "delivery", currentStoreSlug: targetStore.slug } : {}),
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
        {canOrder && <RecentOrders partnerId={partner.id} storeId={store?.id} />}
        {canOrder && choosing && (
          <StorePicker key={JSON.stringify(choices.map(candidate => candidate.slug))} stores={choices}
            onSelect={candidate => {
              rememberStore(partner.slug, candidate.slug);
              setPickedSlug(candidate.slug);
            }} />
        )}
        {canOrder && targetStore && (!catalogOnly || pausedCatalog) && (
          <LiveStoreAvailability key={targetStore.id} store={targetStore} onAvailabilityChange={rememberAvailability} />
        )}
        {canOrder && closed && !pausedCatalog && <p className="sf-storeGateStatus" role="status">
          {catalogOnly?.orderStatus === "hours_missing" ? sfText("Horario pendiente de confirmar") : sfText("Pedidos online cerrados")}
        </p>}
        {canOrder && singleModeLabel && <strong className="sf-entrySingleMode">{singleModeLabel}</strong>}
        {canOrder && showModes ? (
          <div className="sf-entryModes" role="group" aria-labelledby="sf-entryModes-title">
            <strong id="sf-entryModes-title">{sfText("Elige cómo recibirlo")}</strong>
            <div className="sf-entryModes__options">
              <button type="button" className="mcp-orderButton" onClick={() => handleOrder("pickup")}>
                <MethodIcon />{sfText("Recogida")}
              </button>
              <button type="button" className="mcp-orderButton" onClick={() => handleOrder("delivery")}>
                <MethodIcon delivery />{sfText("A domicilio")}
              </button>
            </div>
            <button type="button" className="sf-gateLink" onClick={() => handleOrder()}>{sfText("Ver carta")}</button>
          </div>
        ) : !choosing && (!closed || catalogOnly || !canOrder) && (
          <button type="button" className="mcp-orderButton" onClick={() => handleOrder()}
            disabled={!canOrder} aria-label={`${actionLabel} - ${name}`}>
            {actionLabel}
          </button>
        )}
        {canOrder && choices.length > 1 && (targetStore || allowDeliverySearch) && (
          <div className="sf-gateActions">
            {targetStore && <button className="sf-gateLink" type="button" onClick={() => setPickedSlug("")}>
              {sfText("Otras tiendas")}
            </button>}
            {choosing && allowDeliverySearch && <button className="sf-gateLink" type="button" onClick={() =>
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
