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
