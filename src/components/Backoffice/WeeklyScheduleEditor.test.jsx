import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import WeeklyScheduleEditor from './WeeklyScheduleEditor';

function Editor({ initial, createRow }) {
  const [rows, setRows] = useState(initial);
  return <><WeeklyScheduleEditor rows={rows} onChange={setRows} createRow={createRow} />
    <output data-testid="rows">{JSON.stringify(rows)}</output></>;
}
const saved = () => JSON.parse(screen.getByTestId('rows').textContent);

test('preserves exact existing minutes and represents midnight and next-day exits', () => {
  render(<Editor initial={[{ dayOfWeek: 1, openTime: 847, closeTime: 1440 }]} />);
  expect(screen.getByLabelText('Lunes, bloque 1: entrada, minutos')).toHaveValue('7');
  expect(screen.getByLabelText('Lunes, bloque 1: salida, hora')).toHaveValue('24');
  expect(screen.getByLabelText('Lunes, bloque 1: salida, minutos').options).toHaveLength(1);
  expect(screen.getByText('Termina al día siguiente')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Lunes, bloque 1: salida, hora'), { target: { value: '1' } });
  fireEvent.change(screen.getByLabelText('Lunes, bloque 1: salida, minutos'), { target: { value: '30' } });
  expect(saved()).toEqual([{ dayOfWeek: 1, openTime: 847, closeTime: 90 }]);
  fireEvent.change(screen.getByLabelText('Lunes, bloque 1: salida, hora'), { target: { value: '24' } });
  expect(saved()[0].closeTime).toBe(1440);
});

test('copies split shifts to all days while preserving Monday IDs and creating independent rows', () => {
  let id = 100;
  render(<Editor initial={[
    { id: 1, dayOfWeek: 1, openTime: 840, closeTime: 1080 },
    { id: 2, dayOfWeek: 1, openTime: 1200, closeTime: 60 },
    { id: 3, dayOfWeek: 2, openTime: 900, closeTime: 1140 },
  ]} createRow={(day, source) => ({ ...source, dayOfWeek: day, id: ++id })} />);
  fireEvent.click(screen.getByRole('button', { name: 'Aplicar a todos los días' }));
  expect(saved()).toHaveLength(14);
  expect(new Set(saved().map((r) => r.id)).size).toBe(14);
  expect(saved().filter((r) => r.dayOfWeek === 1).map((r) => r.id)).toEqual([1, 2]);
  expect(saved().some((r) => r.id === 3)).toBe(false);
  fireEvent.change(screen.getByLabelText('Martes, bloque 1: entrada, hora'), { target: { value: '15' } });
  expect(saved().find((r) => r.id === 1).openTime).toBe(840);
  fireEvent.click(screen.getByRole('button', { name: 'Eliminar bloque: Martes, bloque 2' }));
  expect(saved().filter((r) => r.dayOfWeek === 2)).toHaveLength(1);
});

test('adds a block to the chosen day without submitting a parent form', () => {
  const submit = jest.fn();
  render(<form onSubmit={submit}><Editor initial={[]} /></form>);
  expect(screen.getByRole('button', { name: 'Aplicar a todos los días' })).toBeDisabled();
  fireEvent.click(within(screen.getByRole('region', { name: 'Domingo' })).getByRole('button', { name: '+ Añadir bloque' }));
  expect(saved()).toEqual([{ dayOfWeek: 0, openTime: 540, closeTime: 1020 }]);
  expect(submit).not.toHaveBeenCalled();
});
