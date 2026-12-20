import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import api from '../setupAxios';
import AdminStoresPage from './AdminStoresPage';
jest.mock('../setupAxios', () => ({ __esModule: true, default: { get: jest.fn(), patch: jest.fn(), post: jest.fn(), delete: jest.fn() } }));
const store = { id: 12, storeName: 'Central', city: 'Vigo', address: 'Calle 1', active: true, acceptingOrders: true, latitude: 42, longitude: -8 };
beforeEach(() => {
  jest.clearAllMocks();
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  api.get.mockImplementation(async path => {
    if (path === '/api/stores/12/operations-pause/history') return { data: {storeId:12,storeName:'Central',timeZone:'Europe/Madrid',asOf:'2026-12-20T11:00:00Z',pauses:[]} };
    if (path === '/partners') throw new Error('Global partner list is forbidden');
    if (path === '/partners/by-id/7') return { data: { id: 7, name: 'Partner' } };
    if (path === '/api/stores?partnerId=7') return { data: [store] };
    if (path.endsWith('/order-reception')) return { data: { ...store, status: 'outside_hours', scheduledOrdersAvailable: true, canOpen: true } };
    return { data: [] };
  });
});

test('partner list uses its own business, loads without global access and shows one order status', async () => {
  render(<AdminStoresPage initialPartnerId="7" lockPartner />);
  expect(await screen.findByText('Central')).toBeInTheDocument();
  expect(await screen.findByText('Fuera de horario')).toBeInTheDocument();
  expect(api.get).toHaveBeenCalledWith('/partners/by-id/7');
  expect(api.get).not.toHaveBeenCalledWith('/partners');
  expect(screen.queryByText('No pudimos cargar el modulo de tiendas.')).toBeNull();
  expect(screen.queryByRole('combobox')).toBeNull();
  const list = screen.getByRole('table');
  expect(within(list).getAllByRole('columnheader')).toHaveLength(4);
  expect(within(list).getAllByRole('button')).toHaveLength(1);
  expect(screen.queryByRole('button', { name: 'Cerrar pedidos' })).toBeNull();
});

test('management keeps reception controls and editing available outside the list', async () => {
  render(<AdminStoresPage initialPartnerId="7" lockPartner />);
  fireEvent.click(await screen.findByRole('button', { name: 'Gestionar Central' }));
  const dialog = screen.getByRole('dialog');
  expect(await within(dialog).findByRole('button', { name: 'Cerrar pedidos' })).toBeEnabled();
  expect(within(dialog).getByText('Puedes recibir pedidos programados.')).toBeInTheDocument();
  for (const name of ['Menu', 'Horarios', 'Acceso POS', 'Reporte', 'Reservas']) expect(within(dialog).getByRole('button', { name })).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Editar' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(await screen.findByDisplayValue('Central')).toBeInTheDocument();
  expect(api.patch).not.toHaveBeenCalled();
});

test('a genuine loading failure can recover by retrying', async () => {
  const errorLog = jest.spyOn(console, 'error').mockImplementation(() => {});
  api.get.mockRejectedValueOnce(new Error('offline'));
  render(<AdminStoresPage initialPartnerId="7" lockPartner />);
  fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
  expect(await screen.findByText('Central')).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByText('No pudimos cargar el modulo de tiendas.')).toBeNull());
  errorLog.mockRestore();
});


test('store hours uses daily blocks and saves copied slots with new IDs', async () => {
  const previous = api.get.getMockImplementation();
  api.get.mockImplementation(async (path) => path === '/api/store-hours/12' ? { data: [
    { id: 101, storeId: 12, dayOfWeek: 1, openTime: 840, closeTime: 1410 },
    { id: 102, storeId: 12, dayOfWeek: 2, openTime: 900, closeTime: 1380 },
  ] } : previous(path));
  render(<AdminStoresPage initialPartnerId="7" lockPartner />);
  fireEvent.click(await screen.findByRole('button', { name: 'Gestionar Central' }));
  fireEvent.click(screen.getByRole('button', { name: 'Horarios', exact: true }));
  await waitFor(() => expect(screen.getByLabelText('Lunes, bloque 1: abre, hora')).toHaveValue('14'));
  fireEvent.change(screen.getByLabelText('Lunes, bloque 1: cierra, hora'), { target: { value: '24' } });
  fireEvent.click(screen.getByRole('button', { name: 'Aplicar a todos los dias' }));
  fireEvent.click(screen.getByRole('button', { name: 'Guardar y cerrar' }));
  await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/store-hours/101', { openTime: 840, closeTime: 1440 }));
  expect(api.delete).toHaveBeenCalledWith('/api/store-hours/102');
  expect(api.post).toHaveBeenCalledTimes(6);
  expect(api.post.mock.calls.map(([, body]) => body.dayOfWeek).sort()).toEqual([0, 2, 3, 4, 5, 6]);
  expect(api.post.mock.calls.every(([, body]) => body.storeId === 12 && body.openTime === 840 && body.closeTime === 1440)).toBe(true);
});

test('management shows the history for the selected branch without changing reception', async () => {
  render(<AdminStoresPage initialPartnerId="7" lockPartner />);
  fireEvent.click(await screen.findByRole('button', { name: 'Gestionar Central' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Historial de pausas' }));
  await screen.findByText('Todavía no hay pausas registradas.');
  fireEvent.click(screen.getByRole('button', { name: /Volver/ }));
  expect(await screen.findByRole('button', { name: 'Historial de pausas' })).toBeEnabled();
  expect(api.patch).not.toHaveBeenCalled();
});
