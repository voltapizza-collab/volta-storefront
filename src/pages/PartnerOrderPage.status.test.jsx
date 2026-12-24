import { act, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { rememberOrder } from '../auth/recentOrders';
import PartnerOrderPage from './PartnerOrderPage';
import api from '../services/api';
jest.mock('../services/api', () => ({ __esModule: true, default: { get: jest.fn() } }));
jest.mock('../utils/seo', () => ({ buildPartnerSeo: () => ({}), usePublicSeo: () => {} }));
jest.mock('../components/Storefront/OrderPortalTransition', () => () => null);
jest.mock('../assets/logo/pizza.svg', () => ({ __esModule: true, ReactComponent: () => null }));
jest.mock('react-router-dom', () => {
  const location = { state: null };
  return { Link: ({ to, children }) => <a href={to}>{children}</a>, useParams: () => ({ partnerSlug: 'test' }), useLocation: () => location, useNavigate: () => jest.fn() };
}, { virtual: true });
beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); });
afterEach(() => jest.useRealTimers());
async function show(stores) {
  api.get.mockResolvedValue({ name: 'Test', stores });
  render(<PartnerOrderPage />);
  await act(async () => { jest.advanceTimersByTime(1000); });
}
test('single-mode dialog keeps the confirmed order reachable without starting a new purchase', async () => {
  const orderCode = 'WEB-' + 'A'.repeat(32);
  try {
    rememberOrder(1, 12, { saleId: 456, orderCode, trackingUntil: Date.now() + 86400000 });
    api.get.mockResolvedValue({ id: 1, slug: 'test', name: 'Test', stores: [
      { id: 12, slug: 'central', active: true, acceptingOrders: true, orderStatus: 'open', pickupEnabled: true, deliveryEnabled: false },
    ] });
    render(<PartnerOrderPage />);
    await act(async () => { jest.advanceTimersByTime(1000); });
    const shortcut = screen.getByRole('link', {name: /Mi pedido/});
    expect(shortcut.closest('.sf-serviceGateModal')).not.toBeNull();
    expect(shortcut).toHaveAttribute('href', '/seguimiento/' + orderCode);
  } finally { localStorage.clear(); }
});
test('public reception closure does not falsely say no active stores', async () => {
  await show([{ active: true, acceptingOrders: false }]);
  expect(screen.getByText('La recepción de pedidos online está cerrada temporalmente. Vuelve más tarde.')).toBeInTheDocument();
});
test('no enabled store explains preparation', async () => {
  await show([]);
  expect(screen.getByText('En preparación')).toBeInTheDocument();
});
test('pause blocks new orders even when reception is enabled', async () => {
  await show([{ id: 12, slug: 'central', active: true, acceptingOrders: true, orderStatus: 'paused' }]);
  expect(screen.getByText('Pizzería en pausa')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Recoger/ })).toBeNull();
});
test.each(['outside_hours'])('keeps scheduled entry for %s stores', async orderStatus => {
  await show([{ id: 12, slug: 'central', active: true, acceptingOrders: true, orderStatus, pickupEnabled: true, deliveryEnabled: false }]);
  expect(screen.getByRole('button', { name: /Recoger/ })).toBeInTheDocument();
  expect(screen.queryByText('Cerrado')).not.toBeInTheDocument();
});
