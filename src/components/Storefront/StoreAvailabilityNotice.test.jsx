import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import LiveStoreAvailability, { availabilityCopy, serviceClosingLabel } from './StoreAvailabilityNotice';
import api from '../../services/api';
jest.mock('../../services/api', () => ({ __esModule: true, default: { get: jest.fn() } }));
const open = { serviceOpen: true, acceptingOrders: true };
beforeEach(() => jest.clearAllMocks());

test('server states distinguish closed reception, pause and opening hours without calculating hours locally', () => {
  expect(availabilityCopy(open).title).toBe('Disponible ahora');
  expect(availabilityCopy({ ...open, acceptingOrders: false }).title).toBe('Pedidos online cerrados');
  expect(availabilityCopy({ ...open, serviceOpen: false, operationsPaused: true }).title).toBe('Pedidos para ahora en pausa');
  expect(availabilityCopy({ ...open, serviceOpen: false }).detail).toContain('No hay horarios disponibles');
  expect(availabilityCopy(open, true).title).toBe('Disponibilidad sin confirmar');
  expect(availabilityCopy({ acceptingOrders:false, serviceOpen:false, status:'hours_missing', days:[] })).toEqual({
    title:'Horario pendiente de confirmar', detail:'Esta tienda aún no tiene horarios disponibles. Puedes consultar la carta; los pedidos están deshabilitados.',
  });
});

test('one closing instant is formatted in the store zone and only for available service', () => {
  const future = { ...open, timeZone: 'Europe/Madrid', serviceClosesAt: '2099-01-03T23:17:00.000Z' };
  expect(availabilityCopy(future).detail).toMatch(/00:17.*4 ene.*Europe\/Madrid/);
  expect(availabilityCopy({ ...future, timeZone: 'UTC' }).detail).toMatch(/23:17.*3 ene.*UTC/);
  expect(availabilityCopy(open).detail).toBe('Puedes pedir para ahora.');
  expect(serviceClosingLabel({ ...future, serverTime: future.serviceClosesAt })).toBe('');
  for (const change of [{ serviceOpen: false }, { operationsPaused: true }, { acceptingOrders: false },
    { hoursConfigured: false }, { timeZone: 'bad/zone' }, { serviceClosesAt: 'invalid' }]) {
    expect(serviceClosingLabel({ ...future, ...change })).toBe('');
  }
});

test('at closing, the entrance refreshes availability before the normal 30s poll', async () => {
  jest.useFakeTimers();
  const remember = jest.fn();
  api.get.mockResolvedValueOnce({ ...open, timeZone: 'UTC', serverTime: '2020-01-01T10:59:55Z', serviceClosesAt: '2020-01-01T11:00:00Z' })
    .mockResolvedValueOnce({ ...open, serviceOpen: false, requiresSchedule: true });
  const view = render(<LiveStoreAvailability store={{ id: 4 }} onAvailabilityChange={remember} />);
  try {
    await act(async () => {});
    expect(screen.getByText(/Pedidos inmediatos hasta/)).toBeInTheDocument();
    await act(async () => { jest.advanceTimersByTime(5000); });
    expect(screen.getByText('Fuera de horario')).toBeInTheDocument();
    expect(remember).toHaveBeenCalledWith(4, null);
    expect(api.get).toHaveBeenCalledTimes(2);
  } finally { view.unmount(); jest.useRealTimers(); }
});

test('next slot uses the server timezone and never offers expired slots', () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2030-01-02T10:00:00Z'));
  const result = availabilityCopy({ ...open, serviceOpen: false, timeZone: 'Europe/Madrid', days: [{ slots: [
    { scheduledFor: '2030-01-01T10:00:00Z' }, { scheduledFor: '2030-01-02T17:00:00Z' },
  ] }] });
  expect(result.detail).toContain('18:00');
  expect(result.detail).toContain('(Europe/Madrid)');
  clock.mockRestore();
});

test('switching stores ignores a late result from another tenant', async () => {
  let resolveA;
  api.get.mockImplementation(path => path.endsWith('/1') ? new Promise(resolve => { resolveA = resolve; }) : Promise.resolve({ ...open, serviceOpen: false }));
  const view = render(<LiveStoreAvailability store={{ id: 1, storeName: 'Marca A' }} />);
  view.rerender(<LiveStoreAvailability store={{ id: 2, storeName: 'Marca B' }} />);
  await screen.findByText('Fuera de horario');
  await act(async () => resolveA(open));
  expect(screen.queryByText('Disponible ahora')).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Marca B');
});

test('network failures remove the previous open claim and allow retry', async () => {
  api.get.mockResolvedValueOnce(open).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ ...open, acceptingOrders: false });
  render(<LiveStoreAvailability store={{ id: 1, storeName: 'Centro' }} />);
  await screen.findByText('Disponible ahora');
  fireEvent(window, new Event('focus'));
  await screen.findByText('Disponibilidad sin confirmar');
  expect(screen.queryByText('Disponible ahora')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar disponibilidad' }));
  await screen.findByText('Pedidos online cerrados');
});

test('returning online rechecks the existing endpoint and rejects malformed responses', async () => {
  api.get.mockResolvedValueOnce({}).mockResolvedValueOnce(open);
  render(<LiveStoreAvailability store={{ id: 9, storeName: 'Otra tienda' }} />);
  await screen.findByText('Disponibilidad sin confirmar');
  fireEvent(window, new Event('online'));
  await screen.findByText('Disponible ahora');
  expect(api.get).toHaveBeenLastCalledWith('/api/checkout/availability/9');
});
