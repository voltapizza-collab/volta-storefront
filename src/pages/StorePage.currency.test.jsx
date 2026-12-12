import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import StorePage, { CouponInfoModal } from './StorePage';
import api from '../services/api';

let mockSlug = 'dollar';
let mockLocation;
jest.mock('react-router-dom', () => ({
  useParams: () => ({ partnerSlug: mockSlug, storeSlug: 'centro' }),
  useLocation: () => mockLocation, useNavigate: () => jest.fn(),
  Link: ({ children, to }) => <a href={to}>{children}</a>,
}), { virtual: true });
jest.mock('../services/api', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));
jest.mock('../utils/seo', () => ({ buildStorefrontSeo: () => ({}), usePublicSeo: () => {} }));
const currencies = { dollar: 'USD', euro: 'EUR', pound: 'GBP' };
const nameIs = expected => actual => actual.replace(/\s+/g, ' ') === expected;
const pizza = { pizzaId: 7, name: 'Pizza de prueba', categoryId: 1, category: 'Pizzas', selectSize: ['S', 'M'], priceBySize: { S: 8, M: 10 }, available: true, ingredients: [] };
const line = { cartLineId: 'pizza', pizzaId: 7, name: pizza.name, size: 'M', qty: 2, price: 10, subtotal: 20 };
const locationFor = slug => ({ pathname: `/${slug}/centro`, search: '', state: { partnerSlug: slug, storeSlug: 'centro', serviceMode: 'delivery', deliveryAddress: 'Calle de prueba 1', deliveryAddressLine2: 'Local', deliveryResolution: { deliveryFee: 3 } } });
beforeEach(() => {
  jest.clearAllMocks(); localStorage.clear(); sessionStorage.clear();
  mockSlug = 'dollar'; mockLocation = locationFor(mockSlug);
  window.scrollTo = jest.fn(); Element.prototype.scrollTo = jest.fn();
  for (const slug of Object.keys(currencies)) {
    localStorage.setItem(`volta-repeat-cart-draft:${slug}:centro`, JSON.stringify({ items: [line] }));
    localStorage.setItem(`volta-checkout-customer:${slug}`, JSON.stringify({ name: 'Cliente de prueba', phone: '612345678' }));
  }
  api.get.mockImplementation(async path => {
    if (path.startsWith('/partners/')) return { country: "ES", id: 1, slug: mockSlug, name: mockSlug, currency: currencies[mockSlug], deliveryPricingMode: 'FIXED', deliveryFeeFixed: 3, paymentPolicySettings: { cash: true } };
    if (path.endsWith('/menu')) return { store: { id: 1, partnerId: 1, slug: 'centro', storeName: 'Centro', pickupEnabled: true, deliveryEnabled: true }, menu: [pizza] };
    if (path.includes('/availability/')) return { acceptingOrders: true, serviceOpen: true, days: [], paymentMethods: ['card'] };
    return {};
  });
  api.post.mockResolvedValue({});
});

test.each([['euro', '€'], ['dollar', 'US$'], ['pound', 'GBP']])('%s uses its configured currency from menu through checkout without changing numeric amounts', async (slug, symbol) => {
  mockSlug = slug; mockLocation = locationFor(slug);
  render(<StorePage />);
  const prices = await screen.findByRole('group', { name: nameIs(`8,00 ${symbol} (S) · 10,00 ${symbol} (M)`) });
  expect(prices).toHaveTextContent(`8,00 ${symbol}`);
  const orderButton = await screen.findByRole('button', { name: nameIs(`Ver pedido, 2 productos, 23,00 ${symbol}`) });
  for (const total of document.querySelectorAll('.lsf-cartbtn__total')) expect(total).toHaveTextContent(`23,00 ${symbol}`);
  fireEvent.click(orderButton);
  expect(document.querySelector('.sf-cartList')).toHaveTextContent(`20,00 ${symbol}`);
  expect(document.querySelector('.sf-cartFootLine--total')).toHaveTextContent(`23,00 ${symbol}`);
  const shipping = screen.getByText('Envío', { selector: '.sf-cartFootLine > span' }).closest('.sf-cartFootLine');
  expect(shipping).toHaveTextContent(`3,00 ${symbol}`);
  if (slug !== 'euro') expect(document.body).not.toHaveTextContent(/EUR|€/);
  fireEvent.click(screen.getByRole('button', { name: 'Pagar ahora' }));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/checkout/session', expect.objectContaining({ currency: currencies[slug], total: 23 })));
});

test('switching businesses replaces the menu, accessible prices and cart currency', async () => {
  const view = render(<StorePage />);
  await screen.findByRole('button', { name: nameIs('Ver pedido, 2 productos, 23,00 US$') });
  mockSlug = 'pound'; mockLocation = locationFor(mockSlug);
  view.rerender(<StorePage />);
  await screen.findByRole('button', { name: nameIs('Ver pedido, 2 productos, 23,00 GBP') });
  expect(screen.getByRole('group', { name: nameIs('8,00 GBP (S) · 10,00 GBP (M)') })).toBeInTheDocument();
  expect(document.body).not.toHaveTextContent(/US\$|EUR|€/);
});

test('coupon amount, minimum and percentage cap reuse the business currency', () => {
  const data = { valid: true, discount: 2, coupon: { id: 1, code: 'TEST', kind: 'PERCENT', percent: 20, minAmount: 10, maxAmount: 5 } };
  render(<CouponInfoModal open currency="USD" data={data} onClose={() => {}} />);
  const modal = screen.getByRole('dialog');
  expect(modal).toHaveTextContent('Descuento aplicado: 2,00 US$');
  expect(modal).toHaveTextContent('tope 5,00 US$');
  expect(within(modal).getByText(/Mínimo del cupón/)).toHaveTextContent('10,00 US$');
  expect(modal).not.toHaveTextContent(/EUR|€/);
});
