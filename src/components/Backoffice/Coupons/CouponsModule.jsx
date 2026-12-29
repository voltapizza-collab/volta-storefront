import { useState, useEffect } from "react";
import OfferRenewals from "./OfferRenewals";
import SetupArt from "../Notifications/SetupArt";
import OfferPerformance from "./OfferPerformance";
import "../../../styles/OfferPerformance.css";
import OffersOverview from "./OffersOverview";
import GalleryManager from "./GalleryManager";
import CouponDirectory from "./CouponDirectory";
import OfferCreatePanel from "./OfferCreatePanel";
import OfferRedemptions from "./OfferRedemptions";
import PromosPanel from "./PromosPanel";
import DirectDiscountsPanel from "./DirectDiscountsPanel";
import IncentivesPanel from "./IncentivesPanel";
import ChannelShiftQrPanel from "./ChannelShiftQrPanel";
import "../../../styles/CouponsModule.css";


const sections = {
  create: { key: "coupons", title: "Cupones", art: "first-coupon", action: "Crear o editar cupones",
    description: "Genera cupones públicos o privados y busca los que ya has creado para editarlos.",
    track: "Consulta los canjes de hoy y de la semana, los pedidos y el descuento aplicado." },
  channelShiftQr: { key: "qr", title: "Tokens QR", art: "first-qr", action: "Crear y administrar tokens",
    description: "Crea un token, descarga su QR y activa o detén tus campañas.",
    track: "Compara aperturas históricas, cupones emitidos y canjes por campaña." },
  promos: { key: "promos", title: "Promos", art: "first-promo", action: "Crear o editar promos",
    description: "Combina productos, define un precio y programa cuándo aparece cada promo.",
    track: "Descubre qué combinaciones se venden más y cuánto suman en los pedidos." },
  directDiscounts: { key: "deals", title: "Top Deals", art: "first-deal", action: "Crear o editar Top Deals",
    description: "Selecciona productos y tiendas, ajusta la rebaja y define su duración.",
    track: "Compara las unidades vendidas y el importe de los productos con descuento." },
  incentives: { key: "incentives", title: "Incentivos", art: "first-gift", action: "Crear o editar incentivos",
    description: "Elige un regalo, su presentación, el importe mínimo y el horario.",
    track: "Consulta los regalos incluidos en pedidos y su valor por incentivo." },
};

function ChartArt() {
  return (
    <svg viewBox="0 0 160 90" aria-hidden="true">
      <g stroke="#351064" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M25 79h112" />
        <rect x="34" y="52" width="21" height="27" rx="4" fill="#ffb629" />
        <rect x="68" y="40" width="21" height="39" rx="4" fill="#fa6a65" />
        <rect x="102" y="26" width="21" height="53" rx="4" fill="#9b7afa" />
        <path d="m32 40 33-21 17 6 35-18m-14-2 16 1-4 14" fill="none" strokeWidth="4" />
      </g>
    </svg>
  );
}

export default function CouponsModule({ partner, language, renewalRequest, initialView = "overview", startCreating = false, direct = false }) {
  const partnerId = partner?.partnerId;
  const section = sections[initialView];
  const [view, setView] = useState(direct ? "edit" : "home");
  const [directory, setDirectory] = useState(false);
  const [editorMounted, setEditorMounted] = useState(direct);
  useEffect(() => {
    if (renewalRequest) { setEditorMounted(true); setView("edit"); setDirectory(initialView === "create"); }
  }, [renewalRequest, initialView]);
  if (!section) return (
    <section className="cp-shell"><div className="cp-panel">
      <div className="cp-head"><h2>Ofertas</h2></div>
      {initialView === "redemptions" ? <OfferRedemptions partnerId={partnerId} /> : <OffersOverview partnerId={partnerId} />}
    </div></section>
  );
  const edit = () => { setEditorMounted(true); setDirectory(false); setView("edit"); };
  const follow = () => setView("track");
  return (
    <section className="cp-shell cp-offers">
      <header className="op-header">
        <div>
          <div className="cp-kicker">Ofertas</div>
          <h2>{section.title}</h2>
        </div>
        {view !== "home" && <nav aria-label="Secciones de la oferta">
          <button type="button" onClick={() => setView("home")}>← Volver</button>
          <button type="button" onClick={view === "edit" ? follow : edit}>
            {view === "edit" ? "Ver seguimiento" : section.action}
          </button>
        </nav>}
      </header>
      {view === "home" && <div className={"op-choices" + (initialView === "create" ? " op-three" : "")}>
        <button type="button" onClick={edit} aria-label={section.action}>
          <SetupArt id={section.art} />
          <strong>{section.action}</strong>
          <span>{section.description}</span>
          <b aria-hidden="true">→</b>
        </button>
        {initialView === "create" && <button type="button" aria-label="Coupon Gallery" onClick={() => setView("gallery")}>
          <SetupArt id="public-gallery" />
          <strong>Coupon Gallery</strong>
          <span>Consulta las visitas, los cupones que se llevaron tus clientes y los disponibles. Ordena, edita o retira ofertas.</span>
          <b aria-hidden="true">→</b>
        </button>}
        <button type="button" onClick={follow} aria-label="Ver seguimiento">
          <ChartArt />
          <strong>Ver seguimiento</strong>
          <span>{section.track}</span>
          <b aria-hidden="true">→</b>
        </button>
      </div>}
      <OfferRenewals section={section.key} language={language} partnerId={partnerId} request={renewalRequest}>
      {view === "gallery" && <GalleryManager partnerId={partnerId} />}
      {view === "track" && <OfferPerformance partnerId={partnerId} section={section.key} />}
      {editorMounted && <div hidden={view !== "edit"} className="op-editor">
        {initialView === "create" && <>
          <div className="op-mode">
            <button type="button" aria-pressed={!directory} onClick={() => setDirectory(false)}>Crear cupones</button>
            <button type="button" aria-pressed={directory} onClick={() => setDirectory(true)}>Ver y editar existentes</button>
          </div>
          {directory && view === "edit" && <CouponDirectory partnerId={partnerId} />}
          <div hidden={directory}><OfferCreatePanel partnerId={partnerId} /></div>
        </>}
        {initialView === "channelShiftQr" && <ChannelShiftQrPanel partnerId={partnerId} />}
        {initialView === "promos" && <PromosPanel key={partnerId} partnerId={partnerId} language={language} visible={view === "edit"} />}
        {initialView === "directDiscounts" && <DirectDiscountsPanel partnerId={partnerId} />}
        {initialView === "incentives" && <IncentivesPanel renewalRequest={renewalRequest} language={language} partnerId={partnerId} startCreating={startCreating} />}
      </div>}
      </OfferRenewals>
    </section>
  );
}
