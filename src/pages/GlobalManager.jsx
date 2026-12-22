import api from '../setupAxios';
import { localManagerProduction } from '../apiBaseUrl';
import useWebSession from '../auth/useWebSession';
import React, { useState } from "react";
import "../styles/GlobalManager.css";


// módulos
import IngredientsModule from "../components/GlobalManager/IngredientsModule";
import FoodPackagesModule from '../components/GlobalManager/FoodPackagesModule';
import CategoriesModule from "../components/GlobalManager/CategoriesModule";
import SmsCreditsModule from "../components/GlobalManager/SmsCreditsModule";
import PosFleet from "../components/GlobalManager/PosFleet";
import PurchaseStudies from "../components/GlobalManager/PurchaseStudies";
import MyOrdersModule from "../components/GlobalManager/MyOrdersModule";
import BoostSettingsModule from "../components/GlobalManager/BoostSettingsModule";
import OnboardingModule from "../components/GlobalManager/OnboardingModule";
import PartnersModule from "../components/GlobalManager/PartnersModule";

// footer global
import AppFooter from "../components/Layout/AppFooter";

function ProductionNotice() {
  if (!localManagerProduction) return null;
  return <div className="gm-productionNotice">
    <strong>Producción</strong> · Los cambios afectan a datos reales.
  </div>;
}

export default function GlobalManager() {
  const [categoryTab, setCategoryTab] = useState("categories");
  const [activeModule, setActiveModule] = useState("myorders");

  const [auth, setAuth, checkingSession] = useWebSession("global_admin");

  const [loginForm, setLoginForm] = useState({
    username: "",
    password: "",
  });

  const [loginError, setLoginError] = useState("");

  // 🔥 HANDLE INPUT
  const handleLoginChange = (e) => {
    const { name, value } = e.target;
    setLoginForm((prev) => ({
      ...prev,
      [name]: value,
    }));
    setLoginError("");
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const response = await api.post('/api/auth/admin-login', loginForm);
      setAuth(response.data);
      setLoginForm({ username: "", password: "" });
      setLoginError("");
    } catch (error) {
      const status = error.response?.status;
      if (error.response?.data?.error === "admin_access_not_configured") {
        setLoginError("El acceso de administración necesita configuración en el servidor.");
      } else if (status === 401) {
        setLoginError("Credenciales inválidas.");
      } else if (status === 429) {
        setLoginError("Demasiados intentos. Espera unos minutos antes de volver a entrar.");
      } else {
        setLoginError("No se pudo conectar con el servicio de acceso. Inténtalo de nuevo.");
      }
    }
  };

  const handleLogout = () => {
    setAuth(null);

    setActiveModule("myorders");
  };

  // 🔥 LOGIN SCREEN
  if (checkingSession) return <div className="gm-loginScreen">Comprobando acceso…</div>;
  if (!auth) {
    return (
      <div className="gm-loginScreen">

        {/* FONDO (puedes reutilizar la pizza si quieres) */}
        <div className="gm-bgPizza" />

<div className="gm-loginCard">

  <ProductionNotice />
  <h1 className="gm-loginTitle">
    Global Manager
  </h1>

  <form onSubmit={handleLogin} className="gm-loginForm">

    <input
      type="text"
      name="username"
      value={loginForm.username}
      onChange={handleLoginChange}
      placeholder="user"
      className="gm-input"
    />

    <input
      type="password"
      name="password"
      value={loginForm.password}
      onChange={handleLoginChange}
      placeholder="password"
      className="gm-input"
    />

    {loginError && (
      <div className="gm-loginError">
        {loginError}
      </div>
    )}

    <button type="submit" className="gm-loginBtn">
      enter
    </button>

  </form>

</div>
      </div>
    );
  }

  // 🔥 APP
  return (
    <div className="gm-container">

      {/* SIDEBAR */}
      <div className="gm-sidebar">

        <div className="gm-title">
          Volta — Global Manager
        </div>

        <ProductionNotice />
        <div className="gm-nav">

          <button
            className={`gm-btn ${
              activeModule === "myorders" ? "active" : ""
            }`}
            onClick={() => setActiveModule("myorders")}
          >
            My Orders
          </button>

          <button
            className={`gm-btn ${
              activeModule === "ingredients" ? "active" : ""
            }`}
            onClick={() => setActiveModule("ingredients")}
          >
            Ingredients
          </button>

          <button
            className={`gm-btn ${
              activeModule === "categories" ? "active" : ""
            }`}
            onClick={() => setActiveModule("categories")}
          >
            Categorías y paquetes
          </button>

          <button
            className={`gm-btn ${
              activeModule === "smsCredits" ? "active" : ""
            }`}
            onClick={() => setActiveModule("smsCredits")}
          >
            SMS Credits
          </button>

          <button
            className={`gm-btn ${
              activeModule === "boostSettings" ? "active" : ""
            }`}
            onClick={() => setActiveModule("boostSettings")}
          >
            Boost
          </button>

          <button
            className={`gm-btn ${
              activeModule === "onboarding" ? "active" : ""
            }`}
            onClick={() => setActiveModule("onboarding")}
          >
            Onboarding
          </button>

          <button
            className={`gm-btn ${
              activeModule === "partners" ? "active" : ""
            }`}
            onClick={() => setActiveModule("partners")}
          >
            Partners
          </button>

          <button className={activeModule === "posFleet" ? "gm-btn active" : "gm-btn"} onClick={() => setActiveModule("posFleet")}>
            Red de POS
          </button>

          <button className={activeModule === "studies" ? "gm-btn active" : "gm-btn"} onClick={() => setActiveModule("studies")}>
            Estudios de compra
          </button>

        </div>

        <button className="gm-logoutBtn" onClick={handleLogout}>
          Logout
        </button>

      </div>

      {/* MAIN */}
      <div className="gm-main">

        <div className="gm-workspace">
          {activeModule === "myorders" && <MyOrdersModule />}
          {activeModule === "posFleet" && <PosFleet />}
          {activeModule === "studies" && <PurchaseStudies />}
          {activeModule === "ingredients" && <IngredientsModule />}
          {activeModule === "categories" && <>
            <div className="food-tabs"><button type="button" aria-pressed={categoryTab === 'categories'} onClick={() => setCategoryTab('categories')}>Categorías</button><button type="button" aria-pressed={categoryTab === 'packages'} onClick={() => setCategoryTab('packages')}>Paquetes de comida</button></div>
            {categoryTab === 'categories' ? <CategoriesModule /> : <FoodPackagesModule />}
          </>}
          {activeModule === "smsCredits" && <SmsCreditsModule />}
          {activeModule === "boostSettings" && <BoostSettingsModule />}
          {activeModule === "onboarding" && <OnboardingModule />}
          {activeModule === "partners" && <PartnersModule />}

          {!["myorders", "posFleet", "studies", "ingredients", "categories", "smsCredits", "boostSettings", "onboarding", "partners"].includes(activeModule) && (
            <div style={{ opacity: 0.6 }}>
              Module not implemented yet
            </div>
          )}
        </div>

        <AppFooter />

      </div>
    </div>
  );
}
