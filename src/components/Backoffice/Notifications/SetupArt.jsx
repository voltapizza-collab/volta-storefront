import GiftEngine from "./GiftEngine";

function Smile() {
  return (
    <g strokeWidth="4">
      <path d="M110 86q6-13 12 0m35 0q6-13 12 0m-37 6q8 11 16 0" />
      <path stroke="#ff735b" strokeWidth="6" d="M104 94h6m60 0h6" />
    </g>
  );
}

function Illustration({ id }) {
  if (id === "renew-gift") return (
    <g>
      <path d="M124 47C65 32 102-8 124 47c21-55 59-15 0 0Z" fill="#ffb5af" stroke="#cf2261" strokeWidth="7" />
      <rect x="69" y="52" width="112" height="75" rx="13" fill="#ffa825"/>
      <rect x="61" y="42" width="128" height="27" rx="8" fill="#ffda54"/>
      <path d="M113 43h23v26h-23z" fill="#ff5970"/>
      <path d="M91 87l9-5m35 0 9 5m-47 6v3m42-3v3m-28 15q8-10 16 0" />
      <path d="M86 100h7m50 0h7" stroke="#ff735b" strokeWidth="6"/>
      <circle cx="185" cy="94" r="36" fill="#a588ff"/>
      <circle cx="185" cy="94" r="28" fill="#fffdf3"/>
      <path d="M185 75v19l14 7m-22-48h16m-8 0v5"/>
    </g>
  );
  if (id === "first-coupon") return (
    <g transform="rotate(-9 140 77)">
      <path d="M66 51h148v17a13 13 0 0 0 0 26v25H66V94a13 13 0 0 0 0-26Z" fill="#8446d3"/>
      <path d="M66 39h148v22a13 13 0 0 0 0 26v23H66V87a13 13 0 0 0 0-26Z" fill="#ffd044"/>
      <path d="M92 44v61m96-61v61" strokeDasharray="4 7" strokeWidth="3" />
      <g transform="translate(0 -10)"><Smile /></g>
      <circle cx="184" cy="38" r="25" fill="#f95358"/>
      <path d="M176 47l16-18m-16 2h.1m16 14h.1" stroke="#fff4cc" strokeWidth="6" />
    </g>
  );
  if (id === "first-qr") return (
    <g transform="rotate(8 140 75)">
      <rect x="94" y="12" width="92" height="117" rx="17" fill="#8052db"/>
      <rect x="101" y="19" width="78" height="99" rx="11" fill="#fff5ce"/>
      <path d="M129 24h22"/>
      <path d="M112 39h15v15h-15zM153 39h15v15h-15zM112 80h15v15h-15z" fill="#ffd044" />
      <path d="M135 40v9h8m-5 10v8h12m11 14h6v12h-14m-42-29h14m13 13v12m15-22h15" strokeWidth="6"/>
      <path d="M78 71h124" stroke="#f74957" strokeWidth="5" />
      <path d="M83 47V33h13m88 0h13v14M83 92v13h13m88 0h13V92" stroke="#f74957"/>
    </g>
  );
  if (id === "public-gallery") return (
    <g>
      <rect x="79" y="47" width="122" height="77" rx="7" fill="#8052db"/>
      <rect x="90" y="56" width="100" height="57" rx="4" fill="#ffd044"/>
      <path d="M68 52l18-30h108l18 30v5c0 18-29 18-29 0 0 18-29 18-29 0 0 18-28 18-28 0 0 18-29 18-29 0 0 18-29 18-29 0Z" fill="#ff6059"/>
      <path d="M108 22 97 52v5c0 18 29 18 29 0v-5l4-30Zm42 0 4 30v5c0 18 29 18 29 0v-5l-11-30Z" fill="#fff4cb" strokeWidth="3"/>
      <Smile />
    </g>
  );
  if (id === "first-promo") return (
    <g transform="rotate(-5 140 75)">
      <path d="M83 57 115 24h53l31 33-9 63H91Z" fill="#8052db"/>
      <path d="M125 39V26a15 15 0 0 1 30 0v13" strokeWidth="7" />
      <path d="M83 57h116l-9 63H91Z" fill="#ffd044"/>
      <path d="M83 57 66 77h46l28-20 27 20h47l-15-20Z" fill="#ff684e" />
      <g transform="translate(0 6)"><Smile /></g>
    </g>
  );
  return (
    <g transform="rotate(-10 140 76)">
      <path fill="#ff674d" d="M110 59 51 39l26 33-25-3 36 32h47Z" />
      <path fill="#ffd044" d="M108 65 75 54l30 32Z" stroke="none"/>
      <path fill="#8052db" d="M121 35h66l32 40-32 40h-66L89 75Z" />
      <path fill="#ffd044" d="M139 15 157 49l40 6-29 28 7 39-36-18-36 18 7-39-29-28 40-6Z" />
      <g transform="translate(0 -12)"><Smile /></g>
    </g>
  );
}

export default function SetupArt({ id }) {
  if (id === "first-gift") return <GiftEngine />;
  const renewalArt = { "renew-coupons":"first-coupon", "renew-qr":"first-qr", "renew-promos":"first-promo", "renew-deals":"first-deal" };
  return (
    <svg className="bo-gift-engine" viewBox="0 0 280 150" fill="none" aria-hidden="true">
      <ellipse cx="142" cy="137" rx="82" ry="7" fill="#4a106b" opacity=".12" />
      <g strokeLinecap="round" strokeLinejoin="round">
        <path stroke="#b25112" strokeWidth="4" d="M19 80h24M30 96h18m-6 15h13" />
        <path fill="#ffb400" d="m41 13 5 14 14 5-14 5-5 14-5-14-14-5 14-5zm196 76 5 12 12 5-12 5-5 12-5-12-12-5 12-5z" />
        <g stroke="#371169" strokeWidth="4"><Illustration id={renewalArt[id] || id} />
          {renewalArt[id] && <g>
            <circle cx="199" cy="106" r="32" fill="#ff6878"/>
            <circle cx="199" cy="106" r="25" fill="#fffae8"/>
            <path d="M199 90v16l12 6m-20-42h16m-8 0v5" />
          </g>}</g>
        <path fill="#ffcd1d" stroke="#371169" strokeWidth="3" d="m236 6-22 26 13 1-4 18 27-29h-16z" />
        <path stroke="#e63959" strokeWidth="4" d="m76 28-8-12m127 8 4-10m40 52 13-4" />
      </g>
    </svg>
  );
}
