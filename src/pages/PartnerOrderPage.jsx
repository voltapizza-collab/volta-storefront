import { buildBrandThemeStyle } from "../constants/branding";
import { suggestDeliveryAddress } from "../utils/suggestDeliveryAddress";
import { isStorePaused, storeAllowsPickup, storeAllowsDelivery, takesOnlineOrders } from "../utils/storefrontServiceModes";
import { useFunnel, useFunnelStep } from "../components/Storefront/FunnelConsent";
import { sfText, storefrontLocale } from "../utils/storefrontLocale";
import { readRecentStores, rememberStore } from "../utils/recentStores";
import { formatMoney } from "../utils/storefrontMoney";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import OrderPortalTransition from "../components/Storefront/OrderPortalTransition";
import { ReactComponent as PizzaBg } from "../assets/logo/pizza.svg";
import RecentOrders from "../components/Storefront/RecentOrders";
import PartnerLogo from "../components/PartnerLogo";
import LiveStoreAvailability from "../components/Storefront/StoreAvailabilityNotice";
import api from "../services/api";
import "../styles/Storefront.css";
import { buildPartnerSeo, usePublicSeo } from "../utils/seo";

const GOOGLE_PLACES_SCRIPT_ID = "volta-google-places-script";
const DELIVERY_SELECTION_KEY = "volta_storefront_delivery_selection";

const normalizeSearchText = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const formatCityName = (value) =>
  String(value || "")
    .trim()
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");

const loadGooglePlaces = (apiKey) =>
  new Promise((resolve, reject) => {
    if (!apiKey) {
      reject(new Error("Google key missing"));
      return;
    }

    if (window.google?.maps?.places) {
      resolve(window.google);
      return;
    }

    const existingScript = document.getElementById(GOOGLE_PLACES_SCRIPT_ID);
    if (existingScript) {
      existingScript.addEventListener("load", () => resolve(window.google), { once: true });
      existingScript.addEventListener("error", reject, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.id = GOOGLE_PLACES_SCRIPT_ID;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places&language=${storefrontLocale}`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.google);
    script.onerror = reject;
    document.head.appendChild(script);
  });

const rememberDeliverySelection = (selection) => {
  try {
    window.sessionStorage.setItem(DELIVERY_SELECTION_KEY, JSON.stringify(selection));
  } catch {
    // The navigation state still carries the same payload during normal SPA flow.
  }
};

// Only a confirmed selection carries a change to the destination store. The
// existing checkout resume is consumed once and removed from browser history.
function selectorResult(resume, result) {
  return resume.selector ? { ...resume, selector: { ...resume.selector, result } } : resume;
}

function confirmedResume(resume, state, nextMode) {
  if (!state?.currentServiceMode) return resume;
  if (state.currentServiceMode === nextMode) return selectorResult(resume, "selector_same");
  if (state.currentServiceMode === "delivery") return { ...resume, modeChange:"from_delivery" };
  if (state.currentServiceMode !== "pickup") return resume;
  const previous = state.currentSelection;
  const origin = previous?.serviceMode ? previous.pickupOrigin : "automatic";
  const modeChange = origin === "automatic" ? "from_auto_pickup" :
    origin === "chosen" ? "from_chosen_pickup" : "from_pickup";
  return { ...resume, modeChange };
}

export default function PartnerOrderPage() {
  const { partnerSlug } = useParams();
  return <PartnerOrderSession key={partnerSlug} />;
}

function PartnerOrderSession() {
  const sessionActiveRef = useRef(true);
  useEffect(() => {
    sessionActiveRef.current = true;
    return () => { sessionActiveRef.current = false; };
  }, []);
  const navigate = useNavigate();
  const location = useLocation();
  const { partnerSlug } = useParams();
  const currentStoreSlug = location.state?.currentStoreSlug || "";
  const previous = location.state?.currentSelection;
  const resume = location.state?.checkoutResume;
  const reviewingDelivery = location.state?.reviewDelivery === true;
  const sameCart = currentStoreSlug && resume?.sourcePartnerSlug === partnerSlug &&
    resume?.sourceStoreSlug === currentStoreSlug && location.state?.currentServiceMode === "delivery";
  const checkoutResume = location.state?.orderTrail === "change-service" &&
    (!resume?.sourcePartnerSlug || resume.sourcePartnerSlug === partnerSlug) &&
    (!reviewingDelivery || sameCart) ? resume : null;
  // Only restore text for this cart. A fresh lookup must confirm the new destination and fee.
  const addressDraft = reviewingDelivery && checkoutResume && previous?.serviceMode === "delivery" &&
    (!previous.partnerSlug || previous.partnerSlug === partnerSlug) &&
    (!previous.storeSlug || previous.storeSlug === currentStoreSlug) ? previous : null;
  const returnToOrder = () => {
    if (checkoutResume && location.state?.returnToStorePath) {
      navigate(reviewingDelivery ? `/${partnerSlug}/${currentStoreSlug}` : location.state.returnToStorePath, {
        replace: true,
        state: { ...(reviewingDelivery ? addressDraft : previous), checkoutResume: selectorResult(checkoutResume, "selector_cancel") },
      });
    } else navigate(`/${partnerSlug}`);
  };

  const [partner, setPartner] = useState(null);
  const [error, setError] = useState("");
  const [portalReady, setPortalReady] = useState(false);
  const [serviceMode, setServiceMode] = useState("");
  const [pickupOrigin, setPickupOrigin] = useState("automatic");
  const [pickupModalOpen, setPickupModalOpen] = useState(false);
  const [pickupCityFilter, setPickupCityFilter] = useState(null);
  const [recentStoreSlugs, setRecentStoreSlugs] = useState([]);
  const [deliveryModalOpen, setDeliveryModalOpen] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState(
    addressDraft?.deliveryAddress || addressDraft?.deliveryResolution?.formattedAddress || ""
  );
  const [deliveryAddressLine2, setDeliveryAddressLine2] = useState(addressDraft?.deliveryAddressLine2 || "");
  const [deliveryCoords, setDeliveryCoords] = useState(null);
  const [deliveryPlaceId, setDeliveryPlaceId] = useState("");
  const [deliveryFormattedAddress, setDeliveryFormattedAddress] = useState("");
  const [selectedStoreSlug, setSelectedStoreSlug] = useState("");
  const [deliveryResolution, setDeliveryResolution] = useState(null);
  const [addressSuggestion, setAddressSuggestion] = useState(null);
  const [deliveryError, setDeliveryError] = useState("");
  const [isResolvingDelivery, setIsResolvingDelivery] = useState(false);
  const [placesReady, setPlacesReady] = useState(false);
  const [loadingPlace, setLoadingPlace] = useState(false);
  const addressInputRef = useRef(null);
  const partnerSeo = useMemo(
    () => buildPartnerSeo({ partner, partnerSlug }),
    [partner, partnerSlug]
  );

  usePublicSeo(partnerSeo);

  useEffect(() => {
    setPortalReady(false);
    const timer = window.setTimeout(() => setPortalReady(true), 900);
    return () => window.clearTimeout(timer);
  }, [partnerSlug]);

  useEffect(() => {
    if (!partnerSlug) return;
    let cancelled = false;
    setPartner(null);
    setError("");

    const loadPartner = async () => {
      try {
        const data = await api.get(`/partners/${partnerSlug}`);
        if (!cancelled) setPartner(data);
      } catch (err) {
        console.error(err);
        if (!cancelled) setError(sfText("Restaurante no encontrado"));
      }
    };

    loadPartner();
    return () => { cancelled = true; };
  }, [partnerSlug]);

  const currentStoreUnavailable = Boolean(partner && currentStoreSlug &&
    !partner.stores?.some(store => store.slug === currentStoreSlug && takesOnlineOrders(store)));
  const activeStores = useMemo(() => {
    if (currentStoreUnavailable) return [];
    return Array.isArray(partner?.stores)
      ? partner.stores.filter(takesOnlineOrders)
      : [];
  }, [partner, currentStoreUnavailable]);

  const stores = useMemo(() => {
    return activeStores;
  }, [activeStores]);

  const pickupStores = useMemo(
    () => stores.filter(store => storeAllowsPickup(store) && (!reviewingDelivery || store.slug === currentStoreSlug)),
    [stores, reviewingDelivery, currentStoreSlug]
  );
  const deliveryStores = useMemo(
    () => stores.filter(store => storeAllowsDelivery(store) && (!currentStoreSlug || store.slug === currentStoreSlug)),
    [stores, currentStoreSlug]
  );
  const pickupAvailable = pickupStores.length > 0;
  const deliveryAvailable = deliveryStores.length > 0;
  const isStorefrontClosed = !pickupAvailable && !deliveryAvailable;
  const singleServiceMode =
    !isStorefrontClosed && pickupAvailable !== deliveryAvailable
      ? deliveryAvailable
        ? "delivery"
        : "pickup"
      : "";

  const selectedStore = useMemo(() => {
    return stores.find((store) => store.slug === selectedStoreSlug) || null;
  }, [stores, selectedStoreSlug]);

  const destinationStore = stores.find(store => store.slug === currentStoreSlug) || selectedStore;
  const { track, control } = useFunnel(partner?.slug === partnerSlug ? partner.id : null, destinationStore?.id, serviceMode, { pickupOrigin });
  useFunnelStep(track, "destination", portalReady && !deliveryModalOpen, isStorefrontClosed ? "service" : null);
  useFunnelStep(track, "address", portalReady && deliveryModalOpen);

  const singlePickupStore = pickupStores.length === 1 ? pickupStores[0] : null;

  useEffect(() => {
    if (!isStorefrontClosed) return;

    setPickupModalOpen(false);
    setDeliveryModalOpen(false);
    setSelectedStoreSlug("");
    setServiceMode("");
  }, [isStorefrontClosed]);

  useEffect(() => {
    if (!selectedStoreSlug) return;
    if (stores.some((store) => store.slug === selectedStoreSlug)) return;

    setSelectedStoreSlug("");
  }, [selectedStoreSlug, stores]);

  useEffect(() => {
    setRecentStoreSlugs(readRecentStores(partnerSlug));
  }, [partnerSlug]);

  const pickupCities = useMemo(() => {
    const seen = new Set();
    return pickupStores
      .map((store) => String(store.city || "").trim())
      .filter((city) => {
        const key = normalizeSearchText(city);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((left, right) => left.localeCompare(right, storefrontLocale));
  }, [pickupStores]);

  const filteredPickupStores = useMemo(() => {
    if (pickupCities.length <= 1) return pickupStores;
    if (pickupCityFilter === null) return [];
    const cityFilter = normalizeSearchText(pickupCityFilter);

    return pickupStores.filter((store) => {
      const city = normalizeSearchText(store.city);
      return city === cityFilter;
    });
  }, [pickupCities, pickupCityFilter, pickupStores]);

  const closedCopy = useMemo(() => {
    if (partner?.stores?.some(store => store.active !== false && (!currentStoreSlug || store.slug === currentStoreSlug) && isStorePaused(store))) {
      return { title: sfText("Pizzería en pausa"), body: sfText("Ahora no aceptamos pedidos inmediatos ni programados. Vuelve más tarde.") };
    }
    if (currentStoreUnavailable) return {
      title: sfText("Tienda cerrada"),
      body: sfText("Esta tienda no admite pedidos online en este momento. Tu carrito se conserva y no se cambiará a otra tienda."),
    };
    if (!partner?.stores?.some(store => store.active !== false)) {
      return {
        title: sfText("En preparación"),
        body: sfText("La tienda todavía no está habilitada para recibir pedidos online."),
      };
    }

    return {
      title: sfText("Cerrado"),
      body: sfText("La recepción de pedidos online está cerrada temporalmente. Vuelve más tarde."),
    };
  }, [partner, currentStoreUnavailable, currentStoreSlug]);

  const singleServiceCopy = useMemo(() => {
    if (singleServiceMode === "delivery") {
      return {
        eyebrow: sfText("Solo reparto"),
        title: sfText("Esta pizzería solo ofrece reparto"),
        body: sfText("Confirma tu dirección para comprobar el reparto y ver la carta."),
        action: sfText("Continuar"),
      };
    }

    if (singleServiceMode === "pickup") {
      return {
        eyebrow: sfText("Solo recogida"),
        title: sfText("Esta pizzería solo ofrece recogida"),
        body: sfText("Elige la tienda donde quieres recoger tu pedido."),
        action: sfText("Continuar"),
      };
    }

    return null;
  }, [singleServiceMode]);

  const pickupReady = pickupAvailable && serviceMode === "pickup" && Boolean(selectedStoreSlug);
  const deliveryReady =
    deliveryAvailable &&
    serviceMode === "delivery" &&
    Boolean(deliveryAddress.trim()) &&
    Boolean(deliveryResolution?.withinRange) &&
    Boolean(selectedStoreSlug);
  const canContinue = pickupReady || deliveryReady;

  const resetDelivery = useCallback(() => {
    setAddressSuggestion(null);
    setDeliveryResolution(null);
    setDeliveryError("");
    setDeliveryCoords(null);
    setDeliveryPlaceId("");
    setDeliveryFormattedAddress("");
    setSelectedStoreSlug("");
  }, []);

  const goToPickupStore = useCallback(
    (store, { replace = false, origin = pickupOrigin } = {}) => {
      if (!store?.slug || !partner) return;

      setRecentStoreSlugs(rememberStore(partnerSlug, store.slug));
      setSelectedStoreSlug(store.slug);
      setPickupModalOpen(false);
      try {
        window.sessionStorage.removeItem(DELIVERY_SELECTION_KEY);
      } catch {
        // Pickup should never reuse a previous delivery selection.
      }

      navigate(`/${partnerSlug}/${store.slug}`, {
        replace: replace || Boolean(checkoutResume),
        state: {
          orderTrail: "store",
          partnerName: partner.name,
          storeName: store.storeName || store.slug,
          serviceMode: "pickup", pickupOrigin: origin,
          deliveryAddress: "",
          deliveryAddressLine2: "",
          deliveryResolution: null,
          ...(checkoutResume ? { checkoutResume: confirmedResume(checkoutResume, location.state, "pickup") } : {}),
        },
      });
    },
    [navigate, partner, partnerSlug, checkoutResume, pickupOrigin, location.state]
  );

  const continueSingleService = useCallback(() => {
    if (singleServiceMode === "delivery") {
      setServiceMode("delivery");
      setDeliveryModalOpen(true);
      return;
    }

    if (singleServiceMode === "pickup") {
      setServiceMode("pickup");
      setPickupOrigin("automatic");
      resetDelivery();
      if (singlePickupStore) {
        goToPickupStore(singlePickupStore, { origin: "automatic" });
        return;
      }
      setPickupCityFilter(null);
      setPickupModalOpen(true);
    }
  }, [goToPickupStore, resetDelivery, singlePickupStore, singleServiceMode]);

  const startPickup = useCallback(({ replaceSingle = false } = {}) => {
    setServiceMode("pickup");
    setPickupOrigin("chosen");
    setDeliveryModalOpen(false);
    resetDelivery();
    if (singlePickupStore) {
      goToPickupStore(singlePickupStore, { replace: replaceSingle, origin: "chosen" });
      return;
    }
    setPickupCityFilter(null);
    setPickupModalOpen(true);
  }, [goToPickupStore, resetDelivery, singlePickupStore]);

  useEffect(() => {
    if (serviceMode || !partner) return;
    if (location.state?.startServiceMode === "pickup" && pickupAvailable) {
      startPickup({ replaceSingle: true });
    } else if (location.state?.startServiceMode === "delivery" && deliveryAvailable) {
      setServiceMode("delivery");
      setDeliveryModalOpen(true);
    }
  }, [location.state, serviceMode, partner, pickupAvailable, deliveryAvailable, startPickup]);

  const choosePickupCity = (city) => {
    const cityStores = pickupStores.filter(
      (store) => normalizeSearchText(store.city) === normalizeSearchText(city)
    );
    if (cityStores.length === 1) {
      goToPickupStore(cityStores[0]);
    } else {
      setPickupCityFilter(city);
    }
  };

  useEffect(() => {
    // The entry screen can request delivery while the welcome transition still hides the input.
    if (!portalReady || !deliveryModalOpen || serviceMode !== "delivery") return undefined;

    let cancelled = false;
    let listener = null;
    setPlacesReady(false);
    setLoadingPlace(false);

    loadGooglePlaces(process.env.REACT_APP_GOOGLE_KEY)
      .then((google) => {
        if (cancelled || !addressInputRef.current || !google?.maps?.places) return;

        const country = String(partner?.country || "").trim().toLowerCase();
        const options = {
          fields: ["formatted_address", "geometry", "name", "place_id"],
          types: ["address"],
          ...(country.length === 2 ? { componentRestrictions: { country } } : {}),
        };

        const autocomplete = new google.maps.places.Autocomplete(
          addressInputRef.current,
          options
        );
        listener = autocomplete.addListener("place_changed", () => {
          if (cancelled || addressInputRef.current?.disabled) return;
          setLoadingPlace(false);
          const place = autocomplete.getPlace();
          const nextAddress =
            place?.formatted_address ||
            addressInputRef.current?.value ||
            "";
          const location = place?.geometry?.location;
          const nextCoords =
            typeof location?.lat === "function" && typeof location?.lng === "function"
              ? { lat: location.lat(), lng: location.lng() }
              : null;

          setDeliveryAddress(nextAddress);
          resetDelivery();
          setDeliveryCoords(nextCoords);
          setDeliveryPlaceId(place?.place_id || "");
          setDeliveryFormattedAddress(nextAddress);
        });

        setPlacesReady(true);
      })
      .catch((err) => {
        if (cancelled) return;
        console.warn("[delivery places] unavailable", err?.message || err);
        setPlacesReady(false);
      });

    return () => {
      cancelled = true;
      if (listener?.remove) listener.remove();
    };
  }, [portalReady, deliveryModalOpen, partner?.country, resetDelivery, serviceMode]);

  // Capture before the Places widget removes its highlighted option. Let it
  // handle Enter, but don't submit the form while place details are loading.
  const handleAddressKey = (event) => {
    if (event.key !== "Enter" || !placesReady || event.nativeEvent.isComposing) return;
    const input = event.currentTarget;
    const activeOption = input.getAttribute("aria-activedescendant") ||
      Array.from(input.ownerDocument.querySelectorAll(".pac-container .pac-item-selected"))
        .some(option => option.getClientRects().length > 0);
    if (!activeOption && !loadingPlace) return;
    event.preventDefault();
    if (!loadingPlace) {
      resetDelivery();
      setLoadingPlace(true);
    }
  };

  useEffect(() => {
    if (!loadingPlace || !deliveryModalOpen) return undefined;
    const timer = window.setTimeout(() => {
      setLoadingPlace(false);
      track("address", "address");
      setDeliveryError(sfText("No pudimos cargar la dirección. Vuelve a elegir una sugerencia."));
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [loadingPlace, deliveryModalOpen, track]);

  const resolveDeliveryAddress = async (event) => {
    event?.preventDefault();
    if (loadingPlace || isResolvingDelivery) return;

    const trimmedAddress = addressSuggestion?.address || deliveryAddress.trim();
    const coords = addressSuggestion?.coords || deliveryCoords;
    const placeId = addressSuggestion ? addressSuggestion.placeId : deliveryPlaceId;
    if (!trimmedAddress) {
      track("address", "address");
      setDeliveryError(sfText("Escribe una dirección para comprobar la cobertura."));
      return;
    }

    try {
      setIsResolvingDelivery(true);
      setDeliveryError("");

      if (addressSuggestion) {
        setDeliveryAddress(trimmedAddress);
        setDeliveryFormattedAddress(trimmedAddress);
        setDeliveryCoords(coords);
        setDeliveryPlaceId(placeId || "");
        setAddressSuggestion(null);
      }
      const resolution = await api.post(
        `/partners/${partnerSlug}/delivery/resolve`,
        {
          address: trimmedAddress,
          coords,
          ...(placeId ? { placeId } : {}),
          formattedAddress: addressSuggestion?.address || deliveryFormattedAddress || trimmedAddress,
          ...(currentStoreSlug ? { storeSlug: currentStoreSlug } : {}),
        }
      );

      if (!sessionActiveRef.current) return;
      if (resolution?.status === "confirm_address" && resolution.formattedAddress) {
        setAddressSuggestion({ address: resolution.formattedAddress, coords: resolution.coords, placeId });
        return;
      }
      setDeliveryResolution(resolution);

      if (currentStoreSlug && resolution?.nearestStore?.slug && resolution.nearestStore.slug !== currentStoreSlug) {
        setSelectedStoreSlug("");
        track("address", "service");
        setDeliveryError(sfText("No pudimos confirmar el reparto. Tu pedido sigue en esta tienda."));
      } else if (resolution?.withinRange && resolution?.nearestStore?.slug) {
        const selection = {
          partnerSlug,
          storeSlug: resolution.nearestStore.slug,
          serviceMode: "delivery",
          deliveryAddress: trimmedAddress,
          deliveryAddressLine2: deliveryAddressLine2.trim(),
          deliveryResolution: resolution,
        };

        setSelectedStoreSlug(resolution.nearestStore.slug);
        setDeliveryModalOpen(false);
        rememberDeliverySelection(selection);
        navigate(`/${partnerSlug}/${resolution.nearestStore.slug}`, {
          replace: Boolean(checkoutResume),
          state: {
            orderTrail: "store",
            partnerName: partner?.name,
            storeName: resolution.nearestStore.storeName || resolution.nearestStore.slug,
            ...selection,
            ...(checkoutResume ? { checkoutResume: confirmedResume(checkoutResume, location.state, "delivery") } : {}),
          },
        });
      } else {
        setSelectedStoreSlug("");
        if (resolution?.status === "store_unavailable") {
          track("address", "service");
          setDeliveryError(sfText("No pudimos confirmar el reparto. Tu pedido sigue en esta tienda."));
        } else if (resolution?.coverageDistanceAvailable === false) {
          if (!coords && resolution.canSuggestAddress) {
            const { suggestion, unavailable } = await suggestDeliveryAddress(trimmedAddress, partner?.country);
            if (!sessionActiveRef.current) return;
            if (suggestion) {
              setAddressSuggestion(suggestion);
              return;
            }
            if (!placesReady && !unavailable) {
              track("address", "address");
              setDeliveryError(sfText("Revisa la calle y la ciudad para localizar tu dirección."));
              return;
            }
          }
          const addressIssue = ["ADDRESS_NOT_FOUND", "ADDRESS_NOT_PRECISE"].includes(resolution.geocodingReason)
            || (!coords && !resolution.geocodingReason && placesReady);
          track("address", addressIssue ? "address" : "technical");
          setDeliveryError(!addressIssue
            ? sfText("No pudimos comprobar la distancia de reparto. Inténtalo de nuevo más tarde.")
            : sfText("Revisa la calle y la ciudad para localizar tu dirección."));
        } else {
          track("address", "coverage");
          setDeliveryError(sfText("Esta dirección está fuera del área de reparto."));
        }
      }
    } catch {
      if (!sessionActiveRef.current) return;
      setDeliveryResolution(null);
      setSelectedStoreSlug("");
      track("address", "technical");
      setDeliveryError(
        sfText("No pudimos revisar la cobertura en este momento.")
      );
    } finally {
      setIsResolvingDelivery(false);
    }
  };

  const closeDelivery = () => {
    if (isResolvingDelivery) return;
    if (reviewingDelivery) returnToOrder();
    else setDeliveryModalOpen(false);
  };

  const continueToMenu = () => {
    if (!canContinue) return;

    const selection = {
      partnerSlug,
      storeSlug: selectedStoreSlug,
      serviceMode,
      ...(serviceMode === "pickup" ? { pickupOrigin } : {}),
      deliveryAddress: serviceMode === "delivery" ? deliveryAddress.trim() : "",
      deliveryAddressLine2: serviceMode === "delivery" ? deliveryAddressLine2.trim() : "",
      deliveryResolution: serviceMode === "delivery" ? deliveryResolution : null,
    };

    if (serviceMode === "delivery") {
      rememberDeliverySelection(selection);
    } else {
      try {
        window.sessionStorage.removeItem(DELIVERY_SELECTION_KEY);
      } catch {
        // Pickup does not need persisted delivery state.
      }
    }

    navigate(`/${partnerSlug}/${selectedStoreSlug}`, {
      replace: Boolean(checkoutResume),
      state: {
        orderTrail: "store",
        partnerName: partner.name,
        storeName: selectedStore?.storeName || selectedStoreSlug,
        ...selection,
        ...(checkoutResume ? { checkoutResume: confirmedResume(checkoutResume, location.state, serviceMode) } : {}),
      },
    });
  };

  if (error) {
    return (
      <div className="sf-error">
        <div className="sf-errorCard">{error}</div>
      </div>
    );
  }

  if (!partner || !portalReady) {
    return (
      <OrderPortalTransition
        title={sfText("Bienvenido")}
        eyebrow={sfText("Pide aquí")}
        mode="brand"
        partnerLogoUrl={partner?.brandLogoUrl}
        partnerName={location.state?.partnerName || partner?.name || partnerSlug}
      />
    );
  }

  const showServiceGate = singleServiceCopy && !serviceMode;
  const recentOrders = partner.slug === partnerSlug && <RecentOrders partnerId={partner.id} />;

  return (
    <div className="sf-shell" lang={storefrontLocale} style={buildBrandThemeStyle(partner)}>
      <div className="sf-wrap sf-entry">
        <section className={`sf-entryCard sf-entryCard--lean ${isStorefrontClosed ? "is-closedOnly" : ""}`}>
          <div className="sf-entryTopbar">
            <button
              type="button"
              className="sf-textBack"
              onClick={returnToOrder}
            >
              {sfText("← Volver")}
            </button>
          </div>

            <div className="sf-entryHeader sf-entryHeader--orderStart">
              <div className="sf-kicker">{sfText("Pedido online")}</div>
              <PartnerLogo src={partner.brandLogoUrl} name={partner.name} />
              <span className="sf-orderBrand">{partner.name}</span>
            {!isStorefrontClosed && (
              <h1 className="sf-entryTitle">
                {singleServiceMode ? sfText("Método disponible") : sfText("Elige cómo recibirlo")}
              </h1>
            )}
          </div>

          {!showServiceGate && recentOrders}
          {isStorefrontClosed ? (
            <div className="sf-closedNotice" role="status">
              <div className="sf-closedNotice__pizzaWrap" aria-hidden="true">
                <PizzaBg className="sf-closedNotice__pizza" />
              </div>
              <div className="sf-closedNotice__copy">
                <strong>{closedCopy.title}</strong>
                <small>{closedCopy.body}</small>
              </div>
              <button
                type="button"
                className="sf-closedNotice__action"
                onClick={returnToOrder}
              >
                {checkoutResume ? sfText("Volver al carrito") : sfText("Volver al inicio")}
              </button>
            </div>
          ) : (
            <>
              {(destinationStore || stores.length === 1) && (
                <div className="sf-availabilityList">
                  <LiveStoreAvailability store={destinationStore || stores[0]} />
                </div>
              )}
              <div className={`sf-serviceSplit ${pickupAvailable !== deliveryAvailable ? "sf-serviceSplit--single" : ""}`}>
                {pickupAvailable && (
                  <button
                    type="button"
                    className={`sf-serviceCard ${
                      serviceMode === "pickup" ? "is-active" : ""
                    }`}
                    onClick={startPickup}
                  >
                    <span className="sf-serviceMark" aria-hidden="true">01</span>
                    <span className="sf-serviceEyebrow">{sfText("Recoger")}</span>
                    <strong className="sf-serviceTitle">{sfText("En tienda")}</strong>
                    <span className="sf-serviceBody">
                      {sfText("Elige una tienda para ver la carta.")}
                    </span>
                  </button>
                )}

                {deliveryAvailable && (
                  <button
                    type="button"
                    className={`sf-serviceCard ${
                      serviceMode === "delivery" ? "is-active" : ""
                    }`}
                    onClick={() => {
                      setServiceMode("delivery");
                      setDeliveryModalOpen(true);
                    }}
                  >
                    <span className="sf-serviceMark" aria-hidden="true">
                      {pickupAvailable ? "02" : "01"}
                    </span>
                    <span className="sf-serviceEyebrow">{sfText("Domicilio")}</span>
                    <strong className="sf-serviceTitle">{sfText("Enviar a casa")}</strong>
                    <span className="sf-serviceBody">
                      {sfText("Indica tu dirección para comprobar la cobertura.")}
                    </span>
                  </button>
                )}
              </div>

              {serviceMode === "delivery" && (
                <div
                  className={`sf-deliveryStatus ${
                    deliveryReady ? "is-ready" : deliveryError ? "is-error" : ""
                  }`}
                >
                  <div>
                    <span>{deliveryReady ? sfText("Domicilio listo") : sfText("Domicilio")}</span>
                    <strong>
                      {deliveryReady
                        ? deliveryResolution?.formattedAddress || deliveryAddress
                        : deliveryError || sfText("Falta confirmar cobertura")}
                    </strong>
                    {deliveryReady && deliveryAddressLine2.trim() && (
                      <small>{deliveryAddressLine2.trim()}</small>
                    )}
                  </div>
                  <button
                    type="button"
                    className="sf-secondaryBtn"
                    onClick={() => setDeliveryModalOpen(true)}
                  >
                    {deliveryReady ? sfText("Cambiar") : sfText("Completar")}
                  </button>
                </div>
              )}

              <div className="sf-entryActions">
                <button
                  type="button"
                  className="sf-secondaryBtn"
                  onClick={returnToOrder}
                >
                  {sfText("Cancelar")}
                </button>
                <button
                  type="button"
                  className="sf-primaryBtn"
                  disabled={!canContinue}
                  onClick={continueToMenu}
                >
                  {canContinue ? sfText("Entrar al menú") : sfText("Elige una opción")}
                </button>
              </div>
            </>
          )}
          {control}
        </section>
      </div>

      {showServiceGate && (
        <div className="sf-modalOverlay sf-serviceGateOverlay">
          <div className="sf-modalCard sf-serviceGateModal">
            <span>{singleServiceCopy.eyebrow}</span>
            <h3>{singleServiceCopy.title}</h3>
            <p>{singleServiceCopy.body}</p>
            {recentOrders}
            <div className="sf-serviceGateActions">
              <button
                type="button"
                className="sf-secondaryBtn"
                onClick={returnToOrder}
              >
                {sfText("Cancelar")}
              </button>
              <button
                type="button"
                className="sf-primaryBtn"
                onClick={continueSingleService}
              >
                {singleServiceCopy.action}
              </button>
            </div>
          </div>
        </div>
      )}

      {pickupModalOpen && (
        <div className="sf-modalOverlay" onClick={() => setPickupModalOpen(false)}>
          <div
            className="sf-modalCard sf-pickupModal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pickup-selection-title"
            onKeyDown={(event) => { if (event.key === "Escape") setPickupModalOpen(false); }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sf-cartModalHead">
              <div>
                <span>{sfText("Recoger")}</span>
                <h3 id="pickup-selection-title">{pickupCities.length > 1 && pickupCityFilter === null ? sfText("Elige una ciudad") : sfText("Elige una tienda")}</h3>
              </div>
              <button
                type="button"
                className="sf-modalCloseBtn"
                onClick={() => setPickupModalOpen(false)}
                aria-label={sfText("Cerrar")}
                autoFocus
              >
                x
              </button>
            </div>

            {pickupCities.length > 1 && (
              <div className="sf-pickupCityPanel">
                <span>{sfText("Ciudades disponibles")}</span>
                <div className="sf-pickupCityRow" aria-label={sfText("Ciudades disponibles")}>
                  {pickupCities.map((city) => {
                    const cityCount = pickupStores.filter(
                      (store) => normalizeSearchText(store.city) === normalizeSearchText(city)
                    ).length;

                    return (
                      <button
                        key={city}
                        type="button"
                        className={
                          pickupCityFilter !== null && normalizeSearchText(pickupCityFilter) === normalizeSearchText(city)
                            ? "is-active"
                            : ""
                        }
                        onClick={() => choosePickupCity(city)}
                      >
                        <strong>{formatCityName(city) || sfText("Otras tiendas")}</strong>
                        <small>
                          {cityCount} {cityCount === 1 ? sfText("tienda activa") : sfText("tiendas activas")}
                        </small>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {(pickupCities.length <= 1 || pickupCityFilter !== null) && <div className="sf-pickupList">
              {filteredPickupStores.length ? (
                filteredPickupStores.map((store) => (
                  <button
                    key={store.id}
                    type="button"
                    className="sf-pickupStoreOption"
                    onClick={() => goToPickupStore(store)}
                  >
                    <span>
                      {recentStoreSlugs.includes(store.slug) ? sfText("Reciente") : sfText("Ver carta")}
                    </span>
                    <strong>{store.storeName}</strong>
                    {store.address && <small>{store.address}</small>}
                    <small>
                      {store.city ? sfText("{} - tienda activa", formatCityName(store.city)) : sfText("Tienda activa")}
                    </small>
                  </button>
                ))
              ) : (
                <div className="sf-pickupEmpty">
                  <strong>{sfText("No tenemos tiendas en esa ciudad")}</strong>
                  <span>{sfText("Prueba con otra ciudad disponible de la lista.")}</span>
                </div>
              )}
            </div>}

            {pickupCities.length > 1 && (
              <p className="sf-pickupHint">
                {sfText("Si la ciudad tiene una sola tienda, entrarás directamente. Si tiene varias, elige dónde recoger.")}
              </p>
            )}
          </div>
        </div>
      )}

      {deliveryModalOpen && (
        <div
          className="sf-modalOverlay"
          onClick={closeDelivery}
        >
          <div
            className="sf-modalCard sf-deliveryModal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sf-cartModalHead">
              <div>
                <span>{sfText("Domicilio")}</span>
                <h3>{sfText("Dirección de entrega")}</h3>
              </div>
              <button
                type="button"
                className="sf-modalCloseBtn"
                onClick={closeDelivery}
                disabled={isResolvingDelivery}
                aria-label={sfText("Cerrar")}
              >
                x
              </button>
            </div>

            <form className="sf-deliveryForm" noValidate
              onSubmit={addressSuggestion ? event => event.preventDefault() : resolveDeliveryAddress}>
              <label>
                <span>{sfText("Calle y ciudad")}</span>
                {!addressSuggestion && !deliveryError && <em className={`sf-googlePlaceHint ${deliveryCoords ? "is-ready" : ""}`} role="status">
                  {loadingPlace ? sfText("Cargando dirección…") : deliveryCoords ? sfText("Dirección seleccionada")
                    : placesReady ? sfText("Escribe la calle y la ciudad o elige una sugerencia") : sfText("Incluye también la ciudad")}
                </em>}
                <input
                  ref={addressInputRef}
                  type="text"
                  onKeyDownCapture={handleAddressKey}
                  readOnly={loadingPlace}
                  value={deliveryAddress}
                  onChange={(event) => {
                    setLoadingPlace(false);
                    setDeliveryAddress(event.target.value);
                    resetDelivery();
                  }}
                  placeholder={sfText("Busca tu dirección")}
                  autoComplete="street-address"
                  disabled={isResolvingDelivery}
                />
              </label>

              <label>
                <span>{sfText("Piso, puerta o casa (opcional)")}</span>
                <input
                  type="text"
                  value={deliveryAddressLine2}
                  onChange={(event) => setDeliveryAddressLine2(event.target.value)}
                  placeholder={sfText("1B, bajo, casa azul...")}
                  autoComplete="address-line2"
                  disabled={isResolvingDelivery}
                />
              </label>

              {addressSuggestion && (
                <div className="sf-deliveryCoverage sf-addressSuggestion" role="status" id="sf-addressSuggestion">
                  <strong>{sfText("¿Es esta tu dirección?")}</strong>
                  <span>{addressSuggestion.address}</span>
                </div>
              )}

              {deliveryError && (
                <div className="sf-deliveryCoverage is-error" role="alert">
                  <strong>{deliveryError}</strong>
                  {pickupAvailable && <span>{sfText("También puedes elegir recogida.")}</span>}
                </div>
              )}

              {deliveryResolution?.withinRange && !deliveryError && (
                <div className="sf-deliveryCoverage is-ready">
                  <strong>{sfText("Cobertura disponible")}</strong>
                  <span>
                    {deliveryResolution.deliveryFee != null
                      ? sfText("Envío {}", formatMoney(deliveryResolution.deliveryFee, partner?.currency))
                      : sfText("Dirección dentro del área de reparto.")}
                  </span>
                </div>
              )}

              <div className="sf-deliveryModalActions">
                {pickupAvailable && (
                  <button
                    type="button"
                    className="sf-secondaryBtn"
                    onClick={startPickup}
                    disabled={isResolvingDelivery}
                  >
                    {sfText("Recoger")}
                  </button>
                )}
                <button
                  type={addressSuggestion ? "button" : "submit"}
                  onClick={addressSuggestion ? resolveDeliveryAddress : undefined}
                  className="sf-primaryBtn"
                  aria-describedby={addressSuggestion ? "sf-addressSuggestion" : undefined}
                  disabled={loadingPlace || isResolvingDelivery}
                >
                  {isResolvingDelivery ? sfText("Revisando...") : addressSuggestion
                    ? sfText("Usar esta dirección") : sfText("Confirmar dirección")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
