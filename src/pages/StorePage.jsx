import { commercialRoute } from "../utils/commercialRoutes";
import { cartRewardTitle, hasSingleRewardSize, matchesReward, rewardProduct, rewardTitle } from '../utils/incentiveReward';
import { sizeDescription, halfDescription, sizeLabel } from '../utils/sizeDescription';
import { isStorePaused, storeAllowsPickup, storeAllowsDelivery, serviceOptions, studyServiceOptions } from "../utils/storefrontServiceModes";
import useCartStudy from "../components/Storefront/useCartStudy";
import { minimumOptions } from "../utils/minimumOptions";
import { availableSizes as getAvailableSizes, pricedMenu } from "../utils/catalogPrices";
import { allowed as studyAllowed } from "../components/Storefront/useStudy";
import { useFunnel, useFunnelStep, useCatalogStep, studyPrivacy } from "../components/Storefront/FunnelConsent";
import useCheckoutRecovery, { activeCheckoutKey } from "../utils/useCheckoutRecovery";
import { finishJourney } from "../utils/storefrontFunnel";
import { storefrontPhone } from "../utils/storefrontPhone";
import { sfText, storefrontLocale } from "../utils/storefrontLocale";
import { usesPizzaBuilder, foodButtonVisible } from '../utils/foodCapabilities';
import { sortIngredientsForBuilding } from '../utils/ingredientPresentationOrder';
import { scaleIngredientPriceForSize, buildCustomIngredientDetail, getCustomIngredientPrice, buildCustomPizzaLine } from '../utils/customPizza';
import RecentOrders from "../components/Storefront/RecentOrders";
import { rememberOrder } from "../auth/recentOrders";
import { readRepeatReceipts } from '../auth/repeatReceipts';
import { getPosOrderCode as getOrderDisplayCode } from '../pos/orderDisplayCode';
import { getIngredientTaxonomyKey, getTaxonomyCategoryLabel, getTaxonomyCategories } from '../utils/ingredientTaxonomy';
import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import OrderScheduleDialog from "../components/Storefront/OrderScheduleDialog";
import OrderPortalTransition from "../components/Storefront/OrderPortalTransition";
import api from "../services/api";
import { getDeliveryBlocks, getShippingBenefitFee, getOrderMinimum, isClearanceLine, prepareFulfillmentLines } from "../utils/fulfillmentPolicy";
import ProductNoticeBadge from "../components/Storefront/ProductNoticeBadge";
import CardSizePrice from "../components/Storefront/CardSizePrice";
import { STOREFRONT_PRICE_REFRESH_MS as TRENDING_PRICE_REFRESH_MS } from "../constants/storefrontTiming";
import { productNoticeLabels, normalizeProductNotices } from "../constants/productNotices";
import "../styles/Storefront.css";
import "../styles/CatalogLayout.css";
import "../styles/CatalogDesktop.css";
import "../styles/StorefrontDark.css";
import IncentiveBanner, { Gift, GiftGuideButton, giftSchedule } from "../components/Storefront/IncentiveBanner";
import { STOREFRONT_MODE_THEMES } from "../constants/storefrontModes";
import DeliveryMethodSelector from "../components/Storefront/DeliveryMethodSelector";
import { StoreAvailabilityNotice, refreshAtServiceClose, serviceClosingLabel } from "../components/Storefront/StoreAvailabilityNotice";
import ViewOrderButton from "../components/Storefront/ViewOrderButton";
import OrderModeConfirmation from "../components/Storefront/OrderModeConfirmation";
import CatalogNavigation, { CatalogFocusCategory, CatalogSearch, CatalogTools } from "../components/Storefront/CatalogNavigation";
import useCatalogSwipe from "../components/Storefront/useCatalogSwipe";
import useCatalogFocus from "../components/Storefront/useCatalogFocus";
import CatalogSwipeHint from "../components/Storefront/CatalogSwipeHint";
import PaymentMethodModal from "../components/Storefront/PaymentMethodModal";
import IngredientRemovalPicker from "../components/Storefront/IngredientRemovalPicker";
import { getRemovableIngredients, normalizeRemovedIngredients, ingredientRemovalRows, supportsIngredientRemovals } from "../utils/ingredientRemovals";
import flagEs from "../assets/flags/es.svg";
import {
  BRANDING_DEFAULTS,
  buildBrandThemeStyle,
  getOfferButtonVariant,
} from "../constants/branding";
import {
  normalizeStorefrontButtonConfig,
  normalizeStorefrontMode,
} from "../constants/storefrontButtons";
import { checkoutPresenceState } from "../utils/checkoutPresence";
import { formatMoney, storefrontCurrency } from "../utils/storefrontMoney";
import { formatCouponValidity } from "../utils/couponValidity";
import { createCouponValidationController } from "../utils/couponValidation";

const VisualPizzaBuilder = lazy(() => import('../components/Storefront/VisualPizzaBuilder'));

const TRENDING_TAB = "__TRENDING__";
const TOP_DEAL_TAB = "__TOP_DEAL__";
const PROMOS_TAB = "__PROMOS__";
const UPCOMING_TAB = "__UPCOMING__";
const STOREFRONT_TERMS_VERSION = "2026-12-platform-identity-v4";
const STOREFRONT_TERMS_KEY = `volta_storefront_terms_${STOREFRONT_TERMS_VERSION}`;
const STOREFRONT_VISITOR_KEY = "volta_storefront_visitor_id";
const DELIVERY_SELECTION_KEY = "volta_storefront_delivery_selection";
const DEFAULT_BOOST_SETTINGS = {
  active: true,
  unitPrice: 0.2,
  maxOptions: 3,
  voltaSharePercent: 25,
  partnerSharePercent: 75,
};
const DEFAULT_TRENDING_PRICE_BAND = 0.5;
const PRODUCT_TAG_LABELS = productNoticeLabels(storefrontLocale);
const RANDOM_SELECTION_CANONICAL_KEYS = new Set([
  "random_selection_1",
  "random_selection_2",
  "random_selection_3",
]);

const PayPalLogo = () => (
  <svg
    className="sf-paymentMethodPayPalLogo"
    viewBox="0 0 148 40"
    role="img"
    aria-label="PayPal"
    focusable="false"
  >
    <text x="0" y="29" fill="#003087" fontFamily="Arial, Helvetica, sans-serif" fontSize="28" fontWeight="700">
      Pay
    </text>
    <text x="49" y="29" fill="#009cde" fontFamily="Arial, Helvetica, sans-serif" fontSize="28" fontWeight="700">
      Pal
    </text>
  </svg>
);


const normalizeCheckoutEmailInput = (value) => String(value || "").trim().toLowerCase();

const readDeliverySelection = ({ partnerSlug, storeSlug }) => {
  if (typeof window === "undefined") return null;

  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(DELIVERY_SELECTION_KEY) || "null");
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.partnerSlug !== partnerSlug || parsed.storeSlug !== storeSlug) return null;
    return parsed;
  } catch {
    return null;
  }
};

const getStoreServiceMode = (store, selection) => {
  const requestedMode =
    String(selection?.serviceMode || "").toLowerCase() === "delivery"
      ? "delivery"
      : String(selection?.serviceMode || "").toLowerCase() === "pickup"
        ? "pickup"
        : "";

  // Keep the customer's explicit choice visible even when the store disables it.
  if (requestedMode) return requestedMode;
  if (storeAllowsPickup(store)) return "pickup";
  if (storeAllowsDelivery(store)) return "delivery";
  return "pickup";
};

const parseNonNegativeMoney = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0;
};

const parseMaybeJson = (value, fallback) => {
  if (value == null || value === "") return fallback;
  if (typeof value !== "string") return value;

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

const normalizePositiveIds = (value) => {
  const list = Array.isArray(value) ? value : value == null || value === "" ? [] : [value];
  return [
    ...new Set(
      list
        .map((item) => Number(item))
        .filter((item) => Number.isInteger(item) && item > 0)
    ),
  ];
};

const normalizePaymentPolicySettings = (value) => {
  const parsed = parseMaybeJson(parseMaybeJson(value, {}), {});
  const source = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  const paypalEmail = String(source.paypalEmail || source.paypalAddress || "").trim();
  const cryptoWalletAddress = String(
    source.cryptoWalletAddress || source.cryptoAddress || source.walletAddress || ""
  ).trim();

  return {
    card: true,
    cash: Boolean(source.cash),
    cashStoreIds: normalizePositiveIds(source.cashStoreIds),
    paypal: Boolean(source.paypal) && Boolean(paypalEmail),
    paypalStoreIds: normalizePositiveIds(source.paypalStoreIds),
    paypalEmail,
    crypto: Boolean(source.crypto) && Boolean(cryptoWalletAddress),
    cryptoStoreIds: normalizePositiveIds(source.cryptoStoreIds),
    cryptoWalletAddress,
  };
};

const paymentStoreKey = (methodId) => `${methodId}StoreIds`;

const isPaymentMethodAllowedForStore = (settings, methodId, storeId) => {
  if (!settings?.[methodId]) return false;
  const storeIds = normalizePositiveIds(settings[paymentStoreKey(methodId)]);
  const numericStoreId = Number(storeId);

  return !storeIds.length || storeIds.includes(numericStoreId);
};

const isDeliveryFreeCouponData = (coupon) => {
  const meta = parseMaybeJson(coupon?.meta, {}) || {};
  const markers = [
    coupon?.type,
    coupon?.campaign,
    coupon?.key,
    meta.type,
    meta.campaign,
  ].map((value) => String(value || "").toUpperCase());
  const couponCode = String(coupon?.code || coupon?.sampleCode || coupon?.displayCode || "").toUpperCase();

  return (
    markers.includes("DELIVERY_FREE") ||
    Boolean(meta.deliveryFree) ||
    couponCode.startsWith("VOL-DF") ||
    (coupon?.kind === "AMOUNT" && coupon?.variant === "FIXED" && coupon?.amount != null && Number(coupon.amount) === 0)
  );
};

const hasBasicCustomerProfile = (profile, country) =>
  Boolean(String(profile?.name || "").trim() && storefrontPhone(profile?.phone, country));

const getStorefrontVisitorId = () => {
  const fallback = () => `visitor-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  if (typeof window === "undefined") return fallback();

  try {
    let visitorId = window.localStorage.getItem(STOREFRONT_VISITOR_KEY) || "";
    if (!visitorId) {
      visitorId = fallback();
      window.localStorage.setItem(STOREFRONT_VISITOR_KEY, visitorId);
    }
    return visitorId;
  } catch {
    return fallback();
  }
};

const postStorefrontPresence = ({ partnerId, storeId, state }) => {
  const numericPartnerId = Number(partnerId);
  const numericStoreId = Number(storeId);

  if (!numericPartnerId || !numericStoreId) return Promise.resolve(null);

  return api
    .post("/api/presence/heartbeat", {
      partnerId: numericPartnerId,
      storeId: numericStoreId,
      visitorId: getStorefrontVisitorId(),
      state,
      path: typeof window === "undefined" ? "" : window.location.pathname,
    })
    .catch((err) => {
      console.warn("[presence] heartbeat failed", err);
      return null;
    });
};
const NON_INCENTIVE_LINE_SOURCES = new Set([
  "queue_boost",
  "incentive_reward",
  "promo",
  "offer",
  "coupon",
  "discount",
]);
const NON_INCENTIVE_LINE_TYPES = new Set([
  "queue_boost",
  "INCENTIVE_REWARD",
  "PROMO",
  "OFFER",
  "COUPON",
  "DISCOUNT",
]);
const CUSTOM_CATEGORY_ORDER = ["SALSAS_CONDIMENTOS_BASES", "QUESOS", ...getTaxonomyCategories().map(row => row.key).filter(key => !["SALSAS_CONDIMENTOS_BASES", "QUESOS"].includes(key))];
const INCENTIVE_TIME_ZONE = "Europe/Madrid";

const SCHEDULE_DAYS_AHEAD = 5;
function parseStoreTimeToMinutes(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.trunc(value);
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    const timeMatch = trimmed.match(/^(\d{1,2}):(\d{2})/);

    if (timeMatch) {
      const hours = Number(timeMatch[1]);
      const minutes = Number(timeMatch[2]);

      if (Number.isFinite(hours) && Number.isFinite(minutes)) {
        return hours * 60 + minutes;
      }
    }

    const numericValue = Number(trimmed);
    if (Number.isFinite(numericValue)) {
      return Math.trunc(numericValue);
    }
  }

  return null;
}

function minutesToHHMM(minutes) {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;

  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

function isSameLocalDay(left, right) {
  if (!left || !right) return false;

  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  );
}

function getMinutesOfDay(date) {
  return date.getHours() * 60 + date.getMinutes();
}

function buildScheduleDays(nowDate) {
  return Array.from({ length: SCHEDULE_DAYS_AHEAD }, (_, index) => {
    const date = new Date(nowDate);
    date.setDate(nowDate.getDate() + index);
    date.setHours(0, 0, 0, 0);

    const label =
      index === 0
        ? sfText("Hoy")
        : index === 1
        ? sfText("Mañana")
        : new Intl.DateTimeFormat(storefrontLocale, { weekday: "short", day: "numeric", month: "short" }).format(date);

    return {
      date,
      label,
    };
  });
}

function toLocalDateValue(date) {
  if (!date) return "";

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function isFutureReservationSlot(selectedDate, time, nowDate) {
  if (!selectedDate || !time) return false;
  if (!isSameLocalDay(selectedDate, nowDate)) return true;

  const slotMinutes = parseStoreTimeToMinutes(time);
  if (slotMinutes == null) return false;

  return slotMinutes > getMinutesOfDay(nowDate);
}

function formatLaunchCountdown(launchAt, now) {
  const launchDate = new Date(launchAt);
  if (!launchAt || Number.isNaN(launchDate.getTime())) return sfText("MUY PRONTO");

  const diffMs = launchDate.getTime() - now.getTime();
  if (diffMs <= 0) return sfText("DISPONIBLE");

  const totalMinutes = Math.ceil(diffMs / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `${days}D ${hours}H`;
  if (hours > 0) return `${hours}H ${String(minutes).padStart(2, "0")}M`;
  return `${minutes}M`;
}

function formatLaunchDate(launchAt) {
  const launchDate = new Date(launchAt);
  if (!launchAt || Number.isNaN(launchDate.getTime())) return sfText("Fecha por anunciar");

  return new Intl.DateTimeFormat(storefrontLocale, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(launchDate);
}

// Keep the menu order within each relevance group. Ingredients and tags
// still match, but a product named after the query should appear first.
export function searchCatalog(items, query) {
  const phrase = normalizeSearchText(query).replace(/\s+/g, " ");
  if (!phrase) return items;
  const terms = phrase.split(" ");
  const groups = [[], [], [], []];
  for (const item of items) {
    const name = normalizeSearchText(item.name);
    if (name === phrase) groups[0].push(item);
    else if (name.startsWith(phrase)) groups[1].push(item);
    else if (terms.every(term => name.includes(term))) groups[2].push(item);
    else {
      const description = normalizeSearchText([
        name, item.category,
        ...(item.productTags || []).map(tag => PRODUCT_TAG_LABELS[tag] || tag),
        ...(item.ingredients || []).map(ingredient => ingredient.name),
      ].join(" "));
      if (terms.every(term => description.includes(term))) groups[3].push(item);
    }
  }
  return groups.flat();
}

function filterPromos(items, query) {
  if (!query) return items;

  return items.filter((promo) => {
    const title = String(promo.title || "").toLowerCase();
    const description = String(promo.description || "").toLowerCase();
    const itemMatch = (promo.items || []).some((item) =>
      String(item.name || item.categoryName || item.category || "").toLowerCase().includes(query)
    );

    return title.includes(query) || description.includes(query) || itemMatch;
  });
}

function promoHasProducts(promo) {
  return Array.isArray(promo?.items) && promo.items.some((item) => item?.pizzaId || item?.name || item?.categoryName);
}

function filterTrendingItems(items, query) {
  return searchCatalog(items, query).slice(0, 3);
}

const num = (value) => {
  if (value == null || value === "") return 0;
  const normalized = typeof value === "string" ? value.replace(",", ".") : value;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
};

const getApiErrorMessage = (error, fallback) => {
  try {
    const parsed = JSON.parse(error?.message || "");
    return parsed?.error || fallback;
  } catch {
    return error?.message || fallback;
  }
};

const formatRepeatDate = (value) => {
  if (!value) return sfText("Fecha no disponible");
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return sfText("Fecha no disponible");

  return new Intl.DateTimeFormat(storefrontLocale, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

const priceForSize = (priceBySize = {}, size = "M") => {
  const price = num(priceBySize?.[size]);
  return price > 0 ? price : 0;
};

const getDirectDiscountLabel = (discount, currency) => {
  if (!discount) return "";
  const value = num(discount.value);

  if (discount.discountType === "PERCENT") {
    return sfText("{}% de descuento hoy", Math.round(value));
  }

  return sfText("{} de descuento hoy", formatMoney(value, currency));
};

const getOfferEndTargetMs = (offer, nowMs) => {
  const candidates = [];

  if (offer?.expiresAt) {
    const expiresAtMs = new Date(offer.expiresAt).getTime();
    if (Number.isFinite(expiresAtMs) && expiresAtMs > nowMs) {
      candidates.push(expiresAtMs);
    }
  }

  const windowEnd = Number(offer?.windowEnd);
  if (Number.isFinite(windowEnd)) {
    const zonedNow = getZonedDate(nowMs);
    const minutesNow = zonedNow.getHours() * 60 + zonedNow.getMinutes();
    const windowStart =
      offer?.windowStart == null ? null : Number(offer.windowStart);
    const crossesMidnight =
      Number.isFinite(windowStart) && windowStart > windowEnd;
    const minutesLeft = crossesMidnight
      ? minutesNow < windowEnd
        ? windowEnd - minutesNow
        : 24 * 60 - minutesNow + windowEnd
      : windowEnd - minutesNow;

    if (minutesLeft > 0) {
      candidates.push(
        nowMs +
          minutesLeft * 60 * 1000 -
          zonedNow.getSeconds() * 1000 -
          zonedNow.getMilliseconds()
      );
    }
  }

  if (!candidates.length) return null;
  return Math.min(...candidates);
};

const formatOfferCountdown = (offer, nowMs) => {
  const targetMs = getOfferEndTargetMs(offer, nowMs);
  if (!targetMs) return sfText("Limitada");

  const diffMs = Math.max(0, targetMs - nowMs);

  return formatDurationMs(diffMs);
};

const getOriginalPriceForSize = (item, size = "M") => {
  if (!item?.originalPriceBySize) return 0;
  return priceForSize(item.originalPriceBySize, size);
};

const getDiscountPercentForSize = (item, size = "M") => {
  const price = priceForSize(item?.priceBySize, size);
  const originalPrice = getOriginalPriceForSize(item, size);

  if (originalPrice <= price || originalPrice <= 0 || price <= 0) return 0;

  return Math.round(((originalPrice - price) / originalPrice) * 100);
};

const getDiscountSavingForSize = (item, size = "M") => {
  const price = priceForSize(item?.priceBySize, size);
  const originalPrice = getOriginalPriceForSize(item, size);

  return Math.max(0, roundMoney(originalPrice - price));
};

const getDealSize = item => getAvailableSizes(item)[0];

const getPricedSizeEntries = (priceBySize = {}) =>
  Object.entries(priceBySize || {})
    .map(([size, price]) => [size, num(price)])
    .filter(([, price]) => price > 0);

const getHighestPricedSize = (priceBySize = {}) => {
  const entries = getPricedSizeEntries(priceBySize);
  if (!entries.length) return "M";

  return entries.sort((left, right) => right[1] - left[1])[0][0];
};

const renderDirectDiscountBadge = (item, currency) => {
  if (!hasTopDealPolicy(item)) return null;

  return (
    <span className="lsf-directDiscountBadge">
      <strong>{getDirectDiscountLabel(item.directDiscount, currency)}</strong>
    </span>
  );
};

const renderTopDealAvailabilityPill = (item) => {
  const remaining = getTopDealRemainingQuantity(item);
  if (remaining == null) return null;

  return (
    <span className="lsf-topDealAvailabilityPill" aria-label={sfText("{} unidades disponibles", remaining)}>
      <span>{sfText("hoy")}</span><strong>{remaining}</strong><span>{sfText("disp.")}</span>
    </span>
  );
};

const CartPlusIcon = () => (
  <svg className="lsf-card__cartIcon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path
      d="M5 5h2.1l1.25 8.15a2 2 0 0 0 1.98 1.7h6.2a2 2 0 0 0 1.9-1.37l1.2-3.63H8.05"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M15.5 5.5h5M18 3v5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M10 19.5h.01M17 19.5h.01"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
    />
  </svg>
);

// One click handler for the whole product, including keyboard activation of the
// native cart button. Promo and launch cards keep their separate interactions.
function ProductCard({ item, onOpen, context, children }) {
  const deal = context === "deal" || (context === "feed" && hasTopDealPolicy(item));
  const placeholder = context === "deal" ? "Deal" : context === "category" ? "🍕" : "Pizza";
  const trending = hasTrendingPolicy(item) ? "lsf-card--trending has-trending-metrics" : "";
  return (
    <div className={`lsf-card ${deal ? "lsf-card--topDeal" : ""} ${trending}`}
      role={context === "deal" ? undefined : "listitem"} onClick={() => onOpen(item)}>
      <div className="lsf-flip__inner">
        <div className="lsf-flip__front">
          <div className={`lsf-card__image ${deal ? "lsf-topDealImage" : ""}`}>
            {item.image ? <img src={item.image} alt={item.name} /> : (
              <div className="lsf-card__img is-placeholder"><span>{placeholder}</span></div>
            )}
          </div>
          {children}
          <button type="button" className="lsf-card__addbtn" aria-haspopup="dialog"
            aria-label={sfText("Comprar {}", item.name)}>
            <CartPlusIcon />
          </button>
        </div>
      </div>
    </div>
  );
}

const LikeIcon = () => (
  <svg className="lsf-card__metaIcon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path
      d="M7.2 10.2v9.1M10.1 9.6l3.2-6.1c.4-.7 1.3-.9 2-.5.6.3.8 1 .7 1.6l-.8 4.1h4.3c1.4 0 2.4 1.3 2.1 2.7l-1.3 5.4a3.1 3.1 0 0 1-3 2.4h-7.2a2 2 0 0 1-2-2v-5.1a2.4 2.4 0 0 1 2-2.5Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M3.2 10.2h4v9.1h-4z"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    />
  </svg>
);

const FooterClockIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path
      d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
    />
    <path
      d="M12 7.25v5.1l3.25 2"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const FooterCalendarIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path
      d="M7 3v4M17 3v4M4 9h16M5.5 5h13A2.5 2.5 0 0 1 21 7.5v11A2.5 2.5 0 0 1 18.5 21h-13A2.5 2.5 0 0 1 3 18.5v-11A2.5 2.5 0 0 1 5.5 5Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const FooterPercentIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm4.03-12.53a.75.75 0 0 1 0 1.06l-6.5 6.5a.75.75 0 1 1-1.06-1.06l6.5-6.5a.75.75 0 0 1 1.06 0ZM8.75 9.5a1.25 1.25 0 1 1 2.5 0 1.25 1.25 0 0 1-2.5 0Zm4 5a1.25 1.25 0 1 1 2.5 0 1.25 1.25 0 0 1-2.5 0Z" />
  </svg>
);

function IncentiveFocusModal({
  guide,
  open,
  onClose,
  active,
  title,
  unlocked,
  inCart,
  targetLabel,
  currentLabel,
  product,
  deadline,
  counterLabel,
}) {
  const closeButton = useRef(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!open || deadline == null) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [open, deadline]);
  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    closeButton.current?.focus();
    return () => opener?.focus?.({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Tab" && closeButton.current) {
        const first = closeButton.current;
        const last = first.parentElement.querySelector(".sf-giftReturn") || first;
        if (document.activeElement === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div className="sf-modalOverlay sf-giftOverlay" onClick={onClose}>
      <div
        className="sf-modalCard sf-incentiveFocusModal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sf-incentiveFocusTitle"
        onClick={(event) => event.stopPropagation()}
      >
        <button ref={closeButton} type="button" className="sf-modalCloseBtn" onClick={onClose} aria-label={sfText("Cerrar")}>
          ×
        </button>
        {guide ? (
          <div className="sf-incentiveFocusModal__copy sf-giftGuide">
            <Gift />
            <h3 id="sf-incentiveFocusTitle">{sfText("¿Cómo funcionan los regalos?")}</h3>
            <p>{sfText("Cuando la tienda programe un regalo, aquí verás el producto, el horario y el importe mínimo.")}</p>
            <p>{sfText("Si alcanzas ese importe durante la promoción, el regalo se añade gratis a tu carrito.")}</p>
          </div>
        ) : <>
          <div className="sf-giftHero" aria-hidden="true">
            <svg className="sf-giftBurst" viewBox="0 0 220 108" fill="none">
              <ellipse cx="110" cy="99" rx="38" ry="5" fill="#ffb02c" opacity=".26"/>
              <path d="M37 18l3 9 10 3-10 3-3 10-3-10-10-3 10-3zm137 44 3 10 10 3-10 3-3 9-3-9-10-3 10-3z" fill="#ffad13"/>
              <path d="M52 72l-7 6M167 29l6-9" stroke="#9961ff" strokeWidth="5" strokeLinecap="round"/>
              <path d="M24 59l7 2M188 45l7-2" stroke="#ff5387" strokeWidth="5" strokeLinecap="round"/>
              <circle cx="60" cy="8" r="3" fill="#ff6893"/><circle cx="151" cy="10" r="3" fill="#ffbd31"/>
            </svg>
            <Gift inCart={inCart} />
          </div>
          <div className="sf-incentiveFocusModal__copy sf-giftDetails">
            <h3 id="sf-incentiveFocusTitle">{title}</h3>
            <p>{product}</p>
            {(!active || unlocked) && <b>{sfText("Gratis desde {}", targetLabel)}</b>}
            <span className="sf-giftCountdown">
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <circle cx="10" cy="10" r="8"/><path d="M10 5v5l3 2" strokeLinecap="round"/>
              </svg>
              {deadline == null ? counterLabel : active
                ? sfText("Termina en {}", formatDurationMs(deadline - now))
                : sfText("Disponible en {}", formatDurationMs(deadline - now))}
            </span>
          </div>
          {active && !unlocked && (
            <div className="sf-incentiveFocusModal__stats">
              <span><b>{currentLabel}</b>{sfText("Pedido elegible")}</span>
              <span><b>{targetLabel}</b>{sfText("Meta")}</span>
            </div>
          )}
        </>}
        <button type="button" className="sf-giftReturn" onClick={onClose}>{sfText("Volver a la carta")}</button>
      </div>
    </div>
  );
}

export function CouponInfoModal({ open, onClose, onRemove, onValidate, onChooseProducts, onCart, validating = false, data: validation, code = "", onCodeChange, onSubmitCode, currency }) {
  const data = validation || {};
  const [secondsLeft, setSecondsLeft] = useState(null);
  const dialogId = useId();
  const modalRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const initialFocus = modalRef.current?.querySelector("input[data-entry]") || modalRef.current?.querySelector("button");
    initialFocus?.focus({ preventScroll: true });
    const keydown = event => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current?.();
      } else if (event.key === "Tab") {
        const controls = modalRef.current?.querySelectorAll("button:not(:disabled), input:not(:disabled), summary, a[href]");
        const first = controls?.[0], last = controls?.[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault(); last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault(); first?.focus();
        }
      }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      document.body.style.overflow = previousOverflow;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (!open || !data?.coupon?.expiresAt) {
      setSecondsLeft(null);
      return undefined;
    }

    const tick = () => {
      const leftMs = Math.max(0, new Date(data.coupon.expiresAt).getTime() - Date.now());
      const nextSeconds = Math.floor(leftMs / 1000);
      setSecondsLeft(Number.isFinite(nextSeconds) ? nextSeconds : null);
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [open, data?.coupon?.expiresAt]);

  if (!open || (!validation && !onCodeChange)) return null;

  const coupon = data.coupon;
  const readableStatus = {
    valid: sfText("APLICADO"),
    empty_cart: sfText("LISTO PARA PRODUCTOS"),
    waiting_for_cart: sfText("LISTO PARA PRODUCTOS"),
    no_eligible_products: sfText("PRODUCTOS NO COMPATIBLES"),
    outside_window: sfText("FUERA DE HORARIO"),
    error: sfText("REINTENTAR"),
    reserved: sfText("PAGO PENDIENTE"),
    no_delivery_fee: sfText("REQUIERE REPARTO"),
    min_not_met: sfText("MÍNIMO PENDIENTE"),
    wrong_area: sfText("NO DISPONIBLE AQUÍ"),
    not_started: sfText("AÚN NO ACTIVO"),
    expired: sfText("CADUCADO"),
    used: sfText("USADO"),
    disabled: sfText("DETENIDO"),
    not_found: sfText("NO ENCONTRADO"),
  }[String(data.status || "").toLowerCase()] || sfText("Revisa el estado del cupón.");
  const pendingStatuses = new Set(["empty_cart", "waiting_for_cart", "min_not_met", "no_delivery_fee", "no_eligible_products"]);
  const pending = pendingStatuses.has(data.status);
  const review = Boolean(coupon && (data.valid || pending));
  const showCart = data.valid || data.status === "no_delivery_fee";
  const action = showCart ? onCart : pending ? onChooseProducts : onValidate;
  const actionLabel = showCart ? sfText("Ir al carrito") : pending ? sfText("Elegir productos") : sfText("Reintentar");
  const statusMessage = validating ? sfText("Comprobando tu descuento...")
    : storefrontLocale === "es" && data.message ? data.message : readableStatus;

  return (
    <div className="sf-modalOverlay sf-centeredOverlay" onClick={onClose}>
      <div className="sf-modalCard sf-couponInfoModal" ref={modalRef} role="dialog" aria-modal="true" aria-labelledby={dialogId} onClick={(event) => event.stopPropagation()}>
        <div className="sf-couponHeader">
          <h3 id={dialogId}>{validation ? sfText("Condiciones de la oferta") : sfText("Introduce tu cupón")}</h3>
          <button type="button" className="sf-couponClose" onClick={onClose} aria-label={sfText("Cerrar")}>×</button>
        </div>

        {onCodeChange && <form className="sf-couponCodeForm" onSubmit={event => {
          event.preventDefault();
          if (code.trim() && !validating && !review) onSubmitCode?.(event);
        }}>
          <label htmlFor={`${dialogId}-code`}>{sfText("Código del cupón")}</label>
          <div className="sf-couponCodeForm__field">
            <input data-entry={!review ? "" : undefined} id={`${dialogId}-code`} type="text" value={code} onChange={event => onCodeChange(event.target.value)}
              placeholder={sfText("Escribe o pega tu código")} autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="done" />
            {!validation && <button type="submit" className="sf-couponPrimary" disabled={validating || !code.trim()}>
              {validating ? sfText("Validando…") : sfText("Validar cupón")}
            </button>}
          </div>
          {!validation && !validating && <p>{sfText("Comprueba tu código para ver el descuento y sus condiciones.")}</p>}
        </form>}

        {(validation || validating) && <div className="sf-couponInfoBody">
          <p className="sf-couponInfoStatus" role="status" aria-live="polite">{statusMessage}</p>
          {coupon && (
            <>
              <div className="sf-couponSummary">
                {!onCodeChange && <p><b>{sfText("Código del cupón")}</b> {coupon.code}</p>}
                {(!data.valid || coupon.kind === "PERCENT" || isDeliveryFreeCouponData(coupon)) &&
                  <p><b>{sfText("Beneficio:")}</b> {formatCouponBenefit(coupon, currency)}</p>}
                {data.valid && <p><b>{sfText("Descuento aplicado")}:</b> {formatMoney(num(data.discount), currency)}</p>}
                {coupon.expiresAt && <p><b>{sfText("Caduca:")}</b> {formatCouponExpiry(coupon.expiresAt)}
                  {secondsLeft != null && <> · <span>{formatCouponValidity(secondsLeft)}</span></>}
                </p>}
              </div>

              <details key={coupon.code} className="sf-couponConditions">
                <summary>{sfText("Condiciones del cupón")}</summary>
                <ul>
                  <li>{sfText("Válido por")} <b>{sfText("1 cupón por pedido")}</b> {sfText("y")} <b>{sfText("no acumulable")}</b> {sfText("con otros cupones.")}</li>
                  <li>{isDeliveryFreeCouponData(coupon) ? sfText("Elimina los gastos de envío.") : sfText("Se aplica a productos sin oferta. No se acumula con Top Deals, Promos, Boost ni recompensas; tampoco descuenta el envío.")}</li>
                  {num(coupon.minAmount) > 0 && <li>{sfText("Mínimo del cupón:")} <b>{formatMoney(num(coupon.minAmount), currency)}</b> {sfText("en productos compatibles, antes del descuento.")}</li>}
                  <li>{sfText("El pedido mínimo se comprueba sobre los productos, después de sus descuentos y sin portes. El descuento de envío no reduce ese importe.")}</li>
                  <li>{sfText("Debe estar activo, dentro de horario y antes de su caducidad.")}</li>
                  <li>{sfText("Con tarjeta, el uso se registra al confirmar el pago. En efectivo, al confirmar el pedido.")}</li>
                </ul>
              </details>
            </>
          )}
        </div>}

        {validation && <div className="sf-couponInfoActions">
          <button type="button" className="sf-couponPrimary" onClick={action} disabled={validating}>
            {validating ? sfText("Validando...") : actionLabel}
          </button>
          <button type="button" className="sf-couponRemove" onClick={onRemove}>{sfText("Quitar cupón")}</button>
        </div>}
      </div>
    </div>
  );
}

export function StorefrontTermsGateModal({ open, onAccept, partnerName, currency, paymentCollector }) {
  if (!open) return null;

  return (
    <div className="sf-modalOverlay sf-termsGateOverlay">
      <div
        className="sf-modalCard sf-termsGateModal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sf-terms-title"
      >
        <div className="sf-cartModalHead">
          <div>
            <span>{partnerName || "Volta Storefront"}</span>
            <h3 id="sf-terms-title">{sfText("Términos, privacidad, cookies y bases legales")}</h3>
          </div>
        </div>

        <div className="sf-termsGateBody" lang="es">
          <p>
            Antes de entrar, acepta en un solo acto las condiciones de compra,
            privacidad, cookies esenciales y bases legales de promociones. Las
            cookies necesarias se usan para sesion, carrito, seguridad y guardar
            esta aceptacion.
          </p>

          <div lang={storefrontLocale}>
          <h4>{sfText("Restaurante del pedido")}</h4>
          <p>
            {sfText("Tu pedido corresponde a")} <strong>{partnerName || sfText("la pizzería seleccionada")}</strong>.
          </p>
          <h4>{sfText("Plataforma y cobro online")}</h4>
          <p>{paymentCollector?.displayName || "Volta Pizza"} {sfText("gestiona el cobro online y posteriormente liquida el importe correspondiente al restaurante.")}</p>
          </div>
          {paymentCollector?.legalName && <p>
            {paymentCollector.legalName} - NIF {paymentCollector.taxId}. {paymentCollector.address}.
            {paymentCollector.contactEmail && <> Contacto: {paymentCollector.contactEmail}.</>}
          </p>}

          <h4>Terminos de compra</h4>
          <ul>
            <li>Precios en {currency} con impuestos incluidos salvo indicacion distinta.</li>
            <li>Fotos, nombres, alergenos y descripciones buscan ser exactos, pero pueden existir pequenas variaciones.</li>
            <li>Revisa alergenos antes de confirmar; puede haber trazas por instalaciones compartidas.</li>
            <li>Productos sujetos a disponibilidad, stock, horario y zona de servicio de la tienda.</li>
            <li>El contrato de compra se perfecciona al confirmar el pedido y, cuando corresponda, completar el pago.</li>
            <li>Alimentos preparados o perecederos no admiten desistimiento de 14 dias una vez iniciada la preparacion.</li>
            <li>Las incidencias deben comunicarse con numero de pedido y, si procede, fotos.</li>
          </ul>

          <h4>Politica de prioridad Boost</h4>
          <ul>
            <li>Un pedido con Boost activo tiene prioridad operativa sobre cualquier pedido sin Boost, bajo cualquier circunstancia.</li>
            <li>Todos los pedidos con Boost se colocan siempre al inicio de la cola de pedidos pendientes.</li>
            <li>Dentro del bloque Boost, la prioridad depende del puesto comprado por el cliente: el puesto 1 es la prioridad mas alta, seguido por el puesto 2, puesto 3 y sucesivos.</li>
            <li>Despues de los pedidos Boost, los pedidos de clientes VIP tienen prioridad sobre el resto de pedidos sin Boost.</li>
            <li>Cuando varios pedidos Boost compiten por la misma intensidad, se ordenan por credito de cola, momento de pago y antiguedad del pedido.</li>
            <li>El Boost no cambia la disponibilidad de productos, horarios, zona de servicio ni el resto de condiciones del pedido.</li>
          </ul>

          <h4>Politica de cupones, promos e incentivos</h4>
          <ul>
            <li><b>Los cupones no son acumulables</b> con otros cupones.</li>
            <li>Un cupon solo aplica sobre <b>productos normales</b> elegibles.</li>
            <li>Los cupones <b>no aplican</b> sobre Promos, Top Deals, descuentos directos, Boost, envio ni recompensas gratis.</li>
            <li>Las Promos tienen <b>precio cerrado</b> y no reciben descuentos adicionales.</li>
            <li>Los Top Deals ya incluyen descuento directo y no reciben cupon.</li>
            <li>Los incentivos se calculan sobre el <b>gasto neto elegible</b>: productos normales menos cupon aplicado.</li>
            <li>El cupon se marca como usado al confirmar el pago y debe estar activo, vigente y dentro de sus condiciones.</li>
          </ul>

          <h4>Bases legales de promociones</h4>
          <ul>
            <li>Promos, cupones, Top Deals, Boost e incentivos pueden tener stock, horario, caducidad, zona y condiciones propias.</li>
            <li>La tienda puede corregir errores evidentes, cancelar abusos, duplicidades o usos fraudulentos.</li>
            <li>Las recompensas gratis dependen de cumplir el objetivo vigente en el momento de compra.</li>
            <li>Una promocion puede retirarse o cambiarse por causa tecnica, operativa o de disponibilidad.</li>
          </ul>

          <h4>Cupones, juegos promocionales y azar</h4>
          <ul>
            <li>Los juegos, ruletas, sorteos, dinamicas de azar o retos del portal son <b>promocionales</b> y no constituyen dinero, saldo ni premio canjeable en efectivo.</li>
            <li>Para participar o canjear recompensas promocionales debes ser <b>mayor de 18 anos</b>.</li>
            <li>Cada cupon o premio puede estar limitado a <b>1 uso</b>, una cuenta, un telefono, una zona, una tienda, una fecha, un horario o un stock disponible.</li>
            <li>Los cupones obtenidos en juegos pueden requerir validacion, estar asociados a un telefono/cliente y caducar automaticamente.</li>
            <li>No se permite automatizar participaciones, crear duplicados, revender cupones, manipular resultados o usar datos falsos.</li>
            <li>Si se detecta abuso, fraude, error tecnico o participacion no elegible, la tienda puede anular el cupon, premio o pedido asociado.</li>
            <li>La obtencion de un cupon no garantiza disponibilidad de producto; el descuento solo se aplica si el pedido cumple todas las condiciones vigentes.</li>
          </ul>

          <h4>Privacidad y comunicaciones</h4>
          <ul>
            <li>Tratamos datos de contacto, pedido, direccion o tienda, pago, soporte y datos tecnicos necesarios.</li>
            <li>Finalidades: gestionar pedido, cobro, entrega/recogida, soporte, seguridad, facturacion y obligaciones legales.</li>
            <li>El pago se procesa mediante pasarela certificada; no almacenamos numeros completos de tarjeta.</li>
            <li>Podemos usar proveedores de hosting, pago, mensajeria, mapas y soporte bajo garantias legales.</li>
            <li>Puedes ejercer derechos de acceso, rectificacion, supresion, oposicion, limitacion y portabilidad por email.</li>
          </ul>

          <h4>Cookies</h4>
          <ul>
            <li>Usamos cookies o almacenamiento local <b>necesario</b> para carrito, sesion, seguridad, preferencias y aceptacion legal.</li>
            <li>Servicios de pago o mapas pueden usar cookies tecnicas propias para seguridad y funcionamiento.</li>
            <li lang={storefrontLocale}>{studyPrivacy}</li>
            <li>Las cookies analiticas o publicitarias solo se habilitaran si se activan expresamente en el portal.</li>
            <li>Puedes borrar o bloquear cookies desde el navegador; algunas funciones podrian dejar de funcionar.</li>
          </ul>

          <p className="sf-termsGateNote" lang={storefrontLocale}>
            {sfText("Al continuar, confirmas que has leído y aceptas las condiciones de compra, privacidad, cookies necesarias y bases legales de promociones.")}
          </p>
        </div>

        <div className="sf-termsGateActions">
          <button type="button" className="sf-primaryBtn" onClick={onAccept}>
            {sfText("Acepto y entrar")}
          </button>
        </div>
      </div>
    </div>
  );
}

const renderDiscountPrice = ({
  price,
  originalPrice = 0,
  discountPercent = 0,
  isTicking = false,
  className = "",
  sizeLabel = "",
  currency,
}) => {
  const hasDiscount = originalPrice > price && price > 0 && discountPercent > 0;

  if (!hasDiscount) {
    return (
      <span className={`lsf-card__priceCurrent ${isTicking ? "is-ticking" : ""} ${className}`}>
        {formatMoney(price, currency)}{sizeLabel && ` (${sizeLabel})`}
      </span>
    );
  }

  return (
    <span
      className={`lsf-card__priceStack has-discount ${isTicking ? "is-ticking" : ""} ${className}`}
    >
      <span className="lsf-card__priceOld">{formatMoney(originalPrice, currency)}</span>
      <span className="lsf-card__priceRow">
        <strong className="lsf-card__priceCurrent">{formatMoney(price, currency)}{sizeLabel && ` (${sizeLabel})`}</strong>
        <em>-{discountPercent}%</em>
      </span>
    </span>
  );
};

const renderStorefrontPrice = (item, size = "M", showSize = false, currency) => {
  const price = priceForSize(item?.priceBySize, size);
  const originalPrice = getOriginalPriceForSize(item, size);
  const discountPercent = getDiscountPercentForSize(item, size);

  return renderDiscountPrice({ price, originalPrice, discountPercent, sizeLabel: showSize ? size : "", currency });
};

const renderTrendingPrice = (item, size = "M", isTicking = false, showSize = false, currency) => {
  const price = priceForSize(item?.priceBySize, size);
  const basePrice = priceForSize(getTrendingBasePriceBySize(item), size);
  const adjustment = roundMoney(price - basePrice);
  const trendTone =
    adjustment > 0 ? "is-up" : adjustment < 0 ? "is-down" : "is-flat";
  const adjustmentLabel =
    adjustment > 0
      ? `+${formatMoney(Math.abs(adjustment), currency)}`
      : adjustment < 0
      ? `-${formatMoney(Math.abs(adjustment), currency)}`
      : `+/- ${formatMoney(0, currency)}`;

  return (
    <span
      className={`lsf-topDealPrice lsf-trendingPriceStack ${trendTone} ${isTicking ? "is-ticking" : ""}`}
    >
      <span className="lsf-card__priceOld">BASE {formatMoney(basePrice, currency)}</span>
      <span className="lsf-card__priceRow">
        <strong className="lsf-card__priceCurrent">{formatMoney(price, currency)}{showSize && ` (${size})`}</strong>
        <em>{adjustmentLabel}</em>
      </span>
    </span>
  );
};

const renderTopDealPrice = (item, size = "M", isTicking = false, showSize = false, currency) => {
  const price = priceForSize(item?.priceBySize, size);
  const originalPrice = getOriginalPriceForSize(item, size);
  const discountPercent = getDiscountPercentForSize(item, size);
  const hasDiscount = originalPrice > price && price > 0;

  return (
    renderDiscountPrice({
      price,
      originalPrice: hasDiscount ? originalPrice : 0,
      discountPercent,
      isTicking,
      className: "lsf-topDealPrice",
      sizeLabel: showSize ? size : "",
      currency,
    })
  );
};

const renderPromoPrice = (promo, menu = [], isTicking = false, currency) => {
  const promoPrice = num(promo?.totalPrice);
  const originalTotal = getPromoOriginalTotal(promo, menu);
  const discountPercent = getPromoDiscountPercent(promo, menu);
  const hasDiscount = originalTotal > promoPrice && promoPrice > 0;

  return (
    renderDiscountPrice({
      price: promoPrice,
      originalPrice: hasDiscount ? originalTotal : 0,
      discountPercent,
      isTicking,
      className: "lsf-topDealPrice lsf-promoPriceStack",
      currency,
    })
  );
};

const getProductApprovalBaseline = (item) => {
  const seed = String(item?.pizzaId || item?.id || item?.name || "pizza")
    .split("")
    .reduce((sum, char) => sum + char.charCodeAt(0), 0);

  return {
    likes: 8 + (seed % 38),
    percent: 86 + (seed % 12),
  };
};

const getProductApprovalStats = (item) => {
  const approval = item?.approval || item?.likeStats || item?.rating || {};
  const realLikes = Math.max(
    0,
    Math.trunc(
      num(
        approval.likes ??
          approval.likeCount ??
          approval.positive ??
          item?.likes ??
          item?.likeCount
      )
    )
  );
  const dislikes = Math.max(
    0,
    Math.trunc(num(approval.dislikes ?? approval.dislikeCount ?? approval.negative))
  );
  const total = Math.max(
    realLikes + dislikes,
    Math.trunc(num(approval.total ?? approval.totalVotes ?? approval.votes))
  );
  const explicitPercent = num(
    approval.percent ?? approval.approvalPercent ?? approval.likePercent
  );
  const baseline = getProductApprovalBaseline(item);

  if (realLikes <= 0 && total <= 0) {
    return baseline;
  }

  const likes = baseline.likes + realLikes;
  const visibleTotal = baseline.likes + total;
  const percent =
    dislikes <= 0 && realLikes > 0
      ? 100
      : explicitPercent > 0 && total <= 0
      ? Math.min(100, Math.round(explicitPercent))
      : visibleTotal > 0
      ? Math.round((likes / visibleTotal) * 100)
      : 0;

  return { likes, percent };
};

const renderProductApprovalMeta = (item) => {
  const { likes, percent } = getProductApprovalStats(item);
  const likeLabel = likes === 1 ? "1 like" : `${likes} likes`;

  return (
    <div className="lsf-card__approval" aria-label={sfText("Aprobación {}% con {}", percent, likeLabel)}>
      <LikeIcon />
      <span>Like {percent}%</span>
      <strong>({likeLabel})</strong>
    </div>
  );
};

const PRODUCT_BUY_MESSAGES = [
  sfText("Hazte un regalo"),
  sfText("Esta es la tuya"),
  sfText("Hoy te lo mereces"),
  sfText("Date un capricho"),
  sfText("Vamos, a por ella"),
];

const renderProductBuyMessage = (item) => {
  const key = String(item?.pizzaId ?? item?.id ?? item?.name ?? "");
  const index = Array.from(key).reduce((sum, character) => sum + character.charCodeAt(0), 0) % PRODUCT_BUY_MESSAGES.length;
  return <span className="lsf-card__buyMessage">{PRODUCT_BUY_MESSAGES[index]}</span>;
};

const isBeverageProduct = (item) =>
  normalizeSearchText(item?.category).includes("bebida");

const shouldShowProductTrustMeta = (item) =>
  !isBeverageProduct(item) && !hasTrendingPolicy(item) && !hasTopDealPolicy(item);

const getTopDealStickerLabel = (item, size = "M") => {
  const discountPercent = getDiscountPercentForSize(item, size);
  if (discountPercent > 0) return `-${discountPercent}%`;

  const discount = item?.directDiscount;
  const value = num(discount?.value);
  if (!discount || value <= 0) return "";

  if (discount.discountType === "PERCENT") return `-${Math.round(value)}%`;
  return "";
};

const roundMoney = (value) => Math.round(Number(value || 0) * 100) / 100;

const getTrendingPriceBand = (item) => {
  const band = Number(item?.trendingPricing?.band);
  return Number.isFinite(band) && band > 0 ? band : DEFAULT_TRENDING_PRICE_BAND;
};

const getTrendingBasePriceBySize = (item) => {
  const pricing = item?.trendingPricing;
  if (pricing?.basePriceBySize && typeof pricing.basePriceBySize === "object") {
    return pricing.basePriceBySize;
  }

  return item?.priceBySize || {};
};

const getHalfBasePriceBySize = (item) => {
  if (item?.trendingPricing) {
    return getTrendingBasePriceBySize(item);
  }

  return item?.priceBySize || {};
};

const priceForHalfSize = (item, size = "M") =>
  priceForSize(getHalfBasePriceBySize(item), size);

const withFloatingTrendingPrice = (item) => {
  if (!item?.trendingPricing) return item;

  const band = getTrendingPriceBand(item);
  const basePriceBySize = getTrendingBasePriceBySize(item);
  const priceBySize = {};
  const currentAdjustmentBySize = {};

  Object.entries(basePriceBySize || {}).forEach(([size, price]) => {
    const basePrice = num(price);
    if (basePrice <= 0) return;

    const adjustment = roundMoney((Math.random() * band * 2) - band);
    priceBySize[size] = roundMoney(Math.max(0.01, basePrice + adjustment));
    currentAdjustmentBySize[size] = roundMoney(priceBySize[size] - basePrice);
  });

  if (!Object.keys(priceBySize).length) return item;

  return {
    ...item,
    priceBySize,
    trendingPricing: {
      ...item.trendingPricing,
      band,
      basePriceBySize,
      currentAdjustmentBySize,
      currentPriceBySize: priceBySize,
      updatedAt: new Date().toISOString(),
    },
  };
};

const withFloatingTrendingPrices = (items = []) =>
  items.map((item) => withFloatingTrendingPrice(item));

const mergeTrendingIntoMenu = (menuItems = [], trendingItems = []) => {
  const trendingByPizzaId = new Map(
    trendingItems
      .map((item) => [Number(item?.pizzaId), item])
      .filter(([pizzaId]) => Number.isInteger(pizzaId) && pizzaId > 0)
  );

  return menuItems.map((item) => {
    const trendingItem = trendingByPizzaId.get(Number(item?.pizzaId));
    if (!trendingItem) return item;

    return {
      ...item,
      ...trendingItem,
      directDiscount: null,
      originalPriceBySize: null,
      categoryId: item.categoryId,
      category: item.category,
      categoryPosition: item.categoryPosition,
      categoryCustomizable: item.categoryCustomizable,
      categoryBuilderType: item.categoryBuilderType,
      categoryBasePriceBySize: item.categoryBasePriceBySize,
      categoryHalfAndHalf: item.categoryHalfAndHalf,
    };
  });
};

const hasTrendingPolicy = (item) =>
  Boolean(item?.trendingPricing && item?.trend);

const hasTopDealPolicy = (item) =>
  Boolean(item?.directDiscount && !hasTrendingPolicy(item));

const getTopDealId = (item) => {
  const id = Number(item?.directDiscount?.id ?? item?.directDiscountId ?? item?.topDealId);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const getTopDealRemainingQuantity = (item) => {
  if (!hasTopDealPolicy(item)) return null;

  if (item?.directDiscount?.remainingQuantity == null) return null;
  const remaining = Number(item.directDiscount.remainingQuantity);
  return Number.isInteger(remaining) && remaining >= 0 ? remaining : null;
};

const getPurchaseMaxQty = (item, reservedTopDealQty = 0) => {
  let max = 12;
  const rawStock = Number(item?.stock);
  const remainingTopDealQty = getTopDealRemainingQuantity(item);
  const reserved = Math.max(0, Number(reservedTopDealQty || 0));

  if (Number.isFinite(rawStock) && rawStock > 0) {
    max = Math.min(max, rawStock);
  }

  if (remainingTopDealQty != null) {
    max = Math.min(max, Math.max(0, remainingTopDealQty - reserved));
  }

  return Math.max(0, max);
};

const getFeedDisplaySize = (item) => {
  if (hasTrendingPolicy(item)) {
    return getHighestPricedSize(getTrendingBasePriceBySize(item));
  }

  return getHighestPricedSize(item?.originalPriceBySize || item?.priceBySize);
};

const getFeedSortPrice = (item) =>
  priceForSize(item?.priceBySize, getFeedDisplaySize(item));

const getFeedPriority = (item) => {
  if (hasTrendingPolicy(item)) return 0;
  if (hasTopDealPolicy(item)) return 1;
  return 2;
};

const sortFeedItems = (items = []) =>
  items
    .map((item, index) => ({ item, index }))
    .sort((left, right) => {
      const leftPriority = getFeedPriority(left.item);
      const rightPriority = getFeedPriority(right.item);

      if (leftPriority !== rightPriority) {
        return leftPriority - rightPriority;
      }

      if (leftPriority === 0) {
        const leftRank = Number(left.item?.trend?.rank || Number.MAX_SAFE_INTEGER);
        const rightRank = Number(right.item?.trend?.rank || Number.MAX_SAFE_INTEGER);

        if (leftRank !== rightRank) return leftRank - rightRank;
      }

      if (leftPriority === 1) {
        const leftSize = getDealSize(left.item);
        const rightSize = getDealSize(right.item);
        const byDiscount =
          getDiscountPercentForSize(right.item, rightSize) -
          getDiscountPercentForSize(left.item, leftSize);

        if (byDiscount !== 0) return byDiscount;
      }

      const byPrice = getFeedSortPrice(right.item) - getFeedSortPrice(left.item);
      if (byPrice !== 0) return byPrice;

      const byName = String(left.item?.name || "").localeCompare(
        String(right.item?.name || ""),
        storefrontLocale,
        { sensitivity: "base" }
      );
      if (byName !== 0) return byName;

      return left.index - right.index;
    })
    .map(({ item }) => item);

const getTrendingPricingSnapshot = (item, size) => {
  if (!item?.trendingPricing) return null;

  const basePriceBySize = getTrendingBasePriceBySize(item);
  const basePrice = priceForSize(basePriceBySize, size);
  const chargedPrice = priceForSize(item.priceBySize, size);
  const band = getTrendingPriceBand(item);
  const adjustment =
    item.trendingPricing.currentAdjustmentBySize?.[size] != null
      ? num(item.trendingPricing.currentAdjustmentBySize[size])
      : roundMoney(chargedPrice - basePrice);

  return {
    mode: item.trendingPricing.mode || "FLOATING_BAND",
    rank: item.trend?.rank || null,
    sourceCategoryId: item.sourceCategoryId ?? item.categoryId ?? null,
    sourceCategory: item.sourceCategory || item.category || "",
    band,
    size,
    basePrice,
    chargedPrice,
    adjustment: roundMoney(adjustment),
    floorPrice: roundMoney(Math.max(0.01, basePrice - band)),
    ceilingPrice: roundMoney(basePrice + band),
    label:
      adjustment > 0
        ? "ADICIONAL_TRENDING"
        : adjustment < 0
        ? "ABONO_TRENDING"
        : "SIN_AJUSTE_TRENDING",
    lockedAt: new Date().toISOString(),
  };
};

const freezeProductSelectionPrice = (item) => {
  if (!item || typeof item !== "object") return null;

  return {
    ...item,
    priceBySize: { ...(item.priceBySize || {}) },
    originalPriceBySize: item.originalPriceBySize ? { ...item.originalPriceBySize } : null,
    trendingPricing:
      item.trendingPricing && typeof item.trendingPricing === "object"
        ? {
            ...item.trendingPricing,
            basePriceBySize: { ...(item.trendingPricing.basePriceBySize || {}) },
            currentPriceBySize: { ...(item.trendingPricing.currentPriceBySize || {}) },
            currentAdjustmentBySize: {
              ...(item.trendingPricing.currentAdjustmentBySize || {}),
            },
          }
        : item.trendingPricing || null,
    trend:
      item.trend && typeof item.trend === "object"
        ? { ...item.trend }
        : item.trend || null,
    directDiscount:
      item.directDiscount && typeof item.directDiscount === "object"
        ? { ...item.directDiscount }
        : item.directDiscount || null,
    productTags: Array.isArray(item.productTags) ? [...item.productTags] : item.productTags,
  };
};

const formatTrendingAdjustmentLabel = (trendingPricing, currency) => {
  if (!trendingPricing) return "";

  const adjustment = roundMoney(trendingPricing.adjustment);
  if (adjustment === 0) return sfText("Precio trending sin ajuste");

  const abs = formatMoney(Math.abs(adjustment), currency);
  return adjustment > 0
    ? sfText("Adicional trending +{}", abs)
    : sfText("Abono trending -{}", abs);
};

const formatDurationMs = (value) => {
  const totalSeconds = Math.max(0, Math.floor(Number(value || 0) / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return `${days}D ${hours}H`;
  }

  if (hours > 0) {
    return `${hours}H ${String(minutes).padStart(2, "0")}M ${String(seconds).padStart(2, "0")}S`;
  }

  return `${minutes}M ${String(seconds).padStart(2, "0")}S`;
};

const getZonedDate = (nowMs) => {
  const zoned = new Date(nowMs).toLocaleString("sv-SE", {
    timeZone: INCENTIVE_TIME_ZONE,
  });

  return new Date(zoned.replace(" ", "T"));
};

const getIncentiveWindowTimeLeftMs = (incentive, nowMs) => {
  if (!incentive || incentive.windowEnd == null) return null;

  const windowEnd = Number(incentive.windowEnd);
  if (!Number.isFinite(windowEnd)) return null;

  const zonedNow = getZonedDate(nowMs);
  const minutesNow = zonedNow.getHours() * 60 + zonedNow.getMinutes();
  const windowStart =
    incentive.windowStart == null ? null : Number(incentive.windowStart);

  const crossesMidnight =
    Number.isFinite(windowStart) && windowStart > windowEnd;
  const minutesLeft = crossesMidnight
    ? minutesNow < windowEnd
      ? windowEnd - minutesNow
      : 24 * 60 - minutesNow + windowEnd
    : windowEnd - minutesNow;

  return Math.max(
    0,
    minutesLeft * 60 * 1000 -
      zonedNow.getSeconds() * 1000 -
      (nowMs % 1000)
  );
};

const getActiveIncentiveTimeLeftMs = (incentive, nowMs) => {
  if (!incentive) return null;
  if (incentive.endsInMs === null) return null;
  if (Number.isFinite(incentive.endsInMs)) {
    return Math.max(0, incentive.fetchedAtMs + incentive.endsInMs - nowMs);
  }

  const candidates = [];
  if (incentive.endsAt) {
    const endsAtMs = new Date(incentive.endsAt).getTime();
    if (Number.isFinite(endsAtMs)) {
      candidates.push(endsAtMs - nowMs);
    }
  }

  const windowLeft = getIncentiveWindowTimeLeftMs(incentive, nowMs);
  if (windowLeft != null) candidates.push(windowLeft);

  if (!candidates.length) return null;
  return Math.max(0, Math.min(...candidates));
};

const getNextIncentiveStartsInMs = (nextIncentive, nowMs) => {
  if (!nextIncentive || nextIncentive.startsInMs == null) return null;

  const startsInMs = Number(nextIncentive.startsInMs);
  if (!Number.isFinite(startsInMs)) return null;

  const fetchedAtMs = Number(nextIncentive.fetchedAtMs || nowMs);
  return Math.max(0, startsInMs - Math.max(0, nowMs - fetchedAtMs));
};

const capWords = (value = "") => {
  const lowerWords = ["de", "del", "y", "con", "al"];

  return String(value)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .split(" ")
    .map((word, index) => {
      if (index !== 0 && lowerWords.includes(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
};

const joinWithY = (items = []) => {
  const clean = items.filter(Boolean);
  if (!clean.length) return "";
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return sfText("{} y {}", clean[0], clean[1]);
  return sfText("{} y {}", clean.slice(0, -1).join(", "), clean[clean.length - 1]);
};

const formatCustomBuilderSubject = (categoryName) => {
  const clean = String(categoryName || "").trim();
  if (!clean) return sfText("producto");

  return clean;
};

const seededPick = (seed, items) => {
  if (!items.length) return "";
  const value = Math.abs(Number(seed) || 1);
  return items[value % items.length];
};

const CRUSH_CLOSERS = [
  sfText("Amor al primer bocado."),
  sfText("Sabor que no se olvida."),
  sfText("Te mira y caes."),
  sfText("Una mordida y listo."),
  sfText("Crush confirmado en 10 segundos."),
  sfText("Te enamora sin avisar."),
];

const ALLERGEN_LABELS = {
  CELERY: sfText("apio"),
  CRUSTACEANS: sfText("crustáceos"),
  EGG: sfText("huevo"),
  FISH: sfText("pescado"),
  GLUTEN: sfText("gluten"),
  LUPIN: sfText("altramuces"),
  MILK: sfText("leche"),
  MOLLUSCS: sfText("moluscos"),
  MUSTARD: sfText("mostaza"),
  NUTS: sfText("frutos secos"),
  PEANUTS: sfText("cacahuetes"),
  SESAME: sfText("sésamo"),
  SHELLFISH: sfText("marisco"),
  SOY: sfText("soja"),
  SULFITES: sfText("sulfitos"),
};

const normalizeAllergenLabel = (value) => {
  const key = String(value || "").trim().toUpperCase();
  if (!key) return "";
  return ALLERGEN_LABELS[key] || key.toLowerCase().replace(/_/g, " ");
};

const getProductAllergens = (item) => {
  const allergenSet = new Set();

  (item?.ingredients || []).forEach((ingredient) => {
    (Array.isArray(ingredient?.allergens) ? ingredient.allergens : []).forEach((allergen) => {
      const label = normalizeAllergenLabel(allergen);
      if (label) allergenSet.add(label);
    });
  });

  return [...allergenSet].sort((left, right) =>
    left.localeCompare(right, storefrontLocale, { sensitivity: "base" })
  );
};

const getIngredientAllergens = (ingredient) =>
  (Array.isArray(ingredient?.allergens) ? ingredient.allergens : [])
    .map((allergen) => normalizeAllergenLabel(allergen))
    .filter(Boolean);

const normalizeAllergenList = (allergens = []) =>
  [
    ...new Set(
      (Array.isArray(allergens) ? allergens : [])
        .map((allergen) => normalizeAllergenLabel(allergen))
        .filter(Boolean)
    ),
  ].sort((left, right) =>
    left.localeCompare(right, storefrontLocale, { sensitivity: "base" })
  );

const getAllergensFromIngredients = (ingredients = []) => {
  const allergenSet = new Set();

  ingredients.forEach((ingredient) => {
    getIngredientAllergens(ingredient).forEach((allergen) => {
      allergenSet.add(allergen);
    });
  });

  return [...allergenSet].sort((left, right) =>
    left.localeCompare(right, storefrontLocale, { sensitivity: "base" })
  );
};

const renderAllergenNotice = (allergens = []) => {
  const normalizedAllergens = normalizeAllergenList(allergens);
  if (normalizedAllergens.length === 0) return null;

  return (
    <div className="sf-allergenAlert" role="note" aria-label={sfText("Aviso de alérgenos")}>
      <span>{sfText("Alérgenos")}</span>
      <div>
        {normalizedAllergens.map((allergen) => (
          <strong key={allergen}>{allergen}</strong>
        ))}
      </div>
    </div>
  );
};

const normalizeProductTagList = (productTags = []) =>
  normalizeProductNotices(productTags)
    .map((tag) => {
      const value = String(tag || "").trim();
      if (!value) return null;
      return {
        value,
        label: PRODUCT_TAG_LABELS[value] || value,
      };
    })
    .filter(Boolean);

const renderProductTagNotice = (productTags = []) => {
  const tags = normalizeProductTagList(productTags);
  if (tags.length === 0) return null;

  return (
    <div className="sf-productTagNotice" role="note" aria-label={sfText("Avisos especiales")}>
      <span>{sfText("Avisos especiales")}</span>
      <div>
        {tags.map((tag) => (
          <strong key={tag.value} className={`sf-productTagNotice__chip sf-productTagNotice__chip--${tag.value}`}>
            {tag.label}
          </strong>
        ))}
      </div>
    </div>
  );
};

const normalizeIngredientKey = (value = "") =>
  String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const isRandomSelectionIngredient = (ingredient = {}) => {
  const canonicalKey = String(ingredient?.canonicalKey || "");
  if (RANDOM_SELECTION_CANONICAL_KEYS.has(canonicalKey)) return true;

  return /^random selection [123]$/.test(
    normalizeIngredientKey(ingredient?.name)
  );
};

const hasRandomSelectionIngredients = (item = {}) =>
  Array.isArray(item?.ingredients) &&
  item.ingredients.some(isRandomSelectionIngredient);

const buildPizzaLine = (item) => {
  if (hasRandomSelectionIngredients(item)) {
    return {
      line: sfText("Ingredientes elegidos al azar."),
      closer: "",
    };
  }

  const ingredients = Array.isArray(item?.ingredients)
    ? item.ingredients.map((ingredient) => capWords(ingredient?.name)).filter(Boolean)
    : [];

  const line = item?.description
    ? item.description
    : ingredients.length
    ? `${joinWithY(ingredients)}.`
    : sfText("Ingredientes seleccionados a mano.");

  return {
    line,
    closer: seededPick((Number(item?.pizzaId) || 1) + 13, CRUSH_CLOSERS),
  };
};

const priceForExtraSize = (extra, size) => {
  const sized = num(extra?.priceBySize?.[size]);
  if (sized > 0) return sized;
  return num(extra?.price);
};

const getCartLineQty = (line) => {
  const qty = Number(line?.qty ?? line?.quantity ?? 1);
  return Number.isFinite(qty) && qty > 0 ? qty : 1;
};

const getTopDealCartQuantity = (cartLines = [], discountId = null) => {
  const numericDiscountId = Number(discountId);
  if (!Number.isInteger(numericDiscountId) || numericDiscountId <= 0) return 0;

  return cartLines.reduce(
    (sum, line) => (getTopDealId(line) === numericDiscountId ? sum + getCartLineQty(line) : sum),
    0
  );
};


const normalizeSearchText = (value = "") =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

const getCustomCategoryKey = (item) => {
  const categoryId = Number(item?.categoryId);
  if (Number.isInteger(categoryId) && categoryId > 0) {
    return `category:${categoryId}`;
  }

  return `category-name:${normalizeSearchText(item?.category || "productos")}`;
};

const buildCatalogCategories = (menu) => {
  const uniques = new Map();
  menu.forEach((item) => {
    if (!item.category) return;
    const id = getCustomCategoryKey(item);
    if (!uniques.has(id)) uniques.set(id, {
      id, name: item.category,
      position: Number.isFinite(Number(item.categoryPosition)) ? Number(item.categoryPosition) : 999,
    });
  });
  return [...uniques.values()].sort((left, right) =>
    left.position - right.position || left.name.localeCompare(right.name, storefrontLocale, { sensitivity: "base" })
  );
};

const EMPTY_CATALOG_ITEMS = [];

const isHalfPizzaCandidate = (item) => {
  if (isClearanceLine(item) || item?.categoryHalfAndHalf !== true) {
    return false;
  }

  const sizes = getAvailableSizes(item);
  if (!sizes.length) return false;

  return sizes.some((size) => priceForHalfSize(item, size) > 0);
};

const normalizeCartLine = (line, index = 0) => {
  const qty = getCartLineQty(line);
  const price = num(line?.price ?? line?.unitPrice ?? line?.amount);
  const source = line?.source || "";
  const type = line?.type || "";
  const extras = Array.isArray(line?.extras)
    ? line.extras.map((extra) => ({
        id: extra?.id ?? extra?.ingredientId ?? extra?.code ?? `extra-${index}`,
        ingredientId: extra?.ingredientId ?? extra?.id ?? null,
        name: extra?.name ?? extra?.label ?? extra?.ingredientName ?? "Extra",
        label: extra?.label ?? extra?.name ?? extra?.ingredientName ?? "Extra",
        side: extra?.side || extra?.placement || "",
        placement: extra?.placement || extra?.side || "",
        allergens: Array.isArray(extra?.allergens) ? extra.allergens : [],
        price: num(extra?.price ?? extra?.amount),
      }))
    : [];
  const ingredients = Array.isArray(line?.ingredients)
    ? line.ingredients.map((ingredient) => ({
        id: ingredient?.id ?? ingredient?.ingredientId ?? null,
        ingredientId: ingredient?.ingredientId ?? ingredient?.id ?? null,
        name: ingredient?.name ?? ingredient?.label ?? sfText("Ingrediente"),
        category: ingredient?.category || "OTROS",
        placement: ingredient?.placement || "",
        quantity: ingredient?.quantity || "SIMPLE",
        placementLabel: ingredient?.placementLabel || "",
        quantityLabel: ingredient?.quantityLabel || "",
        basePrice: num(ingredient?.basePrice),
        price: num(ingredient?.price),
        allergens: Array.isArray(ingredient?.allergens) ? ingredient.allergens : [],
      }))
    : [];
  const customDetails =
    line?.customDetails && typeof line.customDetails === "object"
      ? {
          ...line.customDetails,
          ingredients: Array.isArray(line.customDetails.ingredients)
            ? line.customDetails.ingredients.map(buildCustomIngredientDetail)
            : ingredients.map(buildCustomIngredientDetail),
        }
      : ingredients.length
      ? {
          ingredients: ingredients.map(buildCustomIngredientDetail),
          summary: ingredients.map((ingredient) => buildCustomIngredientDetail(ingredient).label).join(" | "),
        }
      : null;
  const extrasTotal = extras.reduce((sum, extra) => sum + num(extra.price), 0);
  const subtotal = num(line?.subtotal) || (price + extrasTotal) * qty;

  return {
    cartLineId: line?.cartLineId || line?.repeatLineId || `${Date.now()}-${index}`,
    pizzaId: line?.pizzaId ?? line?.id ?? null,
    mainPizzaId: line?.mainPizzaId ?? null,
    mainName: line?.mainName || "",
    leftPizzaId: line?.leftPizzaId ?? null,
    rightPizzaId: line?.rightPizzaId ?? null,
    leftName: line?.leftName || "",
    rightName: line?.rightName || "",
    name: line?.name || line?.label || sfText("Producto"),
    categoryId: line?.categoryId ?? null,
    category: line?.category || "",
    size: line?.size || line?.selectedSize || (isIncentiveRewardCartLine(line) ? "" : "M"),
    qty,
    price,
    extras,
    ingredients,
    removedIngredients: normalizeRemovedIngredients(line?.removedIngredients),
    allergens: Array.isArray(line?.allergens) ? line.allergens : [],
    subtotal,
    type,
    ...(isCouponCartLine(line) ? {
      couponId: line?.couponId ?? line?.coupon?.id ?? null,
      couponCode: line?.couponCode || line?.coupon?.code || "",
      coupon: line?.coupon && typeof line.coupon === "object" ? line.coupon : null,
    } : {}),
    image: line?.image || "",
    source,
    customDetails,
    customMeta: line?.customMeta && typeof line.customMeta === "object" ? line.customMeta : null,
    halfMeta: line?.halfMeta && typeof line.halfMeta === "object" ? line.halfMeta : null,
    incentiveId: line?.incentiveId ?? null,
    rewardPizzaId: line?.rewardPizzaId ?? null,
    ...(isIncentiveRewardCartLine(line) && {
      rewardVariantId: line.rewardVariantId, sizeDescription: line.sizeDescription,
    }),
    promoId: line?.promoId ?? null,
    promoItems: Array.isArray(line?.promoItems) ? line.promoItems : [],
    directDiscount: line?.directDiscount || null,
    trendingPricing:
      line?.trendingPricing && typeof line.trendingPricing === "object"
        ? line.trendingPricing
        : null,
  };
};

const isIncentiveRewardCartLine = (line) => {
  const source = String(line?.source || "").trim();
  const type = String(line?.type || "").trim();

  return source === "incentive_reward" || type === "INCENTIVE_REWARD";
};

const isCouponCartLine = (line) => {
  const source = String(line?.source || "").trim();
  const type = String(line?.type || "").trim();

  return source === "coupon" || type === "COUPON";
};

const isShippingCouponCartLine = (line) => isCouponCartLine(line) &&
  (isDeliveryFreeCouponData(line.coupon) || isDeliveryFreeCouponData({ code: line.couponCode }));

const isCouponEligibleCartLine = (line) => {
  const source = String(line?.source || "").trim().toLowerCase();
  const type = String(line?.type || "").trim().toUpperCase();
  const cartLineId = String(line?.cartLineId || "").trim().toLowerCase();

  if (isCouponCartLine(line)) return false;
  if (isIncentiveRewardCartLine(line)) return false;
  if (source === "queue_boost" || type === "QUEUE_BOOST") return false;
  if (source === "promo" || type === "PROMO" || line?.promoId || cartLineId.startsWith("promo-")) return false;
  if (Array.isArray(line?.promoItems) && line.promoItems.length > 0) return false;
  if (["offer", "discount", "direct_discount", "direct-discount", "top_deal", "topdeal"].includes(source)) return false;
  if (["OFFER", "DISCOUNT", "DIRECT_DISCOUNT", "DIRECT-DISCOUNT", "TOP_DEAL", "TOPDEAL"].includes(type)) return false;
  if (line?.directDiscount) return false;

  return num(line?.subtotal) > 0;
};

const isIncentiveEligibleCartLine = (line) => {
  const source = String(line?.source || "").trim();
  const type = String(line?.type || "").trim();

  if (NON_INCENTIVE_LINE_SOURCES.has(source)) return false;
  if (NON_INCENTIVE_LINE_TYPES.has(type)) return false;
  if (line?.directDiscount) return false;

  return true;
};

const getCartLinePayableTotal = (line) => {
  // Shipping benefits are settled against the delivery fee, never product prices.
  if (isIncentiveRewardCartLine(line) || isShippingCouponCartLine(line)) return 0;
  return num(line?.subtotal);
};

function formatPromoDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat(storefrontLocale, {
    day: "2-digit",
    month: "short",
  }).format(date);
}

const isSavedShippingCoupon = (data, fee) =>
  fee <= 0 && data?.status === "no_delivery_fee" && isDeliveryFreeCouponData(data.coupon);

const isSavedProductCoupon = data =>
  Boolean(data?.coupon?.code && !data.valid && ["empty_cart", "waiting_for_cart"].includes(data.status));

const getCouponFeedback = (data, currency, extraDeliveryFee) => {
  if (isSavedProductCoupon(data)) {
    return {
      title: sfText("Cupón guardado"),
      detail: sfText("Añade productos sin oferta para aplicar el descuento."),
      label: sfText("Guardado"),
    };
  }
  if (data.status === "no_delivery_fee") {
    return {
      title: sfText("Cupón guardado"),
      detail: sfText("Se aplicará cuando el pedido tenga gastos de envío compatibles."),
      label: sfText("Guardado"),
    };
  }
  if (isDeliveryFreeCouponData(data.coupon)) {
    return {
      title: sfText("¡Envío gratis activado!"),
      detail: extraDeliveryFee > 0 ? sfText("El reparto adicional cuesta {}.", formatMoney(extraDeliveryFee, currency)) : "",
      label: sfText("Envío gratis"),
    };
  }
  // The assigned percentage can differ from the effective discount due to caps and rounding.
  const percent = data.coupon?.kind === "PERCENT" ? num(data.coupon.percent) : 0;
  const label = percent > 0 ? sfText("−{}%", percent) : "−" + formatMoney(data.discount, currency);
  return { title: sfText("Cupón aplicado"), detail: label, label };
};

const formatCouponBenefit = (coupon, currency) => {
  if (!coupon) return sfText("Sin beneficio disponible");
  if (isDeliveryFreeCouponData(coupon)) return sfText("Envío gratis");

  if (coupon.kind === "AMOUNT") {
    return sfText("Descuento fijo (-{})", formatMoney(num(coupon.amount), currency));
  }

  if (coupon.kind === "PERCENT") {
    const percent = num(coupon.percent);
    const cap = coupon.maxAmount != null ? sfText(" (tope {})", formatMoney(num(coupon.maxAmount), currency)) : "";
    return sfText("Descuento {}%{}", percent, cap);
  }

  return coupon.title || sfText("Cupón");
};

const formatCouponExpiry = (value) => {
  if (!value) return sfText("Sin caducidad definida");
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return sfText("Sin caducidad definida");

  return new Intl.DateTimeFormat(storefrontLocale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

const isPromoCategoryItem = (promoItem) =>
  ["CATEGORY", "CHOICE"].includes(String(promoItem?.type || "").trim().toUpperCase());

const getPromoCategoryName = (promoItem) =>
  String(promoItem?.categoryName || promoItem?.category || promoItem?.name || sfText("Categoría")).trim();

const getPromoOptionIds = (promoItem) =>
  Array.isArray(promoItem?.optionProductIds)
    ? promoItem.optionProductIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)
    : [];

const getPromoRequiredChoiceCount = (promoItem) => {
  const quantity = Number(promoItem?.quantity || promoItem?.qty || 1);
  return Number.isFinite(quantity) && quantity > 0 ? Math.floor(quantity) : 1;
};

const getPromoChoiceKey = (promoItem, index) =>
  `promo-choice-${
    getPromoOptionIds(promoItem).join("-") ||
    promoItem?.categoryId ||
    normalizeSearchText(getPromoCategoryName(promoItem)) ||
    index
  }-${index}`;

const getPromoCategoryOptions = (promoItem, menu = []) => {
  const categoryId = Number(promoItem?.categoryId);
  const categoryName = normalizeSearchText(getPromoCategoryName(promoItem));
  const requestedSize = String(promoItem?.size || "").trim();
  const optionIds = getPromoOptionIds(promoItem);

  return menu
    .filter((item) => {
      if (item?.available === false) return false;
      if (optionIds.length && !optionIds.includes(Number(item?.pizzaId))) return false;
      if (!optionIds.length && promoItem?.choiceType === "PRODUCTS") return false;

      const itemCategoryId = Number(item?.categoryId);
      const idMatch =
        Number.isInteger(categoryId) &&
        categoryId > 0 &&
        Number.isInteger(itemCategoryId) &&
        itemCategoryId === categoryId;
      const nameMatch =
        categoryName &&
        normalizeSearchText(item?.category || item?.categoryName) === categoryName;

      if (!optionIds.length && (categoryId > 0 ? !idMatch : !nameMatch)) return false;
      if (!requestedSize) return true;
      return getAvailableSizes(item).includes(requestedSize);
    })
    .sort((left, right) =>
      String(left.name || "").localeCompare(String(right.name || ""), storefrontLocale, {
        sensitivity: "base",
      })
    );
};

function SizeDetail({ text }) {
  if (!text) return null;
  const wrapped = text.startsWith("(") && text.endsWith(")");
  return <small className="sf-sizeDetail">{wrapped ? text : `(${text})`}</small>;
}

const getPromoItemLabel = (item, products) =>
  isPromoCategoryItem(item)
    ? sfText("Elige {} de {}{}", getPromoRequiredChoiceCount(item), getPromoCategoryName(item), item.size ? ` ${item.size}` : "")
    : `${item.quantity || 1}x ${item.name}${item.size ? ` ${sizeLabel(item, products)}` : ""}`;

const isPromoAvailable = (promo, menu) =>
  promoHasProducts(promo) && promo.items.every(item => {
    if (isPromoCategoryItem(item)) {
      return getPromoCategoryOptions(item, menu).length >= getPromoRequiredChoiceCount(item);
    }
    // A product with the same name cannot replace a missing component.
    const product = menu.find(candidate => Number(candidate.pizzaId) === Number(item?.pizzaId));
    return Boolean(product && product.available !== false &&
      (!item.size || getAvailableSizes(product).includes(item.size)));
  });

const findPromoMenuItem = (promoItem, menu = []) => {
  if (isPromoCategoryItem(promoItem)) {
    return getPromoCategoryOptions(promoItem, menu)[0] || null;
  }

  const itemId = Number(promoItem?.pizzaId ?? promoItem?.id ?? promoItem?.productId);
  if (itemId) {
    const byId = menu.find((item) => Number(item?.pizzaId) === itemId);
    if (byId) return byId;
  }

  const itemName = normalizeSearchText(promoItem?.name);
  if (!itemName) return null;

  return menu.find((item) => normalizeSearchText(item?.name) === itemName) || null;
};

const getPromoOriginalTotal = (promo, menu = []) => {
  const promoItems = Array.isArray(promo?.items) ? promo.items : [];

  return roundMoney(
    promoItems.reduce((sum, promoItem) => {
      const qty = Math.max(1, Number(promoItem?.quantity || promoItem?.qty || 1));

      if (isPromoCategoryItem(promoItem)) {
        const prices = getPromoCategoryOptions(promoItem, menu)
          .map((item) => {
            const size = promoItem?.size || getDealSize(item);
            return (
              priceForSize(item?.originalPriceBySize, size) ||
              priceForSize(item?.priceBySize, size)
            );
          })
          .filter((price) => price > 0);
        const price = prices.length ? Math.min(...prices) : num(promoItem?.unitPrice);
        return sum + price * qty;
      }

      const menuItem = findPromoMenuItem(promoItem, menu);
      const size = promoItem?.size || getDealSize(menuItem);
      const price =
        priceForSize(menuItem?.originalPriceBySize, size) ||
        priceForSize(menuItem?.priceBySize, size) ||
        num(promoItem?.price || promoItem?.unitPrice || promoItem?.amount);

      return sum + price * qty;
    }, 0)
  );
};

const getPromoDiscountPercent = (promo, menu = []) => {
  const originalTotal = getPromoOriginalTotal(promo, menu);
  const promoPrice = num(promo?.totalPrice);

  if (originalTotal <= promoPrice || originalTotal <= 0 || promoPrice <= 0) return 0;
  return Math.round(((originalTotal - promoPrice) / originalTotal) * 100);
};

const sortTopDealsByDiscount = (items = []) =>
  items.slice().sort((left, right) => {
    const leftSize = getDealSize(left);
    const rightSize = getDealSize(right);
    const byPercent =
      getDiscountPercentForSize(right, rightSize) -
      getDiscountPercentForSize(left, leftSize);
    if (byPercent !== 0) return byPercent;

    return (
      getDiscountSavingForSize(right, rightSize) -
      getDiscountSavingForSize(left, leftSize)
    );
  });

function countryCodeToFlag(code) {
  const normalized = String(code || "").trim().toUpperCase();

  if (!/^[A-Z]{2}$/.test(normalized)) return "";

  return String.fromCodePoint(
    ...[...normalized].map((char) => 127397 + char.charCodeAt(0))
  );
}

const COUNTRY_FLAG_MAP = {
  ES: flagEs,
};

function CountryFlag({ countryCode }) {
  const normalized = String(countryCode || "").trim().toUpperCase();
  const src = COUNTRY_FLAG_MAP[normalized];

  // ✅ si existe imagen → usar imagen
  if (src) {
    return <img className="sf-countryFlag" src={src} alt="" aria-hidden="true" />;
  }

  // ✅ fallback emoji
  const emoji = countryCodeToFlag(normalized);

  if (!emoji) return null;

  return (
    <span className="sf-countryFlag sf-countryFlag--emoji" aria-hidden="true">
      {emoji}
    </span>
  );
}

export default function StorePage() {
  const { partnerSlug, storeSlug } = useParams();
  // A new storefront must not inherit any in-memory checkout state or callbacks.
  return <StorefrontSession key={JSON.stringify([partnerSlug, storeSlug])} />;
}

function StorefrontSession() {
  const { partnerSlug, storeSlug } = useParams();
  const sessionActiveRef = useRef(true);
  useEffect(() => {
    sessionActiveRef.current = true;
    return () => { sessionActiveRef.current = false; };
  }, []);
  const navigate = useNavigate();
  const location = useLocation();
  const checkoutResume = useRef(
    location.state?.checkoutResume?.sourcePartnerSlug && location.state.checkoutResume.sourcePartnerSlug !== partnerSlug
      ? null : location.state?.checkoutResume
  ).current;
  const [initialCartDraft] = useState(() => {
    if (Array.isArray(checkoutResume?.items)) return checkoutResume;
    try {
      const draft = JSON.parse(window.localStorage.getItem(`volta-repeat-cart-draft:${partnerSlug || "partner"}:${storeSlug || "store"}`) || "null");
      return Array.isArray(draft?.items) ? draft : null;
    } catch { return null; }
  });
  const orderSelection = useMemo(() => {
    const state = location.state && typeof location.state === "object" ? location.state : {};
    if ((state.partnerSlug && state.partnerSlug !== partnerSlug) || (state.storeSlug && state.storeSlug !== storeSlug)) {
      return readDeliverySelection({ partnerSlug, storeSlug }) || {};
    }
    if (state.serviceMode) return state;
    return readDeliverySelection({ partnerSlug, storeSlug }) || state;
  }, [location.state, partnerSlug, storeSlug]);
  const deliverySelectionKey = JSON.stringify([partnerSlug, storeSlug, orderSelection?.serviceMode, orderSelection?.deliveryAddress || orderSelection?.deliveryResolution?.formattedAddress]);
  const [deliveryQuoteUpdate, setDeliveryQuoteUpdate] = useState(null);
  const [deliveryNeedsReview, setDeliveryNeedsReview] = useState(false);
  const deliveryAlertRef = useRef(null);
  const confirmedDeliveryQuote = deliveryQuoteUpdate?.key === deliverySelectionKey ? deliveryQuoteUpdate.quote : null;

  const [menu, setMenu] = useState([]);
  // Category structure changes with a menu load, not with live price updates.
  const [categories, setCategories] = useState([]);
  const [trending, setTrending] = useState([]);
  const trendingRef = useRef([]);
  const [upcoming, setUpcoming] = useState([]);
  const [promos, setPromos] = useState([]);
  const [promoPickerOpen, setPromoPickerOpen] = useState(false);
  const promoCloseRef = useRef(null);
  useEffect(() => {
    if (!promoPickerOpen) return undefined;
    const previous = document.activeElement;
    promoCloseRef.current?.focus({ preventScroll:true });
    return () => previous?.focus?.({ preventScroll:true });
  }, [promoPickerOpen]);
  const [pendingPromo, setPendingPromo] = useState(null);
  const [promoPickerSelections, setPromoPickerSelections] = useState({});
  const [promoPickerMessage, setPromoPickerMessage] = useState("");
  const [store, setStore] = useState(null);
  const [partner, setPartner] = useState(null);
  const currency = storefrontCurrency(partner?.currency);
  const [error, setError] = useState("");
  const [portalReady, setPortalReady] = useState(false);
  const selectedServiceMode = getStoreServiceMode(store, orderSelection);
  // A direct menu URL has no selection. Older explicit route states lack provenance.
  const pickupOrigin = orderSelection.serviceMode ? orderSelection.pickupOrigin : "automatic";
  const { track, openSelector, catalog, studyActive, control: funnelControl } = useFunnel(
    partner?.id || store?.partnerId, store?.id, selectedServiceMode,
    { pickupOrigin, modeChange: checkoutResume?.modeChange, selector: checkoutResume?.selector }
  );
  const [search, setSearch] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [selectedCouponCode, setSelectedCouponCode] = useState(checkoutResume?.couponCode || "");
  const [couponResultKey, setCouponResultKey] = useState("");
  const [couponStatus, setCouponStatus] = useState("");
  const [couponInfoOpen, setCouponInfoOpen] = useState(false);
  const [couponInfoData, setCouponInfoData] = useState(null);
  const [couponNotice, setCouponNotice] = useState(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [hasDeliveryFreeCouponAvailable, setHasDeliveryFreeCouponAvailable] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [activeTab, setActiveTab] = useState("");
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduledAt, setScheduledAt] = useState(typeof initialCartDraft?.scheduledFor === "string" ? initialCartDraft.scheduledFor : null);
  const confirmedContinuation = useRef(null);
  const [availability, setAvailability] = useState(null);
  const [availabilityError, setAvailabilityError] = useState("");
  const availabilityRequestRef = useRef(0);
  const [pendingScheduleCheckout, setPendingScheduleCheckout] = useState(null);
  const [reservationOpen, setReservationOpen] = useState(false);
  const [reservationDate, setReservationDate] = useState(null);
  const [reservationTime, setReservationTime] = useState("");
  const [reservationPartySize, setReservationPartySize] = useState(2);
  const [reservationName, setReservationName] = useState("");
  const [reservationPhone, setReservationPhone] = useState("");
  const [reservationAvailability, setReservationAvailability] = useState([]);
  const [reservationCapacity, setReservationCapacity] = useState(0);
  const [reservationLoading, setReservationLoading] = useState(false);
  const [reservationMessage, setReservationMessage] = useState("");
  const [reservationMissingFields, setReservationMissingFields] = useState([]);
  const [reservationShaking, setReservationShaking] = useState(false);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const [repeatPhone, setRepeatPhone] = useState("");
  const [repeatDraft, setRepeatDraft] = useState(null);
  const [repeatOptions, setRepeatOptions] = useState([]);
  const [repeatMessage, setRepeatMessage] = useState("");
  const [repeatLoading, setRepeatLoading] = useState(false);
  const [repeatSearched, setRepeatSearched] = useState(false);
  const [cart, setCart] = useState(() => initialCartDraft?.items?.map(normalizeCartLine) || []);
  const [lastAddedLineId, setLastAddedLineId] = useState(null);
  const lastAddedLine = cart.find((line) => line.cartLineId === lastAddedLineId);
  const [cartOpen, setCartOpen] = useState(Boolean(checkoutResume?.open));
  const [checkoutMessage, setCheckoutMessage] = useState(checkoutResume?.sourceStoreSlug && checkoutResume.sourceStoreSlug !== storeSlug
    ? sfText("Has cambiado de tienda. Conservamos tu carrito; se comprobarán los productos y las ofertas disponibles antes de confirmar el pedido.")
    : "");
  const [checkoutTrackingCode, setCheckoutTrackingCode] = useState("");
  const [checkoutResult, setCheckoutResult] = useState(null);
  const awaitingStore = checkoutResult === "waitingCash" || checkoutResult === "waitingCard";
  const checkoutConfirmed = awaitingStore || checkoutResult === "cash" || checkoutResult === "paid";
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  useEffect(() => {
    if (cartOpen && deliveryNeedsReview && checkoutMessage && !checkoutLoading) {
      deliveryAlertRef.current?.focus({ preventScroll: true });
      deliveryAlertRef.current?.scrollIntoView?.({ block: "center" });
    }
  }, [cartOpen, deliveryNeedsReview, checkoutMessage, checkoutLoading]);
  const [checkoutProfileOpen, setCheckoutProfileOpen] = useState(false);
  const [paymentMethodModalOpen, setPaymentMethodModalOpen] = useState(false);
  const [paymentMethodModalPurpose, setPaymentMethodModalPurpose] = useState("checkout");
  const [onlinePaymentMethods, setOnlinePaymentMethods] = useState(["card"]);
  const checkoutInFlightRef = useRef(false);
  const checkoutContextRef = useRef("");
  const [cashConfirmationOpen, setCashConfirmationOpen] = useState(false);
  const checkoutRedirectingRef = useRef(false);
  const [pendingCashProfile, setPendingCashProfile] = useState(null);
  const [checkoutPaymentMode, setCheckoutPaymentMode] = useState(checkoutResume?.paymentMode || "card");
  const [checkoutProfileForm, setCheckoutProfileForm] = useState({
    name: "",
    phone: "",
  });
  const [savedCustomerProfile, setSavedCustomerProfile] = useState(null);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const cartTotalRef = useRef(null);
  const productFromCart = useRef(false);
  useEffect(() => {
    if (productFromCart.current && cartOpen && !productModalOpen) {
      cartTotalRef.current?.focus({ preventScroll: true });
      cartTotalRef.current?.scrollIntoView?.({ block: "center" });
    }
    productFromCart.current = cartOpen && productModalOpen;
  }, [cartOpen, productModalOpen]);
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [selectedProductSnapshot, setSelectedProductSnapshot] = useState(null);
  const [productSelection, setProductSelection] = useState({
    size: "",
    qty: 1,
    extras: {},
    removedIngredients: [],
  });
  const [extrasAvail, setExtrasAvail] = useState([]);
  const [extrasLoading, setExtrasLoading] = useState(false);
  const [productExtrasOpen, setProductExtrasOpen] = useState(false);
  const [showAllExtras, setShowAllExtras] = useState(false);
  const [halfModalOpen, setHalfModalOpen] = useState(false);
  const [halfAIndex, setHalfAIndex] = useState(0);
  const [halfBIndex, setHalfBIndex] = useState(1);
  const [halfQty, setHalfQty] = useState(1);
  const [halfSize, setHalfSize] = useState("");
  const [halfExtras, setHalfExtras] = useState({ A: {}, B: {} });
  const [halfExtrasAvail, setHalfExtrasAvail] = useState([]);
  const [halfExtrasLoading, setHalfExtrasLoading] = useState(false);
  const [openHalfExtrasA, setOpenHalfExtrasA] = useState(false);
  const [openHalfExtrasB, setOpenHalfExtrasB] = useState(false);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customVisualMode, setCustomVisualMode] = useState(true);
  const [customCategoryKey, setCustomCategoryKey] = useState("");
  const [customCategoryUses, setCustomCategoryUses] = useState([]);
  const [customUsesLoading, setCustomUsesLoading] = useState(false);
  const [customIngredientsCatalog, setCustomIngredientsCatalog] = useState([]);
  const [customSize, setCustomSize] = useState("");
  const [customQty, setCustomQty] = useState(1);
  const [customIngredients, setCustomIngredients] = useState({});
  const [customPendingIngredients, setCustomPendingIngredients] = useState({});
  const [customOpenSection, setCustomOpenSection] = useState(null);
  const [customLoading, setCustomLoading] = useState(false);
  const [bootsOpen, setBootsOpen] = useState(false);
  const [bootsQueuePosition, setBootsQueuePosition] = useState(null);
  const [bootsQueueLoading, setBootsQueueLoading] = useState(false);
  const [bootsTargetPosition, setBootsTargetPosition] = useState("1");
  const [bootsMessage, setBootsMessage] = useState("");
  const [boostSettings, setBoostSettings] = useState(DEFAULT_BOOST_SETTINGS);
  const [incentiveSnapshot, setActiveIncentive] = useState(null);
  const incentiveRewardPizza = rewardProduct(menu, incentiveSnapshot);
  const [incentiveNowMs, setIncentiveNowMs] = useState(() => Date.now());
  const activeTimeLeft = useMemo(
    () => getActiveIncentiveTimeLeftMs(incentiveSnapshot, incentiveNowMs),
    [incentiveSnapshot, incentiveNowMs]
  );
  const activeIncentive = activeTimeLeft !== 0 && incentiveRewardPizza && !isClearanceLine(incentiveRewardPizza) ? incentiveSnapshot : null;
  const [nextSnapshot, setNextIncentive] = useState(null);
  const nextIncentive = (rewardProduct(menu, nextSnapshot) || rewardProduct(upcoming, nextSnapshot)) ? nextSnapshot : null;
  const nextRewardName = rewardTitle(nextIncentive?.rewardPizza?.name, nextIncentive);
  const cartReward = cart.find(isIncentiveRewardCartLine);
  const pendingReward = cartReward && !matchesReward(cartReward, activeIncentive);
  const [storeAverageTicket, setStoreAverageTicket] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [flippedId, setFlippedId] = useState(null);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [gridIncentiveOpen, setGridIncentiveOpen] = useState(false);
  const catalogRootRef = useRef(null);
  const lsfSurfaceRef = useRef(null);
  const gridStageRef = useRef(null);
  const halfSwipeRef = useRef(null);
  const incentiveZeroRefreshRef = useRef(false);
  const dismissedRewardIncentiveIdsRef = useRef(new Set());
  const couponValidationRef = useRef(createCouponValidationController());
  const couponContextRef = useRef("");
  const couponUrlRef = useRef("");
  const lsfSurfaceStickySuspended = Boolean(
    productModalOpen ||
      cartOpen ||
      checkoutProfileOpen ||
      paymentMethodModalOpen ||
      checkoutLoading ||
      halfModalOpen ||
      customModalOpen ||
      repeatOpen ||
      scheduleOpen ||
      reservationOpen ||
      bootsOpen ||
      couponInfoOpen ||
      cashConfirmationOpen ||
      (portalReady && !termsAccepted)
  );
  const [gridFocusMode, setGridFocusMode, canExpandCatalog] = useCatalogFocus({
    location, navigate, searching: mobileSearchOpen, suspended: lsfSurfaceStickySuspended || gridIncentiveOpen,
    rootRef: catalogRootRef, stageRef: gridStageRef, ready: Boolean(store && portalReady && !error),
  });

  const resetMobileInputViewport = useCallback(input => { input?.blur?.(); }, []);

  useEffect(() => {
    try {
      setTermsAccepted(window.localStorage.getItem(STOREFRONT_TERMS_KEY) === "accepted");
    } catch {
      setTermsAccepted(false);
    }
  }, []);

  const acceptStorefrontTerms = useCallback(() => {
    try {
      window.localStorage.setItem(STOREFRONT_TERMS_KEY, "accepted");
    } catch {
      // Ignore storage failures; the current session can still continue.
    }
    setTermsAccepted(true);
  }, []);

  useEffect(() => {
    setPortalReady(false);
    const timer = window.setTimeout(() => setPortalReady(true), 900);
    return () => window.clearTimeout(timer);
  }, [partnerSlug, storeSlug]);

  const incentiveRequest = useRef(0);
  const fetchIncentiveSnapshot = useCallback(async (partnerIdValue, storeId) => {
    const request = ++incentiveRequest.current;
    const partnerId = Number(partnerIdValue);

    if (!partnerId) {
      setActiveIncentive(null);
      setNextIncentive(null);
      return;
    }

    try {
      const branch = storeId ? "&storeId=" + storeId : "";
      const data = await api.get("/api/incentives/active/one?partnerId=" + partnerId + branch);
      if (request !== incentiveRequest.current) return;
      const fetchedAtMs = Date.now();
      setIncentiveNowMs(fetchedAtMs);
      setActiveIncentive(data?.active ? { ...data.active, fetchedAtMs } : null);
      setNextIncentive(data?.next ? { ...data.next, fetchedAtMs } : null);
    } catch (incentiveErr) {
      console.error(incentiveErr);
      if (request !== incentiveRequest.current) return;
      setActiveIncentive(null);
      setNextIncentive(previous => previous?.scheduledAt && getNextIncentiveStartsInMs(previous, Date.now()) > 0 ? previous : null);
    }
  }, []);

  const refreshMenuRef = useRef(null);
  const refreshMenu = useCallback(() => refreshMenuRef.current?.(), []);

  useEffect(() => {
    if (!partnerSlug || !storeSlug) return;

    let cancelled = false;
    let pending = null;
    let initialized = false;
    const loadStorefront = () => {
      if (pending) return pending;
      pending = (async () => {
      try {
        const [menuData, partnerData] = await Promise.all([
          api.get(`/stores/${partnerSlug}/${storeSlug}/menu`),
          initialized ? Promise.resolve(null) : api.get(`/partners/${partnerSlug}`),
        ]);
        if (cancelled) return;

        const rawMenu = pricedMenu(menuData?.menu);
        const nextTrending = withFloatingTrendingPrices(pricedMenu(menuData?.trending));
        const nextMenu = mergeTrendingIntoMenu(rawMenu, nextTrending);
        const nextUpcoming = pricedMenu(menuData?.upcoming);
        const nextPromos = Array.isArray(menuData?.promos) ? menuData.promos : [];

        trendingRef.current = nextTrending;
        // Keep the locked Trending amount, but remove sizes withdrawn while
        // the customer was choosing ingredients.
        setSelectedProductSnapshot(snapshot => {
          if (!snapshot) return snapshot;
          const current = nextMenu.find(item => item.pizzaId === snapshot.pizzaId);
          const sizes = getAvailableSizes(snapshot).filter(size => current?.selectSize.includes(size));
          return sizes.length === snapshot.selectSize.length ? snapshot : { ...snapshot, selectSize: sizes };
        });
        setMenu(nextMenu);
        setCategories(buildCatalogCategories(nextMenu));
        setTrending(nextTrending);
        setUpcoming(nextUpcoming);
        setPromos(nextPromos);
        setStore(menuData?.store || null);
        setBoostSettings(menuData?.boostSettings || DEFAULT_BOOST_SETTINGS);
        setStoreAverageTicket(num(menuData?.incentiveStats?.averageTicket));
        setError("");
        if (!initialized) {
          initialized = true;
          setActiveTab("");
          setPartner(partnerData || null);
          setActiveIncentive(null);
          setNextIncentive(null);
          await fetchIncentiveSnapshot(partnerData?.id, menuData?.store?.id);
        }

      } catch (err) {
        console.error(err);
        if (!cancelled && !initialized) setError(sfText("No pudimos cargar la carta"));
      } finally {
        pending = null;
      }
      })();
      return pending;
    };

    const refreshVisible = () => {
      if (document.visibilityState !== "hidden") loadStorefront();
    };
    refreshMenuRef.current = loadStorefront;
    loadStorefront();
    const interval = window.setInterval(refreshVisible, 15000);
    window.addEventListener("focus", refreshVisible);
    window.addEventListener("online", refreshVisible);
    document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      cancelled = true;
      refreshMenuRef.current = null;
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshVisible);
      window.removeEventListener("online", refreshVisible);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, [fetchIncentiveSnapshot, partnerSlug, storeSlug]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNow(new Date());
    }, 60000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    if (!partner?.id) return undefined;

    const intervalId = window.setInterval(() => {
      fetchIncentiveSnapshot(partner.id, store?.id);
    }, 20000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [fetchIncentiveSnapshot, partner?.id, store?.id]);

  useEffect(() => {
    if (!partner?.id || !store?.id) return undefined;

    const sendPresence = () => {
      if (document.visibilityState === "hidden") return;

      const state = checkoutPresenceState({ redirecting: checkoutRedirectingRef.current,
        loading: checkoutLoading, profileOpen: checkoutProfileOpen, paymentOpen: paymentMethodModalOpen,
        cashOpen: cashConfirmationOpen, cartOpen, cartCount: cart.length });
      postStorefrontPresence({
        partnerId: partner.id,
        storeId: store.id,
        state,
      });
    };

    sendPresence();
    const intervalId = window.setInterval(sendPresence, 15000);
    document.addEventListener("visibilitychange", sendPresence);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", sendPresence);
    };
  }, [cart.length, cartOpen, partner?.id, store?.id, checkoutLoading, checkoutProfileOpen, paymentMethodModalOpen, cashConfirmationOpen]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      // Batch the live clock and pricing in one update; no decorative render 600ms later.
      setIncentiveNowMs(Date.now());
      const currentTrending = trendingRef.current;
      if (!currentTrending.some((item) => item?.trendingPricing)) return;
      const nextTrending = withFloatingTrendingPrices(currentTrending);
      trendingRef.current = nextTrending;
      setTrending(nextTrending);
      setMenu((currentMenu) => mergeTrendingIntoMenu(currentMenu, nextTrending));
    }, TRENDING_PRICE_REFRESH_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  const loadBootsQueuePosition = useCallback(async () => {
    if (!partner?.id || !store?.id) {
      setBootsQueuePosition(null);
      return;
    }

    try {
      setBootsQueueLoading(true);
      const params = new URLSearchParams({
        partnerId: String(partner.id),
        storeId: String(store.id),
        take: "200",
      });
      const data = await api.get(`/api/myorders/queue-size?${params.toString()}`);
      const pendingCount = Number(
        data?.queueSize ?? (Array.isArray(data?.items) ? data.items.length : 0)
      );

      setBootsQueuePosition(
        Number.isFinite(pendingCount) && pendingCount > 0
          ? Math.trunc(pendingCount)
          : 0
      );
    } catch (err) {
      console.error(err);
      setBootsQueuePosition(null);
    } finally {
      setBootsQueueLoading(false);
    }
  }, [partner?.id, store?.id]);

  useEffect(() => {
    loadBootsQueuePosition();
  }, [loadBootsQueuePosition]);

  useEffect(() => {
    if (bootsOpen) {
      loadBootsQueuePosition();
    }
  }, [bootsOpen, loadBootsQueuePosition]);

  const cartDraftStorageKey = useMemo(
    () => `volta-repeat-cart-draft:${partnerSlug || "partner"}:${storeSlug || "store"}`,
    [partnerSlug, storeSlug]
  );
  const customerProfileStorageKey = useMemo(
    () => `volta-checkout-customer:${partnerSlug || "partner"}`,
    [partnerSlug]
  );

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(customerProfileStorageKey);
      const parsed = stored ? JSON.parse(stored) : null;
      if (partner?.id && hasBasicCustomerProfile(parsed, partner.country)) {
        const normalized = {
          id: parsed.id || parsed.customerId || null,
          name: String(parsed.name || "").trim(),
          phone: storefrontPhone(parsed.phone, partner?.country),
          email: normalizeCheckoutEmailInput(parsed.email),
        };
        setSavedCustomerProfile(normalized);
        setCheckoutProfileForm((current) => ({
          name: current.name || normalized.name,
          phone: current.phone || normalized.phone,
        }));
      }
    } catch {
      setSavedCustomerProfile(null);
    }
  }, [customerProfileStorageKey, partner?.country, partner?.id]);

  useEffect(() => {
    // Consume the navigation snapshot so browser Back cannot restore a paid cart.
    if (!location.state?.checkoutResume) return;
    const { checkoutResume: consumed, ...state } = location.state;
    navigate(location.pathname + location.search, { replace: true, state });
  }, [location.pathname, location.search, location.state, navigate]);

  useEffect(() => {
    try {
      if (cart.length === 0) {
        window.localStorage.removeItem(cartDraftStorageKey);
        return;
      }

      window.localStorage.setItem(
        cartDraftStorageKey,
        JSON.stringify({
          source: "active_cart",
          scheduledFor: scheduledAt,
          savedAt: new Date().toISOString(),
          items: cart,
        })
      );
    } catch {
      // Ignore storage failures; checkout can continue without persistence.
    }
  }, [cart, cartDraftStorageKey, scheduledAt]);

  const { state: recovery, check: checkPayment, begin: beginPayment, finish: finishPayment, current: recoveryRef } = useCheckoutRecovery({
    partnerId: partner?.id, storeId: store?.id, partnerSlug, storeSlug, cart, cartDraftStorageKey,
    checkoutRedirectingRef, checkoutInFlightRef, setCart, setCartOpen, setCheckoutResult, setCheckoutMessage,
    setCheckoutTrackingCode, setCheckoutPaymentMode, setPaymentMethodModalOpen,
    setCashConfirmationOpen, setCheckoutProfileOpen,
  });

  const themeStyle = useMemo(
    () => ({
      ...buildBrandThemeStyle(partner || {}),
      ...(STOREFRONT_MODE_THEMES[normalizeStorefrontMode(partner?.storefrontMode)] || {}),
    }),
    [partner]
  );

  const offerVariant = useMemo(
    () =>
      getOfferButtonVariant(
        partner?.brandOfferButtonStyle || BRANDING_DEFAULTS.brandOfferButtonStyle
      ),
    [partner?.brandOfferButtonStyle]
  );

  const storefrontMode = useMemo(
    () => normalizeStorefrontMode(partner?.storefrontMode),
    [partner?.storefrontMode]
  );

  const isCommercialMode = storefrontMode !== "volta";

  const storefrontButtons = useMemo(
    () => normalizeStorefrontButtonConfig(partner?.storefrontButtonConfig),
    [partner?.storefrontButtonConfig]
  );



  const topDeals = useMemo(
    () => sortTopDealsByDiscount(menu.filter(hasTopDealPolicy)),
    [menu]
  );

  const menuById = useMemo(() => {
    const byId = new Map();

    [...menu, ...trending].forEach((item) => {
      if (!item?.pizzaId) return;
      byId.set(Number(item.pizzaId), item);
    });

    return byId;
  }, [menu, trending]);
  const menuCatalog = useMemo(() => [...menuById.values()], [menuById]);

  const visiblePromos = useMemo(
    () => promos.filter(promo => isPromoAvailable(promo, menu)),
    [promos, menu]
  );

  const commercialTabs = useMemo(
    () => [
      { id: TRENDING_TAB, label: "Trending", tone: "trending" },
      ...(topDeals.length ? [{ id: TOP_DEAL_TAB, label: "Top Deal", tone: "deal" }] : []),
      ...(visiblePromos.length ? [{ id: PROMOS_TAB, label: "Promos", tone: "promo" }] : []),
      ...(upcoming.length ? [{ id: UPCOMING_TAB, label: sfText("Próximos"), tone: "upcoming" }] : []),
    ],
    [topDeals.length, upcoming.length, visiblePromos.length]
  );

  const categoryTabs = useMemo(
    () =>
      categories.map((category) => ({
        id: category.id,
        label: category.name,
      })),
    [categories]
  );

  const tabs = useMemo(
    () => [...commercialTabs, ...categoryTabs],
    [categoryTabs, commercialTabs]
  );

  useEffect(() => {
    // Wait for the menu: Trending exists before the store data arrives.
    if (!store) return;
    if (!tabs.length) {
      setActiveTab("");
      return;
    }

    const validTabIds = new Set(tabs.map((tab) => tab.id));
    const defaultTabId = validTabIds.has(TOP_DEAL_TAB)
      ? TOP_DEAL_TAB
      : categories[0]?.id || tabs[0].id;

    setActiveTab((current) =>
      validTabIds.has(current) ? current : defaultTabId
    );
  }, [categories, store, tabs]);

  const baseFilteredMenu = useMemo(() => {
    const query = search.trim().toLowerCase();
    return searchCatalog(menu, query);
  }, [menu, search]);
  const isProductSearchActive = search.trim().length > 0;

  const filteredUpcoming = useMemo(() => {
    const query = search.trim().toLowerCase();
    return searchCatalog(upcoming, query);
  }, [upcoming, search]);

  const filteredPromos = useMemo(() => {
    const query = search.trim().toLowerCase();
    return filterPromos(visiblePromos, query)
      .slice()
      .sort((left, right) => getPromoDiscountPercent(right, menuCatalog) - getPromoDiscountPercent(left, menuCatalog));
  }, [menuCatalog, search, visiblePromos]);

  const filteredTopDeals = useMemo(() => {
    const query = search.trim().toLowerCase();
    return searchCatalog(topDeals, query);
  }, [search, topDeals]);

  const fallbackTrending = useMemo(
    () =>
      menu.slice(0, 3).map((item, index) => ({
        ...item,
        trend: {
          rank: index + 1,
          soldLast7Days: 0,
          soldPrevious7Days: 0,
          soldAllTime: 0,
          trendDelta: 0,
          trendPercent: 0,
          lastOrderedAt: null,
          lastOrderedLabel: sfText("Aún sin ventas"),
          rankingBasis: "menuFallback",
        },
      })),
    [menu]
  );

  const filteredTrending = useMemo(() => {
    const query = search.trim().toLowerCase();
    return filterTrendingItems(trending.length ? trending : fallbackTrending, query);
  }, [fallbackTrending, search, trending]);

  const menuByCategory = useMemo(() => {
    const groups = new Map();
    for (const item of baseFilteredMenu) {
      const id = getCustomCategoryKey(item);
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(item);
    }
    for (const [id, group] of groups) groups.set(id, sortFeedItems(group));
    return groups;
  }, [baseFilteredMenu]);
  const visibleMenu = menuByCategory.get(activeTab) || EMPTY_CATALOG_ITEMS;

  const activeTabLabel =
    tabs.find((tab) => tab.id === activeTab)?.label || "Trending";

  const gridContext = useMemo(() => {
    const cleanSearch = search.trim();

    if (cleanSearch) {
      return {
        eyebrow: sfText("Búsqueda"),
        label: cleanSearch,
        count: baseFilteredMenu.length,
        tone: "search",
      };
    }

    if (activeTab === TOP_DEAL_TAB) {
      return {
        eyebrow: sfText("Oferta"),
        label: "Top Deal",
        count: filteredTopDeals.length,
        tone: "deal",
      };
    }

    if (activeTab === PROMOS_TAB) {
      return {
        eyebrow: sfText("Oferta"),
        label: "Promos",
        count: filteredPromos.length,
        tone: "promo",
      };
    }

    if (activeTab === TRENDING_TAB) {
      return {
        eyebrow: sfText("Oferta"),
        label: "Trending",
        count: filteredTrending.length,
        tone: "trending",
      };
    }

    if (activeTab === UPCOMING_TAB) {
      return {
        eyebrow: sfText("Oferta"),
        label: sfText("Próximos"),
        count: filteredUpcoming.length,
        tone: "upcoming",
      };
    }

    return {
      eyebrow: sfText("Categoría"),
      label: activeTabLabel,
      count: visibleMenu.length,
      tone: "category",
    };
  }, [
    activeTab,
    activeTabLabel,
    baseFilteredMenu.length,
    filteredPromos.length,
    filteredTopDeals.length,
    filteredTrending.length,
    filteredUpcoming.length,
    search,
    visibleMenu.length,
  ]);

  const resetCatalogPosition = useCallback(() => {
    // Read geometry before writing scroll positions, and skip it at page top.
    if (!gridFocusMode && window.scrollY > 0 && catalogRootRef.current) {
      const top = window.scrollY + catalogRootRef.current.getBoundingClientRect().top;
      if (window.scrollY > top) window.scrollTo({ top: Math.max(0, top), behavior: "auto" });
    }
    if (gridFocusMode && gridStageRef.current?.scrollTop) gridStageRef.current.scrollTop = 0;
  }, [gridFocusMode]);
  const selectCategoryTab = useCallback(tabId => {
    setSearch("");
    setActiveTab(tabId);
    resetCatalogPosition();
  }, [resetCatalogPosition]);
  const catalogSearchTriggerRef = useRef(null);
  const searchPositionRef = useRef(null);
  const catalogSearchOpen = mobileSearchOpen || Boolean(search);
  const closeCatalogSearch = useCallback(() => {
    setMobileSearchOpen(false);
    window.requestAnimationFrame(() => {
      const position = searchPositionRef.current;
      if (!position) return;
      searchPositionRef.current = null;
      if (position.focused && gridStageRef.current) gridStageRef.current.scrollTop = position.top;
      else window.scrollTo({ top: position.top, behavior: "instant" });
      const previous = catalogSearchTriggerRef.current;
      const target = previous?.isConnected && previous.getClientRects().length ? previous
        : Array.from(catalogRootRef.current?.querySelectorAll(".sf-catalogSearchToggle, .sf-catalogSearchLaunch") || []).find(button => button.getClientRects().length);
      target?.focus({ preventScroll: true });
    });
  }, []);
  useEffect(() => {
    if (!catalogSearchOpen || lsfSurfaceStickySuspended || gridIncentiveOpen) return undefined;
    // Enter dismisses the keyboard. Escape must still work when the field has blurred.
    const handleEscape = event => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
      event.preventDefault();
      setSearch("");
      closeCatalogSearch();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [catalogSearchOpen, closeCatalogSearch, gridIncentiveOpen, lsfSurfaceStickySuspended]);
  const toggleCatalogSearch = event => {
    if (catalogSearchOpen) {
      setSearch("");
      closeCatalogSearch();
      resetCatalogPosition();
    } else {
      catalogSearchTriggerRef.current = event.currentTarget;
      searchPositionRef.current = {
        focused: gridFocusMode,
        top: gridFocusMode ? gridStageRef.current?.scrollTop || 0 : window.scrollY,
      };
      if (gridFocusMode || !canExpandCatalog) resetCatalogPosition();
      setMobileSearchOpen(true);
    }
  };
  const updateCatalogSearch = useCallback(value => {
    setSearch(value);
    resetCatalogPosition();
  }, [resetCatalogPosition]);
  const catalogSwipe = useCatalogSwipe({
    surfaceRef: gridStageRef,
    ready: Boolean(store && portalReady),
    items: tabs,
    activeId: activeTab,
    onSelect: selectCategoryTab,
    enabled: !catalogSearchOpen && !lsfSurfaceStickySuspended && !gridIncentiveOpen,
  });

  const reservationEnabled = Boolean(store?.acceptsReservations);
  const storePhone = String(store?.tlf || "").trim();
  const phoneHref = storePhone
    ? `tel:${storefrontPhone(storePhone, partner?.country) || storePhone.replace(/[^\d+]/g, "")}`
    : null;
  const refreshAvailability = useCallback(async () => {
    if (!store?.id) return null;
    const request = ++availabilityRequestRef.current;
    try {
      const result = await api.get(`/api/checkout/availability/${store.id}`);
      if (typeof result?.serviceOpen !== "boolean" || typeof result?.acceptingOrders !== "boolean") throw new Error("Invalid availability");
      if (!sessionActiveRef.current || request !== availabilityRequestRef.current) return result;
      if (Array.isArray(result?.paymentMethods)) {
        setOnlinePaymentMethods(result.paymentMethods.filter(method => ["card", "klarna"].includes(method)));
      }
      setAvailability(result);
      setAvailabilityError("");
      return result;
    } catch (error) {
      if (sessionActiveRef.current && request === availabilityRequestRef.current) {
        setAvailabilityError(sfText("No pudimos comprobar los horarios. Vuelve a intentarlo antes de pagar."));
      }
      throw error;
    }
  }, [store?.id]);
  useEffect(() => {
    if (!store?.id) return undefined;
    setAvailability(null);
    const refresh = () => { refreshAvailability().catch(() => {}); };
    refresh();
    const timer = window.setInterval(refresh, 30000);
    const onVisible = () => { if (!document.hidden) refresh(); };
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [store?.id, refreshAvailability]);
  useEffect(() => {
    if (scheduleOpen) refreshAvailability().catch(() => {});
  }, [scheduleOpen, refreshAvailability]);
  useEffect(() => refreshAtServiceClose(availability, () => {
    setAvailability(null);
    refreshAvailability().catch(() => {});
  }), [availability, refreshAvailability]);
  const storePaused = isStorePaused(availability || store);
  useEffect(() => {
    if (storePaused && (cashConfirmationOpen || checkoutProfileOpen)) {
      setCashConfirmationOpen(false);
      setCheckoutProfileOpen(false);
      setCartOpen(true);
    }
  }, [storePaused, cashConfirmationOpen, checkoutProfileOpen]);
  const immediateServiceAvailable = !storePaused && !availabilityError && availability?.serviceOpen && availability.acceptingOrders;
  const immediateServiceLabel = useMemo(() =>
    availabilityError ? "" : serviceClosingLabel(availability), [availability, availabilityError]);
  const scheduleDays = availability?.days || [];
  const scheduledSlot = scheduleDays.flatMap((day) => day.slots).find((slot) => slot.scheduledFor === scheduledAt);
  const scheduledAtIsValid = Boolean(scheduledSlot && new Date(scheduledAt) > now);
  const scheduledOrderLabel = scheduledAtIsValid
    ? sfText("Pedido programado: {} ({})", new Intl.DateTimeFormat(storefrontLocale, {
        timeZone: availability.timeZone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
      }).format(new Date(scheduledAt)), availability.timeZone)
    : "";
  const reservationDays = useMemo(() => buildScheduleDays(now), [now]);
  const reservationDateValue = reservationDate ? toLocalDateValue(reservationDate) : "";
  const visibleReservationAvailability = useMemo(
    () =>
      reservationAvailability.filter((slot) =>
        isFutureReservationSlot(reservationDate, slot.time, now)
      ),
    [now, reservationAvailability, reservationDate]
  );
  const reservationCanConfirm =
    Boolean(store?.id) &&
    Boolean(reservationDateValue) &&
    Boolean(reservationTime) &&
    reservationName.trim().length > 0 &&
    Boolean(storefrontPhone(reservationPhone, partner?.country));
  const reservationMissingSet = useMemo(
    () => new Set(reservationMissingFields),
    [reservationMissingFields]
  );
  const reservationMissingClass = (field) =>
    reservationMissingSet.has(field)
      ? `is-missing ${reservationShaking ? "is-shaking" : ""}`
      : "";
  const clearReservationMissing = useCallback((field) => {
    setReservationMissingFields((current) => current.filter((item) => item !== field));
  }, []);
  const triggerReservationMissingShake = useCallback(() => {
    const missingFields = [];

    if (!store?.id) missingFields.push("store");
    if (!reservationDateValue) missingFields.push("date");
    if (!reservationTime) missingFields.push("time");
    if (reservationName.trim().length === 0) missingFields.push("name");
    if (!storefrontPhone(reservationPhone, partner?.country)) missingFields.push("phone");

    setReservationMissingFields(missingFields);

    if (missingFields.length === 0) return false;

    setReservationShaking(false);
    window.setTimeout(() => setReservationShaking(true), 0);
    window.setTimeout(() => setReservationShaking(false), 560);
    setReservationMessage(sfText("Completa los campos marcados para confirmar la reserva."));
    return true;
  }, [partner?.country, reservationDateValue, reservationName, reservationPhone, reservationTime, store?.id]);

  useEffect(() => {
    if (!reservationOpen) return;

    setReservationDate((current) => current || new Date(reservationDays[0]?.date || now));
    setReservationTime("");
    setReservationMessage("");
    setReservationMissingFields([]);
    setReservationShaking(false);
  }, [now, reservationDays, reservationOpen]);

  useEffect(() => {
    if (!reservationOpen || !store?.id || !reservationDateValue) return undefined;

    let cancelled = false;
    const params = new URLSearchParams({
      storeId: String(store.id),
      date: reservationDateValue,
      partySize: String(reservationPartySize),
    });

    setReservationLoading(true);
    api
      .get(`/api/reservations/availability?${params.toString()}`)
      .then((response) => {
        if (cancelled) return;
        const data = response?.data || response || {};
        const availability = Array.isArray(data?.availability) ? data.availability : [];
        const futureAvailability = availability.filter((slot) =>
          isFutureReservationSlot(reservationDate, slot.time, now)
        );
        setReservationAvailability(availability);
        setReservationCapacity(Number(data?.capacity || 0));
        setReservationTime((current) => {
          const stillAvailable = futureAvailability.some(
            (slot) => slot.time === current && slot.canFit !== false
          );
          return stillAvailable ? current : "";
        });
      })
      .catch((err) => {
        if (cancelled) return;
        console.error(err);
        setReservationAvailability([]);
        setReservationCapacity(0);
        setReservationMessage(sfText("No pudimos cargar la disponibilidad."));
      })
      .finally(() => {
        if (!cancelled) {
          setReservationLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [now, reservationDate, reservationDateValue, reservationOpen, reservationPartySize, store?.id]);

  useEffect(() => {
    if (!reservationTime) return;

    const stillVisible = visibleReservationAvailability.some(
      (slot) => slot.time === reservationTime && slot.canFit !== false
    );

    if (!stillVisible) {
      setReservationTime("");
    }
  }, [reservationTime, visibleReservationAvailability]);

  const createReservation = useCallback(async () => {
    if (!reservationCanConfirm) {
      triggerReservationMissingShake();
      return;
    }

    try {
      setReservationLoading(true);
      await api.post("/api/reservations", {
        storeId: Number(store.id),
        customerName: reservationName.trim(),
        customerPhone: storefrontPhone(reservationPhone, partner?.country),
        partySize: Number(reservationPartySize),
        reservationDate: reservationDateValue,
        reservationTime,
      });

      setReservationTime("");
      setReservationMessage("");
      setReservationOpen(false);
    } catch (err) {
      console.error(err);
      setReservationMessage(sfText("No se pudo crear la reserva. Revisa la hora o la capacidad."));
    } finally {
      setReservationLoading(false);
    }
  }, [
    reservationCanConfirm,
    reservationDateValue,
    reservationName,
    reservationPartySize,
    reservationPhone,
    partner?.country,
    reservationTime,
    store?.id,
    triggerReservationMissingShake,
  ]);

  const selectedProduct = useMemo(() => {
    if (selectedProductSnapshot) return selectedProductSnapshot;
    if (!selectedProductId) return null;

    const allProducts = [
      ...menu,
      ...trending,
      ...upcoming,
    ];

    return allProducts.find(
      (item) => Number(item.pizzaId) === Number(selectedProductId)
    ) || null;
  }, [menu, selectedProductId, selectedProductSnapshot, trending, upcoming]);

  const selectedProductSizes = useMemo(
    () => getAvailableSizes(selectedProduct),
    [selectedProduct]
  );
  const selectedTopDealId = useMemo(
    () => getTopDealId(selectedProduct),
    [selectedProduct]
  );
  const selectedTopDealCartQty = useMemo(
    () => getTopDealCartQuantity(cart, selectedTopDealId),
    [cart, selectedTopDealId]
  );
  const selectedProductMaxQty = useMemo(
    () => getPurchaseMaxQty(selectedProduct, selectedTopDealCartQty),
    [selectedProduct, selectedTopDealCartQty]
  );
  const selectedTopDealRemainingQty = selectedProduct
    ? getTopDealRemainingQuantity(selectedProduct)
    : null;

  const selectedBasePrice = selectedProduct
    ? priceForSize(
        selectedProduct.priceBySize,
        productSelection.size || selectedProductSizes[0] || "M"
      )
    : 0;

  const selectedExtras = useMemo(
    () =>
      extrasAvail
        .filter((extra) => productSelection.extras[extra.ingredientId])
        .map((extra) => ({
          id: extra.ingredientId,
          name: extra.name || extra.ingredientName || "Extra",
          allergens: Array.isArray(extra.allergens) ? extra.allergens : [],
          price: priceForExtraSize(extra, productSelection.size),
        })),
    [extrasAvail, productSelection.extras, productSelection.size]
  );

  const selectedExtrasTotal = selectedExtras.reduce(
    (sum, extra) => sum + num(extra.price),
    0
  );
  const selectedExtrasLabel = selectedExtras.length
    ? sfText("{} seleccionados · +{}", selectedExtras.length, formatMoney(selectedExtrasTotal, currency))
    : sfText("Opcional");
  const selectedUnitTotal = selectedBasePrice + selectedExtrasTotal;
  const removableIngredients = useMemo(() => getRemovableIngredients(selectedProduct, productSelection.size), [selectedProduct, productSelection.size]);
  const selectedRemovals = useMemo(() => normalizeRemovedIngredients(productSelection.removedIngredients)
    .filter((item) => removableIngredients.some((option) => option.ingredientId === item.ingredientId)),
    [productSelection.removedIngredients, removableIngredients]);
  useEffect(() => {
    if (!productModalOpen || !productSelection.size) return;
    setProductSelection((current) => {
      const previous = current.removedIngredients || [];
      const next = previous.filter((item) => removableIngredients.some((option) => option.ingredientId === item.ingredientId));
      return next.length === previous.length ? current : { ...current, removedIngredients: next };
    });
  }, [productModalOpen, productSelection.size, removableIngredients]);
  const selectedLineTotal = selectedUnitTotal * Number(productSelection.qty || 1);
  const productModalReady = Boolean(selectedProduct && selectedProductSizes.includes(productSelection.size) && selectedProductMaxQty > 0);
  const selectedProductAllergens = useMemo(
    () => getProductAllergens(selectedProduct),
    [selectedProduct]
  );
  const selectedPurchaseAllergens = useMemo(
    () =>
      [
        ...new Set([
          ...selectedProductAllergens,
          ...getAllergensFromIngredients(selectedExtras),
        ]),
      ].sort((left, right) =>
        left.localeCompare(right, storefrontLocale, { sensitivity: "base" })
      ),
    [selectedExtras, selectedProductAllergens]
  );
  const sortedExtras = useMemo(
    () => [...extrasAvail].sort((left, right) => num(right.price) - num(left.price)),
    [extrasAvail]
  );
  const visibleExtras = showAllExtras ? sortedExtras : sortedExtras.slice(0, 3);
  const halfItems = useMemo(() => {
    const pizzaItems = menu.filter(isHalfPizzaCandidate);

    return [...pizzaItems].sort((left, right) => {
      const leftSize = getAvailableSizes(left)[0] || "M";
      const rightSize = getAvailableSizes(right)[0] || "M";
      return priceForHalfSize(right, rightSize) - priceForHalfSize(left, leftSize);
    });
  }, [menu]);
  const getHalfNavigableItems = useCallback(
    (otherIndex) => {
      const other = halfItems[otherIndex] || null;
      const candidates = halfSize
        ? halfItems.filter((item) => getAvailableSizes(item).includes(halfSize))
        : halfItems;

      if (!other || !halfSize) return candidates;

      return candidates.filter((item) =>
        getAvailableSizes(item).some((size) => getAvailableSizes(other).includes(size))
      );
    },
    [halfItems, halfSize]
  );
  const halfA = halfItems[halfAIndex] || null;
  const halfB = halfItems[halfBIndex] || null;
  const halfSizeOptions = useMemo(() => {
    if (!halfA || !halfB) return [];
    const sizesA = getAvailableSizes(halfA);
    const sizesB = getAvailableSizes(halfB);
    return sizesA.filter((size) => sizesB.includes(size));
  }, [halfA, halfB]);
  const halfPricing = useMemo(() => {
    if (!halfSize || !halfA || !halfB) {
      return {
        basePrice: 0,
        priceA: 0,
        priceB: 0,
        source: null,
      };
    }

    const priceA = priceForHalfSize(halfA, halfSize);
    const priceB = priceForHalfSize(halfB, halfSize);
    const source = priceA >= priceB ? halfA : halfB;

    return {
      basePrice: Math.max(priceA, priceB),
      priceA,
      priceB,
      source,
    };
  }, [halfA, halfB, halfSize]);
  const halfBasePrice = halfPricing.basePrice;
  const halfPricingSource = halfPricing.source;
  const sortedHalfExtras = useMemo(
    () => [...halfExtrasAvail].sort((left, right) => num(right.price) - num(left.price)),
    [halfExtrasAvail]
  );
  const getHalfSideExtras = useCallback(
    (side) =>
      sortedHalfExtras
        .filter((extra) => halfExtras[side]?.[extra.ingredientId])
        .map((extra) => ({
          id: extra.ingredientId,
          name: extra.name || extra.ingredientName || "Extra",
          allergens: Array.isArray(extra.allergens) ? extra.allergens : [],
          side,
          price: priceForExtraSize(extra, halfSize),
        })),
    [halfExtras, halfSize, sortedHalfExtras]
  );
  const halfSelectedExtrasA = useMemo(
    () => getHalfSideExtras("A"),
    [getHalfSideExtras]
  );
  const halfSelectedExtrasB = useMemo(
    () => getHalfSideExtras("B"),
    [getHalfSideExtras]
  );
  const halfSelectedExtras = useMemo(
    () => [...halfSelectedExtrasA, ...halfSelectedExtrasB],
    [halfSelectedExtrasA, halfSelectedExtrasB]
  );
  const halfExtrasTotal = halfSelectedExtras.reduce(
    (sum, extra) => sum + num(extra.price),
    0
  );
  const halfGrandTotal = (halfBasePrice + halfExtrasTotal) * Number(halfQty || 1);
  const halfModalReady = Boolean(halfA && halfB && halfSize);
  const halfPurchaseAllergens = useMemo(
    () =>
      [
        ...new Set([
          ...getProductAllergens(halfA),
          ...getProductAllergens(halfB),
          ...getAllergensFromIngredients(halfSelectedExtras),
        ]),
      ].sort((left, right) =>
        left.localeCompare(right, storefrontLocale, { sensitivity: "base" })
      ),
    [halfA, halfB, halfSelectedExtras]
  );
  const customCategoryOptions = useMemo(() => {
    const grouped = new Map();

    menu.forEach((item) => {
      const categoryName = item?.category || sfText("Productos");
      const isCustomizable = usesPizzaBuilder(item);

      if (!isCustomizable) return;

      const key = getCustomCategoryKey(item);
      const current =
        grouped.get(key) || {
          key,
          categoryId: item.categoryId ?? null,
          name: categoryName,
          baseName: item.cookingMethod || categoryName,
          position: Number.isFinite(Number(item.categoryPosition))
            ? Number(item.categoryPosition)
            : 999,
          samplePizzaId: item.pizzaId,
          sampleImage: item.image || "",
          products: [],
        };

      current.products.push(item);
      if (!current.sampleImage && item.image) current.sampleImage = item.image;
      if (!current.baseName && item.cookingMethod) {
        current.baseName = item.cookingMethod;
      }

      grouped.set(key, current);
    });

    return [...grouped.values()]
      .map((category) => {
        const configured = category.products[0]?.categoryBasePriceBySize || {};
        const availableSizes = [...new Set(category.products.flatMap(getAvailableSizes))];
        const selectSize = availableSizes.filter(size => typeof configured[size] === 'number' && Number.isFinite(configured[size]) && configured[size] > 0);
        return { ...category, selectSize, priceBySize: Object.fromEntries(selectSize.map(size => [size, configured[size]])) };
      })
      .filter((category) => category.selectSize.length > 0)
      .sort((left, right) => {
        const byPosition = left.position - right.position;
        if (byPosition !== 0) return byPosition;

        return left.name.localeCompare(right.name, storefrontLocale, {
          sensitivity: "base",
        });
      });
  }, [menu]);
  const selectedCustomCategory = useMemo(
    () =>
      customCategoryOptions.find(
        (category) => category.key === customCategoryKey
      ) || null,
    [customCategoryKey, customCategoryOptions]
  );
  const selectedCustomBase = selectedCustomCategory;
  const customBuilderSubject = formatCustomBuilderSubject(
    selectedCustomCategory?.name
  );
  const customBuilderKicker = selectedCustomCategory
    ? sfText("Arma tu {}", customBuilderSubject)
    : sfText("Personalizar");
  const customBuilderTitle = selectedCustomCategory
    ? sfText("Construye tu {}", customBuilderSubject)
    : sfText("¿Qué quieres personalizar?");
  const customBasePrice = useMemo(() => {
    if (!selectedCustomBase || !customSize) return 0;
    return priceForSize(selectedCustomBase.priceBySize, customSize);
  }, [customSize, selectedCustomBase]);
  const customUseByIngredientId = useMemo(
    () =>
      new Map(
        customCategoryUses.map((use) => [
          Number(use.ingredientId),
          use,
        ])
      ),
    [customCategoryUses]
  );
  const scopedCustomIngredientsCatalog = useMemo(() => {
    if (!selectedCustomCategory) return [];

    if (customUsesLoading) return [];

    if (!customCategoryUses.length) return [];

    return customCategoryUses.map((use) => {
      const catalogIngredient = customIngredientsCatalog.find(
        (ingredient) => Number(ingredient.id) === Number(use.ingredientId)
      );

      return {
        ...(catalogIngredient || {}),
        ...use,
        id: use.ingredientId ?? use.id,
        name: use.name || catalogIngredient?.name || sfText("Ingrediente"),
        category: use.category || catalogIngredient?.category || "OTROS",
        costPrice: use.costPrice ?? catalogIngredient?.costPrice,
      };
    });
  }, [
    customCategoryUses,
    customUsesLoading,
    customIngredientsCatalog,
    selectedCustomCategory,
  ]);
  const customIngredientsByCategory = useMemo(() => {
    const grouped = {};

    scopedCustomIngredientsCatalog.forEach((ingredient) => {
      const category = getIngredientTaxonomyKey(ingredient);
      if (!grouped[category]) grouped[category] = [];
      grouped[category].push(ingredient);
    });

    Object.keys(grouped).forEach((category) => {
      grouped[category] = sortIngredientsForBuilding(grouped[category]);
    });

    return grouped;
  }, [scopedCustomIngredientsCatalog]);
  const selectedCustomIngredientIds = useMemo(
    () => Object.keys(customIngredients).map((id) => Number(id)),
    [customIngredients]
  );
  const customSelectedAllergens = useMemo(
    () =>
      getAllergensFromIngredients(
        selectedCustomIngredientIds
          .map((id) =>
            scopedCustomIngredientsCatalog.find(
              (ingredient) => Number(ingredient.id) === Number(id)
            )
          )
          .filter(Boolean)
      ),
    [scopedCustomIngredientsCatalog, selectedCustomIngredientIds]
  );
  const customHasIngredient = selectedCustomIngredientIds.length > 0;
  const customHasBase = Boolean(selectedCustomCategory);
  const customHasSize = Boolean(customSize);
  const customReady = customHasBase && customHasSize && customHasIngredient;
  const customIngredientsTotal = useMemo(
    () =>
      Object.values(customIngredients).reduce(
        (sum, ingredient) => sum + getCustomIngredientPrice(ingredient),
        0
      ),
    [customIngredients]
  );
  const customGrandTotal =
    (customBasePrice + customIngredientsTotal) * Number(customQty || 1);
  const customOrderedCategories = useMemo(() => {
    const existing = Object.keys(customIngredientsByCategory);
    return [
      ...CUSTOM_CATEGORY_ORDER.filter((category) => existing.includes(category)),
      ...existing.filter((category) => !CUSTOM_CATEGORY_ORDER.includes(category)).sort(),
    ];
  }, [customIngredientsByCategory]);
  const getCustomIngredientUnitPrice = useCallback(
    (ingredient) => {
      const use = customUseByIngredientId.get(Number(ingredient?.id));
      if (use) {
        return scaleIngredientPriceForSize(
          use.costPrice ?? ingredient?.costPrice ?? use.price,
          customSize
        );
      }

      return scaleIngredientPriceForSize(ingredient?.costPrice, customSize);
    },
    [customUseByIngredientId, customSize]
  );

  useEffect(() => {
    if (halfItems.length < 2) return;
    setHalfAIndex((current) => Math.min(current, halfItems.length - 1));
    setHalfBIndex((current) => {
      if (current >= halfItems.length) return 1;
      return current === halfAIndex ? (current + 1) % halfItems.length : current;
    });
  }, [halfAIndex, halfItems.length]);

  useEffect(() => {
    if (!selectedProduct || !productModalOpen) return;

    const sizes = getAvailableSizes(selectedProduct);
    setProductSelection((current) => {
      if (current.size && sizes.includes(current.size)) return current;
      return {
        ...current,
        size: !current.size && sizes.length === 1 ? sizes[0] : "",
      };
    });
  }, [productModalOpen, selectedProduct]);

  useEffect(() => {
    if (!selectedProduct?.categoryId || !productModalOpen) {
      setExtrasAvail([]);
      return;
    }

    let cancelled = false;
    setExtrasAvail([]);
    const loadExtras = async () => {
      try {
        setExtrasLoading(true);
        const params = new URLSearchParams({
          categoryId: String(selectedProduct.categoryId),
          storeId: String(store?.id || ""),
        });
        const data = await api.get(`/api/ingredient-extras?${params.toString()}`);
        if (!cancelled) setExtrasAvail(Array.isArray(data) ? data : []);
      } catch (err) {
        if (cancelled) return;
        console.error(err);
        setExtrasAvail([]);
      } finally {
        if (!cancelled) setExtrasLoading(false);
      }
    };

    loadExtras();
    return () => { cancelled = true; };
  }, [productModalOpen, selectedProduct?.categoryId, store?.id]);

  useEffect(() => {
    if (!halfModalOpen || !halfPricingSource?.categoryId) {
      setHalfExtrasAvail([]);
      return;
    }

    const loadHalfExtras = async () => {
      try {
        setHalfExtrasLoading(true);
        const params = new URLSearchParams({
          categoryId: String(halfPricingSource.categoryId),
          storeId: String(store?.id || ""),
        });
        const data = await api.get(`/api/ingredient-extras?${params.toString()}`);
        setHalfExtrasAvail(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error(err);
        setHalfExtrasAvail([]);
      } finally {
        setHalfExtrasLoading(false);
      }
    };

    loadHalfExtras();
  }, [halfModalOpen, halfPricingSource?.categoryId, store?.id]);

  useEffect(() => {
    if (!halfModalOpen) return;

    const validIds = new Set(
      halfExtrasAvail
        .map((extra) => String(extra?.ingredientId ?? ""))
        .filter(Boolean)
    );

    setHalfExtras((current) => {
      let changed = false;
      const next = { A: {}, B: {} };

      ["A", "B"].forEach((side) => {
        Object.entries(current[side] || {}).forEach(([ingredientId, selected]) => {
          if (!selected || !validIds.has(String(ingredientId))) {
            if (selected) changed = true;
            return;
          }

          next[side][ingredientId] = selected;
        });
      });

      return changed ? next : current;
    });
  }, [halfExtrasAvail, halfModalOpen]);

  useEffect(() => {
    if (!halfModalOpen) return;
    if (halfSizeOptions.length === 1) {
      setHalfSize(halfSizeOptions[0]);
    } else if (!halfSizeOptions.includes(halfSize)) {
      setHalfSize("");
    }
  }, [halfModalOpen, halfSize, halfSizeOptions]);

  useEffect(() => {
    if (!customModalOpen) return;

    const loadCustomBuildData = async () => {
      try {
        setCustomLoading(true);
        let ingredientsData = [];

        try {
          ingredientsData = store?.id
            ? await api.get(`/stores/${store.id}/ingredients`)
            : await api.get("/ingredients");
        } catch (ingredientsErr) {
          console.error(ingredientsErr);
          ingredientsData = await api.get("/ingredients");
        }

        const ingredients = Array.isArray(ingredientsData) ? ingredientsData : [];

        setCustomIngredientsCatalog(
          ingredients.filter((ingredient) => {
            const status = String(ingredient?.status || "ACTIVE").toUpperCase();
            const category = normalizeSearchText(ingredient?.category);
            const storeEnabled =
              ingredient.exists == null ||
              (ingredient.exists === true && ingredient.active !== false);

            return storeEnabled && status === "ACTIVE" && !category.includes("bebida");
          })
        );
      } catch (err) {
        console.error(err);
        setCustomIngredientsCatalog([]);
      } finally {
        setCustomLoading(false);
      }
    };

    loadCustomBuildData();
  }, [customModalOpen, partner?.id, store?.id]);

  useEffect(() => {
    if (!customModalOpen || !selectedCustomCategory?.categoryId) {
      setCustomCategoryUses([]);
      return;
    }

    const loadCustomCategoryUses = async () => {
      try {
        setCustomUsesLoading(true);
        const params = new URLSearchParams({
          categoryId: String(selectedCustomCategory.categoryId),
          storeId: String(store?.id || ""),
        });
        const data = await api.get(`/api/ingredient-category-uses?${params.toString()}`);
        setCustomCategoryUses(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error(err);
        setCustomCategoryUses([]);
      } finally {
        setCustomUsesLoading(false);
      }
    };

    loadCustomCategoryUses();
  }, [customModalOpen, selectedCustomCategory?.categoryId, store?.id]);

  useEffect(() => {
    if (!customModalOpen || !customSize) return;

    setCustomIngredients((current) => {
      const next = {};

      Object.entries(current).forEach(([id, data]) => {
        const ingredient = customIngredientsCatalog.find(
          (item) => Number(item.id) === Number(id)
        );

        next[id] = {
          ...data,
          basePrice: getCustomIngredientUnitPrice(ingredient || data),
        };
      });

      return next;
    });

    setCustomPendingIngredients((current) => {
      const next = {};

      Object.entries(current).forEach(([id, data]) => {
        const ingredient = customIngredientsCatalog.find(
          (item) => Number(item.id) === Number(id)
        );

        next[id] = {
          ...data,
          basePrice: getCustomIngredientUnitPrice(ingredient || data),
        };
      });

      return next;
    });
  }, [
    customIngredientsCatalog,
    customModalOpen,
    customSize,
    getCustomIngredientUnitPrice,
  ]);

  useEffect(() => {
    if (!customModalOpen) return;
    setCustomVisualMode(true);
    setCustomCategoryKey("");
    setCustomSize("");
    setCustomQty(1);
    setCustomIngredients({});
    setCustomPendingIngredients({});
    setCustomOpenSection("BASE");
  }, [customModalOpen]);

  useEffect(() => {
    if (!selectedProduct) return;

    setProductSelection((current) => {
      const qty = Number(current.qty || 1);
      if (qty <= selectedProductMaxQty) return current;

      return {
        ...current,
        qty: Math.max(1, selectedProductMaxQty),
      };
    });
  }, [selectedProduct, selectedProductMaxQty]);

  useEffect(() => {
    if (cartOpen || productModalOpen || halfModalOpen || customModalOpen || promoPickerOpen) {
      setLastAddedLineId(null);
    }
  }, [cartOpen, productModalOpen, halfModalOpen, customModalOpen, promoPickerOpen]);

  const openProductModal = useCallback((item, preferredSize) => {
    const snapshot = freezeProductSelectionPrice(item);
    const sizes = getAvailableSizes(snapshot);
    if (!sizes.length) return;
    setSelectedProductId(item.pizzaId);
    setSelectedProductSnapshot(snapshot);
    setProductSelection({
      size: sizes.includes(preferredSize) ? preferredSize : sizes.length === 1 ? sizes[0] : "",
      qty: 1,
      extras: {},
      removedIngredients: [],
    });
    setShowAllExtras(false);
    setProductExtrasOpen(false);
    setProductModalOpen(true);
  }, []);

  const closeProductModal = () => {
    setProductModalOpen(false);
    setSelectedProductSnapshot(null);
  };

  const addProductLine = () => {
    if (!productModalReady) return;
    if (selectedProductMaxQty <= 0) return;
    const qty = Math.min(Number(productSelection.qty || 1), selectedProductMaxQty);

    const trendingPricing = getTrendingPricingSnapshot(
      selectedProduct,
      productSelection.size
    );

    const line = {
      cartLineId: `${selectedProduct.pizzaId}-${Date.now()}`,
      pizzaId: selectedProduct.pizzaId,
      name: selectedProduct.name,
      categoryId: selectedProduct.categoryId ?? null,
      category: selectedProduct.category,
      size: productSelection.size,
      qty,
      price: selectedBasePrice,
      extras: selectedExtras,
      removedIngredients: selectedRemovals,
      allergens: selectedPurchaseAllergens,
      subtotal: selectedUnitTotal * qty,
      image: selectedProduct.image || "",
      directDiscount: trendingPricing ? null : selectedProduct.directDiscount || null,
      source: trendingPricing ? "trending" : undefined,
      trendingPricing: trendingPricing
        ? {
            ...trendingPricing,
            adjustmentTotal: roundMoney(
              trendingPricing.adjustment * qty
            ),
          }
        : null,
    };

    cartStudy.added();
    setCart((current) => [...current, line]);
    setLastAddedLineId(line.cartLineId);
    closeProductModal();
  };

  const decProductQty = () => {
    setProductSelection((current) => ({
      ...current,
      qty: Math.max(1, Number(current.qty || 1) - 1),
    }));
  };

  const incProductQty = () => {
    setProductSelection((current) => ({
      ...current,
      qty: Math.min(selectedProductMaxQty, Number(current.qty || 1) + 1),
    }));
  };

  const toggleProductExtra = (ingredientId) => {
    if (selectedRemovals.some((item) => item.ingredientId === Number(ingredientId))) return;
    setProductSelection((current) => ({
      ...current,
      extras: {
        ...current.extras,
        [ingredientId]: !current.extras[ingredientId],
      },
    }));
  };

  const moveHalf = (side, direction) => {
    if (halfItems.length < 2) return;

    const setter = side === "A" ? setHalfAIndex : setHalfBIndex;
    const otherIndex = side === "A" ? halfBIndex : halfAIndex;
    const navigable = getHalfNavigableItems(otherIndex);
    if (navigable.length < 2) return;

    setter((current) => {
      const currentItem = halfItems[current];
      const currentNavIndex = Math.max(
        navigable.findIndex((item) => Number(item.pizzaId) === Number(currentItem?.pizzaId)),
        0
      );
      let nextNavIndex = (currentNavIndex + direction + navigable.length) % navigable.length;
      let nextItem = navigable[nextNavIndex];

      if (Number(nextItem?.pizzaId) === Number(halfItems[otherIndex]?.pizzaId)) {
        nextNavIndex = (nextNavIndex + direction + navigable.length) % navigable.length;
        nextItem = navigable[nextNavIndex];
      }

      const nextIndex = halfItems.findIndex(
        (item) => Number(item.pizzaId) === Number(nextItem?.pizzaId)
      );

      return nextIndex >= 0 ? nextIndex : current;
    });
  };

  const handleHalfPointerStart = (event, side, canNavigate) => {
    if (!canNavigate || event.target?.closest?.("button, a, input, textarea, select")) return;
    if (typeof window !== "undefined" && window.innerWidth > 720) return;

    halfSwipeRef.current = {
      side,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startedAt: performance.now(),
      swiping: false,
    };
  };

  const handleHalfPointerMove = (event) => {
    const gesture = halfSwipeRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - gesture.startX;
    const deltaY = event.clientY - gesture.startY;

    if (Math.abs(deltaY) > 14 && Math.abs(deltaY) > Math.abs(deltaX) * 1.18) {
      gesture.swiping = true;
      if (event.cancelable) event.preventDefault();
    }
  };

  const handleHalfPointerEnd = (event) => {
    const gesture = halfSwipeRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;

    halfSwipeRef.current = null;
    const deltaX = event.clientX - gesture.startX;
    const deltaY = event.clientY - gesture.startY;
    const elapsed = performance.now() - gesture.startedAt;
    const isVerticalSwipe =
      Math.abs(deltaY) >= 44 &&
      Math.abs(deltaY) > Math.abs(deltaX) * 1.18 &&
      elapsed < 900;

    if (isVerticalSwipe) {
      moveHalf(gesture.side, deltaY < 0 ? 1 : -1);
    }
  };

  const toggleHalfExtra = (side, ingredientId) => {
    setHalfExtras((current) => ({
      ...current,
      [side]: {
        ...current[side],
        [ingredientId]: !current[side]?.[ingredientId],
      },
    }));
  };

  const isStorefrontButtonVisible = (buttonId) => foodButtonVisible(buttonId, storefrontButtons, customCategoryOptions, halfItems, getAvailableSizes);

  const openHalfModal = () => {
    if (!isStorefrontButtonVisible('halfAndHalf')) return;
    setHalfQty(1);
    setHalfSize("");
    setHalfExtras({ A: {}, B: {} });
    setOpenHalfExtrasA(false);
    setOpenHalfExtrasB(false);
    setHalfAIndex(0);
    setHalfBIndex(halfItems.length > 1 ? 1 : 0);
    setHalfModalOpen(true);
  };

  const addHalfLine = () => {
    if (!halfModalReady) return;

    const priceA = halfPricing.priceA;
    const priceB = halfPricing.priceB;
    const main = halfPricingSource || (priceA >= priceB ? halfA : halfB);
    const subtotal = halfGrandTotal;

    const line = {
      cartLineId: `half-${halfA.pizzaId}-${halfB.pizzaId}-${Date.now()}`,
      type: "HALF_HALF",
      pizzaId: main.pizzaId,
      mainPizzaId: main.pizzaId,
      mainName: main.name,
      leftPizzaId: halfA.pizzaId,
      rightPizzaId: halfB.pizzaId,
      leftName: halfA.name,
      rightName: halfB.name,
      name: `${halfA.name} / ${halfB.name}`,
      category: main.category,
      size: halfSize,
      qty: Number(halfQty || 1),
      price: halfBasePrice,
      extras: halfSelectedExtras,
      allergens: halfPurchaseAllergens,
      subtotal,
      halfMeta: {
        priceRule: "MOST_EXPENSIVE_HALF",
        priceMode: "BASE_PRICE_NO_TRENDING",
        pricingSourcePizzaId: main.pizzaId,
        pricingSourceName: main.name,
        leftPrice: priceA,
        rightPrice: priceB,
      },
      image: main.image || halfA.image || halfB.image || "",
    };

    track("added");
    setCart((current) => [...current, line]);
    setLastAddedLineId(line.cartLineId);
    setHalfModalOpen(false);
  };

  const updateCustomIngredientDraft = (ingredient, updates) => {
    setCustomPendingIngredients((current) => {
      const existing = current[ingredient.id] || customIngredients[ingredient.id] || {
        ingredientId: ingredient.id,
        name: ingredient.name,
        basePrice: getCustomIngredientUnitPrice(ingredient),
        placement: null,
        quantity: "SIMPLE",
      };
      const updated = {
        ...existing,
        basePrice: getCustomIngredientUnitPrice(ingredient),
        ...updates,
      };

      if (!updated.placement) {
        const copy = { ...current };
        delete copy[ingredient.id];
        return copy;
      }

      return {
        ...current,
        [ingredient.id]: updated,
      };
    });
  };

  const advanceCustomIngredientCategory = (categoryName) => {
    const currentIndex = customOrderedCategories.indexOf(categoryName);
    const nextCategory =
      currentIndex >= 0
        ? customOrderedCategories.slice(currentIndex + 1).find(
            (name) => (customIngredientsByCategory[name] || []).length > 0
          )
        : "";

    setCustomOpenSection(nextCategory || null);
  };

  const confirmCustomIngredient = (ingredient, categoryName) => {
    const pending = customPendingIngredients[ingredient.id];
    if (!pending?.placement || !pending?.quantity) return;

    setCustomIngredients((current) => ({
      ...current,
      [ingredient.id]: pending,
    }));
    setCustomPendingIngredients((current) => {
      const copy = { ...current };
      delete copy[ingredient.id];
      return copy;
    });
    advanceCustomIngredientCategory(categoryName);
  };

  const removeCustomIngredient = (ingredientId) => {
    setCustomIngredients((current) => {
      const copy = { ...current };
      delete copy[ingredientId];
      return copy;
    });
    setCustomPendingIngredients((current) => {
      const copy = { ...current };
      delete copy[ingredientId];
      return copy;
    });
  };

  const openCustomModal = () => {
    if (!isStorefrontButtonVisible('customPizza')) return;
    setCustomModalOpen(true);
  };

  const addCustomLine = () => {
    if (!selectedCustomCategory || !customReady) return;

    const line = buildCustomPizzaLine({
      selectedCustomCategory, selectedCustomBase, customSize, customQty, customBasePrice,
      customIngredients, scopedCustomIngredientsCatalog, customIngredientsCatalog,
      customSelectedAllergens, customGrandTotal,
    });

    track("added");
    setCart((current) => [...current, line]);
    setLastAddedLineId(line.cartLineId);
    setCustomModalOpen(false);
  };

  const cartCount = useMemo(
    () => cart.filter((item) => !isCouponCartLine(item)).reduce((sum, item) => sum + getCartLineQty(item), 0),
    [cart]
  );
  const fulfillmentLines = useMemo(() => prepareFulfillmentLines(cart, menu, incentiveNowMs), [cart, menu, incentiveNowMs]);
  const deliveryBlockSize = confirmedDeliveryQuote?.deliveryFeeBlockSize ?? partner?.deliveryFeeBlockSize;
  const deliveryCheckoutFee = useMemo(() => {
    const serviceMode = getStoreServiceMode(store, orderSelection);
    const resolution = orderSelection?.deliveryResolution || {};

    if (serviceMode !== "delivery") return 0;
    if (partner?.deliveryPricingMode !== "VARIABLE") {
      const baseFee = confirmedDeliveryQuote?.baseFee ?? partner?.deliveryFeeFixed ?? resolution.deliveryFee ?? 0;
      return roundMoney(parseNonNegativeMoney(baseFee) * getDeliveryBlocks(fulfillmentLines, deliveryBlockSize).totalBlocks);
    }
    if (confirmedDeliveryQuote) return confirmedDeliveryQuote.deliveryFee;
    const resolvedFee = parseNonNegativeMoney(resolution.deliveryFee);
    return resolvedFee > 0 ? resolvedFee : parseNonNegativeMoney(partner?.deliveryFeeBase);
  }, [confirmedDeliveryQuote, fulfillmentLines, deliveryBlockSize, orderSelection, partner, store]);
  const shippingBenefitFee = useMemo(() => getShippingBenefitFee(fulfillmentLines, { ...partner, deliveryFeeBlockSize: deliveryBlockSize }, deliveryCheckoutFee), [fulfillmentLines, partner, deliveryBlockSize, deliveryCheckoutFee]);
  const paymentPolicySettings = useMemo(
    () => normalizePaymentPolicySettings(partner?.paymentPolicySettings),
    [partner?.paymentPolicySettings]
  );
  const cashPaymentEnabled = isPaymentMethodAllowedForStore(paymentPolicySettings, "cash", store?.id);
  const availablePaymentMethods = useMemo(() => {
    const methods = [
      {
        id: "card",
        icon: "▰",
        title: sfText("Tarjeta"),
        description: sfText("Tarjeta de débito o crédito."),
        ready: true,
      },
    ];

    if (onlinePaymentMethods.includes("klarna")) {
      methods.push({ id: "klarna", icon: "K.", title: "Klarna", description: sfText("Consulta sus opciones de pago."), ready: true });
    }

    if (cashPaymentEnabled) {
      methods.push({
        id: "cash",
        icon: currency,
        title: sfText("Efectivo"),
        description: sfText("Paga al recibir o recoger."),
        ready: true,
      });
    }

    if (isPaymentMethodAllowedForStore(paymentPolicySettings, "paypal", store?.id)) {
      methods.push({
        id: "paypal",
        icon: <PayPalLogo />,
        title: "PayPal",
        description: sfText("Próximamente disponible."),
        ready: false,
      });
    }

    if (isPaymentMethodAllowedForStore(paymentPolicySettings, "crypto", store?.id)) {
      methods.push({
        id: "crypto",
        icon: "₿",
        title: sfText("Cartera virtual"),
        description: sfText("Próximamente disponible."),
        ready: false,
      });
    }

    return methods;
  }, [cashPaymentEnabled, onlinePaymentMethods, paymentPolicySettings, store?.id, currency]);
  const recoveryAlternatives = recovery?.status === "open" && recovery.same && cart.length &&
    !storePaused && availability?.acceptingOrders && !availabilityError
    ? availablePaymentMethods.filter(method => method.ready && method.id !== recovery.method &&
        (method.id === "cash" || onlinePaymentMethods.includes(method.id)))
    : [];
  const switchRecoveryMethod = async method => {
    if (checkoutInFlightRef.current || checkoutRedirectingRef.current) return;
    // Selection only. The cart still requires review and an explicit checkout.
    const closed = await checkPayment(true);
    if (!closed || !sessionActiveRef.current) return;
    setCheckoutPaymentMode(method.id);
    track("method_selected");
  };
  const visiblePaymentMethods = availablePaymentMethods.filter(method =>
    paymentMethodModalPurpose === "cart" ? method.id !== "cash" : method.id !== "klarna"
  );
  const openPaymentMethodPicker = useCallback((purpose = "checkout") => {
    if (checkoutInFlightRef.current || checkoutRedirectingRef.current) return;
    setPaymentMethodModalPurpose(purpose);
    setCheckoutMessage("");
    setCartOpen(false);
    setPaymentMethodModalOpen(true);
  }, []);
  const closePaymentMethodPicker = useCallback(() => {
    if (checkoutInFlightRef.current) return;
    setPaymentMethodModalOpen(false);
    setCartOpen(true);
  }, []);

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + getCartLinePayableTotal(item), 0),
    [cart]
  );
  const minimumPaymentAmount = useMemo(() => {
    const value = Number(partner?.minimumPaymentAmount || 0);
    return Number.isFinite(value) && value > 0 ? value : 0;
  }, [partner?.minimumPaymentAmount]);
  const minimumLines = fulfillmentLines.filter(line => !isShippingCouponCartLine(line));
  const orderMinimum = getOrderMinimum(minimumLines, selectedServiceMode === "delivery" ? "COURIER" : "PICKUP", minimumPaymentAmount);
  const minimumPaymentMissing = orderMinimum.missingAmount;
  const cartBelowMinimumPayment =
    cartCount > 0 && minimumPaymentAmount > 0 && minimumPaymentMissing > 0.004;
  const couponEligibleSubtotal = useMemo(
    () => cart.filter(isCouponEligibleCartLine).reduce((sum, item) => sum + num(item.subtotal), 0),
    [cart]
  );
  const couponDiscountTotal = useMemo(
    () => cart.filter(line => isCouponCartLine(line) && !isShippingCouponCartLine(line)).reduce((sum, item) => sum + Math.abs(num(item.subtotal)), 0),
    [cart]
  );
  const couponCart = useMemo(() => cart.filter(line => !isCouponCartLine(line)), [cart]);
  const activeCouponCode = selectedCouponCode || cart.find(isCouponCartLine)?.couponCode || "";
  const couponContextKey = JSON.stringify([partner?.id || store?.partnerId, store?.id, deliverySelectionKey, shippingBenefitFee, couponCart]);
  const currentCouponKey = activeCouponCode ? activeCouponCode + ":" + couponContextKey : "";
  couponContextRef.current = currentCouponKey;
  const couponNeedsValidation = Boolean(activeCouponCode && (couponLoading || couponResultKey !== currentCouponKey));
  const showViewOrder = isStorefrontButtonVisible("payNow") && (cartCount > 0 || checkoutLoading);
  const minimumHint = cartBelowMinimumPayment && !couponNeedsValidation && !lsfSurfaceStickySuspended
    ? sfText("Faltan {} para el mínimo", formatMoney(minimumPaymentMissing, currency))
    : null;
  const shippingCouponSaved = !couponNeedsValidation && isSavedShippingCoupon(couponInfoData, shippingBenefitFee);
  const couponBlocksPayment = Boolean(activeCouponCode && (couponNeedsValidation || (!couponInfoData?.valid && !shippingCouponSaved)));
  const shippingCouponDiscount = selectedServiceMode === "delivery" && !couponNeedsValidation && couponInfoData?.valid
    ? roundMoney(Math.max(0, Math.min(shippingBenefitFee,
      cart.filter(isShippingCouponCartLine).reduce((sum, line) => sum + Math.abs(num(line.subtotal)), 0))))
    : 0;
  const hasDeliveryFreeCouponApplied = shippingCouponDiscount > 0;
  const couponApplied = !couponNeedsValidation && couponInfoData?.valid && (hasDeliveryFreeCouponApplied || couponDiscountTotal > 0);
  const couponSaved = shippingCouponSaved || (!couponNeedsValidation && isSavedProductCoupon(couponInfoData));
  const couponFeedback = couponApplied || couponSaved
    ? getCouponFeedback(couponInfoData, currency, roundMoney(deliveryCheckoutFee - shippingCouponDiscount)) : null;
  const visibleCouponNotice = couponNotice === couponInfoData ? couponFeedback : null;
  const cartTotal = roundMoney(cartSubtotal + deliveryCheckoutFee - shippingCouponDiscount);
  const missingDeliveryAddress = selectedServiceMode === "delivery" &&
    !String(orderSelection?.deliveryAddress || orderSelection?.deliveryResolution?.formattedAddress || "").trim();
  const serviceModeIssue = (selectedServiceMode === "delivery" ? !storeAllowsDelivery(store) : !storeAllowsPickup(store))
    ? sfText("Esta modalidad no está disponible en esta tienda. Pulsa Cambiar modalidad para elegir otra opción.")
    : missingDeliveryAddress
      ? sfText("Confirma la dirección de entrega antes de pagar.")
      : "";
  const canCompleteMinimum = cartOpen && cartBelowMinimumPayment && !checkoutLoading &&
    !availabilityError && !serviceModeIssue && serviceOptions(store, availability).available;
  const pickupMeetsMinimum = canCompleteMinimum && selectedServiceMode === "delivery" &&
    storeAllowsPickup(store) && getOrderMinimum(minimumLines, "PICKUP", minimumPaymentAmount).met;
  const suggestions = canCompleteMinimum && !activeCouponCode && !cart.some(isCouponCartLine)
    ? minimumOptions(menu, minimumPaymentMissing, fulfillmentLines, selectedServiceMode === "delivery",
        partner, deliveryBlockSize, incentiveNowMs)
    : [];
  const checkoutContextKey = JSON.stringify([deliverySelectionKey, orderSelection?.deliveryAddressLine2, cart, cartTotal, scheduledAt, serviceModeIssue, currentCouponKey, couponBlocksPayment]);
  checkoutContextRef.current = checkoutContextKey;

  const serviceContext = studyServiceOptions(store, availability, availabilityError);
  const changeOrderMode = ({ startServiceMode, reviewDelivery = false } = {}) => {
    if (checkoutInFlightRef.current || checkoutRedirectingRef.current) return;
    const open = cartOpen || paymentMethodModalOpen || checkoutProfileOpen || cashConfirmationOpen;
    const addressOnly = reviewDelivery && startServiceMode === "delivery";
    const selector = !addressOnly && openSelector(open ? "cart" : "menu", serviceContext);
    navigate(`/${partnerSlug}/order`, {
      state: {
        orderTrail: "change-service",
        partnerName: partner?.name || store?.partnerName || store?.storeName,
        storeName: store?.storeName,
        currentStoreSlug: storeSlug,
        currentServiceMode: selectedServiceMode,
        startServiceMode,
        ...(reviewDelivery && { reviewDelivery: true }),
        returnToStorePath: `/${partnerSlug}/${storeSlug}`,
        currentSelection: orderSelection,
        checkoutResume: {
          sourcePartnerSlug: partnerSlug,
          items: cart, couponCode: activeCouponCode, scheduledFor: scheduledAt, sourceStoreSlug: storeSlug,
          paymentMode: checkoutPaymentMode,
          open,
          ...(selector && { selector }),
        },
      },
    });
  };

  const renderOrderConfirmation = () => (
    <OrderModeConfirmation
      partnerName={partner?.name || store?.partnerName || store?.storeName}
      serviceMode={selectedServiceMode}
      storeName={store?.storeName || orderSelection?.storeName || storeSlug}
      address={selectedServiceMode === "delivery"
        ? orderSelection?.deliveryAddress || orderSelection?.deliveryResolution?.formattedAddress
        : [store?.address, store?.zipCode, store?.city].filter(Boolean).join(", ")}
      addressLine2={orderSelection?.deliveryAddressLine2}
      onReviewAddress={missingDeliveryAddress && storeAllowsDelivery(store)
        ? () => changeOrderMode({ startServiceMode: "delivery", reviewDelivery: true }) : undefined}
      onChange={changeOrderMode} busy={checkoutLoading} issue={serviceModeIssue}
    />
  );

  const removeCouponFromCart = useCallback(() => {
    couponValidationRef.current.invalidate();
    couponContextRef.current = "";
    setSelectedCouponCode("");
    setCouponResultKey("");
    setCouponLoading(false);
    setCart(current => current.filter(line => !isCouponCartLine(line)));
    setCouponCode("");
    setCouponStatus("");
    setCouponInfoData(null);
  }, []);
  const editCouponCode = value => { removeCouponFromCart(); setCouponCode(value.toUpperCase()); };

  useEffect(() => {
    if (!couponNotice) return;
    if (lsfSurfaceStickySuspended || lastAddedLine || couponNotice !== couponInfoData || couponNeedsValidation) {
      setCouponNotice(null);
      return;
    }
    const timer = window.setTimeout(() => setCouponNotice(null), 3000);
    return () => window.clearTimeout(timer);
  }, [couponNotice, lsfSurfaceStickySuspended, lastAddedLine, couponInfoData, couponNeedsValidation]);

  const applyCouponCode = useCallback(async (rawCode, { openInfo = true, retry = false } = {}) => {
    const code = String(rawCode || "").trim().toUpperCase();
    if (!code) return null;
    const key = code + ":" + couponContextKey;
    setSelectedCouponCode(code);
    setCouponCode(code);
    couponContextRef.current = key;
    if (openInfo) setCouponInfoOpen(true);
    if (retry) couponValidationRef.current.invalidate();
    return couponValidationRef.current.run(key, async () => {
      setCouponLoading(true);
      setCouponStatus(sfText("Comprobando tu descuento..."));
      try {
        const response = await api.post("/api/coupons/validate", {
          partnerId: Number(partner?.id || store?.partnerId), storeId: Number(store?.id),
          code, cart: couponCart, subtotal: couponEligibleSubtotal, deliveryFee: shippingBenefitFee,
          attemptKey: activeCheckoutKey(partnerSlug, storeSlug),
        });
        const data = response?.data || response || {};
        if (isDeliveryFreeCouponData(data.coupon) && shippingBenefitFee <= 0 &&
          (data.valid || data.status === "no_delivery_fee")) {
          return { ...data, valid: false, status: "no_delivery_fee", discount: 0,
            message: sfText("Cupón de envío guardado. No se aplica a este pedido ni se consume. Se aplicará cuando el pedido tenga gastos de envío compatibles.") };
        }
        return data;
      } catch {
        return { valid: false, status: "error", discount: 0,
          message: sfText("No pudimos comprobar el descuento. Reintenta o quita el cupón para continuar.") };
      }
    }, data => {
      setCouponLoading(false);
      setCouponResultKey(key);
      setCouponInfoData(data);
      setCouponStatus((storefrontLocale === "es" && data.message) || sfText("Cupón revisado."));
      const discount = num(data.discount);
      const applied = data.valid && discount > 0 && data.coupon?.code;
      setCart(current => {
        const products = current.filter(line => !isCouponCartLine(line));
        if (!applied) return products;
        return [...products, { cartLineId: "coupon-" + data.coupon.code, type: "COUPON", source: "coupon",
          couponId: data.coupon.id, couponCode: data.coupon.code, coupon: data.coupon,
          name: "Cupón " + data.coupon.code, category: "Descuento", size: data.coupon.title || "Oferta",
          qty: 1, price: -discount, subtotal: -discount, discount }];
      });
      // Background checks must not interrupt browsing or dismiss a reopened coupon.
      if (openInfo && (applied || isSavedProductCoupon(data) || isSavedShippingCoupon(data, shippingBenefitFee))) {
        setCouponInfoOpen(false);
        setLastAddedLineId(null);
        setCouponNotice(data);
      }
    }, () => couponContextRef.current === key);
  }, [couponContextKey, couponCart, couponEligibleSubtotal, shippingBenefitFee, partner?.id, store?.id, store?.partnerId, partnerSlug, storeSlug]);

  const validateCouponCode = async event => {
    event.preventDefault();
    resetMobileInputViewport(event.currentTarget?.querySelector("input"));
    await applyCouponCode(couponCode, { openInfo: true, retry: true });
  };
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const code = String(params.get("coupon") || "").trim().toUpperCase();
    if (!code || !store?.id) return;
    if (couponUrlRef.current === location.search) return;
    couponUrlRef.current = location.search;
    applyCouponCode(code, { openInfo: true });
  }, [location.search, store?.id, applyCouponCode]);
  useEffect(() => {
    if (!activeCouponCode || !store?.id || !(partner?.id || store?.partnerId)) return;
    applyCouponCode(activeCouponCode, { openInfo: false });
  }, [activeCouponCode, couponContextKey, applyCouponCode, partner?.id, store?.id, store?.partnerId]);
  useEffect(() => () => couponValidationRef.current.invalidate(), []);

  useEffect(() => {
    if (!activeCouponCode || !couponInfoData?.valid || !couponInfoData.coupon?.expiresAt) return undefined;
    const delay = new Date(couponInfoData.coupon.expiresAt).getTime() - Date.now();
    if (!Number.isFinite(delay) || delay > 2147483647) return undefined;
    const timer = window.setTimeout(() => applyCouponCode(activeCouponCode, { openInfo: false, retry: true }), Math.max(0, delay));
    return () => window.clearTimeout(timer);
  }, [activeCouponCode, couponInfoData, applyCouponCode]);

  useEffect(() => {
    const partnerId = Number(partner?.id || store?.partnerId);
    if (!partnerId) {
      setHasDeliveryFreeCouponAvailable(false);
      return;
    }

    let cancelled = false;

    const loadDeliveryFreeCouponStatus = async () => {
      try {
        const data = await api.get(`/api/coupons/gallery-pools?partnerId=${partnerId}`);
        const cards = Array.isArray(data?.cards) ? data.cards : [];
        if (!cancelled) {
          setHasDeliveryFreeCouponAvailable(cards.some(isDeliveryFreeCouponData));
        }
      } catch (error) {
        if (!cancelled) setHasDeliveryFreeCouponAvailable(false);
      }
    };

    loadDeliveryFreeCouponStatus();

    return () => {
      cancelled = true;
    };
  }, [partner?.id, store?.partnerId]);

  const startCheckout = useCallback(async (paymentMode = "card", profileOverride = null, options = {}) => {
    if (checkoutInFlightRef.current || checkoutRedirectingRef.current) return;
    const resume = options.resume === true;
    if (recoveryRef.current && !(resume && recoveryRef.current.status === "open")) {
      setCartOpen(true);
      return;
    }
    let attempt;
    if (options?.choosePayment) {
      openPaymentMethodPicker();
      return;
    }
    checkoutInFlightRef.current = true;
    setDeliveryNeedsReview(false);
    setCheckoutResult(null);
    setCheckoutLoading(true);
    try {
      const selectedPaymentMethod = paymentMode === "klarna" ? "klarna" : paymentMode === "cash" ? "cash" : "card";
      const normalizedPaymentMode = paymentMode === "cash" ? "cash" : "card";
      const cashConfirmed = Boolean(options?.cashConfirmed);

      if (profileOverride?.preventDefault) {
        profileOverride = null;
      }

      let latestAvailability;
      try {
        latestAvailability = await refreshAvailability();
      } catch {
        track("checkout", "technical");
        setCheckoutMessage(sfText("No pudimos comprobar los horarios. Inténtalo de nuevo."));
        setCartOpen(true);
        return;
      }
      if (!sessionActiveRef.current) return;
      if (checkoutContextRef.current !== checkoutContextKey) {
        setCheckoutMessage(sfText("El pedido ha cambiado. Revisa la modalidad y el total antes de continuar."));
        setCartOpen(true);
        return;
      }
      if (serviceModeIssue) {
        setCheckoutMessage(serviceModeIssue);
        setCartOpen(true);
        return;
      }
      if (isStorePaused(latestAvailability)) {
        track("checkout", "service");
        setCheckoutMessage("");
        setCartOpen(true);
        return;
      }
      if (!latestAvailability?.acceptingOrders) {
        track("checkout", "service");
        setCheckoutMessage(latestAvailability?.status === "hours_missing"
          ? sfText("Esta tienda aún no tiene horarios disponibles. Conservamos tu carrito; no se puede pedir hasta que la tienda confirme sus horarios.")
          : sfText("La tienda ha cerrado los pedidos online temporalmente."));
        setCartOpen(true);
        return;
      }
      if (normalizedPaymentMode === "card" && Array.isArray(latestAvailability.paymentMethods) &&
          !latestAvailability.paymentMethods.includes(selectedPaymentMethod)) {
        track("checkout", "payment");
        setCheckoutMessage(sfText("Este método ya no está disponible. Elige otra opción de pago."));
        setCartOpen(true);
        return;
      }
      const validSchedule = Date.parse(scheduledAt) > Date.now() && latestAvailability.days.some((day) => day.slots.some((slot) => slot.scheduledFor === scheduledAt));
      if ((latestAvailability.requiresSchedule || scheduledAt) && !validSchedule) {
        if (resume) {
          setCheckoutMessage(sfText("La fecha ya no está disponible. Elige otra franja."));
          return;
        }
        setPendingScheduleCheckout({ mode: selectedPaymentMethod });
        setCheckoutProfileOpen(false);
        setCashConfirmationOpen(false);
        setPaymentMethodModalOpen(false);
        setCartOpen(false);
        setScheduleOpen(true);
        return;
      }
      const serviceMode = getStoreServiceMode(store, orderSelection);

      if (couponBlocksPayment || couponContextRef.current !== currentCouponKey) {
        setCheckoutMessage(couponNeedsValidation ? sfText("Espera mientras comprobamos tu descuento.") : sfText("Revisa el cupón o quítalo antes de continuar sin descuento."));
        setCartOpen(true);
        return;
      }
      if (cartBelowMinimumPayment) {
        setCheckoutMessage(sfText("El pedido mínimo en productos, sin portes, es {}. Faltan {}.", formatMoney(minimumPaymentAmount, currency), formatMoney(minimumPaymentMissing, currency)));
        setCartOpen(true);
        return;
      }

      if (normalizedPaymentMode === "cash" && !cashPaymentEnabled) {
        setCheckoutMessage(sfText("Esta tienda no tiene efectivo activo para pedidos online."));
        setCartOpen(true);
        return;
      }

      if (pendingReward) {
        setCheckoutMessage(sfText("Revisa el premio antes de pagar."));
        setCartOpen(true);
        return;
      }
      if (!cartCount || cartTotal <= 0) {
        setCheckoutMessage(sfText("Agrega productos al carrito antes de pagar."));
        return;
      }

      if (
        serviceMode === "delivery" &&
        !String(orderSelection?.deliveryAddress || orderSelection?.deliveryResolution?.formattedAddress || "").trim()
      ) {
        setCheckoutMessage(sfText("Confirma la dirección de entrega antes de pagar."));
        setCartOpen(true);
        return;
      }

      const basicProfile = hasBasicCustomerProfile(profileOverride, partner?.country)
        ? profileOverride
        : hasBasicCustomerProfile(savedCustomerProfile, partner?.country)
        ? savedCustomerProfile
        : null;

      if (!basicProfile && resume) {
        setCheckoutMessage(sfText("El pedido ha cambiado. Revisa la modalidad y el total antes de continuar."));
        return;
      }
      if (!basicProfile) {
        setCheckoutPaymentMode(selectedPaymentMethod);
        setPendingCashProfile(null);
        setCashConfirmationOpen(false);
        setCheckoutProfileForm((current) => ({
          name: current.name || "",
          phone: current.phone || repeatPhone,
        }));
        setCheckoutProfileOpen(true);
        setCartOpen(false);
        setCheckoutMessage("");
        return;
      }

      if (normalizedPaymentMode === "cash" && !cashConfirmed) {
        setCheckoutPaymentMode("cash");
        setPendingCashProfile(basicProfile);
        setCheckoutProfileOpen(false);
        setPaymentMethodModalOpen(false);
        setCartOpen(false);
        setCheckoutMessage("");
        setCashConfirmationOpen(true);
        return;
      }

      setCheckoutMessage("");
      const deliveryResolution = orderSelection?.deliveryResolution || {};
      const deliveryMethod = serviceMode === "delivery" ? "COURIER" : "PICKUP";
      const deliveryCoords = deliveryResolution?.coords || {};
      const deliveryAddress =
        serviceMode === "delivery"
          ? orderSelection?.deliveryAddress || deliveryResolution?.formattedAddress || ""
          : "";
      const deliveryAddressLine2 =
        serviceMode === "delivery" ? orderSelection?.deliveryAddressLine2 || "" : "";
      const checkoutProfile = {
        id: basicProfile.id || basicProfile.customerId || null,
        name: String(basicProfile.name || "").trim(),
        phone: storefrontPhone(basicProfile.phone, partner?.country),
        email: normalizeCheckoutEmailInput(basicProfile.email),
        address_1: [deliveryAddress, deliveryAddressLine2].filter(Boolean).join(", "),
      };
      attempt = await beginPayment(resume);
      if (!sessionActiveRef.current) return;
      if (!attempt) {
        await checkPayment();
        return;
      }
      const checkoutResponse = await api.post(resume ? "/api/checkout/session/resume" : "/api/checkout/session", {
        attemptKey: attempt.attemptKey,
        // A resume can only update an attempt enrolled at its creation.
        measureRecovery: Boolean((resume || studyActive) && studyAllowed(partner?.id)),
        ...(!resume ? { funnel: track("submit") } : {}),
        partnerId: Number(partner?.id || store?.partnerId),
        storeId: Number(store?.id),
        cart,
        total: cartTotal,
        currency,
        locale: storefrontLocale,
        paymentMode: normalizedPaymentMode,
        ...(normalizedPaymentMode === "card" ? { paymentMethod: selectedPaymentMethod } : {}),
        scheduledFor: scheduledAt || null,
        customer: checkoutProfile,
        delivery: {
          method: deliveryMethod,
          address: deliveryAddress,
          addressLine2: deliveryAddressLine2,
          lat: deliveryCoords?.lat,
          lng: deliveryCoords?.lng,
          ...(serviceMode === "delivery" && deliveryResolution.destinationProof
            ? { destinationProof: deliveryResolution.destinationProof } : {}),
          deliveryFee: deliveryCheckoutFee,
          distanceKm: deliveryResolution?.nearestStore?.distanceKm,
          manualReviewAccepted: confirmedDeliveryQuote?.manualReviewRequired === true,
        },
        frontendOrigin: window.location.origin,
        returnPath: window.location.pathname,
      });
      if (!sessionActiveRef.current) return;
      const checkoutData = checkoutResponse?.data || checkoutResponse || {};
      const checkoutUrl =
        checkoutData?.url ||
        checkoutData?.session?.url ||
        checkoutData?.checkout?.url ||
        checkoutData?.data?.url;

      if (checkoutUrl && normalizedPaymentMode === "card") {
        finishPayment(attempt, "redirect");
        try {
          const nextProfile = {
            id: checkoutData?.customerId || checkoutProfile.id || null,
            name: checkoutProfile.name,
            phone: checkoutProfile.phone,
            email: checkoutProfile.email,
          };
          window.localStorage.setItem(customerProfileStorageKey, JSON.stringify(nextProfile));
          setSavedCustomerProfile(nextProfile);
        } catch {
          setSavedCustomerProfile(checkoutProfile);
        }
        checkoutRedirectingRef.current = true;
        void postStorefrontPresence({
            partnerId: partner?.id || store?.partnerId,
            storeId: store?.id,
            state: "checkout",
          });
        setCheckoutProfileOpen(false);
        window.location.assign(checkoutUrl);
        return;
      }

      if (normalizedPaymentMode === "cash" && checkoutData?.orderCode) {
        rememberOrder(partner?.id || store?.partnerId, store?.id, checkoutData);
        finishPayment(attempt, "cash");
        const nextProfile = {
          id: checkoutData?.customerId || checkoutProfile.id || null,
          name: checkoutProfile.name,
          phone: checkoutProfile.phone,
          email: checkoutProfile.email,
        };
        try {
          window.localStorage.setItem(customerProfileStorageKey, JSON.stringify(nextProfile));
        } catch {
          // Profile persistence is non-critical for confirmed cash orders.
        }
        setSavedCustomerProfile(nextProfile);
        setCheckoutTrackingCode(checkoutData.orderCode);
        finishJourney(partner?.id || store?.partnerId);
        setCheckoutResult(checkoutData.awaitingAcceptance ? "waitingCash" : "cash");
        setCheckoutProfileOpen(false);
        setCashConfirmationOpen(false);
        setPendingCashProfile(null);
        const confirmation = checkoutData.awaitingAcceptance ? sfText("Esperando confirmación de la tienda") : sfText("Pedido confirmado. Pagarás en efectivo al recibir o recoger.");
        setCheckoutMessage(checkoutData.rewardTitle ? confirmation + " " + sfText("{} GRATIS", checkoutData.rewardTitle) : confirmation);
        setCart([]);
        try {
          window.localStorage.removeItem(cartDraftStorageKey);
        } catch {
          // Ignore storage cleanup failures.
        }
        setCartOpen(true);
        return;
      }

      track("submit", "payment");
      checkoutRedirectingRef.current = false;
      await checkPayment();
    } catch (err) {
      checkoutRedirectingRef.current = false;
      setCheckoutProfileOpen(false);
      setCashConfirmationOpen(false);
      if (!sessionActiveRef.current) return;
      const errorCode = err.response?.data?.error;
      if (attempt && (!errorCode || errorCode === "checkout_recheck" || err.response.status >= 500)) {
        await checkPayment();
        return;
      }
      if (!resume && attempt) finishPayment(attempt, "validation");
      const addressUnverified = errorCode === "delivery_unavailable" &&
        err.response?.data?.deliveryReason === "ADDRESS_NOT_VERIFIED";
      let reason = "technical";
      if (errorCode === "cart_price_changed") reason = "price_changed";
      else if (errorCode === "minimum_payment_not_met") reason = "minimum";
      else if (errorCode === "delivery_address_required" || addressUnverified) reason = "address";
      else if (errorCode === "delivery_outside_area") reason = "coverage";
      else if (errorCode === "delivery_method_not_allowed") reason = "service";
      else if (errorCode?.startsWith?.("coupon_")) reason = "coupon";
      else if (errorCode?.includes?.("schedule")) reason = "schedule";
      track("submit", reason);
      setDeliveryNeedsReview(["delivery_address_required", "delivery_outside_area", "delivery_unavailable"].includes(errorCode));
      const messages = {
        checkout_quote_changed: sfText("El pedido ha cambiado. Revisa la modalidad y el total antes de continuar."),
        stripe_not_configured: sfText("El pago online no está disponible en esta tienda."),
        payment_method_not_available: sfText("Este método ya no está disponible. Elige otra opción de pago."),
        store_closed: sfText("La tienda ha cerrado los pedidos online temporalmente."),
        store_hours_not_configured: sfText("Esta tienda aún no tiene horarios disponibles. Conservamos tu carrito; no se puede pedir hasta que la tienda confirme sus horarios."),
        schedule_required: sfText("Fuera del horario de servicio debes programar tu pedido."),
        schedule_invalid: sfText("La fecha ya no está disponible. Elige otra franja."),
        cash_payment_not_allowed: sfText("Esta tienda no tiene efectivo activo para pedidos online."),
        delivery_method_not_allowed: sfText("Esta tienda no tiene activo ese método de entrega."),
        delivery_address_required: sfText("Confirma la dirección de entrega antes de pagar."),
        delivery_outside_area: sfText("Esta dirección está fuera del área de reparto."),
        delivery_unavailable: addressUnverified
          ? sfText("Revisa la calle y la ciudad para localizar tu dirección.")
          : sfText("No pudimos comprobar la ruta. Vuelve a intentarlo. Tu carrito sigue guardado."),
        delivery_policy_changed: sfText("Las condiciones de reparto han cambiado. Vuelve a confirmar para revisar la tarifa actualizada."),
        delivery_price_changed: err.response?.data?.deliveryQuote?.manualReviewRequired
          ? sfText("No pudimos validar la ruta. Se aplicará la tarifa base y la tienda deberá confirmar el reparto contigo. Revisa el total antes de volver a confirmar.")
          : sfText("Hemos actualizado el coste del reparto. Revisa el total antes de volver a confirmar el pedido."),
        coupon_not_available: sfText("El cupón ya no está disponible. Quítalo y valida de nuevo."),
        coupon_not_applicable: sfText("El cupón ya no se aplica a este carrito."),
        coupon_reserved: sfText("El cupón está reservado en un pago pendiente. Vuelve a ese pago o espera a que caduque."),
        coupon_changed: sfText("Las condiciones del cupón cambiaron. Valídalo de nuevo."),
        coupon_not_stackable: sfText("Solo puedes usar un cupón por pedido."),
        coupon_customer_mismatch: sfText("Usa el teléfono que recibió este cupón de envío gratis o quita el cupón para continuar."),
        top_deal_not_available: sfText("Ese Top Deal ya no está disponible. Quítalo y vuelve a elegirlo."),
        top_deal_quantity_unavailable: sfText("Quedan {} unidades de ese Top Deal. Ajusta el carrito y vuelve a intentarlo.", err.response?.data?.remainingQuantity ?? 0),
        customer_profile_required: sfText("Revisa tu nombre y teléfono."),
        custom_build_missing_ingredients:
          sfText("Faltan ingredientes. Vuelve a preparar tu pizza."),
        invalid_ingredient_removals: sfText("Revisa los ingredientes que has elegido quitar de la pizza."),
        ingredient_removals_not_supported: sfText("Esta opción solo está disponible para pizzas enteras de carta. Revisa el carrito."),
        ingredient_removal_unavailable: sfText("La receta ha cambiado. Revisa las retiradas de ingredientes en el carrito antes de pagar."),
        ingredient_removal_extra_conflict: sfText("Un ingrediente no puede estar como extra y como retirado. Revisa el carrito."),
        cart_item_unavailable: sfText("Un producto o ingrediente de tu carrito ya no está disponible. Revisa el artículo señalado antes de volver a pagar."),
        cart_price_changed: sfText("El precio de un artículo ha cambiado. Elimínalo del carrito y vuelve a añadirlo con el precio actualizado."),
        cart_offer_unavailable: sfText("Una oferta del carrito ya no cumple sus condiciones. Revisa el artículo señalado y vuelve a añadirlo desde la carta."),
        cart_line_invalid: sfText("No podemos confirmar la composición de un artículo. Elimínalo del carrito y vuelve a añadirlo."),
        amount_too_low: sfText("El importe es demasiado bajo para procesar el pago."),
        minimum_payment_not_met: sfText("El pedido mínimo en productos, después de descuentos y sin portes, es {}.", formatMoney(
          err.response?.data?.minimumPaymentAmount || minimumPaymentAmount,
          currency
        )),
        stripe_session_url_missing: sfText("No pudimos abrir la página de pago. Inténtalo de nuevo."),
        database_unavailable: sfText("No pudimos conectar. Inténtalo de nuevo en unos segundos."),
        checkout_failed: sfText("No pudimos iniciar el pago. Inténtalo de nuevo."),
      };
      if (!resume && errorCode === "customer_profile_required") {
        // A stored customer reference may be stale. Let the buyer correct it before retrying.
        setSavedCustomerProfile(null);
        setPendingCashProfile(null);
        setCheckoutPaymentMode(paymentMode);
        setCheckoutProfileOpen(true);
        setCartOpen(false);
        setCheckoutMessage(messages.customer_profile_required);
        return;
      }
      if (err.response?.data?.availability) {
        ++availabilityRequestRef.current;
        setAvailability(err.response.data.availability);
        setAvailabilityError("");
        if (errorCode === "store_paused") {
          setCheckoutMessage("");
          setCartOpen(true);
          return;
        }
      }
      const quotedDelivery = err.response?.data?.deliveryQuote;
      if (errorCode === "delivery_price_changed" && quotedDelivery && Number.isFinite(Number(quotedDelivery.deliveryFee)) && Number(quotedDelivery.deliveryFee) >= 0) {
        setDeliveryQuoteUpdate({ key: deliverySelectionKey, quote: { ...quotedDelivery, deliveryFee: Number(quotedDelivery.deliveryFee) } });
      }
      if (errorCode === "delivery_policy_changed") setDeliveryQuoteUpdate(null);
      if (["cart_item_unavailable", "cart_price_changed", "cart_offer_unavailable", "cart_line_invalid"].includes(errorCode)) {
        const rejectedId = err.response?.data?.cartLineId;
        setCart(current => current.map((line, index) =>
          String(line.cartLineId || `line-${index}`) === rejectedId
            ? { ...line, availabilityRejected: true } : line));
        refreshMenu();
      }
      if (!resume && ["schedule_required", "schedule_invalid"].includes(errorCode)) {
        setPendingScheduleCheckout({ mode: paymentMode, invalid: errorCode === "schedule_invalid" });
        setCheckoutProfileOpen(false);
        setCashConfirmationOpen(false);
        setCartOpen(false);
        setScheduleOpen(true);
        return;
      }
      if (String(errorCode || "").startsWith("coupon_")) {
        const message = (storefrontLocale === "es" && err.response?.data?.message) || messages[errorCode] || sfText("Revisa el cupón antes de pagar.");
        setCouponStatus(message);
        setCouponInfoData(current => ({ ...current, valid: false, status: "error", message }));
      }
      setCheckoutMessage(messages[errorCode] || sfText("No pudimos iniciar el pago."));
      setCartOpen(true);
    } finally {
      checkoutInFlightRef.current = false;
      setCheckoutLoading(false);
    }
  }, [
    cart,
    pendingReward,
    beginPayment, checkPayment, finishPayment, recoveryRef, studyActive,
    cartDraftStorageKey,
    cartCount,
    cartTotal,
    cartBelowMinimumPayment,
    track,
    cashPaymentEnabled,
    customerProfileStorageKey,
    deliveryCheckoutFee,
    confirmedDeliveryQuote,
    deliverySelectionKey,
    minimumPaymentAmount,
    minimumPaymentMissing,
    couponBlocksPayment,
    couponNeedsValidation,
    currentCouponKey,
    checkoutContextKey,
    serviceModeIssue,
    orderSelection,
    currency,
    partner?.id,
    repeatPhone,
    partner?.country,
    scheduledAt,
    refreshAvailability,
    refreshMenu,
    openPaymentMethodPicker,
    savedCustomerProfile,
    store?.id,
    store?.partnerId,
    store?.pickupEnabled,
    store?.deliveryEnabled,
  ]);

  // Resume only from an explicit confirmation, with the updated checkout
  // context. Closing the picker or restoring a saved cart cannot start payment.
  useEffect(() => {
    const next = confirmedContinuation.current;
    if (!next || scheduleOpen) return;
    confirmedContinuation.current = null;
    if (scheduledAt === next.scheduledFor) startCheckout(next.mode);
  }, [scheduledAt, scheduleOpen, startCheckout]);

  const dismissSchedule = (remove = false) => {
    cartStudy.scheduleAction(remove ? "schedule_remove" : "schedule_cancel");
    if (remove) setScheduledAt(null);
    setScheduleOpen(false);
    setPendingScheduleCheckout(null);
    setCartOpen(true);
  };

  const confirmSchedule = scheduledFor => {
    cartStudy.scheduleAction("schedule_done");
    setScheduledAt(scheduledFor);
    setScheduleOpen(false);
    if (pendingScheduleCheckout) {
      confirmedContinuation.current = { ...pendingScheduleCheckout, scheduledFor };
      setPendingScheduleCheckout(null);
    }
  };

  const handleViewOrder = () => setCartOpen(true);

  const selectPaymentMethod = useCallback(
    (method) => {
      if (checkoutInFlightRef.current || checkoutRedirectingRef.current) return;
      if (!method?.ready) {
        track("methods", "payment");
        setCheckoutMessage(sfText("{} aún no está disponible.", method?.title || sfText("Este método")));
        return;
      }

      setPaymentMethodModalOpen(false);
      track("method_selected");
      setCheckoutPaymentMode(method.id);
      if (paymentMethodModalPurpose === "cart") {
        setCartOpen(true);
        return;
      }
      startCheckout(method.id);
    },
    [paymentMethodModalPurpose, startCheckout, track]
  );
  const confirmCashCheckout = useCallback(() => {
    startCheckout("cash", pendingCashProfile, { cashConfirmed: true });
  }, [pendingCashProfile, startCheckout]);

  const changeCashPaymentMethod = useCallback(() => {
    setCashConfirmationOpen(false);
    setPendingCashProfile(null);
    setCheckoutPaymentMode("card");
    setCheckoutMessage("");
    setCartOpen(true);
  }, []);

  const selectedCheckoutPaymentMode =
    cashPaymentEnabled && checkoutPaymentMode === "cash" ? "cash" :
    checkoutPaymentMode === "klarna" && onlinePaymentMethods.includes("klarna") ? "klarna" : "card";
  const cartCheckoutLabel =
    selectedCheckoutPaymentMode === "cash" ? sfText("Confirmar pedido") : selectedCheckoutPaymentMode === "klarna" ? sfText("Pagar con Klarna") : sfText("Pagar ahora");

  const cartProductSubtotal = useMemo(
    () => {
      const eligibleGross = cart
        .filter(isIncentiveEligibleCartLine)
        .reduce((sum, item) => sum + num(item.subtotal), 0);

      return Math.max(0, roundMoney(eligibleGross - couponDiscountTotal));
    },
    [cart, couponDiscountTotal]
  );
  const cartHasBoost = useMemo(
    () => cart.some((line) => line?.source === "queue_boost"),
    [cart]
  );
  const boostCurrency = currency;
  const bootsCurrentPosition = Number.isFinite(Number(bootsQueuePosition))
    ? Number(bootsQueuePosition)
    : null;
  const bootsPositionLabel =
    bootsCurrentPosition == null ? "--" : String(bootsCurrentPosition);
  const bootsOptions = useMemo(
    () =>
      Array.from(
        {
          length: Math.min(
            Number(boostSettings.maxOptions || DEFAULT_BOOST_SETTINGS.maxOptions),
            Math.max(bootsCurrentPosition || 0, 0)
          ),
        },
        (_, index) => {
          const targetPosition = index + 1;
          const jumps = Math.max((bootsCurrentPosition || 0) - targetPosition + 1, 0);

          return {
            targetPosition,
            jumps,
            amount: Math.round(jumps * Number(boostSettings.unitPrice || 0) * 100) / 100,
          };
        }
      ),
    [boostSettings.maxOptions, boostSettings.unitPrice, bootsCurrentPosition]
  );
  const selectedBootsOption =
    bootsOptions.find(
      (option) => String(option.targetPosition) === String(bootsTargetPosition)
    ) || bootsOptions[0];
  const selectedBootsJumpLabel = selectedBootsOption
    ? selectedBootsOption.jumps === 1
      ? sfText("1 puesto")
      : sfText("{} puestos", selectedBootsOption.jumps)
    : sfText("Sin salto");
  const selectedBootsTargetLabel = selectedBootsOption
    ? `#${selectedBootsOption.targetPosition}`
    : "--";
  const repeatPreviewLines = useMemo(
    () =>
      Array.isArray(repeatDraft?.items)
        ? repeatDraft.items.map((item, index) => normalizeCartLine(item, index))
        : [],
    [repeatDraft]
  );
  const repeatPreviewTotal = repeatPreviewLines.reduce(
    (sum, line) => sum + getCartLinePayableTotal(line),
    0
  );
  const repeatPreviewExtras = useMemo(
    () =>
      Array.isArray(repeatDraft?.extras)
        ? repeatDraft.extras.map((extra, index) => ({
            id: extra?.id ?? extra?.ingredientId ?? extra?.code ?? `repeat-extra-${index}`,
            name: extra?.name ?? extra?.label ?? extra?.ingredientName ?? "Extra",
            price: num(extra?.price ?? extra?.amount ?? extra?.subtotal),
          }))
        : [],
    [repeatDraft]
  );
  const repeatOrderSlots = useMemo(() => {
    const normalized = Array.isArray(repeatOptions) ? repeatOptions.slice(0, 3) : [];
    while (normalized.length < 3) normalized.push(null);
    return normalized;
  }, [repeatOptions]);
  const displayedIncentive = activeIncentive || nextIncentive;
  const incentiveTarget = useMemo(() => {
    if (!displayedIncentive) return 0;

    if (displayedIncentive.triggerMode === "FIXED") {
      return num(displayedIncentive.fixedAmount);
    }

    const percent = num(displayedIncentive.percentOverAvg);
    return roundMoney(storeAverageTicket * (1 + percent / 100));
  }, [displayedIncentive, storeAverageTicket]);
  const incentiveProgress = incentiveTarget > 0
    ? Math.min(cartProductSubtotal / incentiveTarget, 1)
    : 0;
  const incentiveRemaining = Math.max(incentiveTarget - cartProductSubtotal, 0);
  const incentiveUnlocked = activeIncentive && incentiveTarget > 0 && incentiveRemaining <= 0;
  const incentiveRewardName = activeIncentive?.rewardPizza?.name || sfText("tu recompensa");
  const incentiveRewardTitle = rewardTitle(incentiveRewardName, activeIncentive);
  const incentiveRewardLabel = sfText("{} GRATIS", incentiveRewardTitle);
  const incentiveRewardSize = activeIncentive?.rewardVariant.size;
  const incentiveRewardPrice = useMemo(() => {
    if (!incentiveRewardPizza) return 0;
    return priceForSize(incentiveRewardPizza.priceBySize, incentiveRewardSize);
  }, [incentiveRewardPizza, incentiveRewardSize]);
  const activeIncentiveTimeLeftMs = activeIncentive ? activeTimeLeft : null;
  const nextIncentiveStartsInMs = useMemo(
    () => getNextIncentiveStartsInMs(nextIncentive, incentiveNowMs),
    [nextIncentive, incentiveNowMs]
  );
  const schedule = useMemo(
    () => activeIncentive ? null : giftSchedule(nextIncentive, nextIncentiveStartsInMs),
    [activeIncentive, nextIncentive, nextIncentiveStartsInMs]
  );
  const incentiveCounterLabel = activeIncentive
    ? activeIncentiveTimeLeftMs == null
      ? sfText("Activo ahora")
      : sfText("Termina en {}", formatDurationMs(activeIncentiveTimeLeftMs))
    : nextIncentiveStartsInMs == null
    ? sfText("Sin horario")
    : sfText("Disponible en {}", formatDurationMs(nextIncentiveStartsInMs));
  const hasGridIncentiveBanner = Boolean(displayedIncentive && incentiveTarget > 0);
  const gridIncentiveRemainingLabel = formatMoney(incentiveRemaining, currency);
  const giftRemainingMs = activeIncentive ? activeIncentiveTimeLeftMs : nextIncentiveStartsInMs;
  const gridIncentiveTargetLabel = formatMoney(incentiveTarget, currency);
  const gridIncentiveCurrentLabel = formatMoney(cartProductSubtotal, currency);
  const giftInCart = Boolean(incentiveUnlocked && cartReward && !pendingReward);
  const giftHeadline = !activeIncentive
    ? sfText("¡Pronto, un regalo!")
    : giftInCart ? sfText("¡Regalo en tu carrito!")
    : incentiveUnlocked ? sfText("¡Has ganado un regalo!")
    : cartProductSubtotal > 0 ? sfText("¡Te faltan {}!", gridIncentiveRemainingLabel)
    : sfText("¡Llévate un regalo!");
  const giftOffer = sfText("{} gratis desde {}", activeIncentive ? incentiveRewardTitle : nextRewardName, gridIncentiveTargetLabel);
  const renderIncentiveBanner = (placement) => !hasGridIncentiveBanner ? (
    <GiftGuideButton placement={placement} onOpen={() => setGridIncentiveOpen(true)} />
  ) : (
    <IncentiveBanner
      placement={placement}
      headline={giftHeadline}
      product={activeIncentive ? incentiveRewardTitle : nextRewardName}
      threshold={gridIncentiveTargetLabel}
      detail={activeIncentive && cartProductSubtotal > 0 ? incentiveRewardLabel : giftOffer}
      schedule={schedule}
      upcoming={activeIncentive ? null : nextIncentive}
      countdown={incentiveCounterLabel}
      deadline={activeIncentiveTimeLeftMs == null ? null : incentiveNowMs + activeIncentiveTimeLeftMs}
      progress={incentiveProgress}
      unlocked={Boolean(incentiveUnlocked)}
      inCart={giftInCart}
      onOpen={() => setGridIncentiveOpen(true)}
    />
  );
  useEffect(() => {
    if (!partner?.id) return undefined;

    const currentCountdown = incentiveSnapshot
      ? activeTimeLeft
      : nextIncentiveStartsInMs;

    if (currentCountdown == null) return undefined;

    if (currentCountdown > 0) {
      incentiveZeroRefreshRef.current = false;
      return undefined;
    }

    if (incentiveZeroRefreshRef.current) return undefined;
    incentiveZeroRefreshRef.current = true;

    fetchIncentiveSnapshot(partner.id, store?.id);
    const retryId = window.setTimeout(() => {
      fetchIncentiveSnapshot(partner.id, store?.id);
    }, 2000);

    return () => {
      window.clearTimeout(retryId);
    };
  }, [
    incentiveSnapshot,
    activeTimeLeft,
    store?.id,
    fetchIncentiveSnapshot,
    nextIncentiveStartsInMs,
    partner?.id,
  ]);



  const earnedReward = useMemo(() => {
    if (!incentiveUnlocked) return null;
    return {
      cartLineId: 'incentive-' + activeIncentive.id,
      type: "INCENTIVE_REWARD", source: "incentive_reward",
      incentiveId: activeIncentive.id, rewardPizzaId: activeIncentive.rewardPizzaId,
      rewardVariantId: activeIncentive.rewardVariant.id, pizzaId: activeIncentive.rewardPizzaId,
      name: incentiveRewardName, category: incentiveRewardPizza.category || sfText("Incentivo"),
      size: incentiveRewardSize, sizeDescription: activeIncentive.rewardVariant.description,
      qty: 1, price: -incentiveRewardPrice, subtotal: -incentiveRewardPrice,
      extras: [], ingredients: [], allergens: [], image: incentiveRewardPizza.image || "",
    };
  }, [activeIncentive, incentiveUnlocked, incentiveRewardName, incentiveRewardPizza, incentiveRewardPrice, incentiveRewardSize]);

  useEffect(() => {
    setCart(current => {
      const previous = current.find(isIncentiveRewardCartLine);
      // Keep old/withdrawn rewards visible through refresh and failures. Replacing
      // an earned presentation always needs the customer's explicit choice.
      if (previous && !matchesReward(previous, activeIncentive)) return current;
      if (!earnedReward || dismissedRewardIncentiveIdsRef.current.has(activeIncentive.id)) {
        return previous ? current.filter(line => !isIncentiveRewardCartLine(line)) : current;
      }
      if (previous && ['size', 'sizeDescription', 'price', 'name', 'qty'].every(key => previous[key] === earnedReward[key])) return current;
      return [...current.filter(line => !isIncentiveRewardCartLine(line)), earnedReward];
    });
  }, [activeIncentive, earnedReward]);

  const loadRepeatOrder = async (event) => {
    event?.preventDefault();

    const phone = storefrontPhone(repeatPhone, partner?.country);
    if (!phone) {
      setRepeatMessage(sfText("Revisa el teléfono e incluye el prefijo internacional si corresponde."));
      return;
    }

    try {
      setRepeatLoading(true);
      setRepeatMessage("");
      setRepeatSearched(false);
      setRepeatPhone(phone);
      const params = new URLSearchParams({
        partnerId: String(partner?.id || ""),
        storeId: String(store?.id || ""),
        phone,
      });
      const receipts = readRepeatReceipts(partnerSlug, storeSlug);
      if (!receipts.length) {
        setRepeatOptions([]);
        setRepeatSearched(true);
        setRepeatMessage(sfText("Para proteger tus datos, aquí aparecen los pedidos pagados desde este navegador con el nuevo acceso seguro. Puedes hacer un pedido nuevo desde la carta."));
        return;
      }
      const data = await api.get(`/api/myorders/repeat/recent?${params.toString()}`, { headers: { "X-Volta-Receipts": JSON.stringify(receipts) } });
      const orders = Array.isArray(data?.orders) ? data.orders : [];
      const drafts = orders.map((item) => item?.cartDraft).filter(Boolean).slice(0, 3);

      setRepeatOptions(drafts);
      setRepeatDraft(null);
      setRepeatSearched(true);
      setRepeatMessage(
        drafts.length
          ? sfText("Elige uno de tus últimos pedidos para repetirlo.")
          : sfText("No encontramos pedidos anteriores para este teléfono.")
      );
    } catch (err) {
      console.error(err);
      setRepeatDraft(null);
      setRepeatOptions([]);
      setRepeatSearched(true);
      setRepeatMessage(
        getApiErrorMessage(err, sfText("No encontramos un pedido anterior para repetir."))
      );
    } finally {
      setRepeatLoading(false);
    }
  };

  const repeatFoundOrder = (draft = repeatDraft) => {
    const lines = Array.isArray(draft?.items)
      ? draft.items.map((item, index) => normalizeCartLine(item, index))
      : [];

    if (!draft || lines.length === 0) return;

    track("added");
    setCart(lines);
    try {
      window.localStorage.setItem(cartDraftStorageKey, JSON.stringify(draft));
    } catch {
      // The in-memory draft is enough if storage is unavailable.
    }
    if (hasBasicCustomerProfile(draft?.customerData, partner?.country)) {
      const repeatProfile = {
        id: draft.customerData.id || draft.customerId || null,
        name: String(draft.customerData.name || "").trim(),
        phone: storefrontPhone(draft.customerData.phone, partner?.country),
        email: normalizeCheckoutEmailInput(draft.customerData.email),
      };

      setSavedCustomerProfile(repeatProfile);
      setCheckoutProfileForm({
        name: repeatProfile.name,
        phone: repeatProfile.phone,
      });
      try {
        window.localStorage.setItem(customerProfileStorageKey, JSON.stringify(repeatProfile));
      } catch {
        // Current state is enough if storage is unavailable.
      }
    }
    setRepeatMessage(sfText("Pedido añadido al carrito."));
    setRepeatOpen(false);
  };

  const promoNeedsChoices = (promo) =>
    Array.isArray(promo?.items) && promo.items.some(isPromoCategoryItem);

  const openPromoPicker = useCallback((promo) => {
    if (!isPromoAvailable(promo, menu)) return;
    setPendingPromo(promo);
    setPromoPickerSelections({});
    setPromoPickerMessage("");
    setPromoPickerOpen(true);
  }, [menu]);

  // Opening a shared item only displays the existing picker. Never add to cart.
  const openedLink = useRef(null);
  useEffect(() => {
    const target = location.pathname + location.search;
    if (openedLink.current !== target) openedLink.current = null;
    if (!location.search || !portalReady || openedLink.current || partner?.slug !== partnerSlug ||
        store?.slug !== storeSlug || store?.partnerId !== partner?.id) return;
    const link = commercialRoute(new URL(target, window.location.origin));
    if (!link?.field) return;
    const id = Number(link.key);
    if (link.kind === "product") {
      const item = menuById.get(id);
      if (!item || item.available === false) return;
      openProductModal(item);
    } else if (link.kind === "promo") {
      const promo = visiblePromos.find(row => row.id === id);
      if (!promo) return;
      openPromoPicker(promo);
    } else if (link.kind === "incentive" && activeIncentive?.id === id) {
      setGridIncentiveOpen(true);
    } else return;
    openedLink.current = target;
  }, [location.pathname, location.search, portalReady, partner, partnerSlug, store, storeSlug,
    menuById, visiblePromos, activeIncentive, openProductModal, openPromoPicker]);

  const closePromoPicker = () => {
    setPromoPickerOpen(false);
    setPendingPromo(null);
    setPromoPickerSelections({});
    setPromoPickerMessage("");
  };

  const choosePromoOption = (choiceKey, item, maxChoices = 1) => {
    setPromoPickerSelections((current) => {
      const currentItems = Array.isArray(current[choiceKey]) ? current[choiceKey] : [];
      const exists = currentItems.some((selected) => Number(selected?.pizzaId) === Number(item?.pizzaId));
      const nextItems = exists
        ? currentItems.filter((selected) => Number(selected?.pizzaId) !== Number(item?.pizzaId))
        : currentItems.length >= maxChoices
          ? [...currentItems.slice(1), item]
          : [...currentItems, item];

      return {
        ...current,
        [choiceKey]: nextItems,
      };
    });
    setPromoPickerMessage("");
  };

  const addPromoLine = (promo, selections = {}) => {
    const promoId = Number(promo?.id);
    const totalPrice = roundMoney(num(promo?.totalPrice));
    if (!promoId || totalPrice <= 0 || !isPromoAvailable(promo, menu)) return;

    const promoItems = Array.isArray(promo.items)
      ? promo.items.map((item, index) => {
          if (isPromoCategoryItem(item)) {
            const choiceKey = getPromoChoiceKey(item, index);
            const selectedItems = Array.isArray(selections[choiceKey]) ? selections[choiceKey] : [];

            return selectedItems.map((selected) => ({
              promoItemType: "CHOICE",
              pizzaId: selected?.pizzaId ?? null,
              name: selected?.name || getPromoCategoryName(item),
              categoryId: selected?.categoryId ?? item?.categoryId ?? null,
              category: selected?.category || getPromoCategoryName(item),
              selectedFromCategory: getPromoCategoryName(item),
              size: item?.size || getDealSize(selected),
              quantity: 1,
            }));
          }

          return {
            promoItemType: "PRODUCT",
            pizzaId: item?.pizzaId ?? null,
            name: item?.name || sfText("Producto {}", index + 1),
            categoryId: item?.categoryId ?? null,
            category: item?.category || "",
            size: item?.size || getDealSize(findPromoMenuItem(item, menu)),
            quantity: getCartLineQty(item),
          };
        })
          .flat()
      : [];

    const line = {
      cartLineId: `promo-${promoId}-${Date.now()}`,
      type: "PROMO",
      source: "promo",
      promoId,
      name: promo.title || "Promo",
      category: "Promo",
      size: "",
      qty: 1,
      price: totalPrice,
      subtotal: totalPrice,
      promoItems,
      extras: [],
      ingredients: [],
      allergens: [],
      image: promo.image || "",
    };

    track("added");
    setCart((current) => [...current, line]);
    setLastAddedLineId(line.cartLineId);
  };

  const handlePromoAdd = (promo) => {
    if (!isPromoAvailable(promo, menu)) return;
    if (promoNeedsChoices(promo)) {
      openPromoPicker(promo);
      return;
    }

    addPromoLine(promo);
  };

  const confirmPromoPicker = () => {
    if (!pendingPromo) return;
    if (!isPromoAvailable(pendingPromo, menu)) {
      closePromoPicker();
      return;
    }
    const missingChoice = (pendingPromo.items || []).find(
      (item, index) =>
        isPromoCategoryItem(item) &&
        (promoPickerSelections[getPromoChoiceKey(item, index)] || [])
          .filter(selected => getPromoCategoryOptions(item, menu).some(option => option.pizzaId === selected.pizzaId))
          .length !== getPromoRequiredChoiceCount(item)
    );

    if (missingChoice) {
      setPromoPickerMessage(sfText("Elige {} de {} para completar la promoción.", getPromoRequiredChoiceCount(missingChoice), getPromoCategoryName(missingChoice)));
      return;
    }

    addPromoLine(pendingPromo, promoPickerSelections);
    closePromoPicker();
  };

  const activateBoots = () => {
    if (!selectedBootsOption) return;
    if (cartHasBoost) {
      setBootsMessage(sfText("Quita el Boost del carrito para elegir otro."));
      return;
    }

    const boostLine = {
      cartLineId: `queue-boost-${store?.id || "store"}`,
      type: "queue_boost",
      source: "queue_boost",
      name: "Boost de emergencia",
      category: "Boost",
      size: sfText("Posición #{}", selectedBootsOption.targetPosition),
      qty: 1,
      price: selectedBootsOption.amount,
      subtotal: selectedBootsOption.amount,
      image: "",
      boost: {
        currentPosition: bootsCurrentPosition,
        targetPosition: selectedBootsOption.targetPosition,
        positionsToJump: selectedBootsOption.jumps,
        unitPrice: Number(boostSettings.unitPrice || 0),
        voltaSharePercent: Number(boostSettings.voltaSharePercent || 25),
        partnerSharePercent: Number(boostSettings.partnerSharePercent || 75),
        amount: selectedBootsOption.amount,
        currency: boostCurrency,
      },
    };

    setCart((current) => [...current, boostLine]);
    setBootsMessage(sfText("Boost añadido al carrito. Se cobrará al finalizar la compra."));
    setBootsOpen(false);
  };

  const renderTrendingBadge = (item) => {
    if (!hasTrendingPolicy(item)) return null;

    const rank = Number(item.trend?.rank || 0) || 1;

    return (
      <div className="lsf-trendingRank">
        <span>#{rank}</span>
        <strong>Trending</strong>
      </div>
    );
  };

  const renderTrendingKpis = (item) => {
    if (!hasTrendingPolicy(item)) return null;

    const trend = item.trend || {};
    const soldTotal = Number(trend.soldAllTime || 0);

    return (
      <div className="lsf-trendingRibbon" aria-label={sfText("Demanda trending")}>
        <span className="lsf-trendingDemand">
          <strong>{soldTotal}</strong>
          <span>{sfText("vendidos")}</span>
        </span>
      </div>
    );
  };

  const renderOfferRibbon = (label, prefix = sfText("Termina en:"), variant = "deal") => {
    if (!label) return null;

    return (
      <div className={`lsf-offerRibbon lsf-offerRibbon--${variant}`}>
        <span>{prefix}</span>
        <strong>{label}</strong>
      </div>
    );
  };

  const renderClearanceRibbon = (item, className = "lsf-offerRibbon lsf-offerRibbon--deal") =>
    isClearanceLine(item) ? <div className={`${className} lsf-clearanceRibbon`}><span className="lsf-clearanceRibbonText">{sfText("Liquidación")}</span></div> : null;

  const renderCategoryDealCountdown = (item) => {
    if (isClearanceLine(item)) return renderClearanceRibbon(item, "lsf-categoryDealCountdown");
    const label = hasTopDealPolicy(item)
      ? formatOfferCountdown(item.directDiscount, incentiveNowMs)
      : "";

    if (!label) return null;

    return (
      <div className="lsf-categoryDealCountdown">
        <span>{sfText("Termina en:")}</span>
        <strong>{label}</strong>
      </div>
    );
  };

  const renderProductOfferOverlay = (item, baseSize, { showTrustMeta = false } = {}) => {
    const availabilityPill = renderTopDealAvailabilityPill(item);

    return (
      <div className={`lsf-card__overlay ${showTrustMeta ? "lsf-card__overlay--trust" : ""}`}>
        <div className="lsf-card__ticker">
          <div className="lsf-card__name">
            {item.name}
          </div>
        </div>
        {showTrustMeta && renderProductApprovalMeta(item)}
        {availabilityPill ? (
          <div className="lsf-card__dealMeta">
            <CardSizePrice currency={currency} item={item} fallbackSize={baseSize} renderPrice={(size, showSize) => renderTopDealPrice(item, size, false, showSize, currency)}/>
            {availabilityPill}
          </div>
        ) : (
          <div className="lsf-card__price">
            <CardSizePrice currency={currency} item={item} fallbackSize={baseSize} renderPrice={(size, showSize) => hasTrendingPolicy(item)
              ? renderTrendingPrice(item, size, false, showSize, currency)
              : renderStorefrontPrice(item, size, showSize, currency)}/>
          </div>
        )}
        {showTrustMeta && renderProductBuyMessage(item)}
      </div>
    );
  };

  const renderProductTags = (item) => {
    // Offer labels take priority on cards; the product detail keeps every notice.
    if (hasTopDealPolicy(item) || hasTrendingPolicy(item)) return null;
    return <ProductNoticeBadge tags={item?.productTags} />;
  };

  const renderProductCard = (item, context = "feed") => (
    <ProductCard key={item.pizzaId} item={item} onOpen={openProductModal} context={context}>
      {renderDirectDiscountBadge(item, currency)}
      {renderTrendingBadge(item)}
      {context === "category"
        ? renderClearanceRibbon(item) || renderTrendingKpis(item) || renderOfferRibbon(
            hasTopDealPolicy(item) ? formatOfferCountdown(item.directDiscount, incentiveNowMs) : "",
            sfText("Termina en:"),
            "deal"
          )
        : renderTrendingKpis(item) || renderCategoryDealCountdown(item)}
      {renderProductTags(item)}
      {renderProductOfferOverlay(item, getFeedDisplaySize(item), {
        showTrustMeta: shouldShowProductTrustMeta(item),
      })}
    </ProductCard>
  );

  const renderTopDealCard = (item) => {
    const baseSize = getDealSize(item);
    const discountSticker = getTopDealStickerLabel(item, baseSize);
    const countdownLabel = formatOfferCountdown(item.directDiscount, incentiveNowMs);
    return (
      <div key={item.pizzaId} className="lsf-topDealItem" role="listitem">
        <ProductCard item={item} onOpen={openProductModal} context="deal">
          <span className="lsf-topDealBadge">Top Deal</span>
          {renderTrendingBadge(item)}
          {renderClearanceRibbon(item) || renderTrendingKpis(item) || renderOfferRibbon(countdownLabel, sfText("Termina en:"), "deal")}
          {discountSticker && (
            <span className="lsf-topDealDiscountSticker">
              <strong>{discountSticker}</strong>
              <small>{sfText("Dto.")}</small>
            </span>
          )}
          <div className="lsf-card__overlay lsf-card__overlay--deal">
            <div className="lsf-card__ticker">
              <div className="lsf-card__name">
                {item.name}
              </div>
            </div>
            <div className="lsf-card__dealMeta">
              <CardSizePrice currency={currency} item={item} fallbackSize={baseSize} renderPrice={(size, showSize) => renderTopDealPrice(item, size, false, showSize, currency)}/>
              {renderTopDealAvailabilityPill(item)}
            </div>
          </div>
        </ProductCard>
      </div>
    );
  };

  const explicitOrderMode = String(orderSelection?.serviceMode || "").toLowerCase();
  const directDeliveryGateRequired =
    !storePaused && storeAllowsDelivery(store) &&
    !storeAllowsPickup(store) &&
    explicitOrderMode !== "delivery";
  // A payment return is not a new visit. The customer may start another cart without reloading.
  const viewingProduct = productModalOpen || halfModalOpen || customModalOpen || promoPickerOpen;
  const paymentReturn = new URLSearchParams(location.search).get("payment") === "success";
  const visibleStore = Boolean(store && portalReady && !error &&
    (viewingProduct || (checkoutConfirmed ? cart.length > 0 : !paymentReturn)));
  useFunnelStep(track, "terms", visibleStore && !termsAccepted);
  const measuring = visibleStore && termsAccepted;
  const cartBlock = storePaused || availability?.acceptingOrders === false || serviceModeIssue ? "service" :
    cartBelowMinimumPayment ? "minimum" : couponBlocksPayment && !couponNeedsValidation ? "coupon" : null;
  const scheduleButtonVisible = !storePaused && isStorefrontButtonVisible("scheduleOrder");
  const catalogStep = directDeliveryGateRequired ? "destination" : "menu";
  useCatalogStep(catalog, catalogStep, measuring, serviceContext);
  const cartStudy = useCartStudy(catalog, {
    measuring, cartOpen, cartBlock, viewingProduct,
    suggestionOpen: cartOpen && productModalOpen, suggestionsVisible: suggestions.length > 0,
    minimum: orderMinimum, hasItems: cartCount > 0, validatingCoupon: couponNeedsValidation,
    scheduleOpen, scheduleError: Boolean(availabilityError),
    scheduleContext: scheduleOpen && (cartOpen || pendingScheduleCheckout)
      ? (scheduledAt ? "cart_edit" : "cart_first") : null,
  });
  useFunnelStep(track, "methods", measuring && paymentMethodModalOpen);
  useFunnelStep(track, "contact", measuring && checkoutProfileOpen);
  useFunnelStep(track, "review", measuring && cashConfirmationOpen);

  // The catalog stays mounted under the dialogs. Only explicit dismissals return
  // to it. Adding an item or advancing checkout must keep its own last step.
  const dismissToCatalog = (close, action = "return_product") => () => {
    close();
    if (measuring && !checkoutLoading) track(catalogStep, null, catalogStep === "menu" ? action : catalogStep);
  };
  const cancelProduct = cartOpen ? closeProductModal : dismissToCatalog(closeProductModal);
  const cancelPromo = dismissToCatalog(closePromoPicker);
  const cancelHalf = dismissToCatalog(() => setHalfModalOpen(false));
  const cancelCustom = dismissToCatalog(() => setCustomModalOpen(false));
  const leaveCart = dismissToCatalog(() => setCartOpen(false), "return_cart");
  const leaveContact = dismissToCatalog(() => setCheckoutProfileOpen(false), "return_contact");

  if (error) {
    return (
      <div className="sf-error">
        <div className="sf-errorCard">{error}</div>
      </div>
    );
  }

  if (!store || !portalReady) {
    return (
      <OrderPortalTransition
        title={sfText("Cargando tienda")}
        eyebrow={sfText("Abriendo tienda")}
        mode="store"
        partnerName={orderSelection?.storeName || orderSelection?.partnerName || storeSlug}
      />
    );
  }

  const canSwitchMode = !availabilityError && serviceOptions(store, availability).showModes;
  const renderStoreInfoTicker = ({ compact = false } = {}) => {
    if (storePaused) return null;
    const serviceMode = getStoreServiceMode(store, orderSelection);
    const destination = serviceMode === "delivery"
      ? [orderSelection?.deliveryAddress || orderSelection?.deliveryResolution?.formattedAddress || sfText("Dirección pendiente"), orderSelection?.deliveryAddressLine2].filter(Boolean).join(", ")
      : [orderSelection?.storeName || store.storeName || storeSlug, store.address, store.city].filter(Boolean).join(", ");

    return (
      <DeliveryMethodSelector
        compact={compact}
        serviceMode={serviceMode}
        destination={destination}
        scheduledLabel={scheduledOrderLabel}
        onChange={changeOrderMode}
      />
    );
  };

  // eslint-disable-next-line no-unused-vars
  const renderScheduleButton = () =>
    scheduleButtonVisible ? (
      <button
        type="button"
        className={`lsf-schedulebtn ${scheduledOrderLabel ? "has-schedule" : ""}`}
        onClick={() => setScheduleOpen(true)}
        title={scheduledOrderLabel || sfText("Programar pedido")}
      >
        <span className="lsf-schedulebtn__icon" aria-hidden="true">â±</span>
        <span className="lsf-schedulebtn__text">{scheduledOrderLabel || sfText("Programar")}</span>
      </button>
    ) : null;

  // eslint-disable-next-line no-unused-vars
  const renderCartButton = () => (
    <button
      type="button"
      className={`lsf-cartbtn ${cartCount > 0 ? "is-active" : ""}`}
      onClick={() => setCartOpen(true)}
      aria-label={sfText("Abrir carrito")}
    >
      <span className="lsf-cartbtn__icon" aria-hidden="true">
        <svg viewBox="0 0 64 64" focusable="false">
          <path d="M8 9h9.2l5.5 28.2c.8 4.1 4.4 7 8.6 7h17.8c3.9 0 7.4-2.5 8.5-6.3l5.4-18.1c.8-2.7-1.2-5.4-4-5.4H22.4l-1.2-6.1C20.8 6.4 19.2 5 17.3 5H8a4 4 0 0 0 0 8Z" />
          <path d="M29 58a6 6 0 1 0 0-12 6 6 0 0 0 0 12Zm22 0a6 6 0 1 0 0-12 6 6 0 0 0 0 12Z" />
        </svg>
      </span>
      <span className="lsf-cartbtn__count">{cartCount}</span>
      <span className="lsf-cartbtn__total">{formatMoney(cartTotal, currency)}</span>
    </button>
  );

  const renderScheduleButtonSafe = () =>
    scheduleButtonVisible ? (
      <button
        type="button"
        className={`lsf-schedulebtn ${scheduledOrderLabel ? "has-schedule" : ""}`}
        onClick={() => setScheduleOpen(true)}
        title={scheduledOrderLabel || sfText("Programar pedido")}
      >
        <span className="lsf-schedulebtn__icon" aria-hidden="true">{"\u23F1"}</span>
        <span className="lsf-schedulebtn__text">{scheduledOrderLabel || sfText("Programar")}</span>
      </button>
    ) : null;

  const renderCartButtonSafe = () => (
    <button
      type="button"
      className={`lsf-cartbtn ${cartCount > 0 ? "is-active" : ""}`}
      onClick={() => setCartOpen(true)}
      aria-label={sfText("Abrir carrito")}
    >
      <span className="lsf-cartbtn__icon" aria-hidden="true">
        <svg viewBox="0 0 64 64" focusable="false">
          <path d="M8 9h9.2l5.5 28.2c.8 4.1 4.4 7 8.6 7h17.8c3.9 0 7.4-2.5 8.5-6.3l5.4-18.1c.8-2.7-1.2-5.4-4-5.4H22.4l-1.2-6.1C20.8 6.4 19.2 5 17.3 5H8a4 4 0 0 0 0 8Z" />
          <path d="M29 58a6 6 0 1 0 0-12 6 6 0 0 0 0 12Zm22 0a6 6 0 1 0 0-12 6 6 0 0 0 0 12Z" />
        </svg>
      </span>
      <span className="lsf-cartbtn__count">{cartCount}</span>
      <span className="lsf-cartbtn__total">{formatMoney(cartTotal, currency)}</span>
    </button>
  );

  const renderCallButtonSafe = () =>
    isStorefrontButtonVisible("call") ? (
      <button
        type="button"
        className="lsf-callbtn"
        onClick={() => {
          if (phoneHref) window.location.href = phoneHref;
        }}
        disabled={!phoneHref}
        aria-label={sfText("Llamar al restaurante")}
        title={phoneHref ? sfText("Llamar al restaurante") : sfText("Teléfono no disponible")}
      >
        <span className="lsf-callbtn__icon" aria-hidden="true">
          <svg viewBox="0 0 64 64" focusable="false">
            <path d="M22.3 8.5c2.1-1.1 4.7-.4 6 1.6l5.2 8.1c1.2 1.8 1 4.2-.4 5.8l-3.4 3.8c2.6 5.1 6.8 9.3 11.9 11.9l3.8-3.4c1.6-1.4 4-1.6 5.8-.4l8.1 5.2c2 1.3 2.7 3.9 1.6 6l-3 5.7c-1.1 2.1-3.4 3.4-5.8 3.1C28.5 53.2 10.8 35.5 8.1 11.9c-.3-2.4 1-4.7 3.1-5.8l5.7-3Z" />
          </svg>
        </span>
      </button>
    ) : null;


  const renderCatalogCouponButton = () => isStorefrontButtonVisible("coupons") && (
    <button type="button"
      className={`sf-catalogCoupon ${isCommercialMode ? "sf-couponEntryBtn" : `sf-offersBtn sf-lsfOfferBtn ${offerVariant.className}`} ${hasDeliveryFreeCouponAvailable ? "has-delivery-free" : ""}`}
      aria-label={hasDeliveryFreeCouponAvailable ? sfText("Cupones y envío gratis") : sfText("Cupones")}
      onClick={() => navigate(`/${partnerSlug}/coupons`, { state: { returnToStorePath: `/${partnerSlug}/${storeSlug}` } })}>
      <span className={isCommercialMode ? "sf-couponEntryBtn__label" : "sf-offersBtnLabel"}>
        {hasDeliveryFreeCouponAvailable ? <><span>{sfText("CUPONES")}</span><span>{sfText("ENVÍO GRATIS")}</span></> : sfText("CUPONES")}
      </span>
    </button>
  );

  const renderCatalogTools = () => <CatalogTools
    showCoupons={isStorefrontButtonVisible("coupons")}
    freeDelivery={hasDeliveryFreeCouponAvailable}
    showCustomPizza={isStorefrontButtonVisible("customPizza")}
    showHalfAndHalf={isStorefrontButtonVisible("halfAndHalf")}>
    {isStorefrontButtonVisible("coupons") && <button type="button" onClick={() => navigate(`/${partnerSlug}/coupons`, { state: { returnToStorePath: `/${partnerSlug}/${storeSlug}` } })}>{hasDeliveryFreeCouponAvailable ? sfText("Cupones · Envío gratis") : sfText("Cupones")}</button>}
    {isStorefrontButtonVisible("halfAndHalf") && <button type="button" onClick={openHalfModal}>{sfText("Mitad y mitad")}</button>}
    {isStorefrontButtonVisible("customPizza") && <button type="button" onClick={openCustomModal}>{sfText("Arma tu pizza")}</button>}
    {scheduleButtonVisible && <button type="button" onClick={() => setScheduleOpen(true)}>{sfText("Programar pedido")}</button>}
    {isStorefrontButtonVisible("call") && phoneHref && <a href={phoneHref}>{sfText("Llamar al restaurante")}</a>}
  </CatalogTools>;

  return (
    <div
      ref={catalogRootRef}
      data-search-open={catalogSearchOpen || undefined}
      lang={storefrontLocale}
      className={`sf-shell sf-catalog sf-shell--mode-${storefrontMode} ${STOREFRONT_MODE_THEMES[storefrontMode] ? "sf-shell--mode-commercial-light" : ""} ${gridFocusMode ? "is-grid-focused" : ""}`}
      style={themeStyle}
    >
      {directDeliveryGateRequired && (
        <div className="sf-modalOverlay sf-serviceGateOverlay">
          <div className="sf-modalCard sf-serviceGateModal">
            <span>{sfText("Solo reparto")}</span>
            <h3>{sfText("Esta pizzería solo ofrece reparto")}</h3>
            <RecentOrders partnerId={partner?.id || store.partnerId} storeId={store.id} />
            <p>{sfText("Confirma tu dirección para comprobar el reparto antes de ver la carta.")}</p>
            <div className="sf-serviceGateActions">
              <button
                type="button"
                className="sf-secondaryBtn"
                onClick={() => navigate(`/${partnerSlug}`)}
              >
                {sfText("Cancelar")}
              </button>
              <button
                type="button"
                className="sf-primaryBtn"
                onClick={() =>
                  navigate(`/${partnerSlug}/order`, {
                    state: {
                      orderTrail: "delivery-only-store",
                      partnerName: partner?.name || store?.partnerName || store?.storeName,
                      storeName: store?.storeName,
                      currentStoreSlug: storeSlug,
                      startServiceMode: "delivery",
                    },
                  })
                }
              >
                {sfText("Continuar")}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="sf-wrap sf-menu">
        {!directDeliveryGateRequired && <RecentOrders partnerId={partner?.id || store.partnerId} storeId={store.id} />}
        {immediateServiceAvailable ? (
          scheduledOrderLabel && <span className="sf-availabilityNotice__schedule" role="status">{scheduledOrderLabel}</span>
        ) : (
          <StoreAvailabilityNotice availability={availability} error={availabilityError}
            scheduledLabel={scheduledOrderLabel}
            onRetry={() => refreshAvailability().catch(() => {})} />
        )}
        <div role="status" aria-live="polite" aria-atomic="true" className={lastAddedLine || visibleCouponNotice ? "sf-cartAdditionNotice" : undefined}>
          {visibleCouponNotice && <>
            <span>
              <strong>{visibleCouponNotice.title}</strong>
              {visibleCouponNotice.detail && <span>{visibleCouponNotice.detail}</span>}
              {!showViewOrder && minimumHint && <span>{minimumHint}</span>}
            </span>
            <button type="button" onClick={() => setCouponNotice(null)} aria-label={sfText("Cerrar")}>×</button>
          </>}
          {lastAddedLine && <>
            <span>
              <strong>{sfText("Añadido al pedido")}</strong>
              <span>{getCartLineQty(lastAddedLine)} × {lastAddedLine.name} · {formatMoney(lastAddedLine.subtotal, currency)}</span>
              {!showViewOrder && minimumHint && <span>{minimumHint}</span>}
            </span>
            <button type="button" onClick={() => setLastAddedLineId(null)} aria-label={sfText("Cerrar confirmación de producto añadido")}>×</button>
          </>}
        </div>
        <section className="sf-storeHeader sf-storeHeader--desktop">

          <div className="lsf-top__actions">
            {renderStoreInfoTicker()}
            {scheduleButtonVisible && (
              <button
                type="button"
                className={`lsf-schedulebtn ${scheduledOrderLabel ? "has-schedule" : ""}`}
                onClick={() => setScheduleOpen(true)}
                title={scheduledOrderLabel || sfText("Programar pedido")}
              >
                <span className="lsf-schedulebtn__icon" aria-hidden="true">⏱</span>
                <span className="lsf-schedulebtn__text">{scheduledOrderLabel || sfText("Programar")}</span>
              </button>
            )}

            <button
              type="button"
              className={`lsf-cartbtn ${cartCount > 0 ? "is-active" : ""}`}
              onClick={() => setCartOpen(true)}
              aria-label={sfText("Abrir carrito")}
            >
              <span className="lsf-cartbtn__icon" aria-hidden="true">
                <svg viewBox="0 0 64 64" focusable="false">
                  <path d="M8 9h9.2l5.5 28.2c.8 4.1 4.4 7 8.6 7h17.8c3.9 0 7.4-2.5 8.5-6.3l5.4-18.1c.8-2.7-1.2-5.4-4-5.4H22.4l-1.2-6.1C20.8 6.4 19.2 5 17.3 5H8a4 4 0 0 0 0 8Z" />
                  <path d="M29 58a6 6 0 1 0 0-12 6 6 0 0 0 0 12Zm22 0a6 6 0 1 0 0-12 6 6 0 0 0 0 12Z" />
                </svg>
              </span>
              <span className="lsf-cartbtn__count">{cartCount}</span>
              <span className="lsf-cartbtn__total">{formatMoney(cartTotal, currency)}</span>
            </button>
            {renderCallButtonSafe()}
          </div>
        </section>

        <section
          ref={lsfSurfaceRef}
          className={`sf-lsfSurface lsf-wrapper lsf-mobile ${lsfSurfaceStickySuspended ? "is-sticky-suspended" : ""}`}
        >
          <div className="sf-lsfNavCeiling">
            <div className="sf-catalogMobileToolbar has-gift">
              {renderStoreInfoTicker({ compact: true })}
              {renderIncentiveBanner("mobile")}
              <button type="button" className="sf-catalogSearchToggle" aria-label={sfText("Buscar productos")} aria-expanded={catalogSearchOpen} onClick={toggleCatalogSearch}><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m16 16 5 5" stroke="currentColor" strokeWidth="2" /></svg></button>
              {renderCartButtonSafe()}
              {renderCatalogTools()}
            </div>
            {!gridFocusMode && catalogSearchOpen ? <CatalogSearch value={search} onChange={updateCatalogSearch} onClose={closeCatalogSearch} resultCount={baseFilteredMenu.length} autoFocus /> : <>

            <div className="sf-lsfMobileHeader">
              <div className="sf-lsfMobileInfo">
                {renderStoreInfoTicker()}
              </div>

              <div className="sf-lsfMobileHeaderActions">
                {renderScheduleButtonSafe()}
                {renderCartButtonSafe()}
                {renderCallButtonSafe()}
              </div>
            </div>

            <div className="sf-lsfActionSearchLine">
              {renderCatalogCouponButton()}
              <div className="sf-catalogBuildActions">
              {isStorefrontButtonVisible("halfAndHalf") && (
                <button
                  type="button"
                  className={`lsf-buildmode ${halfModalOpen ? "is-active" : ""}`}
                  onClick={openHalfModal}
                >
                  {sfText("Mitad / Mitad")}
                </button>
              )}
              {isStorefrontButtonVisible("customPizza") && (
                <button
                  type="button"
                  className={`lsf-buildmode ${customModalOpen ? "is-active" : ""}`}
                  onClick={openCustomModal}
                >
                  {sfText("Arma tu pizza")}
                </button>
              )}

              </div>
              <div className="sf-lsfSearchCluster">
                <button type="button" className="sf-catalogSearchLaunch" aria-label={sfText("Buscar productos")} aria-expanded={catalogSearchOpen} onClick={toggleCatalogSearch}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg>
                  <span>{sfText("Buscar productos o ingredientes…")}</span>
                </button>

                {!isCommercialMode && isStorefrontButtonVisible("repeatOrder") && (
                  <button
                    type="button"
                    className={`sf-repeatOrderBtn ${cartCount > 0 ? "has-draft" : ""}`}
                    onClick={() => setRepeatOpen(true)}
                    aria-label={sfText("Repetir pedido anterior")}
                    title={sfText("Repetir pedido anterior")}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        d="M8 7H5v-3M5.6 7A7.2 7.2 0 1 1 4.9 14"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M9 12h6M12 9v6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="sf-repeatOrderBtn__mark" aria-hidden="true">R</span>
                    <span className="sf-repeatOrderBtn__label">{sfText("Repetir pedido")}</span>
                  </button>
                )}
              </div>
            </div>

            {renderIncentiveBanner("desktop")}

            <CatalogNavigation offers={commercialTabs} categories={categoryTabs} activeId={activeTab} onSelect={selectCategoryTab} />
            </>}
          </div>
        </section>

       

        <section className="sf-engineCard sf-engineCard--lsf" aria-label={gridFocusMode ? sfText("Vitrina ampliada") : sfText("Productos")}>
          {gridFocusMode && <header className="sf-catalogFocusHeader">
            <div className="sf-catalogFocusToolbar">
              <button type="button" className="sf-catalogExit" onClick={() => setGridFocusMode(false)}>{sfText("← Volver")}</button>
              <CatalogFocusCategory offers={commercialTabs} categories={categoryTabs} activeId={activeTab} onSelect={selectCategoryTab} resultCount={gridContext.count} searching={isProductSearchActive} />
              {renderCartButtonSafe()}
              <button type="button" className="sf-catalogSearchToggle" aria-label={sfText("Buscar productos")} aria-expanded={catalogSearchOpen} onClick={toggleCatalogSearch}><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m16 16 5 5" stroke="currentColor" strokeWidth="2" /></svg></button>
            </div>
            {catalogSearchOpen && <CatalogSearch value={search} onChange={updateCatalogSearch} onClose={closeCatalogSearch} resultCount={baseFilteredMenu.length} autoFocus />}
          </header>}
          <CatalogSwipeHint
            active={gridFocusMode && portalReady && !catalogSearchOpen && !lsfSurfaceStickySuspended && !gridIncentiveOpen && tabs.length > 1}
            categoryId={activeTab}
          />
          <div ref={gridStageRef} className="sf-engineGridStage sf-engineGridStage--lsf" {...catalogSwipe}>
            {!gridFocusMode && !catalogSearchOpen && <div className="sf-catalogContext">
              <strong>{gridContext.label}</strong>
              <span>{gridContext.count} {gridContext.count === 1 ? sfText("producto") : sfText("productos")}</span>
              {canExpandCatalog && <button type="button" className="sf-catalogExpand" aria-label={sfText("Ampliar vitrina")} onClick={() => setGridFocusMode(true)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 3H3v5M16 3h5v5M21 16v5h-5M3 16v5h5" /></svg>{sfText("Ampliar")}</button>}
            </div>}
            {isProductSearchActive ? (
              baseFilteredMenu.length === 0 ? (
                <div className="sf-engineEmptyState">
                  <strong>{sfText("Sin resultados")}</strong>
                  <p>{sfText("Prueba con otro nombre o ingrediente.")}</p>
                </div>
              ) : (
                <div className="lsf-searchResultsStage">
                  <div className="lsf-grid-wrap">
                    <div className="lsf-grid lsf-grid--searchResults" role="list">
                      {baseFilteredMenu.map((item) => renderProductCard(item))}
                    </div>
                  </div>
                </div>
              )
            ) : activeTab === TOP_DEAL_TAB ? (
              filteredTopDeals.length === 0 ? (
                <div className="sf-engineEmptyState">
                  <strong>Top Deal</strong>
                  <p>{sfText("No hay descuentos para esta búsqueda.")}</p>
                </div>
              ) : (
                <div className="lsf-grid-wrap">
                  <div className="lsf-grid lsf-grid--topDeals" role="list">
                    {filteredTopDeals.map((item) => renderTopDealCard(item))}
                  </div>
                </div>
              )
            ) : activeTab === PROMOS_TAB ? (
              filteredPromos.length === 0 ? (
                <div className="sf-engineEmptyState">
                  <strong>Promos</strong>
                  <p>{sfText("No hay promociones para esta búsqueda.")}</p>
                </div>
              ) : (
                <div className="lsf-grid-wrap">
                  <div className="lsf-grid lsf-grid--promos" role="list">
                    {filteredPromos.map((promo) => {
                      const promoDiscountPercent = getPromoDiscountPercent(promo, menuCatalog);
                      const promoCountdown = formatOfferCountdown(promo, incentiveNowMs);

                      return (
                        <div
                          key={promo.id}
                          className="lsf-card lsf-card--promo"
                          onClick={() => openPromoPicker(promo)}
                          role="listitem"
                        >
                          <div className="lsf-flip__inner">
                            <div className="lsf-flip__front">
                              <div className={`lsf-card__image lsf-promoImage ${promo.image ? "has-image" : ""}`}>
                                {promo.image ? (
                                  <img src={promo.image} alt={promo.title} />
                                ) : (
                                  <div className="lsf-card__img is-placeholder">
                                    <span>Promo</span>
                                  </div>
                                )}
                              </div>

                              <button type="button" className="sf-promoDetailsTarget" aria-haspopup="dialog"
                                aria-label={sfText("Ver promo {}", promo.title)} />
                              <span className="lsf-promoBadge">Promo</span>
                              {promoDiscountPercent > 0 && (
                                <span className="lsf-topDealDiscountSticker lsf-promoDiscountSticker">
                                  <strong>-{promoDiscountPercent}%</strong>
                                  <small>{sfText("Dto.")}</small>
                                </span>
                              )}
                              {renderOfferRibbon(promoCountdown, sfText("Termina en:"), "promo")}

                              <button
                                type="button"
                                className="lsf-card__addbtn"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  handlePromoAdd(promo);
                                }}
                                aria-label={sfText("Elegir promo {}", promo.title)}
                              >
                                <CartPlusIcon />
                              </button>

                              <div className="lsf-card__overlay">
                                <div className="lsf-card__ticker">
                                  <div className="lsf-card__name">
                                    {promo.title}
                                  </div>
                                </div>
                                {renderPromoPrice(promo, menuCatalog, false, currency)}
                              </div>
                            </div>

                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )
            ) : activeTab === TRENDING_TAB ? (
              filteredTrending.length === 0 ? (
                <div className="sf-engineEmptyState">
                  <strong>Trending</strong>
                  <p>{sfText("No hay pizzas en tendencia para esta búsqueda.")}</p>
                </div>
              ) : (
                <div className="lsf-grid-wrap">
                  <div className="lsf-grid lsf-grid--trending" role="list">
                    {filteredTrending.map((item) => renderProductCard(item))}
                  </div>
                </div>
              )
            ) : activeTab === UPCOMING_TAB ? (
              filteredUpcoming.length === 0 ? (
                <div className="sf-engineEmptyState">
                  <strong>{sfText("Próximos")}</strong>
                  <p>{sfText("No hay lanzamientos para esta búsqueda.")}</p>
                </div>
              ) : (
                <div className="lsf-grid-wrap">
                  <div className="lsf-grid lsf-grid--upcoming" role="list">
                    {filteredUpcoming.map((item) => {
                      const upcomingFlipId = `upcoming-${item.pizzaId}`;
                      const flipped = flippedId === upcomingFlipId;
                      const image = item.image || "";
                      const baseSize = getFeedDisplaySize(item);
                      const { line } = buildPizzaLine(item);

                      return (
                        <div
                          key={item.pizzaId}
                          className={`lsf-card lsf-card--upcoming lsf-flip ${flipped ? "is-flipped" : ""}`}
                          onClick={() =>
                            setFlippedId((current) =>
                              current === upcomingFlipId ? null : upcomingFlipId
                            )
                          }
                          role="listitem"
                        >
                          <div className="lsf-flip__inner">
                            <div className="lsf-flip__front">
                              <div className="lsf-card__image lsf-upcomingImage">
                                {image ? (
                                  <img src={image} alt={item.name} />
                                ) : (
                                  <div className="lsf-card__img is-placeholder">
                                    <span>{sfText("Próximo")}</span>
                                  </div>
                                )}
                              </div>

                              <span className="lsf-upcomingBadge">{sfText("Próximo")}</span>
                              {renderDirectDiscountBadge(item, currency)}
                              {renderOfferRibbon(
                                formatLaunchCountdown(item.launchAt, now),
                                sfText("Comienza en:"),
                                "upcoming"
                              )}

                              <button
                                type="button"
                                className="lsf-card__addbtn lsf-card__addbtn--disabled"
                                onClick={(event) => event.stopPropagation()}
                                disabled
                                aria-label={sfText("{} aún no disponible", item.name)}
                              >
                                <CartPlusIcon />
                              </button>

                              {renderProductOfferOverlay(item, baseSize)}
                            </div>

                            <div className="lsf-flip__back">
                              <div className="lsf-flip-desc lsf-upcomingFlipDesc">
                                <div className="lsf-flip-title">{sfText("Lanzamiento")}</div>
                                <div className="lsf-flip-line">
                                  {formatLaunchDate(item.launchAt)}
                                </div>
                                <div className="lsf-flip-closer">{line}</div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )
            ) : visibleMenu.length === 0 ? (
              <div className="sf-engineEmptyState">
                <strong>{activeTabLabel}</strong>
                <p>{sfText("No hay productos en esta pestaña.")}</p>
              </div>
            ) : (
              <div className="lsf-grid-wrap">
                <div className="lsf-grid" role="list">
                  {visibleMenu.map((item) => renderProductCard(item, "category"))}
                </div>
              </div>
            )}
          </div>
        </section>
        {funnelControl}
      </div>

      <div className="sf-stickyFooterShell" style={themeStyle}>
        {showViewOrder && (
          <div className="sf-catalogPayRow">
            <ViewOrderButton count={cartCount} total={formatMoney(cartTotal, currency)}
              onClick={handleViewOrder} busy={checkoutLoading} minimumHint={minimumHint} />
          </div>
        )}
        <div className="sf-stickyFooter">
          {isCommercialMode ? (
            <>
              {scheduleButtonVisible && (
                <button
                  type="button"
                  className={`sf-footerNavItem sf-footerNavItem--schedule ${
                    scheduledOrderLabel ? "is-active" : ""
                  }`}
                  onClick={() => setScheduleOpen(true)}
                  aria-label={scheduledOrderLabel || sfText("Programar pedido")}
                  title={scheduledOrderLabel || sfText("Programar pedido")}
                >
                  <span className="sf-footerNavIcon" aria-hidden="true"><FooterClockIcon /></span>
                  <span className="sf-footerNavLabel sf-footerNavLabel--ticker">
                    <span>{sfText("Programar")}</span>
                    <span>{sfText("Pedido")}</span>
                  </span>
                </button>
              )}

              {isStorefrontButtonVisible("reservations") && (
                <button
                  type="button"
                  className="sf-footerNavItem sf-footerNavItem--reservation"
                  onClick={() => setReservationOpen(true)}
                  disabled={!reservationEnabled}
                  aria-label={sfText("Reservar mesa")}
                  title={reservationEnabled ? sfText("Reservar mesa") : sfText("Reservas no disponibles")}
                >
                  <span className="sf-footerNavIcon" aria-hidden="true"><FooterCalendarIcon /></span>
                  <span className="sf-footerNavLabel sf-footerNavLabel--ticker">
                    <span>{sfText("Reservas")}</span>
                    <span>{sfText("Activas")}</span>
                  </span>
                </button>
              )}

              {isStorefrontButtonVisible("repeatOrder") && (
                <button
                  type="button"
                  className={`sf-footerNavItem sf-footerNavItem--repeat ${cartCount > 0 ? "has-draft" : ""}`}
                  onClick={() => setRepeatOpen(true)}
                  aria-label={sfText("Repetir pedido anterior")}
                  title={sfText("Repetir pedido anterior")}
                >
                  <span
                    className={`sf-repeatOrderBtn sf-footerRepeatVisual ${
                      cartCount > 0 ? "has-draft" : ""
                    }`}
                    aria-hidden="true"
                  >
                    <span className="sf-repeatOrderBtn__mark" aria-hidden="true">R</span>
                  </span>
                </button>
              )}

              {isStorefrontButtonVisible("couponCode") && (
                <button
                  type="button"
                  className="sf-footerNavItem sf-footerNavItem--coupons"
                  aria-label={sfText("Cupones: introducir o validar código")}
                  aria-description={couponFeedback?.label}
                  aria-haspopup="dialog"
                  aria-expanded={couponInfoOpen}
                  onClick={() => setCouponInfoOpen(true)}
                >
                  <span className="sf-footerNavIcon" aria-hidden="true">
                    <FooterPercentIcon />
                  </span>
                  <span className="sf-footerNavLabel">
                    {couponFeedback?.label || sfText("Cupones")}
                  </span>
                </button>
              )}

              {isStorefrontButtonVisible("boost") && (
                <button
                  type="button"
                  className="sf-footerStatus sf-footerStatus--boots sf-footerNavItem sf-footerNavItem--boost"
                  onClick={() => setBootsOpen(true)}
                  disabled={boostSettings.active === false}
                >
                  <span className="sf-boostQueueMini" aria-hidden="true">
                    <span>Pos</span>
                    <strong>{bootsPositionLabel}</strong>
                  </span>
                  <span className="sf-bootsCounter" aria-label={sfText("Posición {} en espera", bootsPositionLabel)}>
                    <span>POS</span>
                    <strong>{bootsPositionLabel}</strong>
                  </span>
                  <span className="sf-bootsTicker" aria-label={sfText("Boost para avanzar en la cola")}>
                    <span className="sf-bootsTickerTrack">
                      <span>Boost UP</span>
                      <span>{sfText("Subir cola")}</span>
                      <span>{sfText("Prioridad")}</span>
                    </span>
                  </span>
                  <span className="sf-bootsMobileTicker sf-footerNavLabel" aria-hidden="true">
                    <span>Boost Up</span>
                    <span>{sfText("Conseguir")}</span>
                  </span>
                </button>
              )}
            </>
          ) : (
            <>
          {scheduleButtonVisible && (
            <button
              type="button"
              className={`sf-engineBottomBtn sf-engineBottomBtn--scheduleDock ${
                scheduledOrderLabel ? "has-schedule" : ""
              }`}
              onClick={() => setScheduleOpen(true)}
              aria-label={scheduledOrderLabel || sfText("Programar pedido")}
              title={scheduledOrderLabel || sfText("Programar pedido")}
            >
              <span className="lsf-schedulebtn__icon" aria-hidden="true">{"\u23F1"}</span>
              <small className="sf-footerMiniTicker" aria-hidden="true">
                <span>{scheduledOrderLabel || sfText("Horario")}</span>
                <span>{sfText("Pedido")}</span>
              </small>
            </button>
          )}

          {isStorefrontButtonVisible("reservations") && (
            <button
              type="button"
              className="sf-engineBottomBtn sf-engineBottomBtn--reservation"
              onClick={() => setReservationOpen(true)}
              disabled={!reservationEnabled}
            >
              <span>{sfText("Reservas")}</span>
              <small className="sf-footerMiniTicker" aria-hidden="true">
                <span>{sfText("Reserva")}</span>
                <span>{sfText("Mesa")}</span>
              </small>
            </button>
          )}

          {isStorefrontButtonVisible("couponCode") && (
            <form
              className={`sf-couponDock ${couponCode.trim() ? "has-code" : ""}`}
              onSubmit={validateCouponCode}
              onClick={(event) => {
                if (!couponCode.trim()) return;
                if (couponLoading) return;
                if (event.target.closest("input, button")) return;
                event.currentTarget.requestSubmit?.();
              }}
            >
              <span className="sf-couponDockIcon">%</span>
              <input
                type="text"
                value={couponCode}
                onChange={(event) => {
                  editCouponCode(event.target.value);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    resetMobileInputViewport(event.currentTarget);
                    event.currentTarget.form?.requestSubmit?.();
                  }
                }}
                placeholder={sfText("Código del cupón")}
              />
              <button type="submit" disabled={couponLoading || couponCode.trim().length === 0}>
                {couponLoading ? "..." : sfText("Validar")}
              </button>
              <span
                className={`sf-couponDockTicker ${
                  couponApplied ? "is-applied" : couponCode.trim() ? "is-ready" : ""
                }`}
                aria-live="polite"
              >
                <span>
                  {couponFeedback?.label || (couponCode.trim() ? sfText("Validar") : sfText("Cupones"))}
                </span>
                <span>
                  {couponApplied ? sfText("Aplicado") : couponSaved ? sfText("Guardado")
                    : couponCode.trim() ? sfText("Validar")
                    : hasDeliveryFreeCouponAvailable ? sfText("Envío gratis aquí") : sfText("Aquí")}
                </span>
              </span>
              {couponStatus && <small>{couponStatus}</small>}
            </form>
          )}

          {isStorefrontButtonVisible("boost") && (
            <button
              type="button"
              className="sf-footerStatus sf-footerStatus--boots"
              onClick={() => setBootsOpen(true)}
              disabled={boostSettings.active === false}
            >
              <span className="sf-bootsCounter" aria-label={sfText("Posición {} en espera", bootsPositionLabel)}>
                <span>POS</span>
                <strong>{bootsPositionLabel}</strong>
              </span>
              <span className="sf-bootsTicker" aria-label={sfText("Boost para avanzar en la cola")}>
                <span className="sf-bootsTickerTrack">
                  <span>Boost UP</span>
                  <span>{sfText("Subir cola")}</span>
                  <span>{sfText("Prioridad")}</span>
                </span>
              </span>
              <span className="sf-bootsMobileTicker" aria-hidden="true">
                <span>POS {bootsPositionLabel}</span>
                <span>BOOST UP</span>
              </span>
            </button>
          )}
            </>
          )}
        </div>
      </div>

      {productModalOpen && (
        <div className="sf-modalOverlay" onClick={cancelProduct}>
          <div
            className="sf-modalCard sf-productModal sf-standardProductModal"
            role="dialog" aria-modal="true" aria-label={selectedProduct?.name || sfText("Producto")}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sf-cartModalHead">
              <div>
                <span>{sfText("Producto")}</span>
                <h3>{selectedProduct?.name || "Pizza"}</h3>
                {activeCouponCode && hasTopDealPolicy(selectedProduct) && (
                  <p>{sfText("Este producto ya tiene descuento. El cupón se aplicará a los productos sin oferta de tu carrito.")}</p>
                )}
              </div>
              <button
                type="button"
                className="sf-modalCloseBtn"
                onClick={cancelProduct}
                autoFocus={cartOpen}
                aria-label={sfText("Cerrar")}
              >
                x
              </button>
            </div>

            {selectedProduct && (
              <div className="sf-productPicker">
                <div className="sf-productPickerHero">
                  {selectedProduct.image ? (
                    <img src={selectedProduct.image} alt={selectedProduct.name} />
                  ) : (
                    <div className="sf-productPickerPlaceholder">Pizza</div>
                  )}
                </div>

                {hasTopDealPolicy(selectedProduct) && (
                  <div className={`sf-directDiscountNotice ${isClearanceLine(selectedProduct) ? "sf-directDiscountNotice--clearance" : ""}`}>
                    <strong>{isClearanceLine(selectedProduct) ? sfText("Liquidación") : getDirectDiscountLabel(selectedProduct.directDiscount, currency)}</strong>
                    {isClearanceLine(selectedProduct) && <small>{sfText("Recogida sin pedido mínimo")}</small>}
                    {isClearanceLine(selectedProduct) && formatOfferCountdown(selectedProduct.directDiscount, incentiveNowMs) && <small>{sfText("Termina en:")} {formatOfferCountdown(selectedProduct.directDiscount, incentiveNowMs)}</small>}
                    {selectedTopDealRemainingQty != null && (
                      <small>{isClearanceLine(selectedProduct)
                        ? `${selectedProductMaxQty} ${selectedProductMaxQty === 1 ? sfText("unidad disponible") : sfText("unidades disponibles")}`
                        : sfText("{} disponibles para agregar", selectedProductMaxQty)}</small>
                    )}
                  </div>
                )}

                <div className="sf-productPickerDesc">
                  {(() => {
                    const { line, closer } = buildPizzaLine(selectedProduct);
                    return (
                      <>
                        <strong>{sfText("Tu crush sin filtro")}</strong>
                        <span>{line} {closer}</span>
                      </>
                    );
                  })()}
                </div>

                {hasRandomSelectionIngredients(selectedProduct) && (
                  <div className="sf-randomSelectionNotice">
                    {sfText("Ingredientes elegidos al azar. Si tienes alergias, consulta antes de pedir.")}
                  </div>
                )}

                {renderAllergenNotice(selectedPurchaseAllergens)}
                {renderProductTagNotice(selectedProduct.productTags)}

                <div className="sf-productPickerRow">
                  <span>{sfText("Cantidad")}</span>
                  <div className="sf-qtyControl">
                    <button
                      type="button"
                      onClick={decProductQty}
                      disabled={Number(productSelection.qty || 1) <= 1}
                    >
                      -
                    </button>
                    <strong>{productSelection.qty}</strong>
                    <button
                      type="button"
                      onClick={incProductQty}
                      disabled={Number(productSelection.qty || 1) >= selectedProductMaxQty}
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="sf-productPickerRow sf-productPickerRow--stack">
                  <span>{sfText("Tamaño")}</span>
                  <div className="sf-sizeOptions">
                    {selectedProductSizes.map((size) => {
                      const active = productSelection.size === size;
                      const detail = sizeDescription(selectedProduct, size);
                      const price = priceForSize(selectedProduct.priceBySize, size);
                      const originalPrice = getOriginalPriceForSize(selectedProduct, size);

                      return (
                        <button
                          key={size}
                          type="button"
                          className={`sf-sizeChip ${active ? "is-active" : ""}`}
                          onClick={() =>
                            setProductSelection((current) => ({
                              ...current,
                              size,
                            }))
                          }
                        >
                          <span>{size}</span>
                          {originalPrice > price && price > 0 && (
                            <em className="sf-sizeChipOldPrice">{formatMoney(originalPrice, currency)}</em>
                          )}
                          <strong>{formatMoney(price, currency)}</strong>
                          <SizeDetail text={detail} />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {supportsIngredientRemovals(selectedProduct) && (
                  <IngredientRemovalPicker key={selectedProduct.pizzaId} options={removableIngredients}
                    selected={selectedRemovals} extras={selectedExtras} disabled={!productSelection.size}
                    onChange={(removedIngredients) => setProductSelection((current) => ({ ...current, removedIngredients }))} />
                )}
                <div className={`sf-productPickerRow sf-productPickerRow--stack sf-productPickerRow--extras ${productExtrasOpen ? "is-open" : ""}`}>
                  <button
                    type="button"
                    className="sf-extrasToggle"
                    onClick={() => setProductExtrasOpen((current) => !current)}
                    disabled={extrasLoading || sortedExtras.length === 0}
                    aria-expanded={productExtrasOpen}
                  >
                    <span className="sf-extrasToggleText">
                      <strong>{sfText("Extras")}</strong>
                      <small>
                        {extrasLoading
                          ? sfText("Cargando...")
                          : sortedExtras.length
                          ? selectedExtrasLabel
                          : sfText("No hay extras disponibles")}
                      </small>
                    </span>
                    <span className="sf-extrasToggleIcon" aria-hidden="true" />
                  </button>
                  {productExtrasOpen && sortedExtras.length > 0 && (
                    <div className="sf-extrasList">
                      {visibleExtras.map((extra) => {
                        const checked = Boolean(productSelection.extras[extra.ingredientId]);
                        const price = priceForExtraSize(extra, productSelection.size);

                        return (
                          <label key={extra.ingredientId} className="sf-extraItem">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={selectedRemovals.some((item) => item.ingredientId === Number(extra.ingredientId))}
                              onChange={() => toggleProductExtra(extra.ingredientId)}
                            />
                            <span>{extra.name || extra.ingredientName}
                              {selectedRemovals.some((item) => item.ingredientId === Number(extra.ingredientId)) && <small>{sfText("Marcado para quitar")}</small>}
                            </span>
                            <strong>+{formatMoney(price, currency)}</strong>
                          </label>
                        );
                      })}

                      {sortedExtras.length > 3 && (
                        <button
                          type="button"
                          className="sf-showMoreBtn"
                          onClick={() => setShowAllExtras((current) => !current)}
                        >
                          {showAllExtras
                            ? sfText("Mostrar menos")
                            : sfText("Mostrar {} más", sortedExtras.length - 3)}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {selectedProduct && (
              <div className="sf-productPickerActions">
                <button
                  type="button"
                  className="sf-secondaryBtn"
                  onClick={cancelProduct}
                >
                  {cartOpen ? sfText("Volver al carrito") : sfText("Volver al menú")}
                </button>
                <button
                  type="button"
                  className="sf-primaryBtn"
                  disabled={!productModalReady}
                  onClick={addProductLine}
                >
                  {selectedProductMaxQty <= 0
                    ? sfText("Sin unidades disponibles")
                    : productModalReady
                    ? sfText("Añadir · {}", formatMoney(selectedLineTotal, currency))
                    : selectedProductSizes.length ? sfText("Elige un tamaño") : sfText("Sin tamaños disponibles")}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {promoPickerOpen && pendingPromo && (
        <div className="sf-modalOverlay" onClick={cancelPromo}>
          <div
            className="sf-modalCard sf-promoPickerModal"
            role="dialog" aria-modal="true" aria-labelledby="sf-promo-title"
            onKeyDown={event => {
              if (event.key === "Escape") { event.stopPropagation(); cancelPromo(); }
              if (event.key === "Tab") {
                const controls = event.currentTarget.querySelectorAll("button:not(:disabled)");
                const first = controls[0], last = controls[controls.length - 1];
                if (document.activeElement === (event.shiftKey ? first : last)) {
                  event.preventDefault();
                  (event.shiftKey ? last : first).focus();
                }
              }
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sf-cartModalHead">
              <div>
                <span>Promo{(pendingPromo.activeFrom || pendingPromo.expiresAt) &&
                  " · " + (pendingPromo.activeFrom && pendingPromo.expiresAt
                    ? [formatPromoDate(pendingPromo.activeFrom), formatPromoDate(pendingPromo.expiresAt)].join(" – ")
                    : pendingPromo.expiresAt ? sfText("Hasta {}",formatPromoDate(pendingPromo.expiresAt))
                    : sfText("Desde {}",formatPromoDate(pendingPromo.activeFrom)))}</span>
                <h3 id="sf-promo-title">{pendingPromo.title || sfText("Elige tu promo")}</h3>
              </div>
              <button ref={promoCloseRef}
                type="button"
                className="sf-modalCloseBtn"
                onClick={cancelPromo}
                aria-label={sfText("Cerrar")}
              >
                x
              </button>
            </div>

            <div className="sf-promoPickerBody">
              {pendingPromo.description && <p className="sf-promoDescription">{pendingPromo.description}</p>}
              {pendingPromo.items?.length > 1 && pendingPromo.items.some(isPromoCategoryItem) && (
                <div className="sf-promoSummary">
                  <strong>{sfText("Contenido")}</strong>
                  {pendingPromo.items.map(item => getPromoItemLabel(item, menuById)).join("  ·  ")}
                </div>
              )}
              {(pendingPromo.items || []).map((item, index) => {
                if (!isPromoCategoryItem(item)) {
                  return (
                    <div key={`fixed-${item.pizzaId || item.name || index}`} className="sf-promoFixedLine">
                      <strong>{item.name}</strong>
                      <span>{item.quantity || 1}x{item.size ? ` ${sizeLabel(item, menuById)}` : ""}</span>
                    </div>
                  );
                }

                const choiceKey = getPromoChoiceKey(item, index);
                const options = getPromoCategoryOptions(item, menuCatalog);
                const requiredCount = getPromoRequiredChoiceCount(item);
                const selectedItems = Array.isArray(promoPickerSelections[choiceKey])
                  ? promoPickerSelections[choiceKey]
                  : [];
                const selectedIds = new Set(selectedItems.map((selected) => Number(selected?.pizzaId)));

                return (
                  <section key={choiceKey} className="sf-promoChoiceGroup">
                    <div className="sf-promoChoiceHead">
                      <strong>{sfText("Elige")} {requiredCount} {sfText("de")} {getPromoCategoryName(item)}</strong>
                      <span>{selectedItems.length}/{requiredCount}{item.size ? ` - ${item.size}` : ""}</span>
                    </div>

                    {options.length ? (
                      <div className="sf-promoChoiceGrid">
                        {options.map((option) => {
                          const active = selectedIds.has(Number(option.pizzaId));
                          const size = item.size || getDealSize(option);

                          return (
                            <button
                              key={option.pizzaId}
                              type="button"
                              className={`sf-promoChoiceOption ${active ? "is-selected" : ""}`}
                              aria-pressed={active}
                              onClick={() => choosePromoOption(choiceKey, option, requiredCount)}
                            >
                              <span className="sf-promoChoiceImage">
                                {option.image ? (
                                  <img src={option.image} alt={option.name} />
                                ) : (
                                  <span>{String(option.name || "P").slice(0, 1)}</span>
                                )}
                              </span>
                              <span>
                                <strong>{option.name}</strong>
                                <small>{sizeLabel({ ...option, size }, menuById) || option.category || sfText("Producto")}</small>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="sf-promoChoiceEmpty">
                        {sfText("No hay productos en esta categoría.")}
                      </div>
                    )}
                  </section>
                );
              })}

            </div>

            <div className="sf-productPickerActions">
              {promoPickerMessage && (
                <div className="sf-reservationMessage is-error" role="alert">{promoPickerMessage}</div>
              )}
              <button type="button" className="sf-secondaryBtn" onClick={cancelPromo}>
                {sfText("Volver al menú")}
              </button>
              <button type="button" className="sf-primaryBtn" onClick={confirmPromoPicker}>
                {sfText("Añadir ·")} {formatMoney(num(pendingPromo.totalPrice), currency)}
              </button>
            </div>
          </div>
        </div>
      )}

      {cartOpen && !productModalOpen && !scheduleOpen && (
        <div className="sf-modalOverlay" onClick={leaveCart}>
          <div
            className="sf-modalCard sf-cartModal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sf-cartModalHead">
              <div>
                <span>{cart.length === 0 && checkoutConfirmed ? (awaitingStore ? sfText("Pedido") : sfText("Pedido confirmado")) : sfText("Carrito")}</span>
                <h3>
                  {cart.length === 0 && checkoutConfirmed
                    ? checkoutResult === "waitingCash" ? sfText("Efectivo pendiente") : checkoutResult === "cash"
                      ? sfText("Pedido confirmado")
                      : sfText("Pago recibido")
                    : cart.length === 0 && checkoutMessage ? sfText("Revisa tu pedido") : `${formatMoney(cartTotal, currency)}`}
                </h3>
              </div>
              <button
                type="button"
                className="sf-modalCloseBtn"
                onClick={leaveCart}
                aria-label={sfText("Cerrar")}
              >
                x
              </button>
            </div>

            {storePaused && !checkoutConfirmed && (
              <StoreAvailabilityNotice availability={availability} />
            )}
            {checkoutMessage && (
              <div role="status" ref={deliveryAlertRef} tabIndex={deliveryNeedsReview ? -1 : undefined} className={`sf-reservationMessage ${
                checkoutConfirmed
                  ? "is-success"
                  : checkoutResult === "rejected"
                  ? "is-error"
                  : ""
              }`}>
                {checkoutMessage}
                {!storePaused && deliveryNeedsReview && (
                  <div className="sf-deliveryReviewActions">
                    <button type="button" className="sf-secondaryBtn" disabled={checkoutLoading}
                      onClick={() => changeOrderMode({ startServiceMode: "delivery", reviewDelivery: true })}>
                      {sfText("Revisar dirección de entrega")}
                    </button>
                    {canSwitchMode && (
                      <button type="button" className="sf-secondaryBtn" disabled={checkoutLoading}
                        onClick={() => changeOrderMode({ startServiceMode: "pickup", reviewDelivery: true })}>{sfText("Cambiar a recogida")}</button>
                    )}
                  </div>
                )}
                {checkoutTrackingCode && (
                  <Link to={`/seguimiento/${checkoutTrackingCode}`} className="sf-trackingInlineLink">
                    {sfText("Ver seguimiento")}
                  </Link>
                )}
              </div>
            )}
            {cart.length > 0 && confirmedDeliveryQuote?.manualReviewRequired && (
              <div className="sf-reservationMessage" role="status">{sfText("Reparto pendiente de confirmación por la tienda. El total incluye la tarifa base.")}</div>
            )}

            {recovery ? (
              <div className="sf-cartActions sf-cartActions--confirmation sf-cartActions--recovery" aria-live="polite">
                {recovery.status === "open" ? (
                  <>
                    {!storePaused && cart.length > 0 && recovery.same && onlinePaymentMethods.includes(recovery.method) && (
                      <button type="button" className="sf-primaryBtn" disabled={checkoutLoading}
                        onClick={() => startCheckout(recovery.method, null, { resume: true })}>
                        {checkoutLoading ? sfText("Preparando tu pago...") :
                          recovery.failed && recovery.method === "card" ? sfText("Probar otra tarjeta") : sfText("Retomar pago")}
                      </button>
                    )}
                    {recoveryAlternatives.length > 0 && (
                      <div className="sf-recoveryAlternatives" role="group" aria-label={sfText("Cambiar método de pago")}>
                        <span>{sfText("Si cambias de método, cerraremos el pago anterior y podrás revisar el pedido.")}</span>
                        {recoveryAlternatives.map(method => (
                          <button key={method.id} type="button" className="sf-secondaryBtn" disabled={checkoutLoading}
                            onClick={() => switchRecoveryMethod(method)}>
                            {sfText("Cambiar a {}", method.title)}
                          </button>
                        ))}
                      </div>
                    )}
                    <button type="button" className="sf-secondaryBtn sf-recoveryReview" disabled={checkoutLoading}
                      onClick={() => checkPayment(true)}>{sfText("Cerrar pago y revisar carrito")}</button>
                  </>
                ) : (
                  <button type="button" className="sf-primaryBtn" disabled={recovery.status === "checking" || checkoutLoading}
                    onClick={() => checkPayment()}>{sfText("Comprobar estado")}</button>
                )}
              </div>
            ) : cart.length === 0 ? (
              checkoutMessage ? (
                <div className="sf-cartActions sf-cartActions--confirmation">
                  {checkoutTrackingCode && (
                    <Link to={`/seguimiento/${checkoutTrackingCode}`} className="sf-primaryBtn">
                      {sfText("Ver seguimiento")}
                    </Link>
                  )}
                  <button
                    type="button"
                    className="sf-secondaryBtn"
                    onClick={() => {
                      setCheckoutMessage("");
                      setCheckoutTrackingCode("");
                      setCartOpen(false);
                    }}
                  >
                    {sfText("Volver a la tienda")}
                  </button>
                </div>
              ) : (
                <div className="sf-cartEmpty">{sfText("Carrito vacío.")}</div>
              )
            ) : (
              <>
                <div className="sf-cartList">
                  {cart.map((line, index) => isShippingCouponCartLine(line) ? null : (
                    <div key={line.cartLineId || index} className="sf-cartRow">
                      <div className="sf-cartRowMain">
                        <strong>
                          {isIncentiveRewardCartLine(line)
                            ? pendingReward ? cartRewardTitle(line) : incentiveRewardLabel
                            : isCouponCartLine(line) && line.coupon?.code
                            ? sfText("Cupón {}", line.coupon.code)
                            : line.source === "queue_boost" ? sfText("Boost de emergencia") : line.name}
                        </strong>
                        {isClearanceLine(line) && <span className="sf-clearanceBadge">{sfText("Liquidación · Recogida sin pedido mínimo")}</span>}
                        {isIncentiveRewardCartLine(line) && (
                          <>
                            <span>{sfText("Regalo")} · {pendingReward || !hasSingleRewardSize(activeIncentive) ? line.size + " × " : "× "}{line.qty}</span>
                            {pendingReward && <div role="alert">
                              <p>{sfText("Este premio no está disponible ahora. Puedes esperar o quitarlo para continuar.")}</p>
                              {earnedReward && <button type="button" className="sf-secondaryBtn" onClick={() => {
                                dismissedRewardIncentiveIdsRef.current.delete(earnedReward.incentiveId);
                                setCart(rows => [...rows.filter(row => !isIncentiveRewardCartLine(row)), earnedReward]);
                              }}>{sfText("Aceptar {}", incentiveRewardLabel)}</button>}
                            </div>}
                          </>
                        )}
                        {line.source === "queue_boost" ? (
                          <span>
                            {sfText("Cola")} {line.boost?.currentPosition ? `#${line.boost.currentPosition}` : ""}
                            {" -> "}
                            #{line.boost?.targetPosition || line.size}
                          </span>
                        ) : isCouponCartLine(line) ? (
                          <span>{line.coupon?.title || sfText("Descuento aplicado al carrito")}</span>
                        ) : isIncentiveRewardCartLine(line) ? null : line.type === "PROMO" ? (
                          <span>
                            {Array.isArray(line.promoItems) && line.promoItems.length
                              ? line.promoItems
                                  .map((item) => getPromoItemLabel(item, menuById))
                                  .join(", ")
                              : sfText("Precio cerrado de promo")}
                          </span>
                        ) : line.type === "HALF_HALF" ? (
                          <span>
                            {sfText("Mitad A:")} {line.leftName || "Pizza"} / {sfText("Mitad B")} {line.rightName || "Pizza"} - {sizeLabel(line, menuById)} x {line.qty}
                          </span>
                        ) : (
                          <span>
                            {sizeLabel(line, menuById)} x {line.qty}
                          </span>
                        )}
                        {line.availabilityRejected && (
                          <small role="alert">{sfText("Revisa este artículo antes de pagar: su disponibilidad, precio o condiciones han cambiado.")}</small>
                        )}
                        {line.source === "queue_boost" && (
                          <small>
                            {sfText("Nueva posición #")}{line.boost?.targetPosition || line.size?.replace(/\D/g, "") || ""}
                          </small>
                        )}
                        {line.extras?.length > 0 && (
                          <small>
                            + {line.extras.map((extra) =>
                              extra.side ? `${extra.name} (${extra.side})` : extra.name
                            ).join(", ")}
                          </small>
                        )}
                        {line.trendingPricing && (
                          <small>{formatTrendingAdjustmentLabel(line.trendingPricing, currency)}</small>
                        )}
                        {line.removedIngredients?.length > 0 && <small className="sf-removedIngredients">{ingredientRemovalRows(line).join(" · ")}</small>}
                        {(supportsIngredientRemovals(line) || line.removedIngredients?.length > 0) && (
                          <IngredientRemovalPicker
                            options={getRemovableIngredients([...menu, ...trending].find((product) => Number(product.pizzaId) === Number(line.pizzaId)), line.size)}
                            selected={line.removedIngredients} extras={line.extras}
                            onChange={(removedIngredients) => setCart((current) => current.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, removedIngredients } : item))} />
                        )}
                        {line.ingredients?.length > 0 && (
                          <small>
                            {line.ingredients.map((ingredient) =>
                              `${ingredient.name} (${ingredient.placement}/${ingredient.quantity})`
                            ).join(", ")}
                          </small>
                        )}
                        {line.allergens?.length > 0 && (
                          <small>{sfText("Alérgenos")} {line.allergens.join(", ")}</small>
                        )}
                      </div>
                      <div className="sf-cartRowSide">
                        <strong>
                          {isIncentiveRewardCartLine(line)
                            ? pendingReward ? "" : sfText("Ahorras {}", formatMoney(Math.abs(num(line.subtotal)), currency))
                            : isCouponCartLine(line)
                            ? `-${formatMoney(Math.abs(num(line.subtotal)), currency)}`
                            : `${formatMoney(num(line.subtotal), currency)}`}
                        </strong>
                        <button
                          type="button"
                          className="sf-modalCloseBtn sf-cartRemoveBtn"
                          onClick={() => {
                            if (isIncentiveRewardCartLine(line) && line.incentiveId) {
                              dismissedRewardIncentiveIdsRef.current.add(
                                Number(line.incentiveId)
                              );
                            }

                            setCart((current) =>
                              current.filter((_, lineIndex) => lineIndex !== index)
                            );
                          }}
                          aria-label={sfText("Eliminar {}", line.name)}
                        >
                          x
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="sf-cartFoot">
                  <div className="sf-cartFootLine">
                    <span>{sfText("Subtotal")}</span>
                    <strong>{formatMoney((cartSubtotal + couponDiscountTotal), currency)}</strong>
                  </div>
                  {couponDiscountTotal > 0 && (
                    <div className="sf-cartFootLine">
                      <span>{sfText("Descuento en productos")}</span>
                      <strong>-{formatMoney(couponDiscountTotal, currency)}</strong>
                    </div>
                  )}
                  {deliveryCheckoutFee > 0 && (
                    <div className="sf-cartFootLine">
                      <span>{sfText("Envío")}</span>
                      <strong>{formatMoney(deliveryCheckoutFee, currency)}</strong>
                    </div>
                  )}
                  {shippingCouponDiscount > 0 && (
                    <div className="sf-cartFootLine">
                      <span>{sfText("Descuento de envío")}</span>
                      <strong>-{formatMoney(shippingCouponDiscount, currency)}</strong>
                    </div>
                  )}
                  {hasDeliveryFreeCouponApplied && deliveryCheckoutFee > shippingBenefitFee && (
                    <div className="sf-cartMinimumNotice">{sfText("Se conserva tu envío gratis. El reparto adicional por la liquidación cuesta")} {formatMoney(deliveryCheckoutFee - shippingBenefitFee, currency)}.</div>
                  )}
                  <div className="sf-cartFootLine sf-cartFootLine--total" ref={cartTotalRef} tabIndex={-1}>
                    <span>{sfText("Total")}</span>
                    <strong>{formatMoney(cartTotal, currency)}</strong>
                  </div>
                  {!storePaused && cartBelowMinimumPayment && (
                    <div className="sf-cartMinimumNotice">
                      {sfText("Pedido mínimo")} {formatMoney(minimumPaymentAmount, currency)} {sfText("en productos, después de descuentos y sin portes. Faltan")} {formatMoney(minimumPaymentMissing, currency)}.
                      {suggestions.length > 0 && (
                        <div className="sf-minimumOptions" role="group" aria-label={sfText("Completa tu pedido")}>
                          <strong>{sfText("Completa tu pedido")}</strong>
                          {suggestions.map(({ item, size, price }) => (
                            <button key={item.pizzaId} type="button" aria-haspopup="dialog"
                              onClick={() => openProductModal(item, size)}>
                              <span>{item.name} · {sizeLabel({ ...item, size }, menuById)}</span>
                              <strong>{formatMoney(price, currency)}</strong>
                              <span aria-hidden="true">›</span>
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="sf-cartMinimumActions">
                        <button type="button" className="sf-primaryBtn" onClick={leaveCart}>{sfText("Seguir comprando")}</button>
                        {pickupMeetsMinimum && <button type="button" className="sf-secondaryBtn" onClick={() => changeOrderMode({ startServiceMode: "pickup" })}>{sfText("Cambiar a recogida")}</button>}
                      </div>
                    </div>
                  )}
                  {orderMinimum.pickupExempt && <div className="sf-cartMinimumNotice">{sfText("Tu pedido incluye liquidación: recogida sin pedido mínimo.")}</div>}
                  {activeCouponCode && (
                    <div className="sf-cartMinimumNotice" role="status">
                      {couponNeedsValidation ? sfText("Comprobando tu descuento...") : couponStatus}
                      {couponBlocksPayment && !couponNeedsValidation && <button type="button" className="sf-secondaryBtn" onClick={() => applyCouponCode(activeCouponCode, { retry: true })}>{sfText("Revisar cupón")}</button>}
                      <button type="button" className="sf-secondaryBtn" onClick={removeCouponFromCart}>{sfText("Quitar cupón")}</button>
                    </div>
                  )}
                  {!storePaused && renderOrderConfirmation()}
                  {!storePaused && <div className="sf-cartPaymentPanel">
                    {selectedCheckoutPaymentMode !== "cash" && <p className="sf-paymentCollector">{sfText("Cobro gestionado por")} {partner?.paymentCollector?.displayName || "Volta Pizza"}.</p>}
                    <div className="sf-cartPaymentHead">
                      <span>{sfText("Método de pago")}</span>
                      <small>
                        {selectedCheckoutPaymentMode === "cash"
                          ? sfText("Efectivo al recibir o recoger")
                          : selectedCheckoutPaymentMode === "klarna" ? "Klarna" : sfText("Débito o crédito")}
                      </small>
                    </div>
                    <div
                      className={`sf-cartPaymentToggle ${cashPaymentEnabled ? "" : "is-single"}`}
                      role="radiogroup"
                      aria-label={sfText("Método de pago")}
                    >
                      <button
                        type="button"
                        className={`sf-cartPaymentOption ${
                          selectedCheckoutPaymentMode !== "cash" ? "is-active" : ""
                        }`}
                        role="radio"
                        aria-checked={selectedCheckoutPaymentMode !== "cash"}
                        aria-haspopup="dialog"
                        data-payment-picker
                        onClick={() => openPaymentMethodPicker("cart")}
                        disabled={checkoutLoading}
                      >
                        <span>{sfText("Tarjeta")}</span>
                        <small>{sfText("Elegir opción ›")}</small>
                      </button>
                      {cashPaymentEnabled && (
                        <button
                          type="button"
                          className={`sf-cartPaymentOption ${
                            selectedCheckoutPaymentMode === "cash" ? "is-active" : ""
                          }`}
                          role="radio"
                          aria-checked={selectedCheckoutPaymentMode === "cash"}
                          onClick={() => { track("method_selected"); setCheckoutPaymentMode("cash"); }}
                          disabled={checkoutLoading}
                        >
                          <span>{sfText("Efectivo")}</span>
                          <small>{sfText("Al recibir o recoger")}</small>
                        </button>
                      )}
                    </div>
                  </div>}
                  <p role="status">{storePaused
                    ? sfText("Conservamos tu carrito. Podrás pedir cuando se reanude el servicio.")
                    : availability?.status === "hours_missing"
                    ? sfText("Esta tienda aún no tiene horarios disponibles. Puedes seguir consultando la carta; conservamos tu carrito.")
                    : availability?.acceptingOrders === false
                    ? sfText("La tienda ha cerrado los pedidos online temporalmente.")
                    : scheduledOrderLabel || (scheduledAt
                    ? sfText("La fecha programada ya no está disponible. Elige otra franja.")
                    : availability?.requiresSchedule
                    ? sfText("Fuera del horario de servicio. Elige fecha y hora para tu pedido programado antes de pagar.")
                    : availabilityError ? sfText("Disponibilidad sin confirmar")
                    : !availability ? sfText("Comprobando disponibilidad…")
                    : immediateServiceLabel || sfText("Pedido para el servicio actual"))}</p>
                  {!storePaused && scheduledAt && availability?.acceptingOrders && !availabilityError &&
                    (availability.requiresSchedule || scheduleButtonVisible) && (
                    <button type="button" className="sf-secondaryBtn" disabled={checkoutLoading}
                      onClick={() => setScheduleOpen(true)}>{sfText("Cambiar hora")}</button>
                  )}
                  {availabilityError && <p role="alert">{availabilityError}</p>}
                  <div className="sf-cartActions sf-cartActions--checkout">
                    <button
                      type="button"
                      className="sf-primaryBtn sf-cartCheckoutBtn"
                      onClick={() => { track("checkout"); startCheckout(selectedCheckoutPaymentMode); }}
                      disabled={pendingReward || storePaused || availability?.acceptingOrders === false || checkoutLoading || cartBelowMinimumPayment || couponBlocksPayment || Boolean(serviceModeIssue)}
                    >
                      {storePaused ? sfText("Pizzería en pausa") : availability?.status === "hours_missing" ? sfText("Horario pendiente de confirmar") : availability?.acceptingOrders === false ? sfText("Pedidos online cerrados") : couponNeedsValidation ? sfText("Comprobando descuento...") : checkoutLoading ? sfText("Preparando tu pago...") : (availability?.requiresSchedule || scheduledAt) && !scheduledAtIsValid ? sfText("Programar y continuar") : cartCheckoutLabel}
                    </button>
                    {(storePaused || !cartBelowMinimumPayment) && <button
                      type="button"
                      className="sf-cartContinueBtn"
                      onClick={leaveCart}
                    >
                      {storePaused ? sfText("Ver carta") : sfText("Seguir comprando")}
                    </button>}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {cashConfirmationOpen && (
        <div className="sf-modalOverlay sf-cashConfirmOverlay">
          <div
            className="sf-modalCard sf-cashConfirmModal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sf-cashConfirmTitle"
          >
            <div className="sf-cashConfirmHero">
              <h3 id="sf-cashConfirmTitle">{sfText("Pagar en efectivo")}</h3>
              <span>{sfText("Confirma tu pedido en")} {partner?.name || store?.partnerName || store?.storeName}</span>
            </div>

            <div className="sf-cashConfirmBody">
              <div className="sf-cashConfirmAmount">
                <span>{sfText("Total a pagar")}</span>
                <strong>{formatMoney(cartTotal, currency)}</strong>
              </div>
              <p>
                {sfText("Pagarás en efectivo")} {getStoreServiceMode(store, orderSelection) === "delivery"
                  ? sfText("al recibir tu pedido.")
                  : sfText("al recoger tu pedido.")} {sfText("No se cobra ahora.")}
              </p>
              {cartReward && !pendingReward && <p>{incentiveRewardLabel}</p>}
              {scheduledOrderLabel && <p className="sf-cashConfirmSchedule">{scheduledOrderLabel}</p>}
              <div className="sf-cashConfirmRoute">
                <span>{getStoreServiceMode(store, orderSelection) === "delivery" ? sfText("Entrega a domicilio") : sfText("Recogida en tienda")}</span>
                <strong>
                  {getStoreServiceMode(store, orderSelection) === "delivery"
                    ? orderSelection?.deliveryAddress || orderSelection?.deliveryResolution?.formattedAddress || sfText("Dirección confirmada")
                    : orderSelection?.storeName || store?.storeName || sfText("Tienda seleccionada")}
                </strong>
              </div>
            </div>

            <div className="sf-cashConfirmActions">
              <button
                type="button"
                className="sf-primaryBtn sf-cashConfirmBtn"
                onClick={confirmCashCheckout}
                disabled={checkoutLoading}
              >
                {checkoutLoading ? sfText("Enviando pedido...") : sfText("Confirmar pedido en efectivo")}
              </button>
              <button
                type="button"
                className="sf-secondaryBtn"
                onClick={changeCashPaymentMethod}
                disabled={checkoutLoading}
              >
                {sfText("Cambiar método de pago")}
              </button>
            </div>
          </div>
        </div>
      )}

      {paymentMethodModalOpen && (
        <PaymentMethodModal methods={visiblePaymentMethods} total={formatMoney(cartTotal, currency)}
          collectorName={partner?.paymentCollector?.displayName || "Volta Pizza"}
          orderConfirmation={renderOrderConfirmation()}
          busy={checkoutLoading} onClose={closePaymentMethodPicker} onSelect={selectPaymentMethod} />
      )}

      {checkoutProfileOpen && (
        <div className="sf-modalOverlay" onClick={() => !checkoutLoading && leaveContact()}>
          <div
            className="sf-modalCard sf-checkoutProfileModal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sf-cartModalHead">
              <div>
                <span>{sfText("Seguimiento del pedido")}</span>
                <h3>{sfText("Datos de contacto")}</h3>
              </div>
              <button
                type="button"
                className="sf-modalCloseBtn"
                onClick={leaveContact}
                disabled={checkoutLoading}
                aria-label={sfText("Cerrar")}
              >
                x
              </button>
            </div>

            <form
              className="sf-checkoutProfileForm"
              onChange={() => setCheckoutMessage("")}
              onSubmit={(event) => {
                event.preventDefault();
                const nextProfile = {
                  name: String(checkoutProfileForm.name || "").trim(),
                  phone: storefrontPhone(checkoutProfileForm.phone, partner?.country),
                };

                if (!hasBasicCustomerProfile(nextProfile, partner?.country)) {
                  track("contact", nextProfile.name ? "phone" : "name");
                  setCheckoutMessage(sfText("Revisa tu nombre y teléfono. Si usas un número extranjero, incluye el prefijo internacional."));
                  return;
                }

                track("contact_done");
                setSavedCustomerProfile(nextProfile);
                startCheckout(checkoutPaymentMode, nextProfile);
              }}
            >
              <label>
                <span>{sfText("Nombre")}</span>
                <input
                  type="text"
                  value={checkoutProfileForm.name}
                  onChange={(event) =>
                    setCheckoutProfileForm((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  placeholder={sfText("Tu nombre")}
                  autoComplete="name"
                  disabled={checkoutLoading}
                />
              </label>

              <label>
                <span>{sfText("Teléfono")}</span>
                <input
                  type="tel"
                  value={checkoutProfileForm.phone}
                  onChange={(event) =>
                    setCheckoutProfileForm((current) => ({
                      ...current,
                      phone: event.target.value,
                    }))
                  }
                  placeholder={sfText("Número con prefijo internacional")}
                  autoComplete="tel"
                  disabled={checkoutLoading}
                />
              </label>

              {checkoutMessage && (
                <div className="sf-reservationMessage">{checkoutMessage}</div>
              )}

              <div className="sf-cartActions">
                <button
                  type="button"
                  className="sf-secondaryBtn"
                  onClick={leaveContact}
                  disabled={checkoutLoading}
                >
                  {sfText("Volver")}
                </button>
                <button
                  type="submit"
                  className="sf-primaryBtn"
                  disabled={checkoutLoading}
                >
                  {checkoutLoading ? sfText("Preparando tu pago...") : sfText("Continuar al pago")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {halfModalOpen && (
        <div className="sf-modalOverlay" onClick={cancelHalf}>
          <div
            className="sf-modalCard sf-productModal sf-halfModal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sf-cartModalHead">
              <div>
                <span>{sfText("Mitad / Mitad")}</span>
                <h3>{sfText("Pizza mitad / mitad")}</h3>
              </div>
              <button
                type="button"
                className="sf-modalCloseBtn"
                onClick={cancelHalf}
                aria-label={sfText("Volver al menú")}
              >
                x
              </button>
            </div>

            {halfItems.length < 2 ? (
              <div className="sf-cartEmpty">{sfText("No hay suficientes pizzas disponibles.")}</div>
            ) : (
              <div className="sf-halfPicker">
                <div className="sf-halfSlots">
                  {[
                    { side: "A", item: halfA, otherIndex: halfBIndex },
                    { side: "B", item: halfB, otherIndex: halfAIndex },
                  ].map(({ side, item, otherIndex }) => {
                    const canNavigate = getHalfNavigableItems(otherIndex).length > 1;

                    return (
                    <div
                      key={side}
                      className={`sf-halfSlot ${canNavigate ? "is-swipeable" : ""}`}
                      onPointerDown={(event) => handleHalfPointerStart(event, side, canNavigate)}
                      onPointerMove={handleHalfPointerMove}
                      onPointerUp={handleHalfPointerEnd}
                      onPointerCancel={() => {
                        halfSwipeRef.current = null;
                      }}
                    >
                      <div className="sf-halfSlotLabel">{sfText("Mitad")} {side}</div>
                      <button
                        type="button"
                        className="sf-halfNavBtn"
                        onClick={() => moveHalf(side, -1)}
                        disabled={!canNavigate}
                        aria-label={sfText("Pizza anterior mitad {}", side)}
                      >
                        ^
                      </button>
                      <div className="sf-halfImage">
                        {item?.image ? (
                          <img src={item.image} alt={item.name} />
                        ) : (
                          <div className="sf-productPickerPlaceholder">Pizza</div>
                        )}
                      </div>
                      <strong>{item?.name || "Pizza"}</strong>
                      <button
                        type="button"
                        className="sf-halfNavBtn"
                        onClick={() => moveHalf(side, 1)}
                        disabled={!canNavigate}
                        aria-label={sfText("Pizza siguiente mitad {}", side)}
                      >
                        v
                      </button>
                    </div>
                    );
                  })}
                </div>

                <div className="sf-productPickerRow">
                  <span>{sfText("Cantidad")}</span>
                  <div className="sf-qtyControl">
                    <button
                      type="button"
                      onClick={() => setHalfQty((qty) => Math.max(1, Number(qty || 1) - 1))}
                      disabled={Number(halfQty || 1) <= 1}
                    >
                      -
                    </button>
                    <strong>{halfQty}</strong>
                    <button
                      type="button"
                      onClick={() => setHalfQty((qty) => Math.min(12, Number(qty || 1) + 1))}
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="sf-productPickerRow sf-productPickerRow--stack">
                  <span>{sfText("Tamaño")}</span>
                  {halfSizeOptions.length === 0 ? (
                    <div className="sf-mutedLine">{sfText("No hay tamaños compatibles.")}</div>
                  ) : (
                    <div className="sf-sizeOptions">
                      {halfSizeOptions.map((size) => {
                        const active = halfSize === size;
                        const detail = halfDescription(halfA, halfB, size);
                        const price = Math.max(
                          priceForHalfSize(halfA, size),
                          priceForHalfSize(halfB, size)
                        );

                        return (
                          <button
                            key={size}
                            type="button"
                            className={`sf-sizeChip ${active ? "is-active" : ""}`}
                            onClick={() => setHalfSize(size)}
                          >
                            <span>{size}</span>
                            <strong>{formatMoney(price, currency)}</strong>
                            <SizeDetail text={detail} />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {renderAllergenNotice(halfPurchaseAllergens)}

                {[
                  {
                    side: "A",
                    label: sfText("Extras Mitad A"),
                    open: openHalfExtrasA,
                    toggle: () => setOpenHalfExtrasA((value) => !value),
                  },
                  {
                    side: "B",
                    label: sfText("Extras Mitad B"),
                    open: openHalfExtrasB,
                    toggle: () => setOpenHalfExtrasB((value) => !value),
                  },
                ].map(({ side, label, open, toggle }) => (
                  <div key={side} className="sf-productPickerRow sf-productPickerRow--stack">
                    <button type="button" className="sf-halfExtrasToggle" onClick={toggle}>
                      <span>{label}</span>
                      <strong>{open ? "^" : "v"}</strong>
                    </button>

                    {open && (
                      halfExtrasLoading ? (
                        <div className="sf-mutedLine">{sfText("Cargando extras...")}</div>
                      ) : sortedHalfExtras.length === 0 ? (
                        <div className="sf-mutedLine">{sfText("No hay extras.")}</div>
                      ) : (
                        <div className="sf-extrasList sf-halfExtrasList">
                          {sortedHalfExtras.map((extra) => {
                            const checked = Boolean(halfExtras[side]?.[extra.ingredientId]);
                            const price = priceForExtraSize(extra, halfSize);

                            return (
                              <label key={`${side}-${extra.ingredientId}`} className="sf-extraItem">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleHalfExtra(side, extra.ingredientId)}
                                />
                                <span>{extra.name || extra.ingredientName}</span>
                                <strong>+{formatMoney(price, currency)}</strong>
                              </label>
                            );
                          })}
                        </div>
                      )
                    )}
                  </div>
                ))}
              </div>
            )}

            {halfItems.length >= 2 && (
              <div className="sf-productPickerActions sf-builderStickyActions sf-productFlowActions">
                <div className="sf-builderTotal">
                  <span>{sfText("Total")}</span>
                  <strong>{formatMoney(halfGrandTotal, currency)}</strong>
                </div>
                <button type="button" className="sf-secondaryBtn" onClick={cancelHalf}>
                  {sfText("Volver al menú")}
                </button>
                <button
                  type="button"
                  className="sf-primaryBtn"
                  disabled={!halfModalReady}
                  onClick={addHalfLine}
                >
                  {halfModalReady
                    ? sfText("Añadir · {}", formatMoney(halfGrandTotal, currency))
                    : halfSizeOptions.length ? sfText("Elige un tamaño") : sfText("Elige mitades compatibles")}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {customModalOpen && (
        <div className="sf-modalOverlay sf-modalOverlay--custom" onClick={cancelCustom}>
          <div
            className={`sf-modalCard sf-productModal sf-customModal ${selectedCustomCategory && customVisualMode ? 'sf-customModal--visual' : ''}`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sf-cartModalHead">
              <div>
                <span>{customBuilderKicker}</span>
                <h3>{customBuilderTitle}</h3>
              </div>
              <button
                type="button"
                className="sf-modalCloseBtn"
                onClick={cancelCustom}
                aria-label={sfText("Volver al menú")}
              >
                x
              </button>
            </div>

            {customLoading ? (
              <div className="sf-cartEmpty">{sfText("Cargando ingredientes...")}</div>
            ) : (
              <div
                className={`sf-customBuilder ${
                  selectedCustomCategory ? "sf-customBuilder--active" : ""
                }`}
              >
                {!selectedCustomCategory && (
                <div className="sf-customStart">
                  {customCategoryOptions.length === 0 ? (
                    <div className="sf-mutedLine">
                      {sfText("No hay categorías personalizables en esta tienda.")}
                    </div>
                  ) : (
                    <div className="sf-customStartGrid" aria-label={sfText("Categorías personalizables")}>
                      {customCategoryOptions.map((category) => {
                        const fromPrice = priceForSize(
                          category.priceBySize,
                          category.selectSize[0]
                        );

                        return (
                          <button
                            key={category.key}
                            type="button"
                            className="sf-customStartCard"
                            onClick={() => {
                              const sizes = getAvailableSizes(category);
                              setCustomVisualMode(true);
                              setCustomCategoryKey(category.key);
                              setCustomSize(sizes.length === 1 ? sizes[0] : "");
                              setCustomIngredients({});
                              setCustomPendingIngredients({});
                              setCustomOpenSection("BASE");
                            }}
                          >
                            {category.sampleImage ? (
                              <img src={category.sampleImage} alt="" aria-hidden="true" />
                            ) : (
                              <span className="sf-customCategorySlideArt" aria-hidden="true" />
                            )}
                            <span>{category.name}</span>
                            <small>
                              {category.selectSize.join(" / ")}
                              {fromPrice ? sfText(" - base desde {}", formatMoney(fromPrice, currency)) : ""}
                            </small>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                )}

                {selectedCustomCategory && (
                <>
                {customVisualMode ? (
                  <Suspense fallback={<div className="sf-customEmptyLine">{sfText("Abriendo el armado visual…")}</div>}>
                    <VisualPizzaBuilder currency={currency} key={selectedCustomCategory.key}
                      category={selectedCustomCategory} size={customSize} qty={Number(customQty || 1)}
                      catalog={scopedCustomIngredientsCatalog} ingredients={customIngredients}
                      loading={customUsesLoading} getUnitPrice={getCustomIngredientUnitPrice}
                      onSize={(size) => { setCustomSize(size); setCustomPendingIngredients({}); }}
                      onQty={setCustomQty} onQuick={() => setCustomVisualMode(false)}
                      onIngredientsChange={(next) => {
                        setCustomIngredients(Object.fromEntries(Object.entries(next).map(([id, selection]) => {
                          const ingredient = scopedCustomIngredientsCatalog.find(row => Number(row.id) === Number(id));
                          return [id, { ...selection, basePrice: getCustomIngredientUnitPrice(ingredient || selection) }];
                        })));
                        setCustomPendingIngredients({});
                      }}
                      onChangeBase={() => {
                        setCustomCategoryKey(''); setCustomSize(''); setCustomQty(1);
                        setCustomIngredients({}); setCustomPendingIngredients({}); setCustomOpenSection('BASE');
                      }} />
                  </Suspense>
                ) : (
                <div className="sf-customBuilderBody">
                  <div className="sf-customModeSwitch"><button type="button" onClick={() => setCustomVisualMode(true)}>{sfText("Volver al armado visual")}</button></div>
                  <section className="sf-customAccordion">
                    <button
                      type="button"
                      className={`sf-customAccordionHead ${
                        !selectedCustomCategory ? "is-disabled" : ""
                      }`}
                      onClick={() => {
                        if (!selectedCustomCategory) return;
                        setCustomOpenSection((current) =>
                          current === "BASE" ? null : "BASE"
                        );
                      }}
                    >
                      <span>BASE</span>
                      <strong>
                        {selectedCustomBase && (
                          `${selectedCustomBase.baseName}${customSize ? ` ${customSize}` : ""}`
                        )}
                        {!selectedCustomBase && sfText("Primero elige categoría")}
                      </strong>
                    </button>

                    {customOpenSection === "BASE" && selectedCustomBase && (
                      <div className="sf-customAccordionBody">
                        <div className="sf-customBaseSummary">
                          <span>{selectedCustomBase.baseName}</span>
                          <small>{selectedCustomBase.products.length} {sfText("productos de referencia")}</small>
                          <button
                            type="button"
                            onClick={() => {
                              setCustomCategoryKey("");
                              setCustomSize("");
                              setCustomQty(1);
                              setCustomIngredients({});
                              setCustomPendingIngredients({});
                              setCustomOpenSection("BASE");
                            }}
                          >
                            {sfText("Cambiar")}
                          </button>
                        </div>

                        <div className="sf-productPickerRow sf-productPickerRow--stack">
                          <span>{sfText("Tamaño")}</span>
                          <div className="sf-sizeOptions">
                            {getAvailableSizes(selectedCustomBase).map((size) => {
                              const active = customSize === size;
                              const price = priceForSize(
                                selectedCustomBase.priceBySize,
                                size
                              );

                              return (
                                <button
                                  key={size}
                                  type="button"
                                  className={`sf-sizeChip ${active ? "is-active" : ""}`}
                                  onClick={() => {
                                    setCustomSize(size);
                                    setCustomPendingIngredients({});
                                    setCustomOpenSection("BASE");
                                  }}
                                >
                                  <span>{size}</span>
                                  <strong>{formatMoney(price, currency)}</strong>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="sf-productPickerRow">
                          <span>{sfText("Cantidad")}</span>
                          <div className="sf-qtyControl">
                            <button
                              type="button"
                              onClick={() =>
                                setCustomQty((qty) =>
                                  Math.max(1, Number(qty || 1) - 1)
                                )
                              }
                              disabled={Number(customQty || 1) <= 1}
                            >
                              -
                            </button>
                            <strong>{customQty}</strong>
                            <button
                              type="button"
                              onClick={() =>
                                setCustomQty((qty) =>
                                  Math.min(12, Number(qty || 1) + 1)
                                )
                              }
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <button
                          type="button"
                          className="sf-customNextBtn"
                          disabled={!customSize || customOrderedCategories.length === 0}
                          onClick={() =>
                            setCustomOpenSection(customOrderedCategories[0] || "BASE")
                          }
                        >
                          <span>
                            {customSize
                              ? `${customQty} pizza${Number(customQty || 1) === 1 ? "" : "s"} ${customSize}`
                              : sfText("Elige tamaño")}
                          </span>
                          <strong>{sfText("Elegir ingredientes")}</strong>
                        </button>
                      </div>
                    )}
                  </section>

                  {selectedCustomCategory && customHasSize && customUsesLoading && (
                    <div className="sf-customEmptyLine">{sfText("Cargando opciones para")} {selectedCustomCategory.name}...</div>
                  )}

                  {selectedCustomCategory &&
                    customHasSize &&
                    !customUsesLoading &&
                    customOrderedCategories.length === 0 && (
                      <div className="sf-customEmptyLine">
                        {sfText("No hay ingredientes personalizables configurados para")} {selectedCustomCategory.name}.
                      </div>
                    )}

                  {customOrderedCategories.map((categoryName) => {
                    const ingredients = customIngredientsByCategory[categoryName] || [];
                    const selectedCount = ingredients.filter((ingredient) =>
                      selectedCustomIngredientIds.includes(Number(ingredient.id))
                    ).length;
                    const isOpen = customOpenSection === categoryName;
                    const isLocked = !customHasBase || !customHasSize;

                    return (
                      <section key={categoryName} className="sf-customAccordion">
                        <button
                          type="button"
                          className={`sf-customAccordionHead ${isLocked ? "is-disabled" : ""}`}
                          onClick={() => {
                            if (isLocked) return;
                            setCustomOpenSection((current) =>
                              current === categoryName ? null : categoryName
                            );
                          }}
                        >
                          <span>{getTaxonomyCategoryLabel(categoryName)}</span>
                          <strong>
                            {selectedCount > 0
                              ? `${selectedCount} ${selectedCount === 1 ? sfText("elegido") : sfText("elegidos")}`
                              : isLocked
                              ? sfText("Completa el paso anterior")
                              : sfText("Elegir")}
                          </strong>
                        </button>

                        {isOpen && !isLocked && (
                          <div className="sf-customAccordionBody">
                            {ingredients.map((ingredient) => {
                              const selected = customIngredients[ingredient.id] || null;
                              const pending = customPendingIngredients[ingredient.id] || null;
                              const activeSelection = pending || selected;
                              const confirmReady = Boolean(pending?.placement && pending?.quantity);
                              const placementName =
                                activeSelection?.placement === "FULL"
                                  ? sfText("Toda")
                                  : activeSelection?.placement === "LEFT"
                                  ? sfText("Izquierda")
                                  : activeSelection?.placement === "RIGHT"
                                  ? sfText("Derecha")
                                  : "";

                              return (
                                <div
                                  key={ingredient.id}
                                  className={`sf-customIngredient ${confirmReady ? "is-confirm-ready" : ""}`}
                                >
                                  <div className="sf-customIngredientHead">
                                    <strong>
                                      {ingredient.name}
                                      {placementName ? ` (${placementName})` : ""}
                                    </strong>
                                    <span>
                                      {customUsesLoading
                                        ? "..."
                                        : `${formatMoney(getCustomIngredientUnitPrice(ingredient), currency)}`}
                                    </span>
                                  </div>

                                  <div
                                    className={`sf-customIngredientControls ${
                                      activeSelection?.placement ? "has-selection" : ""
                                    }`}
                                  >
                                    <div
                                      className={`sf-customPlacement ${
                                        activeSelection?.placement ? "is-selected" : ""
                                      } ${confirmReady ? "is-confirm-ready" : ""}`}
                                    >
                                      {activeSelection?.placement ? (
                                        <div className="sf-customPlacementFlip">
                                          <button
                                            type="button"
                                            className={`sf-sizeChip sf-customPlacementFace sf-customPlacementFace--choice ${
                                              selected?.placement === activeSelection.placement ? "is-active" : ""
                                            }`}
                                            onClick={() =>
                                              updateCustomIngredientDraft(ingredient, {
                                                placement: activeSelection.placement,
                                                quantity: activeSelection.quantity || "SIMPLE",
                                              })
                                            }
                                          >
                                            <span>{activeSelection.placement}</span>
                                          </button>
                                          {confirmReady && (
                                            <button
                                              type="button"
                                              className="sf-customConfirmBtn sf-customPlacementFace sf-customPlacementFace--confirm"
                                              onClick={() => confirmCustomIngredient(ingredient, categoryName)}
                                            >
                                              {sfText("Agregar")}
                                            </button>
                                          )}
                                        </div>
                                      ) : (
                                        ["FULL", "LEFT", "RIGHT"].map((placement) => (
                                        <button
                                          key={placement}
                                          type="button"
                                          className={`sf-sizeChip ${
                                            activeSelection?.placement === placement ? "is-active" : ""
                                          }`}
                                          onClick={() =>
                                            updateCustomIngredientDraft(ingredient, {
                                              placement,
                                              quantity: pending?.quantity || selected?.quantity || "SIMPLE",
                                            })
                                          }
                                        >
                                          <span>{placement}</span>
                                        </button>
                                        ))
                                      )}
                                    </div>

                                    {activeSelection?.placement && (
                                      <div className="sf-customIngredientExpanded">
                                        <div className="sf-customToggle">
                                          {["SIMPLE", "DOUBLE"].map((quantity) => (
                                            <button
                                              key={quantity}
                                              type="button"
                                              className={`sf-sizeChip ${
                                                activeSelection.quantity === quantity ? "is-active" : ""
                                              }`}
                                              onClick={() => {
                                                updateCustomIngredientDraft(ingredient, { quantity });
                                              }}
                                            >
                                              <span>{quantity === "DOUBLE" ? sfText("Doble") : sfText("Simple")}</span>
                                            </button>
                                          ))}
                                        </div>
                                        <strong>
                                          {formatMoney(getCustomIngredientPrice(activeSelection), currency)}
                                        </strong>
                                        <button
                                          type="button"
                                          className="sf-modalCloseBtn sf-customRemove"
                                          onClick={() => removeCustomIngredient(ingredient.id)}
                                          aria-label={sfText("Quitar {}", ingredient.name)}
                                        >
                                          x
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>

                )}
                <div className="sf-productPickerActions sf-builderStickyActions sf-productFlowActions">
                  <div className="sf-builderTotal">
                    <span>{sfText("Total armado")}</span>
                    <strong>{formatMoney(customGrandTotal, currency)}</strong>
                  </div>
                  <button type="button" className="sf-secondaryBtn" onClick={cancelCustom}>
                    {sfText("Volver al menú")}
                  </button>
                  <button
                    type="button"
                    className="sf-primaryBtn"
                    disabled={!customReady}
                    onClick={addCustomLine}
                  >
                    {customReady
                      ? sfText("Añadir · {}", formatMoney(customGrandTotal, currency))
                      : !customHasBase ? sfText("Elige una base") : !customHasSize ? sfText("Elige un tamaño") : sfText("Añade al menos un ingrediente")}
                  </button>
                </div>
                </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {repeatOpen && (
        <div className="sf-modalOverlay sf-repeatOverlay sf-centeredOverlay" onClick={() => setRepeatOpen(false)}>
          <div className="sf-modalCard sf-repeatModal" onClick={(event) => event.stopPropagation()}>
            <h3>{sfText("Repetir pedido")}</h3>
            <p>
              {sfText("Consulta tus pedidos guardados en este navegador con tu teléfono, revisa el contenido y repítelo cuando esté correcto.")}
            </p>

            <form className="sf-repeatForm" onSubmit={loadRepeatOrder}>
              <label>
                <span>{sfText("Teléfono")}</span>
                <input
                  type="tel"
                  value={repeatPhone}
                  onChange={(event) => {
                    setRepeatPhone(event.target.value);
                    setRepeatDraft(null);
                    setRepeatOptions([]);
                    setRepeatSearched(false);
                    setRepeatMessage("");
                  }}
                  placeholder={sfText("Número con prefijo internacional")}
                  inputMode="tel"
                />
              </label>
              <button type="submit" className="sf-primaryBtn" disabled={repeatLoading}>
                {repeatLoading ? sfText("Buscando...") : sfText("Ver últimos 3")}
              </button>
            </form>

            {repeatSearched && (
              <div className="sf-repeatChoices" aria-label={sfText("Últimos tres pedidos")}>
                {repeatOrderSlots.map((draft, index) => {
                  if (!draft) {
                    return (
                      <div key={`empty-${index}`} className="sf-repeatChoice is-empty">
                        <span>{sfText("Espacio")} {index + 1}</span>
                        <strong>{sfText("Sin pedido")}</strong>
                        <small>{sfText("Tus próximas compras aparecerán aquí.")}</small>
                      </div>
                    );
                  }

                  const lines = Array.isArray(draft.items)
                    ? draft.items.map((item, itemIndex) => normalizeCartLine(item, itemIndex))
                    : [];
                  const preview = lines.slice(0, 2);
                  const total = lines.reduce((sum, line) => sum + getCartLinePayableTotal(line), 0);

                  return (
                    <button
                      key={draft.sourceOrderId || draft.sourceOrderCode || index}
                      type="button"
                      className="sf-repeatChoice"
                      onClick={() => repeatFoundOrder(draft)}
                      disabled={lines.length === 0}
                    >
                      <span>{sfText("Pedido")} {getOrderDisplayCode({ id: draft.sourceOrderId, code: draft.sourceOrderCode || `#${index + 1}` })}</span>
                      <strong>{formatMoney(total, draft.currency)}</strong>
                      <small>{formatRepeatDate(draft.createdFromOrderAt)}</small>
                      <div className="sf-repeatChoiceLines">
                        {preview.map((line, lineIndex) => (
                          <em key={line.cartLineId || lineIndex}>
                            {line.qty}x {line.name}
                            {line.removedIngredients?.length > 0 && ` · ${ingredientRemovalRows(line).join(" · ")}`}
                          </em>
                        ))}
                        {lines.length > preview.length && (
                          <em>+{lines.length - preview.length} {sfText("producto(s)")}</em>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {repeatDraft && (
              <div className="sf-repeatSummary">
                <span>{sfText("Pedido")} {getOrderDisplayCode({ id: repeatDraft.sourceOrderId, code: repeatDraft.sourceOrderCode })}</span>
                <div className="sf-repeatLines">
                  {repeatPreviewLines.map((line, index) => (
                    <div key={line.cartLineId || index} className="sf-repeatLine">
                      <div>
                        <strong>{line.name}</strong>
                        <small>
                          {sizeLabel(line, menuById)} x {line.qty}
                          {line.extras?.length > 0
                            ? ` · Extra ${line.extras.map((extra) => extra.name).join(", ")}`
                            : ""}
                          {line.removedIngredients?.length > 0 && ` · ${ingredientRemovalRows(line).join(" · ")}`}
                        </small>
                      </div>
                      <em>{formatMoney(line.subtotal, repeatDraft.currency)}</em>
                    </div>
                  ))}
                  {repeatPreviewExtras.map((extra) => (
                    <div key={extra.id} className="sf-repeatLine sf-repeatLine--extra">
                      <div>
                        <strong>{extra.name}</strong>
                        <small>Extra</small>
                      </div>
                      <em>{formatMoney(extra.price, repeatDraft.currency)}</em>
                    </div>
                  ))}
                </div>
                <strong>
                  {sfText("Total pedido:")} {formatMoney(repeatPreviewTotal, repeatDraft.currency)}
                </strong>
              </div>
            )}

            {repeatMessage && <div className="sf-bootsMessage">{repeatMessage}</div>}

            <div className="sf-bootsActions">
              <button type="button" className="sf-secondaryBtn" onClick={() => setRepeatOpen(false)}>
                {sfText("Cerrar")}
              </button>
              {repeatDraft && (
                <button
                  type="button"
                  className="sf-secondaryBtn"
                  onClick={() => {
                    setRepeatDraft(null);
                    try {
                      window.localStorage.removeItem(cartDraftStorageKey);
                    } catch {
                      // Nothing to clean when storage is unavailable.
                    }
                    setRepeatMessage(sfText("Borrador de carrito eliminado."));
                  }}
                >
                  {sfText("Borrar borrador")}
                </button>
              )}
              {repeatDraft && (
                <button
                  type="button"
                  className="sf-primaryBtn"
                  onClick={repeatFoundOrder}
                  disabled={repeatPreviewLines.length === 0}
                >
                  {sfText("Repetir")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {scheduleOpen && (
        <OrderScheduleDialog availability={availability} error={availabilityError} now={now}
          confirmed={scheduledAt} continuing={Boolean(pendingScheduleCheckout)}
          retry={() => refreshAvailability().catch(() => {})}
          rejected={pendingScheduleCheckout?.invalid}
          onInvalid={() => cartStudy.scheduleAction("schedule_invalid")}
          onCancel={() => dismissSchedule()} onConfirm={confirmSchedule}
          onRemove={() => dismissSchedule(true)} />
      )}

      {reservationOpen && (
        <div className="sf-modalOverlay" onClick={() => setReservationOpen(false)}>
          <div
            className="sf-modalCard sf-scheduleModal sf-reservationModal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sf-scheduleHead">
              <div>
                <span>{sfText("Mesa")}</span>
                <h3>{sfText("Reservar mesa")}</h3>
              </div>
              <button
                type="button"
                className="sf-modalCloseBtn"
                aria-label={sfText("Cerrar reservas")}
                onClick={() => setReservationOpen(false)}
              >
                x
              </button>
            </div>

            <div className="sf-schedule sf-reservation">
              <div className={`sf-reservationStore ${reservationMissingClass("store")}`}>
                <span>{sfText("Tienda")}</span>
                <strong>{store?.storeName || sfText("Tienda seleccionada")}</strong>
                <small>
                  {sfText("Capacidad de reservas:")}{" "}
                  {reservationCapacity > 0
                    ? sfText("{} personas", reservationCapacity)
                    : sfText("pendiente de disponibilidad")}
                </small>
              </div>

              <div className="sf-reservationForm">
                <label>
                  <span>{sfText("Personas")}</span>
                  <select
                    value={reservationPartySize}
                    onChange={(event) => {
                      setReservationPartySize(Number(event.target.value));
                      setReservationMessage("");
                    }}
                  >
                    {Array.from({ length: 12 }, (_, index) => index + 1).map((value) => (
                      <option key={value} value={value}>
                        {value} {value === 1 ? sfText("persona") : sfText("personas")}
                      </option>
                    ))}
                  </select>
                </label>

                <label className={reservationMissingClass("name")}>
                  <span>{sfText("Nombre")}</span>
                  <input
                    value={reservationName}
                    onChange={(event) => {
                      setReservationName(event.target.value);
                      clearReservationMissing("name");
                      setReservationMessage("");
                    }}
                    placeholder={sfText("Tu nombre")}
                  />
                </label>

                <label className={reservationMissingClass("phone")}>
                  <span>{sfText("Teléfono")}</span>
                  <input
                    value={reservationPhone}
                    onChange={(event) => {
                      setReservationPhone(event.target.value);
                      clearReservationMissing("phone");
                      setReservationMessage("");
                    }}
                    type="tel"
                    placeholder={sfText("Número con prefijo internacional")}
                    inputMode="tel"
                  />
                </label>
              </div>

              <div className={`sf-scheduleSection ${reservationMissingClass("date")}`}>
                <div className="sf-scheduleLabel">{sfText("Fecha")}</div>
                <div className="sf-scheduleDaysGrid">
                  {reservationDays.map((day) => {
                    const selected = reservationDate && isSameLocalDay(reservationDate, day.date);

                    return (
                      <button
                        type="button"
                        key={day.date.toISOString()}
                        className={`sf-scheduleDayChip ${selected ? "is-selected" : ""}`}
                        onClick={() => {
                          setReservationDate(new Date(day.date));
                          setReservationTime("");
                          setReservationMessage("");
                          clearReservationMissing("date");
                          clearReservationMissing("time");
                        }}
                      >
                        {day.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={`sf-scheduleSection ${reservationMissingClass("time")}`}>
                <div className="sf-scheduleLabel">{sfText("Hora")}</div>

                {reservationLoading && visibleReservationAvailability.length === 0 ? (
                  <div className="sf-scheduleEmpty">{sfText("Cargando disponibilidad...")}</div>
                ) : visibleReservationAvailability.length > 0 ? (
                  <div className="sf-scheduleHoursGrid">
                    {visibleReservationAvailability.map((slot) => {
                      const occupied = Number(slot.occupied || 0);
                      const available = Number(slot.available || 0);
                      const capacity = Number(reservationCapacity || 0);
                      const ratio = capacity > 0 ? occupied / capacity : 0;
                      const canFit = slot.canFit !== false && available >= reservationPartySize;
                      const selected = reservationTime === slot.time;
                      const level = !canFit
                        ? "is-full"
                        : ratio >= 0.7
                        ? "is-high"
                        : ratio >= 0.3
                        ? "is-medium"
                        : "is-low";

                      return (
                        <button
                          type="button"
                          key={slot.time}
                          className={`sf-scheduleHourChip sf-reservationSlot ${level} ${
                            selected ? "is-selected" : ""
                          }`}
                          disabled={!canFit}
                          onClick={() => {
                            setReservationTime(slot.time);
                            setReservationMessage("");
                            clearReservationMissing("time");
                          }}
                        >
                          <span>{slot.time}</span>
                          <small>{canFit ? `${occupied}/${capacity}` : sfText("Completo")}</small>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="sf-scheduleEmpty">
                    {sfText("No hay bloques disponibles para esta fecha.")}
                  </div>
                )}
              </div>

              {reservationMessage && (
                <div
                  className={`sf-reservationMessage ${
                    reservationMessage.includes("correctamente") ? "is-success" : ""
                  }`}
                >
                  {reservationMessage}
                </div>
              )}

              <div className="sf-scheduleFooter">
                <button
                  type="button"
                  className="sf-secondaryBtn"
                  onClick={() => setReservationOpen(false)}
                >
                  {sfText("Cancelar")}
                </button>
                <button
                  type="button"
                  className={`sf-primaryBtn ${!reservationCanConfirm ? "is-softDisabled" : ""}`}
                  onClick={createReservation}
                  disabled={reservationLoading}
                  aria-disabled={!reservationCanConfirm}
                >
                  {reservationLoading ? sfText("Confirmando...") : sfText("Confirmar reserva")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {bootsOpen && (
        <div className="sf-modalOverlay sf-centeredOverlay" onClick={() => setBootsOpen(false)}>
          <div className="sf-modalCard sf-bootsModal" onClick={(event) => event.stopPropagation()}>
            <div className="sf-bootsHero">
              <div className="sf-bootsHeroTop">
                <div className="sf-bootsPulse" aria-hidden="true">!!</div>
                <div>
                  <span>{sfText("Prioridad de cola")}</span>
                  <h3>{sfText("Boost de emergencia")}</h3>
                </div>
              </div>
              <p>
                {sfText("Sube este pedido en la cola y bloquea la posicion elegida antes de pagar.")}
              </p>

              <div className="sf-bootsRoute" aria-label={sfText("Resumen de salto en cola")}>
                <div className="sf-bootsCurrent">
                  <span>{sfText("Ahora")}</span>
                  <strong>#{bootsPositionLabel}</strong>
                  <small>
                    {bootsQueueLoading
                      ? sfText("Actualizando cola...")
                      : bootsCurrentPosition == null
                      ? sfText("Cola no disponible")
                      : sfText("Posición actual")}
                  </small>
                </div>
                <div className="sf-bootsRouteArrow" aria-hidden="true">
                  <span />
                </div>
                <div className="sf-bootsCurrent sf-bootsCurrent--target">
                  <span>{sfText("Objetivo")}</span>
                  <strong>{selectedBootsTargetLabel}</strong>
                  <small>
                    {selectedBootsOption
                      ? sfText("{} arriba", selectedBootsJumpLabel)
                      : sfText("Elige posición")}
                  </small>
                </div>
              </div>
            </div>

            <div className="sf-bootsOptionGroup" role="radiogroup" aria-label={sfText("Posiciones disponibles")}>
              <span>{sfText("Elige tu salto")}</span>
              {bootsOptions.length === 0 ? (
                <div className="sf-bootsEmpty">
                  {sfText("No hay posiciones disponibles para activar Boost ahora mismo.")}
                </div>
              ) : bootsOptions.map((option) => {
                const active =
                  String(option.targetPosition) === String(bootsTargetPosition);

                return (
                  <button
                    key={option.targetPosition}
                    type="button"
                    className={`sf-bootsOption ${active ? "is-active" : ""}`}
                    onClick={() => {
                      setBootsTargetPosition(String(option.targetPosition));
                      setBootsMessage("");
                    }}
                    role="radio"
                    aria-checked={active}
                  >
                    <strong>#{option.targetPosition}</strong>
                    <span>
                      {option.jumps === 1
                        ? sfText("Sube 1 puesto")
                        : sfText("Sube {} puestos", option.jumps)}
                    </span>
                    <em>{formatMoney(option.amount, boostCurrency)}</em>
                  </button>
                );
              })}
            </div>

            <small className="sf-bootsCheckoutNote">
              {cartHasBoost
                ? sfText("Ya hay un Boost en el carrito. Solo se permite uno por sesión.")
                : sfText("El Boost se añadirá al carrito y se cobrará al finalizar la compra.")}
            </small>

            {bootsMessage && <div className="sf-bootsMessage">{bootsMessage}</div>}

            <div className="sf-bootsActions">
              <button type="button" className="sf-secondaryBtn" onClick={() => setBootsOpen(false)}>
                {sfText("Cerrar")}
              </button>
              <button
                type="button"
                className="sf-primaryBtn sf-bootsActivate"
                onClick={activateBoots}
                disabled={!selectedBootsOption || bootsQueueLoading || cartHasBoost}
              >
                {cartHasBoost
                  ? sfText("Boost ya en carrito")
                  : selectedBootsOption
                  ? sfText("Activar Boost - {}", formatMoney(selectedBootsOption.amount, boostCurrency))
                  : sfText("Activar Boost")}
              </button>
            </div>
          </div>
        </div>
      )}

      <IncentiveFocusModal
        guide={!hasGridIncentiveBanner}
        open={gridIncentiveOpen}
        onClose={() => setGridIncentiveOpen(false)}
        active={Boolean(activeIncentive)}
        title={schedule?.title || giftHeadline}
        unlocked={Boolean(incentiveUnlocked)}
        inCart={giftInCart}
        targetLabel={gridIncentiveTargetLabel}
        currentLabel={gridIncentiveCurrentLabel}
        product={activeIncentive ? incentiveRewardTitle : nextRewardName}
        deadline={giftRemainingMs == null ? null : incentiveNowMs + giftRemainingMs}
        counterLabel={incentiveCounterLabel}
      />

      <CouponInfoModal
        currency={currency}
        open={couponInfoOpen}
        data={couponInfoData}
        validating={couponLoading}
        code={couponCode}
        onCodeChange={editCouponCode}
        onSubmitCode={validateCouponCode}
        onClose={() => setCouponInfoOpen(false)}
        onCart={() => { setCouponInfoOpen(false); setCartOpen(true); }}
        onChooseProducts={() => {
          setCouponInfoOpen(false);
          setCartOpen(false);
          setSearch("");
          if (categoryTabs[0]) setActiveTab(categoryTabs[0].id);
        }}
        onRemove={() => {
          removeCouponFromCart();
          setCouponInfoOpen(false);
        }}
        onValidate={() => applyCouponCode(couponInfoData?.coupon?.code || couponCode, { retry: true })}
      />

      <StorefrontTermsGateModal
        paymentCollector={partner?.paymentCollector}
        currency={currency}
        open={portalReady && !termsAccepted}
        partnerName={partner?.name || store?.partnerName || store?.storeName}
        onAccept={acceptStorefrontTerms}
      />
    </div>
  );
}
