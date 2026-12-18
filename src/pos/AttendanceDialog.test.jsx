import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  expect(await screen.findByRole('status')).toHaveTextContent('Salida registrada');
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(screen.queryByLabelText('PIN personal')).not.toBeInTheDocument();
});
test('lost confirmation survives reopening; recovery never stores the PIN or creates a second punch', async () => {
  api.post
    .mockRejectedValueOnce(new Error('connection lost'))
    .mockResolvedValueOnce({ data: { at: '2026-11-07T23:00:00Z', zone: 'Europe/Madrid' } });
  const first = render(<AttendanceDialog session={session} onClose={() => {}} />);
  fireEvent.change(screen.getByLabelText('PIN personal'), { target: { value: '125983' } });
  fireEvent.click(screen.getByRole('button', { name: 'Entrada' }));
  await screen.findByText(/Fichaje sin confirmar/);
  expect(sessionStorage.getItem('attendance_pending_4_6')).not.toContain('125983');
  first.unmount();
  render(<AttendanceDialog session={session} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'Consultar resultado' }));
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Fichaje registrado'));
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
  expect(await screen.findByRole('status')).toHaveTextContent(error);
  expect(pin).toHaveValue('');
  expect(sessionStorage.getItem('attendance_pending_4_6')).toBeNull();
  expect(screen.queryByText(/Operación pendiente/)).not.toBeInTheDocument();
  fireEvent.change(pin, { target: { value: '125983' } });
  expect(screen.getByRole('button', { name: 'Salida' })).toBeEnabled();
  expect(api.post).toHaveBeenCalledTimes(1);
});
