import { useReducer } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import StorePage from './StorePage';
import PartnerOrderPage from './PartnerOrderPage';
import api from '../services/api';

const mockNavigate = jest.fn();
let mockLocation;
jest.mock('react-router-dom', () => ({
  useParams: () => ({ partnerSlug: 'test', storeSlug: mockLocation.pathname.split('/')[2] }),
  useLocation: () => mockLocation, useNavigate: () => mockNavigate,
  Link: ({ children, to }) => <a href={to}>{children}</a>,
}), { virtual: true });
jest.mock('../services/api', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));
jest.mock('../utils/seo', () => ({ buildStorefrontSeo: () => ({}), buildPartnerSeo: () => ({}), usePublicSeo: () => {} }));
jest.mock('../assets/logo/pizza.svg', () => ({ __esModule: true, ReactComponent: () => null }));

const product = { cartLineId: 'saved', pizzaId: 1, name: 'Margherita', size: 'M', qty: 2, price: 10, subtotal: 20 };
const selection = mode => ({ partnerSlug: 'test', storeSlug: 'centro', serviceMode: mode,
  deliveryAddress: mode === 'delivery' ? 'Calle Mayor 12' : '', deliveryAddressLine2: mode === 'delivery' ? '2B' : '',
  deliveryResolution: mode === 'delivery' ? { deliveryFee: 3 } : null });
let store, partner, couponPending, availabilityPending;
const sessions = () => api.post.mock.calls.filter(([path]) => path === '/api/checkout/session');
function App() {
  const [, update] = useReducer(n => n + 1, 0);
  mockNavigate.mockImplementation((pathname, options) => {
    mockLocation = { pathname, search: '', state: options?.state || null };
    update();
  });
  return mockLocation.pathname.endsWith('/order') ? <PartnerOrderPage /> : <StorePage />;
}
beforeEach(() => {
  jest.clearAllMocks(); localStorage.clear(); sessionStorage.clear();
  jest.spyOn(XMLHttpRequest.prototype, "send").mockImplementation(() => {});
  window.scrollTo = jest.fn(); Element.prototype.scrollTo = jest.fn();
  mockLocation = { pathname: '/test/centro', search: '', state: selection('delivery') };
  store = { id: 1, partnerId: 1, slug: 'centro', storeName: 'Centro', address: 'Plaza del Sol 5', city: 'Madrid', pickupEnabled: true, deliveryEnabled: true };
  partner = { country: "ES", id: 1, slug: 'test', name: 'Test', currency: 'EUR', deliveryPricingMode: 'FIXED', deliveryFeeFixed: 3, paymentPolicySettings: { cash: true } };
  couponPending = null; availabilityPending = null;
  localStorage.setItem('volta-repeat-cart-draft:test:centro', JSON.stringify({ items: [product] }));
  localStorage.setItem('volta-checkout-customer:test', JSON.stringify({ name: 'Test', phone: '612345678' }));
  api.get.mockImplementation(async path => {
    if (path === '/partners/test') return { ...partner, stores: [store] };
    if (path.endsWith('/menu')) return { store, menu: [] };
    if (path.includes('/availability/')) return availabilityPending || { acceptingOrders: true, serviceOpen: true, days: [], paymentMethods: ['card'] };
    return {};
  });
  api.post.mockImplementation(async (path, body) => {
    if (path.endsWith('/delivery/resolve')) return { withinRange: true, nearestStore: store, deliveryFee: 3 };
    if (path === '/api/coupons/validate') return couponPending || { valid: body.deliveryFee > 0, discount: body.deliveryFee, status: body.deliveryFee > 0 ? 'valid' : 'no_delivery_fee',
      coupon: { id: 1, code: 'VOL-DFTEST', type: 'DELIVERY_FREE' }, message: body.deliveryFee > 0 ? 'Envío gratis aplicado.' : 'Este cupón requiere entrega a domicilio.' };
    return {};
  });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());
async function openCart(mode = 'delivery') {
  mockLocation.state = { ...mockLocation.state, ...selection(mode) };
  render(<App />);
  fireEvent.click((await screen.findAllByRole('button', { name: 'Abrir carrito' }))[0]);
  return screen.findByRole('region', { name: 'Modalidad del pedido' });
}
const total = () => document.querySelector('.sf-cartFootLine--total strong').textContent.replace(/\s+/g, ' ');
const summaryAmount = label => within(screen.getByText(label, { selector: '.sf-cartFootLine > span' }).closest('.sf-cartFootLine')).getByText(/€/).textContent.replace(/\s+/g, ' ');
async function changeTo(mode) {
  fireEvent.click(screen.getByRole('button', { name: 'Cambiar modalidad' }));
  fireEvent.click(await screen.findByRole('button', { name: mode === 'pickup' ? /Recoger En tienda/ : /Enviar a casa/ }));
  if (mode === 'delivery') {
    fireEvent.change(screen.getByPlaceholderText('Busca tu dirección'), { target: { value: 'Calle Nueva 8' } });
    fireEvent.change(screen.getByPlaceholderText('1B, bajo, casa azul...'), { target: { value: '3A' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar dirección' }));
  }
  return screen.findByRole('region', { name: 'Modalidad del pedido' });
}

test.each(['delivery', 'pickup'])('%s: the compact menu row keeps the full destination and opens the existing editor', async mode => {
  mockLocation.state = { ...mockLocation.state, ...selection(mode) };
  render(<App />);
  await screen.findAllByRole('button', { name: 'Abrir carrito' });
  const button = document.querySelector('.sf-catalogMobileToolbar .sf-deliveryChoice');
  expect(button).toHaveTextContent(mode === 'delivery' ? 'A domicilio' : 'Recogida');
  expect(button).toHaveTextContent('Cambiar');
  const destination = button.querySelector('.sf-deliveryChoice__destination');
  expect(destination).toHaveAttribute('title', destination.textContent);
  expect(button.getAttribute('aria-label')).toContain(destination.textContent);
  if (mode === 'delivery') expect(destination).toHaveTextContent('Calle Mayor 12, 2B');
  fireEvent.click(destination);
  expect(await screen.findByRole('button', { name: /Recoger En tienda/ })).toBeVisible();
  expect(screen.getByRole('button', { name: /Enviar a casa/ })).toBeVisible();
  expect(sessions()).toHaveLength(0);
});

test.each(['delivery', 'pickup'])('%s shows its full destination immediately before payment choices', async mode => {
  const block = await openCart(mode);
  expect(block).toHaveTextContent(mode === 'delivery' ? 'ENTREGA A DOMICILIO' : 'RECOGIDA EN TIENDA');
  expect(block).toHaveTextContent('Pedido en Test');
  expect(block).toHaveTextContent(mode === 'delivery' ? 'Tu pedido será entregado en:Calle Mayor 122B' : 'Tendrás que recoger tu pedido en:CentroPlaza del Sol 5, Madrid');
  expect(block.nextElementSibling).toHaveClass('sf-cartPaymentPanel');
  expect(total()).toBe(mode === 'delivery' ? '23,00 €' : '20,00 €');
  fireEvent.click(screen.getByRole('radio', { name: /Tarjeta/ }));
  const picker = screen.getByRole('dialog', { name: '¿Cómo quieres pagar?' });
  expect(within(picker).getByRole('region').nextElementSibling).toHaveTextContent('Cobro gestionado por Volta Pizza.');
});

test.each(['delivery', 'pickup'])('%s switches through the existing editor, preserving products and chosen payment', async from => {
  await openCart(from);
  fireEvent.click(screen.getByRole('radio', { name: /Efectivo/ }));
  const to = from === 'delivery' ? 'pickup' : 'delivery';
  const block = await changeTo(to);
  expect(block).toHaveTextContent(to === 'delivery' ? 'Calle Nueva 8' : 'Plaza del Sol 5');
  expect(total()).toBe(to === 'delivery' ? '23,00 €' : '20,00 €');
  expect(screen.getByRole('radio', { name: /Efectivo/ })).toHaveAttribute('aria-checked', 'true');
  expect(JSON.parse(localStorage.getItem('volta-repeat-cart-draft:test:centro')).items).toEqual([expect.objectContaining({ pizzaId: 1, qty: 2 })]);
  expect(mockLocation.state.checkoutResume).toBeUndefined();
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar pedido' }));
  expect(await screen.findByText('Confirma tu pedido en Test')).toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', { name: 'Confirmar pedido en efectivo' }));
  await waitFor(() => expect(sessions()).toHaveLength(1));
  expect(sessions()[0][1]).toEqual(expect.objectContaining({ total: to === 'delivery' ? 23 : 20, paymentMode: 'cash',
    delivery: expect.objectContaining({ method: to === 'delivery' ? 'COURIER' : 'PICKUP', address: to === 'delivery' ? 'Calle Nueva 8' : '', deliveryFee: to === 'delivery' ? 3 : 0 }) }));
});

test('the menu shows the product shortfall even when delivery takes the total above the minimum', async () => {
  localStorage.setItem('volta_storefront_terms_2026-12-platform-identity-v4', 'accepted');
  partner.minimumPaymentAmount = 22;
  partner.currency = 'USD';
  render(<App />);
  const viewOrder = await screen.findByRole('button', { name: /Ver pedido, 2 productos, 23,00\sUS\$/ });
  expect(viewOrder).toHaveAccessibleDescription(/Faltan 2,00\sUS\$ para el mínimo/);
  expect(viewOrder).toBeEnabled();
  fireEvent.click(viewOrder);
  expect(screen.getByRole('button', { name: 'Pagar ahora' })).toBeDisabled();
  expect(screen.getByText(/Faltan 2,00/)).toHaveTextContent('22,00 US$');
  fireEvent.click(screen.getByRole('button', { name: 'Seguir comprando' }));
  expect(viewOrder).toHaveTextContent('Faltan 2,00 US$ para el mínimo');
  expect(sessions()).toHaveLength(0);
});

test('the menu waits for validation and applies product discounts to the minimum', async () => {
  localStorage.setItem('volta_storefront_terms_2026-12-platform-identity-v4', 'accepted');
  partner.minimumPaymentAmount = 21;
  mockLocation.state.checkoutResume = { items: [product], couponCode: 'SAVE' };
  let finish;
  couponPending = new Promise(resolve => { finish = resolve; });
  render(<App />);
  const viewOrder = await screen.findByRole('button', { name: /^Ver pedido,/ });
  expect(viewOrder).not.toHaveAttribute('aria-describedby');
  await act(async () => finish({ valid: true, discount: 2, status: 'valid',
    coupon: { id: 2, code: 'SAVE', kind: 'AMOUNT', amount: 2 } }));
  await waitFor(() => expect(viewOrder).toHaveTextContent('Faltan 3,00 € para el mínimo'));
  expect(sessions()).toHaveLength(0);
});

test('Ver pedido keeps quantity and total visible and opens cart review before payment', async () => {
  render(<App />);
  const viewOrder = (await screen.findAllByRole('button', { name: /Ver pedido, 2 productos, 23,00\s€/ }))[0];
  expect(viewOrder).toHaveTextContent('2Ver pedido23,00 €');
  fireEvent.click(viewOrder);
  expect(screen.queryByRole('dialog', { name: '¿Cómo quieres pagar?' })).not.toBeInTheDocument();
  expect(sessions()).toHaveLength(0);
  expect(screen.getByRole('region', { name: 'Modalidad del pedido' })).toHaveTextContent('Calle Mayor 12');
  await changeTo('pickup');
  expect(screen.getByRole('radiogroup', { name: 'Método de pago' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Pagar ahora' }));
  await waitFor(() => expect(sessions()).toHaveLength(1));
  expect(sessions()[0][1]).toEqual(expect.objectContaining({ paymentMethod: 'card', total: 20 }));
});

test('a shipping coupon waits for validation, stays saved for delivery, and allows pickup payment', async () => {
  mockLocation.state.checkoutResume = { items: [product], couponCode: 'VOL-DFTEST' };
  await openCart();
  await waitFor(() => expect(total()).toBe('20,00 €'));
  let finish;
  couponPending = new Promise(resolve => { finish = resolve; });
  await changeTo('pickup');
  expect(screen.getByRole('button', { name: 'Comprobando descuento...' })).toBeDisabled();
  expect(sessions()).toHaveLength(0);
  await act(async () => finish({ valid: false, status: 'no_delivery_fee', discount: 0,
    coupon: { id: 1, code: 'VOL-DFTEST', type: 'DELIVERY_FREE' } }));
  expect(await screen.findByText(/Cupón de envío guardado/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Pagar ahora' })).toBeEnabled();
  expect(total()).toBe('20,00 €');
  fireEvent.click(screen.getByRole('button', { name: 'Pagar ahora' }));
  await waitFor(() => expect(sessions()).toHaveLength(1));
  expect(sessions()[0][1].cart.some(line => line.type === 'COUPON')).toBe(false);
});

test.each([
  { type: 'DELIVERY_FREE' },
  { kind: 'AMOUNT', variant: 'FIXED', amount: '0.00' },
  { meta: '{"deliveryFree":true}' },
])('one pizza at the minimum keeps its product value with shipping coupon %j', async markers => {
  partner.minimumPaymentAmount = 10;
  const pizza = { ...product, qty: 1, subtotal: 10 };
  mockLocation.state.checkoutResume = { items: [pizza], couponCode: 'SHIPPING' };
  api.post.mockImplementation(async (path, body) => path === '/api/coupons/validate'
    ? { valid: body.deliveryFee > 0, status: body.deliveryFee > 0 ? 'valid' : 'no_delivery_fee',
      discount: body.deliveryFee, coupon: { id: 1, code: 'SHIPPING', ...markers } }
    : path.endsWith('/delivery/resolve') ? { withinRange: true, nearestStore: store, deliveryFee: 3 } : {});
  await openCart();
  await waitFor(() => expect(total()).toBe('10,00 €'));
  expect(screen.getByRole('button', { name: 'Pagar ahora' })).toBeEnabled();
  expect(screen.queryByText(/Faltan/)).not.toBeInTheDocument();
  await changeTo('pickup');
  await screen.findByText(/Cupón de envío guardado/);
  expect(total()).toBe('10,00 €');
  expect(screen.getByRole('button', { name: 'Pagar ahora' })).toBeEnabled();
  await changeTo('delivery');
  await waitFor(() => expect(total()).toBe('10,00 €'));
  expect(screen.getByRole('button', { name: 'Pagar ahora' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Pagar ahora' }));
  await waitFor(() => expect(sessions()).toHaveLength(1));
  expect(sessions()[0][1].total).toBe(10);
  expect(sessions()[0][1].cart.filter(line => line.type === 'COUPON')).toEqual([
    expect.objectContaining({ subtotal: -3 }),
  ]);
}, 15000);

test.each(['delivery', 'pickup'])('%s: a 10.99 pizza stays above the 9.99 minimum while a saved 2.50 shipping token is checked', async mode => {
  partner.minimumPaymentAmount = 9.99;
  partner.deliveryFeeFixed = 2.5;
  const pizza = { ...product, qty: 1, price: 10.99, subtotal: 10.99 };
  const coupon = { id: 1, code: 'VOL-DFTEST', type: 'DELIVERY_FREE' };
  const savedDiscount = { cartLineId: 'coupon-VOL-DFTEST', type: 'COUPON', source: 'coupon', coupon,
    couponCode: coupon.code, name: 'Cupón VOL-DFTEST', qty: 1, price: -2.5, subtotal: -2.5 };
  mockLocation.state.checkoutResume = { items: [pizza, savedDiscount], couponCode: coupon.code };
  let finish;
  couponPending = new Promise(resolve => { finish = resolve; });
  await openCart(mode);
  expect(summaryAmount('Subtotal')).toBe('10,99 €');
  expect(total()).toBe(mode === 'delivery' ? '13,49 €' : '10,99 €');
  expect(screen.queryByText(/Faltan/)).not.toBeInTheDocument();
  expect(screen.queryByText('Descuento de envío')).not.toBeInTheDocument();
  expect(document.querySelector('.sf-cartList')).not.toHaveTextContent('Cupón VOL-DFTEST');
  expect(document.querySelector('.sf-cartList')).toHaveTextContent('10,99 €');
  expect(screen.getByRole('button', { name: 'Comprobando descuento...' })).toBeDisabled();
  await act(async () => finish({ valid: mode === 'delivery', status: mode === 'delivery' ? 'valid' : 'no_delivery_fee',
    discount: mode === 'delivery' ? 2.5 : 0, coupon }));
  expect(summaryAmount('Subtotal')).toBe('10,99 €');
  expect(total()).toBe('10,99 €');
  expect(screen.queryByText('Descuento en productos')).not.toBeInTheDocument();
  if (mode === 'delivery') {
    expect(summaryAmount('Envío')).toBe('2,50 €');
    expect(summaryAmount('Descuento de envío')).toBe('-2,50 €');
  } else {
    expect(screen.queryByText('Envío', { selector: '.sf-cartFootLine > span' })).not.toBeInTheDocument();
    expect(screen.queryByText('Descuento de envío')).not.toBeInTheDocument();
  }
  fireEvent.click(screen.getByRole('button', { name: 'Pagar ahora' }));
  await waitFor(() => expect(sessions()).toHaveLength(1));
  expect(sessions()[0][1].total).toBe(10.99);
  expect(sessions()[0][1].cart.find(line => line.pizzaId === 1).subtotal).toBe(10.99);
  expect(sessions()[0][1].delivery.deliveryFee).toBe(mode === 'delivery' ? 2.5 : 0);
  expect(sessions()[0][1].cart.filter(line => line.type === 'COUPON')).toHaveLength(mode === 'delivery' ? 1 : 0);
});

test.each(['delivery', 'pickup'])('unavailable %s remains visible and cannot be silently replaced or paid', async mode => {
  store[mode + 'Enabled'] = false;
  const block = await openCart(mode);
  expect(block).toHaveTextContent('Esta modalidad no está disponible');
  expect(block).toHaveTextContent(mode === 'delivery' ? 'ENTREGA A DOMICILIO' : 'RECOGIDA EN TIENDA');
  expect(screen.getByRole('button', { name: 'Pagar ahora' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Cambiar modalidad' }));
  await screen.findByText('Método disponible');
  expect(screen.queryByRole('button', { name: mode === 'delivery' ? /Enviar a casa/ : /Recoger En tienda/ })).not.toBeInTheDocument();
  expect(sessions()).toHaveLength(0);
});

test('cancel returns to the original checkout with the cart intact', async () => {
  await openCart();
  fireEvent.click(screen.getByRole('button', { name: 'Cambiar modalidad' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
  expect(await screen.findByRole('region', { name: 'Modalidad del pedido' })).toHaveTextContent('Calle Mayor 12');
  expect(total()).toBe('23,00 €');
});

test('changing stores preserves the source cart and checks the new store minimum', async () => {
  await openCart();
  const originalStore = { ...store };
  store = { ...store, id: 2, slug: 'norte', storeName: 'Norte', address: 'Calle Norte 9' };
  const get = api.get.getMockImplementation();
  api.get.mockImplementation(path => path === '/partners/test' ? Promise.resolve({ ...partner, stores: [originalStore, store] }) : get(path));
  partner.minimumPaymentAmount = 25;
  fireEvent.click(screen.getByRole('button', { name: 'Cambiar modalidad' }));
  fireEvent.click(await screen.findByRole('button', { name: /Recoger En tienda/ }));
  fireEvent.click(screen.getByRole('button', { name: /Ver carta Norte/ }));
  const block = await screen.findByRole('region', { name: 'Modalidad del pedido' });
  expect(block).toHaveTextContent('NorteCalle Norte 9');
  expect(screen.getByText(/Has cambiado de tienda/)).toBeInTheDocument();
  expect(screen.getByText(/Faltan 5,00/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Pagar ahora' })).toBeDisabled();
  for (const slug of ['centro', 'norte']) {
    expect(JSON.parse(localStorage.getItem(`volta-repeat-cart-draft:test:${slug}`)).items).toEqual([expect.objectContaining({ pizzaId: 1, qty: 2 })]);
  }
  expect(sessions()).toHaveLength(0);
});

test('a zero delivery fee still revalidates a product coupon when changing mode', async () => {
  partner.deliveryFeeFixed = 0;
  mockLocation.state.checkoutResume = { items: [product], couponCode: 'SAVE' };
  api.post.mockImplementation(async path => path === '/api/coupons/validate'
    ? { valid: true, discount: 2, coupon: { id: 2, code: 'SAVE', kind: 'AMOUNT', amount: 2 } } : {});
  await openCart();
  await waitFor(() => expect(total()).toBe('18,00 €'));
  const before = api.post.mock.calls.filter(([path]) => path === '/api/coupons/validate').length;
  await changeTo('pickup');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Pagar ahora' })).toBeEnabled());
  expect(api.post.mock.calls.filter(([path]) => path === '/api/coupons/validate').length).toBeGreaterThan(before);
  expect(total()).toBe('18,00 €');
});

test('a delivery coupon response cannot discount products in pickup', async () => {
  partner.minimumPaymentAmount = 20;
  mockLocation.state.checkoutResume = { items: [product], couponCode: 'VOL-DFTEST' };
  api.post.mockResolvedValue({ valid: true, discount: 3,
    coupon: { id: 1, code: 'VOL-DFTEST', type: 'DELIVERY_FREE' } });
  await openCart('pickup');
  await screen.findByText(/Cupón de envío guardado/);
  expect(total()).toBe('20,00 €');
  expect(screen.queryByText(/Faltan/)).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Pagar ahora' })).toBeEnabled();
});

test.each(['expired', 'wrong_area', 'error'])('shipping coupon %s still requires review', async status => {
  mockLocation.state.checkoutResume = { items: [product], couponCode: 'VOL-DFTEST' };
  api.post.mockResolvedValue({ valid: false, status, discount: 0, message: 'Revisa este cupón.',
    coupon: { id: 1, code: 'VOL-DFTEST', type: 'DELIVERY_FREE' } });
  await openCart('pickup');
  await screen.findByText('Revisa este cupón.');
  expect(screen.getByRole('button', { name: 'Pagar ahora' })).toBeDisabled();
  expect(total()).toBe('20,00 €');
});

test('a product coupon still counts against the order minimum', async () => {
  partner.minimumPaymentAmount = 20;
  mockLocation.state.checkoutResume = { items: [product], couponCode: 'SAVE' };
  api.post.mockResolvedValue({ valid: true, discount: 2,
    coupon: { id: 2, code: 'SAVE', kind: 'AMOUNT', variant: 'FIXED', amount: 2 } });
  await openCart('pickup');
  await waitFor(() => expect(total()).toBe('18,00 €'));
  expect(screen.getByText(/Faltan 2,00/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Pagar ahora' })).toBeDisabled();
});

test('a cart change while availability is pending cannot submit an outdated checkout', async () => {
  await openCart();
  let finish;
  availabilityPending = new Promise(resolve => { finish = resolve; });
  fireEvent.click(screen.getByRole('button', { name: 'Pagar ahora' }));
  expect(screen.getByRole('button', { name: 'Cambiar modalidad' })).toBeDisabled();
  fireEvent.click(document.querySelector('.sf-cartRemoveBtn'));
  await act(async () => finish({ acceptingOrders: true, serviceOpen: true, days: [] }));
  expect(sessions()).toHaveLength(0);
  expect(await screen.findByText(/El pedido ha cambiado/)).toBeInTheDocument();
});

describe("MET-04 anonymous study", () => {
  const original = global.fetch;
  const counts = () => fetch.mock.calls.filter(([url]) => url.endsWith("/storefront-studies/count"))
    .map(([,options]) => JSON.parse(options.body));
  const switches = () => counts().filter(row => row.step.startsWith("from_"));
  beforeEach(() => {
    localStorage.setItem('volta_storefront_terms_2026-12-platform-identity-v4', 'accepted');
    global.fetch = jest.fn().mockResolvedValue({ok:true,json:async()=>({studyId:23,remainingMs:60000})});
  });
  afterEach(() => { global.fetch = original; });

  test("the single menu action opens the selector and records only confirmed switches", async () => {
    mockLocation.state = null;
    render(<App />);
    const change = async caption => {
      const buttons = await screen.findAllByRole("button", { name: new RegExp("Cambiar método de entrega. " + caption) });
      expect(screen.queryByRole("button", { name: /^Cambiar a (domicilio|recogida)$/ })).toBeNull();
      fireEvent.click(within(buttons[0]).getByText("Cambiar"));
    };
    // The 900 ms opening transition must finish before the menu can emit a view.
    await screen.findByText("Cambiar", { selector: ".sf-catalogMobileToolbar .sf-deliveryChoice__change" }, { timeout: 3000 });
    await waitFor(() => expect(counts()).toContainEqual(expect.objectContaining({step:"menu",reason:"both"})));
    await change("Recogida en tienda");
    fireEvent.click(await screen.findByRole("button", {name:/Enviar a casa/}));
    fireEvent.change(await screen.findByPlaceholderText("Busca tu dirección"), {target:{value:"Calle Nueva 8"}});
    expect(switches()).toEqual([]);
    fireEvent.click(screen.getByRole("button", {name:"Confirmar dirección"}));
    await change("Entrega a domicilio");
    fireEvent.click(await screen.findByRole("button", {name:/Recoger En tienda/}));
    await screen.findAllByRole("button", {name:/Cambiar método de entrega. Recogida en tienda/});
    expect(switches().map(row => row.step)).toEqual(["from_auto_pickup","from_delivery"]);
    expect(counts().filter(r=>r.step==="selector_open").map(r=>r.reason)).toEqual(["menu_both","menu_both"]);
    expect(switches().map(r=>r.reason)).toEqual(["menu_both","menu_both"]);
    fireEvent.click(screen.getAllByRole("button", {name:"Abrir carrito"})[0]);
    await screen.findByRole("region", {name:"Modalidad del pedido"});
    expect(total()).toBe("20,00 €");
    expect(sessions()).toHaveLength(0);
  }, 15000);

  test("direct menu, explicit re-selection and both confirmed changes count once per destination", async () => {
    mockLocation.state = null;
    render(<App />);
    fireEvent.click((await screen.findAllByRole('button', { name:'Abrir carrito' }))[0]);
    await waitFor(() => expect(counts()).toContainEqual(expect.objectContaining({step:'menu',mode:'pickup_auto'})));
    expect(counts().filter(r=>r.step==="menu")).toEqual([expect.objectContaining({reason:"both"})]);
    await changeTo("pickup");
    expect(switches()).toEqual([]);
    expect(counts().filter(r=>r.step.startsWith("selector_")).map(r=>[r.mode,r.step,r.reason])).toEqual([
      ["pickup_auto","selector_open","cart_both"],["pickup_auto","selector_same","cart_both"],
    ]);
    expect(counts()).toContainEqual(expect.objectContaining({step:"cart",mode:"pickup_user"}));
    await changeTo("delivery");
    await changeTo("pickup");
    expect(switches()).toEqual([
      {studyId:23,partnerId:1,storeId:1,mode:"delivery",step:"from_chosen_pickup",reason:"cart_both"},
      {studyId:23,partnerId:1,storeId:1,mode:"pickup_user",step:"from_delivery",reason:"cart_both"},
    ]);
    expect(sessions()).toHaveLength(0);
  }, 15000);

  test("cancel restores automatic pickup, an address edit is not a second switch", async () => {
    mockLocation.state = { pickupOrigin:"automatic" };
    await openCart("pickup");
    fireEvent.click(screen.getByRole("button", {name:"Cambiar modalidad"}));
    fireEvent.click(await screen.findByRole("button", {name:"Cancelar"}));
    await screen.findByRole("region", {name:"Modalidad del pedido"});
    expect(switches()).toEqual([]);
    await changeTo("delivery");
    await changeTo("delivery");
    expect(switches().map(r => r.step)).toEqual(["from_auto_pickup"]);
    expect(counts().filter(r=>r.step.startsWith("selector_")).map(r=>[r.mode,r.step])).toEqual([
      ["pickup_auto","selector_open"],["pickup_auto","selector_cancel"],
      ["pickup_auto","selector_open"],["delivery","selector_open"],["delivery","selector_same"],
    ]);
    expect(sessions()).toHaveLength(0);
  }, 15000);
});
