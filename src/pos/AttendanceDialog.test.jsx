import '@testing-library/jest-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import AttendanceDialog from './AttendanceDialog';
import api from '../setupAxios';
jest.mock('../setupAxios', () => ({ post: jest.fn() }));
const session = { partnerId: 4, storeId: 6 };
beforeEach(() => {
  sessionStorage.clear();
  api.post.mockReset();
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  if (!window.crypto) Object.defineProperty(window, 'crypto', { value: {}, configurable: true });
  Object.defineProperty(window.crypto, 'randomUUID', {
    configurable: true,
    value: () => 'fe0e9075-3950-4dec-8c8e-7cd83078de4a',
  });
});
test('opening the modal is offline; one explicit punch, and the PIN is cleared', async () => {
  api.post.mockResolvedValue({ data: { name: 'Prueba', at: '2026-11-07T23:00:00Z', zone: 'Europe/Madrid' } });
  render(<AttendanceDialog session={session} onClose={() => {}} />);
  expect(api.post).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('PIN personal'), { target: { value: '125983' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salida' }));
  expect(await screen.findByText(/Salida registrada/)).toHaveAttribute('role', 'status');
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(screen.queryByLabelText('PIN personal')).not.toBeInTheDocument();
});
test('lost confirmation survives reopening; recovery never stores the PIN or creates a second punch', async () => {
  api.post
    .mockRejectedValueOnce(new Error('connection lost'))
    .mockResolvedValueOnce({ data: { at: '2026-11-07T23:00:00Z', zone: 'Europe/Madrid' } });
  const { unmount } = render(<AttendanceDialog session={session} onClose={() => {}} />);
  fireEvent.change(screen.getByLabelText('PIN personal'), { target: { value: '125983' } });
  fireEvent.click(screen.getByRole('button', { name: 'Entrada' }));
  await screen.findByText(/Fichaje sin confirmar/);
  expect(screen.getByRole('status')).toHaveClass('is-pending');
  expect(sessionStorage.getItem('attendance_pending_4_6')).not.toContain('125983');
  unmount();
  render(<AttendanceDialog session={session} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'Consultar resultado' }));
  await screen.findByText('Entrada registrada');
  expect(screen.getByRole('status')).toHaveClass('attendance-entrySuccess');
  expect(screen.queryByRole('button', { name: 'Cerrar' })).not.toBeInTheDocument();
  expect(api.post.mock.calls.map((c) => c[0])).toEqual([
    '/api/attendance/punches',
    '/api/attendance/operations/check',
  ]);
});

test('missing shift leaves no new pending punch and the worker can still select exit', async () => {
  const error = 'No tienes un turno asignado para esta hora en esta tienda. Consulta al responsable.';
  api.post.mockRejectedValueOnce({ response: { status: 422, data: { error } } });
  render(<AttendanceDialog session={session} onClose={() => {}} />);
  expect(screen.getByText(/La entrada requiere un turno asignado/)).toBeInTheDocument();
  const pin = screen.getByLabelText('PIN personal');
  fireEvent.change(pin, { target: { value: '125983' } });
  fireEvent.click(screen.getByRole('button', { name: 'Entrada' }));
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveClass('is-error');
  expect(alert).toHaveTextContent('Fichaje rechazado');
  expect(alert).toHaveTextContent(error);
  expect(pin).toHaveValue('');
  expect(sessionStorage.getItem('attendance_pending_4_6')).toBeNull();
  expect(screen.queryByText(/Operación pendiente/)).not.toBeInTheDocument();
  fireEvent.change(pin, { target: { value: '125983' } });
  expect(screen.getByRole('button', { name: 'Salida' })).toBeEnabled();
  expect(api.post).toHaveBeenCalledTimes(1);
});

describe('confirmed entry feedback', () => {
  const receipt = { name: 'Prueba', at: '2026-11-07T10:15:00Z', zone: 'Europe/Madrid' };
  const key = 'attendance_pending_4_6';
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  function submit(action = 'Entrada') {
    fireEvent.change(screen.getByLabelText('PIN personal'), { target: { value: '125983' } });
    fireEvent.click(screen.getByRole('button', { name: action }));
  }

  test('waits for the server, shows a check, then closes once even if the POS refreshes', async () => {
    let finish;
    api.post.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const first = jest.fn(), latest = jest.fn();
    const view = render(<AttendanceDialog session={session} onClose={first} />);
    submit();
    act(() => jest.advanceTimersByTime(2000));
    expect(first).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Comprobando fichaje');
    await act(async () => { finish({ data: receipt }); });
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Entrada registrada');
    expect(status).toHaveTextContent('Prueba · 11:15');
    expect(status).toHaveClass('attendance-entrySuccess');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(sessionStorage.getItem(key)).toBeNull();
    act(() => jest.advanceTimersByTime(500));
    view.rerender(<AttendanceDialog session={session} onClose={latest} />);
    act(() => jest.advanceTimersByTime(299));
    expect(latest).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(1));
    expect(latest).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  test('a recovered entry closes only once its timestamp is confirmed', async () => {
    const onClose = jest.fn();
    sessionStorage.setItem(key, JSON.stringify({ action: 'in', operationId: 'pending' }));
    api.post.mockResolvedValueOnce({ data: { at: null } }).mockResolvedValueOnce({ data: receipt });
    render(<AttendanceDialog session={session} onClose={onClose} />);
    const check = () => fireEvent.click(screen.getByRole('button', { name: 'Consultar resultado' }));
    await act(async () => { check(); });
    act(() => jest.advanceTimersByTime(2000));
    expect(screen.getByRole('status')).toHaveTextContent('Todavía sin registro');
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => { check(); });
    expect(screen.getByRole('status')).toHaveTextContent('Entrada registrada');
    act(() => jest.advanceTimersByTime(800));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(key)).toBeNull();
  });

  test('unmounting cancels the close timer', async () => {
    const onClose = jest.fn();
    api.post.mockResolvedValueOnce({ data: receipt });
    const view = render(<AttendanceDialog session={session} onClose={onClose} />);
    submit();
    await screen.findByText('Entrada registrada');
    expect(screen.getByRole('status')).toHaveClass('attendance-entrySuccess');
    view.unmount();
    act(() => jest.advanceTimersByTime(1000));
    expect(onClose).not.toHaveBeenCalled();
  });

  test.each([
    ['Salida', { data: receipt }],
    ['Entrada', { data: { at: null } }],
    ['Entrada', { data: { at: 'bad-date' } }],
    ['Entrada', null],
  ])('%s without a confirmed entry stays open (%j)', async (action, response) => {
    const onClose = jest.fn();
    if (response) api.post.mockResolvedValueOnce(response);
    else api.post.mockRejectedValueOnce({ response: { status: 422, data: { error: 'Sin turno' } } });
    render(<AttendanceDialog session={session} onClose={onClose} />);
    submit(action);
    await screen.findByText(!response ? 'Sin turno' : action === 'Salida' ? /Salida registrada/ : /Todavía sin registro/);
    expect(screen.getByRole(response ? 'status' : 'alert')).not.toHaveClass('attendance-entrySuccess');
    act(() => jest.advanceTimersByTime(1500));
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeEnabled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

test('a rejected PIN can be corrected without closing the dialog', async () => {
  const onClose = jest.fn();
  api.post.mockRejectedValueOnce({ response: { status: 422, data: { error: 'PIN o asignación no válidos.' } } })
    .mockResolvedValueOnce({ data: { at: '2026-11-07T10:15:00Z', zone: 'Europe/Madrid' } });
  render(<AttendanceDialog session={session} onClose={onClose} />);
  const submit = value => {
    fireEvent.change(screen.getByLabelText('PIN personal'), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrada' }));
  };
  submit('100000');
  expect(await screen.findByRole('alert')).toHaveTextContent('PIN o asignación no válidos');
  expect(screen.getByLabelText('PIN personal')).toHaveValue('');
  expect(onClose).not.toHaveBeenCalled();
  submit('200000');
  await screen.findByText('Entrada registrada');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test.each([408, 503])('an uncertain %s keeps the original operation available for verification', async status => {
  api.post.mockRejectedValueOnce({ response: { status } });
  render(<AttendanceDialog session={session} onClose={() => {}} />);
  fireEvent.change(screen.getByLabelText('PIN personal'), { target: { value: '100000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Entrada' }));
  await screen.findByText('Fichaje sin confirmar');
  expect(screen.getByRole('status')).toHaveClass('is-pending');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Consultar resultado' })).toBeEnabled();
  expect(JSON.parse(sessionStorage.getItem('attendance_pending_4_6')).operationId)
    .toBe(api.post.mock.calls[0][1].operationId);
});
