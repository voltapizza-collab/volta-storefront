import { act, fireEvent, render, screen } from '@testing-library/react';
import StoreManagementDialog from './StoreManagementDialog';
import api from '../../setupAxios';
jest.mock('../../utils/attendanceFeature', () => ({ attendanceEnabled: () => true }));
jest.mock('./StoreReception', () => () => null);
jest.mock('../../setupAxios', () => ({ get: jest.fn() }));
beforeEach(() => {
  jest.clearAllMocks();
  api.get.mockResolvedValue({data:{zone:'Europe/Madrid',hours:[],workers:[]}});
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});
test('Personal is available to different partners in their selected stores', async () => {
  const props = {
    store: { id: 4, partnerId: 1, storeName: 'Tienda de prueba' },
    language: 'es',
    t: (k) => k,
    onClose: () => {},
    onAction: () => {},
    enabled: true,
  };
  const first = render(<StoreManagementDialog {...props} />);
  // Flush the lazy import and Suspense before querying the loaded form.
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Personal' }));
  });
  await screen.findByText('Todavía no hay personal en esta tienda');
  expect(screen.queryByLabelText('Usuario del backoffice')).toBeNull();
  expect(api.get).toHaveBeenCalledWith('/api/staff/4/workers', expect.objectContaining({ signal: expect.anything() }));
  fireEvent.click(screen.getByRole('button', { name: 'Volver a la tienda' }));
  expect(screen.getByRole('button', { name: 'Personal' })).toBeTruthy();
  first.unmount();
  render(<StoreManagementDialog {...props} store={{ ...props.store, id: 8, partnerId: 2 }} />);
  expect(screen.getByRole('button', { name: 'Personal' })).toBeTruthy();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Personal' }));
  });
  await screen.findByText('Todavía no hay personal en esta tienda');
  expect(screen.queryByLabelText('Usuario del backoffice')).toBeNull();
});
