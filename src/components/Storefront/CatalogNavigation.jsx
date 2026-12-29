import { sfText } from "../../utils/storefrontLocale";
import { memo, useEffect, useRef } from "react";

const CatalogNavigation = memo(function CatalogNavigation({ offers, categories, activeId, onSelect }) {
  const scroller = useRef(null);
  useEffect(() => {
    const rail = scroller.current;
    const button = Array.from(rail?.children || []).find(child => child.dataset.categoryId === String(activeId));
    if (!button || !rail.getClientRects().length) return;
    const railRect = rail.getBoundingClientRect(), buttonRect = button.getBoundingClientRect();
    if (buttonRect.left < railRect.left || buttonRect.right > railRect.right) {
      rail.scrollTo?.({ left: rail.scrollLeft + buttonRect.left - railRect.left, behavior: "auto" });
    }
  }, [activeId]);
  const selectedOffer = offers.some(offer => offer.id === activeId) ? activeId : "";
  return (
    <nav className="sf-catalogNav" aria-label={sfText("Categorías y ofertas")}>
      {offers.length > 0 && <div className="sf-catalogOffers">
        <label className="sf-catalogOfferSelect">
          <span className="sf-catalogSrOnly">{sfText("Ofertas")}</span>
          <select aria-label={sfText("Ofertas")} value={selectedOffer} onChange={event => onSelect(event.target.value)}>
            <option value="" disabled>{sfText("Ofertas")}</option>
            {offers.map(offer => <option key={offer.id} value={offer.id}>{offer.label}</option>)}
          </select>
        </label>
        <div className="sf-catalogOfferButtons">
          {offers.map(offer => <button type="button" key={offer.id} aria-pressed={offer.id === activeId}
            onClick={() => onSelect(offer.id)}>{offer.label}</button>)}
        </div>
      </div>}
      <div className="sf-catalogCategories" ref={scroller}>
        {categories.map(category => <button type="button" key={category.id} data-category-id={category.id}
          aria-pressed={category.id === activeId} onClick={() => onSelect(category.id)}>{category.label}</button>)}
      </div>
    </nav>
  );
});

export default CatalogNavigation;

export function CatalogFocusCategory({ offers, categories, activeId, onSelect, resultCount, searching = false }) {
  const items = [...offers, ...categories];
  const active = items.find(item => item.id === activeId);
  const countLabel = `${resultCount} ${resultCount === 1 ? sfText("producto") : sfText("productos")}`;
  return <div className={`sf-catalogFocusCategory${searching ? "" : " sf-catalogFocusCategory--picker"}`}>
    <div className="sf-catalogFocusCategory__copy" aria-hidden="true">
      <strong>{searching ? sfText("Resultados") : active?.label || sfText("Categorías")}</strong>
      <span>{searching ? countLabel : <>{sfText("Cambiar")}<span className="sf-catalogFocusCategory__hintDetail"> {sfText("categoría")}</span></>}</span>
    </div>
    {!searching && <>
      <svg className="sf-catalogFocusCategory__chevron" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m7 10 5 5 5-5" /></svg>
      <select aria-label={sfText("Cambiar categoría")} title={sfText("Desliza para cambiar de categoría o toca para elegir")} value={active ? String(activeId) : ""} onChange={event => {
        const item = items.find(candidate => String(candidate.id) === event.target.value);
        if (item) onSelect(item.id);
      }}>
        {!active && <option value="" disabled>{sfText("Categorías")}</option>}
        {offers.length > 0 && <optgroup label={sfText("Ofertas")}>{offers.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>}
        {categories.length > 0 && <optgroup label={sfText("Categorías")}>{categories.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>}
      </select>
    </>}
    <span className="sf-catalogSrOnly" role="status" aria-live="polite" aria-atomic="true">{searching ? sfText("Resultados") : active?.label || sfText("Categorías")}: {countLabel}</span>
  </div>;
}

export function CatalogSearch({ value, onChange, onClose, resultCount = 0, autoFocus = false }) {
  const inputRef = useRef(null);
  useEffect(() => { if (autoFocus && inputRef.current?.getClientRects().length) inputRef.current.focus({ preventScroll: true }); }, [autoFocus]);
  const close = () => { onChange(""); onClose(); };
  return <form className="sf-catalogSearch" role="search" aria-label={sfText("Buscar en la tienda")} onKeyDown={event => {
    if (event.key === "Escape" && !event.nativeEvent.isComposing) { event.preventDefault(); event.stopPropagation(); close(); }
  }} onSubmit={event => {
    event.preventDefault(); event.currentTarget.querySelector("input")?.blur();
  }}>
    <div className="sf-catalogSearch__field">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg>
      <input ref={inputRef} type="search" aria-label={sfText("Buscar productos o ingredientes")} placeholder={sfText("Producto o ingrediente")} autoComplete="off" enterKeyHint="search"
        value={value} onChange={event => onChange(event.target.value)} />
      {value.trim() && <span className="sf-catalogSearch__count" aria-hidden="true">{resultCount}</span>}
      {value && <button className="sf-catalogSearch__clear" type="button" aria-label={sfText("Borrar búsqueda")} onClick={() => { onChange(""); inputRef.current?.focus(); }}>×</button>}
    </div>
    <button className="sf-catalogSearch__close" type="button" onClick={close} aria-label={sfText("Cerrar búsqueda")}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 12H4m7-7-7 7 7 7"/>
      </svg>
      {sfText("Cerrar")}
    </button>
    <p className="sf-catalogSearch__hint" role="status" aria-live="polite" aria-atomic="true">{value.trim()
      ? sfText("{} {} en la vitrina", resultCount, resultCount === 1 ? sfText("producto encontrado") : sfText("productos encontrados"))
      : sfText("Buscar productos o ingredientes")}</p>
  </form>;
}

export function CatalogTools({ children, showCoupons = false, freeDelivery = false, showCustomPizza = false, showHalfAndHalf = false }) {
  const ref = useRef(null);
  const discover = { theme: "discover", lead: sfText("Descubre"), label: sfText("más") };
  const benefits = [
    ...(showCoupons ? [{ theme: "coupons", lead: sfText("Tus"), label: sfText("cupones") }] : []),
    ...(showCoupons && freeDelivery ? [{ theme: "delivery", lead: sfText("Envío"), label: sfText("gratis") }] : []),
    ...(showCustomPizza ? [{ theme: "custom", lead: sfText("Arma tu"), label: "pizza" }] : []),
    ...(showHalfAndHalf ? [{ theme: "halves", lead: sfText("Mitad y"), label: sfText("mitad") }] : []),
  ];
  // Separate each pair of available benefits with the invitation to open the menu.
  const messages = [discover];
  benefits.forEach((benefit, index) => {
    if (index > 0 && index % 2 === 0) messages.push(discover);
    messages.push(benefit);
  });
  const slides = messages.length > 1 ? [...messages, messages[0]] : messages;
  const description = sfText("Descubre más{}", benefits.length ? `: ${benefits.map(({ lead, label }) => `${lead} ${label}`).join(", ")}` : "");
  useEffect(() => {
    const outside = event => { if (ref.current?.open && !ref.current.contains(event.target)) ref.current.open = false; };
    const escape = event => {
      if (event.key === "Escape" && ref.current?.open) {
        event.stopPropagation(); ref.current.open = false; ref.current.querySelector("summary").focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, []);
  return <details className="sf-catalogTools" ref={ref}>
    <summary aria-label={description} title={description}>
      <span className="sf-catalogTools__window" aria-hidden="true">
        <span key={messages.map(message => message.theme).join("-")} className={`sf-catalogTools__track sf-catalogTools__track--${messages.length}`}>
          {slides.map((message, index) => <span className={`sf-catalogTools__label sf-catalogTools__label--${message.theme}`} key={`${message.theme}-${index}`}>
            <span className="sf-catalogTools__copy"><span>{message.lead}</span><strong>{message.label}</strong></span>
            <svg className="sf-catalogTools__chevron" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m3 4.5 3 3 3-3" /></svg>
          </span>)}
        </span>
      </span>
    </summary>
    <div onClick={event => { if (event.target.closest("button, a")) ref.current.open = false; }}>{children}</div>
  </details>;
}
