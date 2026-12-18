import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import StoreStaff from './StoreStaff';
import api from '../../setupAxios';
HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
jest.mock('../../setupAxios', () => ({ get: jest.fn(), post: jest.fn(), put: jest.fn() }));
const worker = { id: 9, pin: '001234', email: 'person@example.com', name: 'Persona', incidentCount: 1, assignment: { active: true, revision: 2, segments: [], exceptions: [] } };
const data = { zone: 'Europe/Madrid', hours: [{ dayOfWeek: 1, openTime: 840, closeTime: 1410 }], workers: [worker] };
beforeEach(() => {
  jest.clearAllMocks();
  api.get.mockResolvedValue({ data });
  api.post.mockResolvedValue({ data: {} });
  api.put.mockResolvedValue({ data: { ok: true } });
});
test('opens the roster directly with the existing session and saves shifts and date exceptions', async () => {
  render(<StoreStaff store={{ id: 12, storeName: 'Centro' }} onBack={() => {}} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Editar ficha de Persona' }));
  expect(screen.queryByLabelText('Usuario del backoffice')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Contraseña del backoffice')).not.toBeInTheDocument();
  expect(api.get).toHaveBeenCalledWith('/api/staff/12/workers', expect.objectContaining({ signal: expect.anything() }));
  expect(api.post).not.toHaveBeenCalled();
  fireEvent.click(within(screen.getByRole('region', { name: 'Lunes' })).getByRole('button', { name: '+ Añadir bloque' }));
  fireEvent.click(screen.getByText('Cambios para una fecha'));
  fireEvent.change(screen.getByLabelText('Fecha de entrada'), { target: { value: '2026-12-09' } });
  fireEvent.click(screen.getByRole('button', { name: 'Añadir fecha' }));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Guardar ficha y horarios' })));
  expect(screen.queryByRole('heading', { name: 'Ficha de Persona' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Editar ficha de Persona' })).toBeInTheDocument();
  expect(screen.getByText('001234')).toBeInTheDocument();
  expect(api.put).toHaveBeenCalledWith('/api/staff/12/workers/9', expect.objectContaining({
    revision: 2,
    segments: [{ dayOfWeek: 1, openTime: 840, closeTime: 1410 }],
    exceptions: [{ date: '2026-12-09', segments: [] }],
  }));
});
test('adds a person, shows their PIN and opens the new record for schedule editing', async () => {
  const created = { ...worker, name: 'Lucía', assignment: { ...worker.assignment, revision: 1 } };
  api.get.mockResolvedValue({ data: { ...data, workers: [] } });
  api.post.mockImplementation(async (url) => url.endsWith('/workers')
    ? { data: { pin: '123456', workerId: 9 } }
    : { data: { ...data, workers: [created] } });
  render(<StoreStaff store={{ id: 12, storeName: 'Centro' }} onBack={() => {}} />);
  await screen.findByText('Todavía no hay personal en esta tienda');
  fireEvent.click(screen.getByRole('button', { name: 'Añadir persona', exact: true }));
  fireEvent.change(screen.getByLabelText('Nombre de la persona'), { target: { value: 'Lucía' } });
  fireEvent.click(screen.getByRole('button', { name: 'Crear persona y generar PIN' }));
  await screen.findByRole('heading', { name: 'Ficha de Lucía' });
  expect(screen.getByText('123456')).toBeInTheDocument();
  expect(api.post).toHaveBeenCalledWith('/api/staff/12/workers', { name: 'Lucía', email: '' });
  expect(screen.getAllByRole('button', { name: '+ Añadir bloque' })).toHaveLength(7);
});
test('weekly overview shows overnight times without a second roster request', async () => {
  api.get.mockResolvedValue({ data: { ...data, workers: [{ ...worker, assignment: { ...worker.assignment, segments: [{ dayOfWeek: 1, openTime: 1080, closeTime: 15 }] } }] } });
  render(<StoreStaff store={{ id: 12, storeName: 'Centro' }} onBack={() => {}} />);
  await screen.findByRole('button', { name: 'Editar ficha de Persona' });
  fireEvent.click(screen.getByRole('button', { name: 'Horarios', exact: true }));
  expect(screen.getByRole('table')).toHaveTextContent('18:00–00:15');
  expect(screen.getByText('Al día siguiente')).toBeInTheDocument();
  expect(api.get).toHaveBeenCalledTimes(1);
});


test('saving weekly edits preserves dated shifts while the optional section is collapsed', async () => {
  const exceptions = [{ date: '2026-12-09', segments: [{ openTime: 1320, closeTime: 45 }] }, { date: '2026-12-10', segments: [] }];
  api.get.mockResolvedValue({ data: { ...data, workers: [{ ...worker, assignment: { ...worker.assignment, exceptions } }] } });
  render(<StoreStaff store={{ id: 12, storeName: 'Centro' }} onBack={() => {}} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Editar ficha de Persona' }));
  expect(screen.getByText('Cambios para una fecha (2)').closest('details')).not.toHaveAttribute('open');
  fireEvent.click(within(screen.getByRole('region', { name: 'Lunes' })).getByRole('button', { name: '+ Añadir bloque' }));
  fireEvent.click(screen.getByRole('button', { name: 'Aplicar a todos los días' }));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Guardar ficha y horarios' })));
  expect(api.put.mock.calls[0][1].segments).toHaveLength(7);
  expect(api.put.mock.calls[0][1].exceptions).toEqual(exceptions);
});


test('failed save keeps the editor and unsaved name visible', async () => {
  api.put.mockRejectedValue({ response: { data: { error: 'El turno queda fuera del horario de la tienda.' } } });
  render(<StoreStaff store={{ id: 12, storeName: 'Centro' }} onBack={() => {}} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Editar ficha de Persona' }));
  fireEvent.change(screen.getByLabelText('Nombre en la empresa'), { target: { value: 'Nombre editado' } });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Guardar ficha y horarios' })));
  expect(screen.getByLabelText('Nombre en la empresa')).toHaveValue('Nombre editado');
  expect(screen.getByRole('alert')).toHaveTextContent('El turno queda fuera');
});

test('PIN is visible after reloading the directory and an explicit reset updates it immediately', async () => {
  api.post.mockResolvedValue({ data: { pin: '006789' } });
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  render(<StoreStaff store={{ id: 12, storeName: 'Centro' }} onBack={() => {}} />);
  expect(await screen.findByText('001234')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Editar ficha de Persona' }));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Restablecer PIN de la persona' })));
  fireEvent.click(screen.getByRole('button', { name: 'Volver a la plantilla' }));
  expect(screen.getByText('006789')).toBeInTheDocument();
  expect(api.post).toHaveBeenCalledWith('/api/staff/12/workers/9/pin', {});
  confirm.mockRestore();
});

test('legacy PIN status explains recovery without automatically resetting credentials', async () => {
  api.get.mockResolvedValue({ data: { ...data, workers: [{ ...worker, pin: null }] } });
  render(<StoreStaff store={{ id: 12, storeName: 'Centro' }} onBack={() => {}} />);
  expect(await screen.findByText('No disponible')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Editar ficha de Persona' }));
  expect(screen.getByText(/El PIN anterior sigue funcionando/)).toBeInTheDocument();
  expect(api.post).not.toHaveBeenCalled();
});


test('copies the exact PIN without sending an API request', async () => {
  const writeText = jest.fn().mockResolvedValue();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  render(<StoreStaff store={{ id: 12, storeName: 'Centro' }} onBack={() => {}} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Copiar PIN de Persona' }));
  expect(await screen.findByText('PIN de Persona copiado.')).toBeInTheDocument();
  expect(writeText).toHaveBeenCalledWith('001234');
  expect(api.post).not.toHaveBeenCalled();
});

test('email sending is explicit and cannot use an unsaved recipient', async () => {
  api.post.mockResolvedValue({ data: { ok: true, email: 'person@example.com' } });
  render(<StoreStaff store={{ id: 12, storeName: 'Centro' }} onBack={() => {}} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Editar ficha de Persona' }));
  expect(screen.getByLabelText('Correo electrónico (opcional)')).toHaveValue('person@example.com');
  fireEvent.change(screen.getByLabelText('Correo electrónico (opcional)'), { target: { value: 'new@example.com' } });
  expect(screen.getByRole('button', { name: 'Enviar PIN por correo' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Correo electrónico (opcional)'), { target: { value: 'person@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Enviar PIN por correo' }));
  expect(await screen.findByText('PIN enviado a person@example.com.')).toBeInTheDocument();
  expect(api.post).toHaveBeenCalledWith('/api/staff/12/workers/9/pin/email', {});
});

const pendingShift = { id: 21, name: 'Persona', zone: 'Europe/Madrid', enteredAt: '2026-11-06T16:40:00Z', exitedAt: '2026-11-07T02:00:00Z', plannedStart: '2026-11-06T17:00:00Z', plannedEnd: '2026-11-06T23:00:00Z', provisionalEnd: '2026-11-06T23:00:00Z', flaggedAt: '2026-11-07T01:00:00Z', effectiveEnd: null, workedMinutes: null, extraMinutes: null, entryDeviationMinutes: -20, adjustments: [], state: 'Salida posterior · pendiente de revisión', entryReview: { id: 41, kind: 'ENTRY', status: 'PENDING' }, exitReview: { id: 42, kind: 'EXIT', status: 'PENDING' } };
async function openHistory() {
  api.post.mockImplementation(async (url) => ({ data: url.endsWith('/workers/search') ? data : {} }));
  api.get.mockImplementation(async (url) => ({ data: url.includes('/shifts') || url.includes('/incidents') ? { items: [pendingShift], managerEmail: 'admin@example.com' } : data }));
  render(<StoreStaff store={{ id: 12, storeName: 'Centro' }} onBack={() => {}} />);
  await screen.findByRole('button', { name: 'Editar ficha de Persona' });
  fireEvent.click(screen.getByRole('button', { name: 'Fichajes e incidencias' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Ver incidencias de Persona: 1' }));
  await screen.findByRole('button', { name: 'Aceptar salida' });
}
test('late exit approval includes the original mark and does not invent a clock-out', async () => {
  await openHistory();
  expect(screen.getByRole('dialog', { name: 'Incidencias · Persona' })).toBeInTheDocument();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Aceptar salida' })));
  expect(api.post).toHaveBeenCalledWith('/api/staff/12/shifts/21/reviews', { kind: 'EXIT', decision: 'ACCEPTED', reason: '', originalExit: pendingShift.exitedAt, revision: 0 });
});
test('rejecting a late exit requires a reason and sends a review, not a replacement timestamp', async () => {
  await openHistory();
  fireEvent.click(screen.getByRole('button', { name: 'Rechazar salida' }));
  expect(screen.getByRole('button', { name: 'Confirmar rechazo' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Motivo del rechazo'), { target: { value: 'Horario contrastado' } });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Confirmar rechazo' })));
  expect(api.post).toHaveBeenCalledWith('/api/staff/12/shifts/21/reviews', { kind: 'EXIT', decision: 'REJECTED', reason: 'Horario contrastado', originalExit: pendingShift.exitedAt, revision: 0 });
});
test('early entry acceptance is scoped to the store and email settings are absent', async () => {
  await openHistory();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Aceptar registro' })));
  expect(api.post).toHaveBeenCalledWith('/api/staff/12/shifts/21/reviews', expect.objectContaining({ kind: 'ENTRY', decision: 'ACCEPTED' }));
  expect(screen.queryByLabelText('Correo del administrador')).not.toBeInTheDocument();
});

test('attendance starts with the complete assigned roster, including people without punches', async () => {
  api.post.mockResolvedValue({ data: { ...data, workers: [worker, { ...worker, id: 10, name: 'Sin fichajes' }] } });
  render(<StoreStaff store={{ id: 12, storeName: 'Centro' }} onBack={() => {}} />);
  await screen.findByRole('button', { name: 'Editar ficha de Persona' });
  fireEvent.click(screen.getByRole('button', { name: 'Fichajes e incidencias' }));
  expect(await screen.findByRole('button', { name: 'Ver fichajes de Sin fichajes' })).toBeInTheDocument();
  expect(screen.getByRole('table', { name: 'Personal y fichajes' })).toHaveTextContent('Persona');
  expect(api.post).toHaveBeenCalledWith('/api/staff/12/workers/search', { prefix: '', company: false, incidents: true }, expect.anything());
  expect(api.get.mock.calls.some(([url]) => url.includes('/shifts'))).toBe(false);
});

test('the eye opens only dates and a compact table; CSV uses the same range', async () => {
  await openHistory();
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar incidencias' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Ver fichajes de Persona' }));
  await screen.findByRole('table', { name: 'Entradas y salidas' });
  expect(screen.queryByLabelText('Movimiento')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Desde la hora')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Actualizar fichajes' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Aceptar salida' })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-06' } });
  fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-11-07' } });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Aplicar' })));
  const params = { workerId: 9, from: '2026-11-06', to: '2026-11-07' };
  expect(api.get).toHaveBeenLastCalledWith('/api/staff/12/shifts', expect.objectContaining({ params }));
  URL.createObjectURL = jest.fn(() => 'blob:test'); URL.revokeObjectURL = jest.fn();
  const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Descargar' })));
  expect(api.get).toHaveBeenLastCalledWith('/api/staff/12/export', { params, responseType: 'blob' });
  click.mockRestore();
  fireEvent.click(screen.getByRole('button', { name: 'Volver al personal' }));
  expect(screen.getByRole('button', { name: 'Ver fichajes de Persona' })).toBeInTheDocument();
});

test('an accepted entry without a shift stays actionable after provisional closure', async () => {
  const item = { ...pendingShift, plannedStart: null, plannedEnd: null, provisionalEnd: null,
    exitedAt: null, exitReview: null, entryReview: { ...pendingShift.entryReview, status: 'ACCEPTED' } };
  api.post.mockResolvedValue({ data });
  api.get.mockImplementation(async url => ({ data: /shifts|incidents/.test(url) ? { items: [item] } : data }));
  render(<StoreStaff store={{ id: 12, storeName: 'Centro' }} onBack={() => {}} />);
  await screen.findByRole('button', { name: 'Editar ficha de Persona' });
  fireEvent.click(screen.getByRole('button', { name: 'Fichajes e incidencias' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Ver incidencias de Persona: 1' }));
  expect(await screen.findByText(/Puedes volver a fichar/)).toHaveTextContent('Entrada sin turno asociado');
  expect(screen.queryByRole('button', { name: 'Aceptar salida' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar incidencias' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Ver fichajes de Persona' }));
  const table = await screen.findByRole('table', { name: 'Entradas y salidas' });
  expect(table).toHaveTextContent('Cierre provisional');
  expect(table).toHaveTextContent('Falta confirmar la salida');
  expect(table).not.toHaveTextContent('Pendiente');
  expect(table.querySelectorAll('time')).toHaveLength(2);
  expect(table.querySelectorAll('time')[1]).toHaveAttribute('datetime', new Date(item.flaggedAt).toISOString());
});
