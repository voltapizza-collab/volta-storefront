import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import StorePage, { searchCatalog, StorefrontTermsGateModal } from './StorePage';
import api from '../services/api';
import * as funnel from '../utils/storefrontFunnel';

let mockSlug = 'a';
let mockLocation;
jest.mock('react-router-dom', () => ({
  useParams: () => ({ partnerSlug: mockSlug, storeSlug: 'centro' }),
  useLocation: () => mockLocation, useNavigate: () => jest.fn(),
  Link: ({children}) => children,
}), {virtual:true});
jest.mock('../services/api', () => ({__esModule:true,default:{get:jest.fn(),post:jest.fn()}}));
jest.mock('../utils/seo', () => ({buildStorefrontSeo:()=>({}),usePublicSeo:()=>{}}));
const product = (slug, id=1) => ({pizzaId:id,name:`Pizza ${slug} ${id}`,categoryId:1,category:'Pizzas',categoryHalfAndHalf:true,
  selectSize:['S','M'],priceBySize:{S:8,M:10},available:true,ingredients:[]});
const draft = () => JSON.parse(localStorage.getItem(`volta-repeat-cart-draft:${mockSlug}:centro`))?.items || [];
const status = () => document.querySelector('.sf-cartAdditionNotice');
beforeEach(()=>{
  jest.clearAllMocks();localStorage.clear();sessionStorage.clear();
  mockSlug='a';mockLocation={pathname:'/a/centro',search:'',state:null};
  window.scrollTo=jest.fn();Element.prototype.scrollTo=jest.fn();
  api.post.mockResolvedValue({});
  api.get.mockImplementation(async path=>{
    if(path.startsWith('/partners/')) return {id:mockSlug==='a'?1:2,slug:mockSlug,name:`Negocio ${mockSlug}`,currency:mockSlug==='a'?'EUR':'USD',paymentCollector:{displayName:'Plataforma común'}};
    if(path.endsWith('/menu')) return {store:{id:mockSlug==='a'?1:2,partnerId:mockSlug==='a'?1:2,slug:'centro',storeName:'Centro',pickupEnabled:true},menu:[product(mockSlug),product(mockSlug,2)]};
    if(path.includes('/availability/'))return {acceptingOrders:true,serviceOpen:true,days:[],paymentMethods:['card']};
    return [];
  });
});

test('the card and cart icon open one product detail without adding or turning over', async () => {
  const get = api.get.getMockImplementation();
  api.get.mockImplementation(async path => {
    const data = await get(path);
    if (path.endsWith('/menu')) Object.assign(data.menu[0], { image: '/one.jpg', description: 'Tomate y albahaca' });
    return data;
  });
  render(<StorePage />);
  const buy = await screen.findByRole('button', {name:'Comprar Pizza a 1'});
  const toolbar = document.querySelector('.sf-catalogMobileToolbar');
  expect(toolbar.querySelector('.sf-giftBanner[data-phase="guide"] + .sf-catalogSearchToggle + .lsf-cartbtn')).toBeInTheDocument();
  const card = buy.closest('.lsf-card');
  expect(card.querySelector('.lsf-flip__back')).toBeNull();
  for (const target of [card, card.querySelector('img'), card.querySelector('.lsf-card__name'),
    card.querySelector('.lsf-card__price'), buy]) {
    fireEvent.click(target);
    const detail = screen.getByRole('dialog', {name:'Pizza a 1'});
    expect(detail).toHaveTextContent('Tomate y albahaca');
    expect(detail.querySelector('.sf-sizeDetail')).toBeNull();
    expect(card).not.toHaveClass('is-flipped');
    fireEvent.click(within(detail).getByRole('button', {name:'Volver al menú'}));
    expect(draft()).toHaveLength(0);
  }
  fireEvent.change(screen.getByRole('combobox', {name:'Ofertas'}), {target:{value:'__TRENDING__'}});
  fireEvent.click(document.querySelector('.lsf-grid--trending .lsf-card__image'));
  expect(screen.getByRole('dialog', {name:'Pizza a 1'})).toHaveTextContent('Tomate y albahaca');
  expect(draft()).toHaveLength(0);
});

test('Top Deal details require confirmation and fixed promos show details without flipping and keep their quick-add icon', async () => {
  const get = api.get.getMockImplementation();
  api.get.mockImplementation(async path => {
    const data = await get(path);
    if (!path.endsWith('/menu')) return data;
    data.menu[0].directDiscount = {id: 5, kind:'FIXED_PRICE', value:5, remainingQuantity:2};
    data.promos = [{id:9, title:'Combo fijo', totalPrice:12,
      items:[{pizzaId:2, name:'Pizza a 2', size:'M', quantity:2}]}];
    return data;
  });
  render(<StorePage />);
  const buy = await screen.findByRole('button', {name:'Comprar Pizza a 1'});
  fireEvent.click(buy.closest('.lsf-card--topDeal').querySelector('.lsf-card__image'));
  const detail = screen.getByRole('dialog', {name:'Pizza a 1'});
  expect(detail.querySelector('.sf-directDiscountNotice')).toBeInTheDocument();
  fireEvent.click(within(detail).getByRole('button', {name:'Volver al menú'}));
  fireEvent.change(screen.getByRole('combobox', {name:'Ofertas'}), {target:{value:'__PROMOS__'}});
  const icon = await screen.findByRole('button', {name:'Elegir promo Combo fijo'});
  const promo = icon.closest('.lsf-card');
  fireEvent.click(promo.querySelector('.lsf-card__image'));
  expect(promo).not.toHaveClass('is-flipped');
  expect(promo.querySelector('.lsf-flip__back')).toBeNull();
  const picker=screen.getByRole('dialog',{name:'Combo fijo'});
  expect(picker).toHaveTextContent('Pizza a 2');
  expect(draft()).toHaveLength(0);
  fireEvent.keyDown(picker,{key:'Escape'});
  expect(picker).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Ver promo Combo fijo'}));
  fireEvent.click(within(screen.getByRole('dialog',{name:'Combo fijo'})).getByText('Volver al menú'));
  expect(draft()).toHaveLength(0);
  fireEvent.click(icon);
  await waitFor(() => expect(draft()).toHaveLength(1));
  expect(draft()[0]).toMatchObject({type:'PROMO',promoId:9,subtotal:12});
});

test.each([['a','€'],['b','US$']])('return does not add; a completed product adds the selected quantity and currency for %s',async(slug,symbol)=>{
  mockSlug=slug;mockLocation={pathname:`/${slug}/centro`,search:'',state:null};
  render(<StorePage/>);
  fireEvent.click(await screen.findByRole('button',{name:`Comprar Pizza ${slug} 1`}));
  let modal=within(document.querySelector('.sf-standardProductModal'));
  expect(modal.getByRole('button',{name:'Elige un tamaño'})).toBeDisabled();
  fireEvent.click(modal.getByRole('button',{name:'Volver al menú'}));
  expect(draft()).toHaveLength(0);
  expect(status()).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:`Comprar Pizza ${slug} 1`}));
  modal=within(document.querySelector('.sf-standardProductModal'));
  fireEvent.click(modal.getByRole('button',{name:new RegExp(`^M 10,00`)}));
  fireEvent.click(modal.getByRole('button',{name:'+',exact:true}));
  fireEvent.click(modal.getByRole('button',{name:/^Añadir · 20,00/}));
  await waitFor(()=>expect(draft()).toHaveLength(1));
  expect(draft()[0]).toMatchObject({name:`Pizza ${slug} 1`,size:'M',qty:2,subtotal:20});
  expect(status()).toHaveTextContent(`2 × Pizza ${slug} 1 · 20,00 ${symbol}`);
  expect(status()).toHaveAttribute('role','status');
  expect(api.post).not.toHaveBeenCalledWith('/api/checkout/session', expect.anything());
  fireEvent.click(screen.getByRole('button',{name:/^Ver pedido,/}));
  expect(document.querySelector('.sf-cartList')).toHaveTextContent(`20,00 ${symbol}`);
  expect(status()).not.toBeInTheDocument();
  expect(screen.getByRole('region', {name:'Modalidad del pedido'})).toHaveTextContent(`Pedido en Negocio ${slug}`);
  fireEvent.click(screen.getByRole('radio', {name:/Tarjeta/}));
  const payment = screen.getByRole('dialog', {name:'¿Cómo quieres pagar?'});
  expect(within(payment).getByRole('region', {name:'Modalidad del pedido'})).toHaveTextContent(`Pedido en Negocio ${slug}`);
  expect(payment).not.toHaveTextContent(`Negocio ${slug === 'a' ? 'b' : 'a'}`);
  expect(payment).toHaveTextContent('Cobro gestionado por Plataforma común.');
  expect(api.post).not.toHaveBeenCalledWith('/api/checkout/session', expect.anything());
});

test.each([true, false])('the minimum hint follows items added with payNow=%s', async payNow => {
  localStorage.setItem('volta_storefront_terms_2026-12-platform-identity-v4', 'accepted');
  const get = api.get.getMockImplementation();
  api.get.mockImplementation(async path => path === '/partners/a'
    ? { ...await get(path), minimumPaymentAmount: 16, storefrontButtonConfig: { payNow } }
    : get(path));
  render(<StorePage />);
  for (const id of [1, 2]) {
    fireEvent.click(await screen.findByRole('button', { name: 'Comprar Pizza a ' + id }));
    const modal = within(document.querySelector('.sf-standardProductModal'));
    fireEvent.click(modal.getByRole('button', { name: /^S 8,00/ }));
    fireEvent.click(modal.getByRole('button', { name: /^Añadir · 8,00/ }));
    await waitFor(() => expect(draft()).toHaveLength(id));
    const button = screen.queryByRole('button', { name: /^Ver pedido,/ });
    expect(Boolean(button)).toBe(payNow);
    if (id === 1) expect(button || status()).toHaveTextContent('Faltan 8,00 € para el mínimo');
    else expect(screen.queryByText(/para el mínimo/)).not.toBeInTheDocument();
  }
});

test('terms use the selected commercial identity and the platform identity from the API',()=>{
  const collector = {displayName:'Plataforma común',legalName:'Operador de prueba SL',taxId:'TEST-123',address:'Dirección de prueba',contactEmail:'soporte@example.test'};
  const onAccept = jest.fn();
  const view = render(<StorefrontTermsGateModal open partnerName="Pizzería A" currency="EUR" paymentCollector={collector} onAccept={onAccept}/>);
  const dialog = screen.getByRole('dialog');
  expect(dialog).toHaveTextContent('Tu pedido corresponde a Pizzería A');
  expect(dialog).toHaveTextContent('Plataforma común gestiona el cobro online');
  expect(dialog).toHaveTextContent('Operador de prueba SL - NIF TEST-123');
  expect(dialog).not.toHaveTextContent('MYCRUSHPIZZA');
  view.rerender(<StorefrontTermsGateModal open partnerName="Pizzería B" currency="USD" paymentCollector={collector} onAccept={onAccept}/>);
  expect(dialog).toHaveTextContent('Tu pedido corresponde a Pizzería B');
  expect(dialog).not.toHaveTextContent('Pizzería A');
  expect(dialog).toHaveTextContent('Precios en USD');
  fireEvent.click(screen.getByRole('button',{name:'Acepto y entrar'}));
  expect(onAccept).toHaveBeenCalledTimes(1);
});

test('half-and-half returns without adding and keeps its existing price rule when added',async()=>{
  render(<StorePage/>);
  fireEvent.click(await screen.findByRole('button',{name:'Mitad / Mitad'}));
  let modal=within(document.querySelector('.sf-halfModal'));
  expect(modal.getByRole('button',{name:'Elige un tamaño'})).toBeDisabled();
  fireEvent.click(modal.getAllByRole('button',{name:'Volver al menú'}).find(button=>button.textContent.includes('Volver')));
  expect(draft()).toHaveLength(0);
  fireEvent.click(screen.getByRole('button',{name:'Mitad / Mitad'}));
  modal=within(document.querySelector('.sf-halfModal'));
  fireEvent.click(modal.getByRole('button',{name:/^M 10,00/}));
  fireEvent.click(modal.getByRole('button',{name:/^Añadir · 10,00/}));
  await waitFor(()=>expect(draft()).toHaveLength(1));
  expect(draft()[0]).toMatchObject({type:'HALF_HALF',leftPizzaId:1,rightPizzaId:2,subtotal:10});
  expect(status()).toHaveTextContent('Añadido al pedido');
  expect(api.post).not.toHaveBeenCalledWith('/api/checkout/session', expect.anything());
});

test('promotion identifies the missing category, preserves an empty cart on return, and adds only complete choices',async()=>{
  const previous=api.get.getMockImplementation();
  api.get.mockImplementation(async path=>{
    const data=await previous(path);
    return path.endsWith('/menu')?{...data,promos:[{id:7,title:'Combo',totalPrice:15,items:[{type:'CATEGORY',categoryId:1,categoryName:'Pizzas',quantity:2,size:'M'}]}]}:data;
  });
  render(<StorePage/>);
  fireEvent.change(await screen.findByRole('combobox',{name:'Ofertas'}), {target:{value:'__PROMOS__'}});
  fireEvent.click(await screen.findByRole('button',{name:'Ver promo Combo'}));
  let modal=within(document.querySelector('.sf-promoPickerModal'));
  fireEvent.click(modal.getByRole('button',{name:/^Añadir/}));
  expect(modal.getByRole('alert')).toHaveTextContent('Elige 2 de Pizzas');
  expect(draft()).toHaveLength(0);
  fireEvent.click(modal.getByRole('button',{name:'Volver al menú'}));
  expect(draft()).toHaveLength(0);
  fireEvent.click(screen.getByRole('button',{name:'Elegir promo Combo'}));
  modal=within(document.querySelector('.sf-promoPickerModal'));
  fireEvent.click(modal.getByRole('button',{name:/Pizza a 1/}));
  fireEvent.click(modal.getByRole('button',{name:/Pizza a 2/}));
  fireEvent.click(modal.getByRole('button',{name:/^Añadir/}));
  await waitFor(()=>expect(draft()).toHaveLength(1));
  expect(draft()[0]).toMatchObject({type:'PROMO',promoId:7,subtotal:15});
  expect(draft()[0].promoItems).toHaveLength(2);
  expect(status()).toHaveTextContent('1 × Combo · 15,00 €');
});

test('a confirmation and cart do not leak when navigating to another business',async()=>{
  const view=render(<StorePage/>);
  fireEvent.click(await screen.findByRole('button',{name:'Comprar Pizza a 1'}));
  const modal=within(document.querySelector('.sf-standardProductModal'));
  fireEvent.click(modal.getByRole('button',{name:/^M 10,00/}));
  fireEvent.click(modal.getByRole('button',{name:/^Añadir/}));
  expect(status()).toHaveTextContent('Pizza a 1');
  mockSlug='b';mockLocation={pathname:'/b/centro',search:'',state:null};
  view.rerender(<StorePage/>);
  await screen.findByRole('button',{name:'Comprar Pizza b 1'});
  expect(status()).not.toBeInTheDocument();
  expect(draft()).toHaveLength(0);
  expect(screen.queryByRole('button',{name:/^Ver pedido,/})).not.toBeInTheDocument();
});

test('MET-01 tracks explicit returns to the menu without overwriting additions or transitions to payment', async () => {
  const events = jest.spyOn(funnel, 'record').mockImplementation(() => undefined);
  const steps = () => events.mock.calls.map(([, , , step]) => step);
  try {
    funnel.consent(1, true);
    render(<StorePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Acepto y entrar' }, { timeout: 3500 }));
    const open = screen.getByRole('button', { name: 'Comprar Pizza a 1' });
    fireEvent.click(open);
    fireEvent.click(screen.getByRole('button', { name: 'Volver al menú' }));
    expect(steps().slice(-3)).toEqual(['menu', 'product', 'menu']);
    expect(draft()).toHaveLength(0);

    fireEvent.click(open);
    const modal = within(document.querySelector('.sf-standardProductModal'));
    fireEvent.click(modal.getByRole('button', { name: /^M 10,00/ }));
    fireEvent.click(modal.getByRole('button', { name: /^Añadir · 10,00/ }));
    expect(steps().slice(-2)).toEqual(['product', 'added']);
    fireEvent.click(screen.getByRole('button', { name: /^Ver pedido,/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Seguir comprando' }));
    expect(steps().slice(-2)).toEqual(['cart', 'menu']);
    expect(draft()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /^Ver pedido,/ }));
    fireEvent.click(screen.getByRole('radio', { name: /Tarjeta/ }));
    expect(steps().slice(-2)).toEqual(['cart', 'methods']);
    expect(steps().filter(step => step === 'added')).toHaveLength(1);
    expect(events.mock.calls.every(([business, store]) => business === 1 && store === 1)).toBe(true);
  } finally {
    events.mockRestore();
  }
}, 10000);

test('unpriced products and sizes are absent from Trending, product picker and fixed promos', async () => {
  const get = api.get.getMockImplementation();
  api.get.mockImplementation(async path => {
    const data = await get(path);
    if (!path.endsWith('/menu')) return data;
    const [valid, empty] = data.menu;
    valid.priceBySize = { S:'', M:'10', XL:24 };
    empty.priceBySize = { S:0, M:'', XL:18 };
    data.trending = [empty];
    data.promos = [{ id:5, title:'Bad combo', totalPrice:8, items:[{pizzaId:valid.pizzaId, size:'S', quantity:1}] }];
    return data;
  });
  render(<StorePage />);
  const buy=await screen.findByRole('button',{name:'Comprar Pizza a 1'});
  expect(screen.queryByRole('button',{name:'Comprar Pizza a 2'})).toBeNull();
  expect(screen.queryByRole('option',{name:'Promos'})).toBeNull();
  fireEvent.click(buy);
  const detail=screen.getByRole('dialog',{name:'Pizza a 1'});
  expect([...detail.querySelectorAll('.sf-sizeChip span')].map(e=>e.textContent)).toEqual(['M']);
  fireEvent.click(within(detail).getByRole('button',{name:/Añadir.*10,00/}));
  await waitFor(()=>expect(draft()[0]).toMatchObject({size:'M',price:10}));
});

test('optional size details follow the chosen variant without changing its price', async () => {
  const get = api.get.getMockImplementation();
  api.get.mockImplementation(async path => {
    const data = await get(path);
    if (path.endsWith('/menu')) data.menu[0].descriptionBySize = { S:'(4 unidades)', M:'9 unidades' };
    return data;
  });
  render(<StorePage/>);
  fireEvent.click(await screen.findByRole('button',{name:'Comprar Pizza a 1'}));
  const modal = within(document.querySelector('.sf-standardProductModal'));
  for (const [size, detail] of [[/^S 8,00/, '(4 unidades)'], [/^M 10,00/, '(9 unidades)']]) {
    const button = modal.getByRole('button', {name:size});
    expect(button.lastElementChild.textContent).toBe(detail);
    expect(button.lastElementChild.previousElementSibling.tagName).toBe('STRONG');
    fireEvent.click(button);
  }
  fireEvent.click(modal.getByRole('button',{name:/^Añadir · 10,00/}));
  await waitFor(()=>expect(draft()[0]).toMatchObject({size:'M',qty:1,subtotal:10}));
  fireEvent.click(screen.getByRole('button',{name:/^Ver pedido,/}));
  expect(document.querySelector('.sf-cartList')).toHaveTextContent('M · 9 unidades x 1');
  expect(document.querySelector('.sf-cartList')).not.toHaveTextContent('4 unidades');
});

function mockReward(state = 'active', overrides = {}) {
  const get = api.get.getMockImplementation();
  api.get.mockImplementation(async path => {
    if (path.includes('/incentives/active/one')) return {[state]:{
      id:8, rewardPizzaId:1, rewardPizza:{name:'Pizza a 1'}, rewardVariantId:'v1',
      rewardVariant:{id:'v1', size:'S', description:'4 unidades'}, triggerMode:'FIXED', fixedAmount:10, ...overrides,
    }};
    const data = await get(path);
    if (path.endsWith('/menu')) Object.assign(data.menu[0], {
      variantIdsBySize:{S:'v1',M:'v2'}, descriptionBySize:{S:'4 unidades',M:'9 unidades'},
    });
    return data;
  });
}

test('the advertised presentation reaches the cart independently of a paid M', async () => {
  mockReward();
  render(<StorePage/>);
  await waitFor(()=>expect(document.body).toHaveTextContent('Pizza a 1 — 4 unidades'));
  fireEvent.click(screen.getByRole('button',{name:'Comprar Pizza a 1'}));
  const modal=within(document.querySelector('.sf-standardProductModal'));
  fireEvent.click(modal.getByRole('button',{name:/^M /}));
  fireEvent.click(modal.getByRole('button',{name:/^Añadir · 10,00/}));
  await waitFor(()=>expect(draft()).toHaveLength(2));
  expect(document.querySelector('.sf-catalogIncentive--desktop')).toHaveTextContent('¡Regalo en tu carrito!');
  expect(draft()[0]).toMatchObject({name:'Pizza a 1',size:'M',qty:1,subtotal:10});
  expect(draft()[1]).toMatchObject({type:'INCENTIVE_REWARD',rewardVariantId:'v1',size:'S',sizeDescription:'4 unidades'});
  fireEvent.click(screen.getByRole('button',{name:/^Ver pedido,/}));
  expect(document.querySelector('.sf-cartList')).toHaveTextContent('Pizza a 1 — 4 unidades GRATIS');
  expect(document.querySelector('.sf-cartList')).toHaveTextContent('M · 9 unidades');
});

test('a saved legacy gift requires explicit acceptance before changing to S', async () => {
  mockReward();
  localStorage.setItem('volta-repeat-cart-draft:a:centro', JSON.stringify({source:'active_cart',savedAt:new Date().toISOString(),items:[
    {cartLineId:'paid',pizzaId:1,size:'M',qty:1,price:10,subtotal:10,name:'Pizza a 1'},
    {cartLineId:'incentive-8',type:'INCENTIVE_REWARD',incentiveId:8,rewardPizzaId:1,pizzaId:1,size:'M',qty:1,price:-10,subtotal:-10,name:'Pizza a 1'}
  ]}));
  render(<StorePage/>);
  await waitFor(()=>expect(document.body).toHaveTextContent('Pizza a 1 — 4 unidades'));
  expect(document.querySelector('.sf-catalogIncentive--desktop')).toHaveTextContent('¡Has ganado un regalo!');
  expect(document.querySelector('.sf-giftBanner')).not.toHaveTextContent('en tu carrito');
  expect(draft()[1].size).toBe('M');
  if (!document.querySelector('.sf-cartList')) fireEvent.click(screen.getByRole('button',{name:/^Ver pedido,/}));
  fireEvent.click(await screen.findByRole('button',{name:/Aceptar Pizza a 1 — 4 unidades/}));
  await waitFor(()=>expect(draft()[1]).toMatchObject({size:'S',rewardVariantId:'v1'}));
});

test('upcoming gifts show the time, presentation and threshold on both layouts without granting a reward', async () => {
  mockReward('next', {windowStart:1260, startsInMs:1200000});
  localStorage.setItem('volta-repeat-cart-draft:a:centro', JSON.stringify({source:'active_cart', savedAt:Date.now(),items:[
    {cartLineId:'paid',pizzaId:1,size:'M',qty:1,price:10,subtotal:10,name:'Pizza a 1'}
  ]}));
  render(<StorePage/>);
  await waitFor(()=>expect(document.querySelectorAll('.sf-giftBanner')).toHaveLength(2));
  for (const banner of document.querySelectorAll('.sf-giftBanner')) {
    expect(banner).toHaveAccessibleName(/Hoy, regalo a las 21:00.*Pizza a 1 — 4 unidades gratis desde 10,00/);
    expect(banner.querySelector('.sf-giftTrack')).toBeNull();
  }
  const mobile = document.querySelector('.sf-catalogMobileToolbar .sf-giftBanner');
  expect(mobile.querySelector('.sf-giftHeadline')).toHaveTextContent('Hoy, regalo a las 21 h');
  expect(mobile.querySelector('time')).toHaveAttribute('datetime', '21:00');
  expect(mobile.nextElementSibling).toHaveClass('sf-catalogSearchToggle');
  expect(mobile.nextElementSibling.nextElementSibling).toHaveClass('lsf-cartbtn');
  fireEvent.click(document.querySelector('.sf-catalogIncentive--desktop'));
  const dialog = screen.getByRole('dialog',{name:'Hoy, regalo a las 21:00'});
  expect(dialog).toHaveTextContent('Disponible en');
  expect(dialog).toHaveTextContent('Pizza a 1 — 4 unidades');
  expect(dialog).toHaveTextContent('Gratis desde 10,00');
  expect(dialog).not.toHaveTextContent(/incentivo/i);
  expect(dialog.querySelector('.sf-giftHero .sf-giftArt')).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button',{name:'Volver a la carta'}));
  expect(dialog).not.toBeInTheDocument();
  expect(draft()).toHaveLength(1);
});

test('gift progress shows only the amount left and updates after adding a product', async () => {
  mockReward();
  render(<StorePage/>);
  await waitFor(()=>expect(document.body).toHaveTextContent('¡Llévate un regalo!'));
  fireEvent.click(screen.getByRole('button',{name:'Comprar Pizza a 1'}));
  const modal=within(document.querySelector('.sf-standardProductModal'));
  fireEvent.click(modal.getByRole('button',{name:/^S /}));
  fireEvent.click(modal.getByRole('button',{name:/^Añadir · 8,00/}));
  await waitFor(()=>expect(document.querySelector('.sf-catalogIncentive--desktop')).toHaveTextContent('¡Te faltan 2,00'));
  expect(document.querySelector('.sf-giftPercent')).toHaveTextContent('80%');
  expect(draft()).toHaveLength(1);
});

test("search prioritizes product names and supports accent-free combinations of ingredients and categories", () => {
  const menu = [
    { name:"Say No More", category:"Pizza", ingredients:[{name:"Pepperoni"}, {name:"Jalapeño"}] },
    { name:"Triple Cheese Pepper", category:"Pizza" },
    { name:"Pepperoni Red Alert" },
    { name:"Pepperoni" },
  ];
  expect(searchCatalog(menu, "PEP")).toEqual([menu[2], menu[3], menu[1], menu[0]]);
  expect(searchCatalog(menu, "pepperoni")[0]).toBe(menu[3]);
  expect(searchCatalog(menu, "  jalapeno   pizza ")).toEqual([menu[0]]);
  expect(searchCatalog(menu, "   ")).toBe(menu);
  expect(searchCatalog(menu, "fruta")).toEqual([]);
});

test("clearing keeps the search bar open and closing restores the menu without changing the cart", async () => {
  render(<StorePage/>);
  await screen.findByRole("button", {name:"Comprar Pizza a 1"});
  const root = document.querySelector(".sf-shell");
  fireEvent.click(document.querySelector(".sf-catalogMobileToolbar .sf-catalogSearchToggle"));
  const field = screen.getByRole("searchbox");
  expect(root).toHaveAttribute("data-search-open", "true");
  fireEvent.change(field, {target:{value:"Pizza a 2"}});
  expect(document.querySelector(".sf-catalogSearch__count")).toHaveTextContent("1");
  expect(document.querySelector(".sf-catalogContext")).toBeNull();
  fireEvent.change(field,{target:{value:"no-such-item"}});
  expect(screen.getByText("Sin resultados")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:"Borrar búsqueda"}));
  expect(field).toHaveValue("");
  expect(field).toHaveFocus();
  fireEvent.keyDown(field,{key:"Escape"});
  expect(root).not.toHaveAttribute("data-search-open");
  expect(document.querySelector(".sf-catalogContext")).toBeInTheDocument();
  expect(draft()).toHaveLength(0);
});

test('without an incentive the guide explains the rules without displaying a reward or adding anything', async () => {
  render(<StorePage />);
  await screen.findByRole('button',{name:'Comprar Pizza a 1'});
  const guides = screen.getAllByRole('button', { name: '¿Cómo funcionan los regalos?' });
  expect(guides).toHaveLength(2);
  for (const guide of guides) {
    expect(guide).not.toHaveTextContent(/€|Fin en|Gratis desde/);
    guide.focus();
    fireEvent.click(guide);
    const dialog = screen.getByRole('dialog',{ name: '¿Cómo funcionan los regalos?' });
    expect(dialog).toHaveTextContent('Cuando la tienda programe un regalo');
    expect(dialog.querySelector('.sf-incentiveFocusModal__badge')).toBeNull();
    fireEvent.click(within(dialog).getByText('Volver a la carta'));
    expect(guide).toHaveFocus();
    expect(draft()).toHaveLength(0);
  }
});

test.each([
  ['next',['S'],'','Traditional Panzerotti'],
  ['active',['S'],'','Traditional Panzerotti'],
  ['next',['S','M'],'','Traditional Panzerotti — S'],
  ['next',['S'],'4 unid','Traditional Panzerotti — 4 unid'],
])('gift label for %s with sizes %j and detail "%s"',async(state,selectSize,description,label)=>{
  mockReward(state,{rewardPizza:{name:'Traditional Panzerotti',selectSize},rewardVariant:{id:'v1',size:'S',description},
    windowStart:975,startsInMs:1200000});
  render(<StorePage/>);
  await waitFor(()=>expect(document.querySelector('.sf-giftProduct')?.textContent).toBe(label));
  for (const banner of document.querySelectorAll('.sf-giftBanner')) {
    expect(banner.getAttribute('aria-label')).toContain(label + ' gratis desde');
  }
});

test('a single presentation has no size suffix in the dialog or the earned gift and retains its identifier',async()=>{
  mockReward('active',{rewardPizza:{name:'Traditional Panzerotti',selectSize:['S']},rewardVariant:{id:'v1',size:'S',description:''},
    endsInMs:100000});
  render(<StorePage/>);
  await waitFor(()=>expect(document.querySelector('.sf-giftProduct')).toHaveTextContent('Traditional Panzerotti'));
  fireEvent.click(document.querySelector('.sf-catalogIncentive--desktop'));
  const dialog = screen.getByRole('dialog',{name:'¡Llévate un regalo!'});
  expect(dialog).toHaveTextContent('Termina en');
  expect(dialog).toHaveTextContent('Meta');
  expect(dialog).not.toHaveTextContent(/incentivo|Panzerotti —/i);
  fireEvent.keyDown(window,{key:'Escape'});
  expect(dialog).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Comprar Pizza a 1'}));
  const modal=within(document.querySelector('.sf-standardProductModal'));
  fireEvent.click(modal.getByRole('button',{name:/^M /}));
  fireEvent.click(modal.getByRole('button',{name:/^Añadir · 10,00/}));
  await waitFor(()=>expect(draft()).toHaveLength(2));
  expect(draft()[1]).toMatchObject({rewardVariantId:'v1',size:'S'});
  fireEvent.click(document.querySelector('.sf-catalogIncentive--desktop'));
  const won=screen.getByRole('dialog',{name:'¡Regalo en tu carrito!'});
  expect(won).toHaveTextContent('Traditional Panzerotti');
  fireEvent.click(within(won).getByRole('button',{name:'Cerrar'}));
  fireEvent.click(screen.getByRole('button',{name:/^Ver pedido,/}));
  expect(document.querySelector('.sf-cartList')).toHaveTextContent('Traditional Panzerotti GRATIS');
});

test('a shared product opens only its own detail and leaves the cart untouched', async () => {
  mockLocation.search = '?productId=2';
  render(<StorePage />);
  const detail = await screen.findByRole('dialog', { name: 'Pizza a 2' }, { timeout: 5000 });
  fireEvent.click(within(detail).getByRole('button', { name: 'Volver al menú' }));
  expect(screen.queryByRole('dialog', { name: 'Pizza a 2' })).toBeNull();
  expect(draft()).toHaveLength(0);
});
