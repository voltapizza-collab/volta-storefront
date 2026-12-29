import { useCommercialSeo } from "./utils/seo";
import { Routes, Route, useLocation } from "react-router-dom";
import PartnerPage from "./pages/PartnerPage";
import PartnerOrderPage from "./pages/PartnerOrderPage";
import StorePage from "./pages/StorePage";
import AdminStoresPage from "./pages/AdminStoresPage";
import MenuPage from "./pages/MenuPage";
import GlobalManager from "./pages/GlobalManager";
import Backoffice from "./pages/Backoffice";
import CouponGalleryPage from "./pages/CouponGalleryPage";
import GamePage from "./pages/GamePage";
import LandingPage from "./pages/LandingPage";
import ResourcesPage from "./pages/ResourcesPage";
import ResourcePage from "./pages/ResourcePage";
import ReservationCancelPage from "./pages/ReservationCancelPage";
import OrderTracking from "./pages/OrderTracking";
import ProductReviewPage from "./pages/ProductReviewPage";
import OnboardingFormPage from "./pages/OnboardingFormPage";
import CouponShortRedirect from "./pages/CouponShortRedirect";
import AppLayout from "./components/Layout/AppLayout";
import PosApp from "./pos/PosApp";

function BusinessAccess({ component: Component }) {
  const { pathname } = useLocation();
  return <Component key={pathname} />;
}

function App() {
  useCommercialSeo(useLocation());
  return (
    <AppLayout>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/recursos" element={<ResourcesPage />} />
        <Route path="/recursos/:slug" element={<ResourcePage />} />
        <Route path="/recursos/*" element={<ResourcePage />} />

        {/* ADMI */}
        <Route path="/admin/stores" element={<AdminStoresPage />} />
        <Route path="/reservation/:id/cancel" element={<ReservationCancelPage />} />
        <Route path="/seguimiento/:code" element={<OrderTracking />} />
        <Route path="/review/:token" element={<ProductReviewPage />} />
        <Route path="/onboarding/:token" element={<OnboardingFormPage />} />
        <Route path="/c/:code" element={<CouponShortRedirect />} />

        {/* STORE (motor de vents) */}
        <Route path="/:partnerSlug" element={<PartnerPage />} />
        <Route path="/:partnerSlug/coupons" element={<CouponGalleryPage />} />
        <Route path="/:partnerSlug/games/:gameSlug" element={<GamePage />} />
        <Route path="/:partnerSlug/order" element={<PartnerOrderPage />} />
        <Route path="/:partnerSlug/:storeSlug" element={<StorePage />} />
        <Route path="/:partnerSlug/:storeSlug/menu" element={<MenuPage />} />

        {/* GLOBAL MANAGER */}
        <Route path="/global-manager/*" element={<BusinessAccess component={GlobalManager} />} />

        {/* BACKOFFICE */}
        <Route path="/Backoffice/*" element={<BusinessAccess component={Backoffice} />} />
        <Route path="/backoffice/*" element={<BusinessAccess component={Backoffice} />} />
        <Route path="/pos/*" element={<BusinessAccess component={PosApp} />} />
        <Route path="/jugar" element={<GamePage fixedGameSlug="winning-number" />} />
        <Route path="/perfect-timing" element={<GamePage fixedGameSlug="perfect-timing" />} />
      </Routes>
    </AppLayout>
  );
}

export default App;
