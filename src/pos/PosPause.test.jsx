import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import api from '../setupAxios';
import PosApp from './PosApp';

test('day outlook is exclusive to kitchen and does not refresh while inventory, menu or history is open', async () => {
  store.operationsPaused = false;
  mockPos([]);
  const originalGet = api.get.getMockImplementation();
  api.get.mockImplementation(async (url, ...args) => {
    if (url === '/api/stock/2') return { data: [] };
    if (url === '/api/myorders/summary') return { data: { items: [] } };
    return originalGet(url, ...args);
  });
  render(<PosApp />);
  await waitFor(() => expect(screen.queryByLabelText('Clima de tres días y próximo festivo')).toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: /Inventario:/ }));
  await screen.findByRole('button', { name: /Volver a cocina/ });
  expect(screen.queryByLabelText('Clima de tres días y próximo festivo')).toBeNull();
  const calls = fetch.mock.calls.length;
  await act(async () => { jest.advanceTimersByTime(120000); });
  expect(fetch).toHaveBeenCalledTimes(calls);
  fireEvent.click(screen.getByRole('button', { name: /Volver a cocina/ }));
  await waitFor(() => expect(screen.queryByLabelText('Clima de tres días y próximo festivo')).toBeInTheDocument());
  expect(fetch).toHaveBeenCalledTimes(calls);
  fireEvent.click(screen.getByRole('button', { name: 'Menu POS' }));
  expect(screen.queryByLabelText('Clima de tres días y próximo festivo')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Operaciones del día/ }));
  await screen.findByRole('button', { name: 'Volver a pedidos' });
  expect(screen.queryByLabelText('Clima de tres días y próximo festivo')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Volver a pedidos' }));
  await waitFor(() => expect(screen.queryByLabelText('Clima de tres días y próximo festivo')).toBeInTheDocument());
  await screen.findByText('Sin próximo festivo registrado');
});

jest.mock('../setupAxios', () => ({ __esModule: true, default: { get: jest.fn(), patch: jest.fn() } }));
jest.mock('../components/Backoffice/EngineBackground', () => () => null);
jest.mock('../assets/logo/pizza.svg', () => ({ __esModule: true, default: 'pizza.svg', ReactComponent: () => null }));

const pendingOrder = {
  id: 42, code: 'VOL-42', total: 15, currency: 'EUR', delivery: 'PICKUP',
  customerData: { name: 'Ana' }, products: [{ name: 'Margherita', quantity: 1 }],
};
const scheduledOrder = { ...pendingOrder, scheduledFor: '2099-09-12T20:00:00Z' };
const originalFetch = global.fetch;
let store;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  localStorage.clear();
  window.history.replaceState(null, '', '/pos/test/central');
  sessionStorage.clear();
  sessionStorage.setItem('volta_web_session:pos:test:central', JSON.stringify({ role: 'pos', partnerId: 1, partnerSlug: 'test', storeSlug: 'central', storeId: 2, storeName: 'Test', sessionToken: 'a'.repeat(64) }));
  localStorage.setItem('volta_pos_accepted_order_notices:2', JSON.stringify(['42']));
  global.fetch = jest.fn().mockResolvedValue({ ok: false });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  store = { active: true, acceptingOrders: true, operationsPaused: true };
});

afterEach(() => {
  jest.useRealTimers();
  global.fetch = originalFetch;
});

function mockPos(orders) {
  api.get.mockImplementation(async (url) => {
    if (url === '/api/auth/session') return { data: { role: 'pos', partnerId: 1, partnerSlug: 'test', storeSlug: 'central', storeId: 2, storeName: 'Test' } };
    if (url === '/api/stores/2/operations-pause/history') return { data: {storeId:2,storeName:'Test',timeZone:'Europe/Madrid',asOf:'2026-12-20T10:00:00Z',pauses:[]} };
    if (url === '/api/stores/2') return { data: { ...store } };
    if (url === '/api/myorders/pending') return { data: { items: orders } };
    if (url === '/api/presence/stores/2/status') return { data: { presence: {} } };
    if (url === '/api/stores/2/ingredients' || url === '/api/reservations/today/2') return { data: [] };
    throw new Error(`Unexpected request: ${url}`);
  });
  api.patch.mockImplementation(async (url, { paused }) => {
    store = { ...store, operationsPaused: paused };
    return { data: { ...store } };
  });
}
test('ready is submitted once, queued SMS is not reported as delivered, and stale polling cannot restore the ticket', async () => {
  store.operationsPaused = false;
  mockPos([pendingOrder]);
  const { container } = render(<PosApp />);
  await screen.findByText('VOL-42');
  fireEvent.click(container.querySelector('.pos-orderCard'));
  fireEvent.click(screen.getByRole('button', { name: 'Ready' }));
  let finish;
  api.patch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const confirm = screen.getByRole('button', { name: 'Si, marcar listo' });
  fireEvent.click(confirm); fireEvent.click(confirm);
  expect(api.patch).toHaveBeenCalledTimes(1); expect(confirm).toBeDisabled();
  await act(async () => finish({ data: { notification: { ok: true, queued: true } } }));
  expect(await screen.findByText(/Aviso al cliente en cola de envío/)).toBeVisible();
  expect(screen.queryByText(/Cliente notificado/)).not.toBeInTheDocument();
  await act(async () => { jest.advanceTimersByTime(5000); });
  expect(container.querySelector('.pos-orderCard')).toBeNull();
});

test('POS opens reception rather than store activation, retains pause and explains rejected opening', async () => {
  store.acceptingOrders = false;
  mockPos([]);
  api.patch.mockImplementationOnce(async (_, body) => {
    store = { ...store, ...body };
    return { data: { ...store } };
  });
  render(<PosApp />);
  const open = await screen.findByRole('button', { name: 'Abrir pedidos' });
  await waitFor(() => expect(open).toBeEnabled());
  fireEvent.click(open);
  await screen.findByRole('button', { name: 'Cerrar pedidos' });
  expect(api.patch).toHaveBeenCalledWith('/api/stores/2/order-reception', { acceptingOrders: true });
  expect(screen.getByText('En pausa · sin nuevos pedidos')).toBeInTheDocument();
  api.patch.mockImplementationOnce(async (_, body) => { store = { ...store, ...body }; return { data: store }; });
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar pedidos' }));
  await screen.findByRole('button', { name: 'Abrir pedidos' });
  api.patch.mockRejectedValueOnce({ response: { data: { blockers: ['hours'] } } });
  fireEvent.click(screen.getByRole('button', { name: 'Abrir pedidos' }));
  await screen.findByText('Configura los horarios.');
  expect(screen.queryByRole('button', { name: 'Cerrar pedidos' })).not.toBeInTheDocument();
});

test.each([
  ['an empty queue', []],
  ['a pending order', [pendingOrder]],
  ['a scheduled order', [scheduledOrder]],
])('pause fills the workspace with %s and restores the queue after confirmation', async (_, orders) => {
  mockPos(orders);
  const { container } = render(<PosApp />);
  const resume = await screen.findByRole('button', { name: 'Reanudar operaciones' });
  await waitFor(() => expect(container.querySelector('.pos-topChip--queue strong')).toHaveTextContent(String(orders.length)));
  expect(screen.getByRole('region', { name: 'Estado de operaciones' })).toHaveClass('pos-pauseBanner--full');
  expect(container.querySelector('.pos-workspace')).not.toBeInTheDocument();
  expect(screen.queryByText('VOL-42')).not.toBeInTheDocument();

  let confirmResume;
  api.patch.mockImplementationOnce(() => new Promise(resolve => { confirmResume = resolve; }));
  fireEvent.click(resume);
  expect(api.patch).toHaveBeenCalledWith('/api/stores/2/operations-pause', { paused: false });
  expect(screen.getByRole('button', { name: 'Reanudando…' })).toBeDisabled();
  expect(container.querySelector('.pos-workspace')).not.toBeInTheDocument();
  await act(async () => confirmResume({ data: { operationsPaused: false } }));
  expect(screen.queryByRole('region', { name: 'Estado de operaciones' })).not.toBeInTheDocument();
  if (orders.length) {
    expect(screen.getByLabelText('Cola de pedidos')).toHaveTextContent('VOL-42');
  } else {
    expect(screen.getByText('Sin pedidos pendientes')).toBeInTheDocument();
  }
});

test('pausing from an open ticket hides it and resuming restores it', async () => {
  store.operationsPaused = false;
  mockPos([scheduledOrder]);
  render(<PosApp />);
  fireEvent.click(await screen.findByRole('button', { name: /VOL-42/ }));
  expect(screen.getByRole('heading', { name: 'VOL-42' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Menu POS' }));
  fireEvent.click(screen.getByRole('button', { name: /Pausar operaciones/ }));
  await screen.findByRole('button', { name: 'Reanudar operaciones' });
  expect(api.patch).toHaveBeenCalledWith('/api/stores/2/operations-pause', { paused: true });
  expect(screen.queryByRole('heading', { name: 'VOL-42' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Cola' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Reanudar operaciones' }));
  expect(await screen.findByRole('heading', { name: 'VOL-42' })).toBeInTheDocument();
});

test('a failed resume keeps the queue hidden and allows retrying', async () => {
  mockPos([scheduledOrder]);
  api.patch.mockRejectedValueOnce(new Error('Offline'));
  const { container } = render(<PosApp />);
  fireEvent.click(await screen.findByRole('button', { name: 'Reanudar operaciones' }));
  await screen.findByText(/No se pudo confirmar el cambio de pausa/);
  expect(screen.getByRole('region', { name: 'Estado de operaciones' })).toHaveClass('pos-pauseBanner--full');
  expect(container.querySelector('.pos-workspace')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Reanudar operaciones' })).toBeEnabled();
});

test('a new scheduled order stays hidden during pause and its notice returns on resume', async () => {
  localStorage.removeItem('volta_pos_accepted_order_notices:2');
  const orders = [];
  mockPos(orders);
  const { container } = render(<PosApp />);
  await screen.findByRole('button', { name: 'Reanudar operaciones' });
  await waitFor(() => expect(container.querySelector('.pos-syncChip')).toHaveAttribute('aria-busy', 'false'));

  orders.push(scheduledOrder);
  fireEvent.click(screen.getByRole('button', { name: 'Sync' }));
  await waitFor(() => expect(container.querySelector('.pos-topChip--queue strong')).toHaveTextContent('1'));
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(screen.queryByText('VOL-42')).not.toBeInTheDocument();
  expect(container.querySelector('.pos-workspace')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Reanudar operaciones' }));
  expect(await screen.findByRole('alertdialog', { name: 'Pedido nuevo' })).toHaveTextContent('VOL-42');
  fireEvent.click(screen.getByRole('button', { name: 'Aceptar pedido' }));
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Cola de pedidos')).toHaveTextContent('VOL-42');
});

test('paused POS opens read-only history from the operations menu', async () => {
  mockPos([]);
  render(<PosApp />);
  await screen.findByRole('button', {name:'Reanudar operaciones'});
  fireEvent.click(screen.getByRole('button', {name:'Menu POS'}));
  fireEvent.click(screen.getByRole('button', {name:/Historial de pausas/}));
  await screen.findByText('Todavía no hay pausas registradas.');
  expect(api.patch).not.toHaveBeenCalled();
});


test.each(["accept", "reject"])("kitchen can %s a requested time without changing Boost", async decision => {
  store.operationsPaused = false;
  const change = { id:"case-1", state:"pending", requestedFor:"2099-12-24T19:30:00Z", timeZone:"Europe/Madrid" };
  mockPos([{ ...pendingOrder, scheduleChange:change, boost:{active:true} }]);
  const {container} = render(<PosApp />);
  await screen.findByText("Cambio de hora pendiente");
  fireEvent.click(container.querySelector(".pos-orderCard"));
  expect(screen.getByText(/Boost pagado/)).toBeInTheDocument();
  expect(screen.getByText(/20:30/)).toBeInTheDocument();
  api.patch.mockResolvedValueOnce({data:{scheduleChange:{...change,state: decision === "accept" ? "accepted" : "rejected"}}});
  fireEvent.click(screen.getByText(decision === "accept" ? "Aceptar horario" : "Rechazar"));
  await screen.findByText(decision === "accept" ? /Hora actualizada/ : /Cambio rechazado. El pedido/);
  expect(api.patch).toHaveBeenCalledWith("/api/myorders/42/schedule-request",{requestId:"case-1",decision});
  expect(container.querySelector(".pos-ticketBlock--scheduled") !== null).toBe(decision === "accept");
  expect(screen.queryByText("Aceptar horario")).toBeNull();
});

function incoming(id=42, offset=0) {
  return {...pendingOrder, id, code:'VOL-'+id, reception:{state:'WAITING', startsAt:new Date(Date.now()-10000).toISOString(),
    deadline:new Date(Date.now()+290000+offset).toISOString()}};
}

test('reception is per order, local storage cannot accept it, ticket keeps the incident menu', async () => {
  store.operationsPaused=false;
  const first=incoming(), second=incoming(43,5000);
  mockPos([second,first]);
  api.patch.mockResolvedValue({data:{state:'ACCEPTED'}});
  const {container}=render(<PosApp/>);
  const notice=await screen.findByRole('alertdialog');
  expect(notice).toHaveTextContent('VOL-42');
  expect(notice).toHaveTextContent('04:50');
  fireEvent.click(notice.querySelector('.pos-newOrderAcceptBtn'));
  await waitFor(()=>expect(screen.getByRole('alertdialog')).toHaveTextContent('VOL-43'));
  expect(api.patch).toHaveBeenCalledWith('/api/myorders/42/reception',{action:'accept'});
  fireEvent.click(screen.getByRole('alertdialog').querySelector('.pos-newOrderAcceptBtn'));
  await waitFor(()=>expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(container.querySelector('.pos-ticketTools .pos-receptionDots')).toBeInTheDocument();
});

test.each(['WAITING','ACCEPTED'])('incident menu for %s requires a reason, confirmation and detail for Other', async state=>{
  store.operationsPaused=false;
  const order=incoming();
  order.reception.state=state;
  mockPos([order]);
  api.patch.mockResolvedValue({data:{state:'CANCELED'}});
  const {container}=render(<PosApp/>);
  if(state==='ACCEPTED'){
    await waitFor(()=>expect(container.querySelector('.pos-orderCard')).toBeInTheDocument());
    fireEvent.click(container.querySelector('.pos-orderCard'));
  }
  fireEvent.click(await screen.findByRole('button',{name:'Opciones del pedido'}));
  fireEvent.click(screen.getByRole('button',{name:'Rechazar pedido'}));
  const confirm=screen.getByRole('button',{name:'Confirmar rechazo'});
  expect(confirm).toBeDisabled();
  fireEvent.click(screen.getByLabelText('Otro motivo'));
  expect(confirm).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Describe el motivo'),{target:{value:'Sin suministro'}});
  fireEvent.click(confirm);
  await waitFor(()=>expect(api.patch).toHaveBeenCalledWith('/api/myorders/42/reception',{
    action:'reject',reason:'other',expectedState:state,note:'Sin suministro',
  }));
  await waitFor(()=>expect(screen.queryByRole('alertdialog')).toBeNull());
});

test('manual rejection stays available during rollout without displaying a deadline', async () => {
  store.operationsPaused=false;
  const order=incoming();
  order.reception.deadline=null;
  mockPos([order]);
  render(<PosApp/>);
  await screen.findByRole('alertdialog');
  expect(screen.queryByRole('timer')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Opciones del pedido'}));
  expect(screen.getByRole('button',{name:'Rechazar pedido'})).toBeInTheDocument();
});
