import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import api from '../../../setupAxios';
import IncentivesPanel from './IncentivesPanel';

jest.mock('../../../setupAxios',()=>({get:jest.fn(),post:jest.fn(),patch:jest.fn()}));
const variants = [{id:'small',size:'S',description:'4 unidades'},{id:'medium',size:'M',description:'9 unidades'}];
const pizza = {id:72,name:'Donus Mix',status:'ACTIVE',selectSize:['S','M'],rewardVariants:variants};
const single = {...pizza,id:14,name:'Único',selectSize:['M'],rewardVariants:[variants[1]]};
const existing = {id:1,name:'Regalo',fixedAmount:17.99,triggerMode:'FIXED',rewardPizzaId:72,
  rewardPizza:pizza,rewardVariantId:'small',rewardVariant:variants[0],startsAt:'2026-01-03T01:02:13.050Z'};
function load(row=existing, products=[pizza,single]) {
  jest.clearAllMocks();
  api.get.mockImplementation(async url=>({data:url.includes('pizzas')?products:{incentives:[row]}}));
  render(<IncentivesPanel partnerId={1}/>);
  return screen.findByText('Editar');
}

test('multiple options require selection, changing product clears it and single options require no extra step',async()=>{
  await load();
  fireEvent.click(screen.getByText('Crear incentivo'));
  fireEvent.change(screen.getByLabelText('Nombre'),{target:{value:'Nuevo'}});
  fireEvent.change(screen.getByLabelText('Importe minimo'),{target:{value:'19'}});
  const product=screen.getByLabelText('Producto de recompensa');
  fireEvent.change(product,{target:{value:'72'}});
  expect(screen.getByLabelText('Presentación')).toBeRequired();
  expect(screen.getByLabelText('Presentación')).toHaveValue('');
  fireEvent.change(screen.getByLabelText('Presentación'),{target:{value:'small'}});
  fireEvent.change(product,{target:{value:'14'}});
  expect(screen.queryByLabelText('Presentación')).toBeNull();
  fireEvent.click(screen.getByText('Guardar'));
  await waitFor(()=>expect(api.post).toHaveBeenCalledWith('/api/incentives',expect.objectContaining({rewardPizzaId:14,rewardVariantId:'medium'})));
});

test('editing shows the current detail and preserves timestamps when selecting another option',async()=>{
  fireEvent.click(await load());
  expect(screen.getByLabelText('Presentación')).toHaveValue('small');
  expect(screen.getByText('S — 4 unidades')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Presentación'),{target:{value:'medium'}});
  fireEvent.click(screen.getByText('Guardar'));
  await waitFor(()=>expect(api.patch).toHaveBeenCalledTimes(1));
  expect(api.patch.mock.calls[0][1]).toMatchObject({rewardVariantId:'medium',fixedAmount:17.99});
  expect(api.patch.mock.calls[0][1]).not.toHaveProperty('startsAt');
});

test('a removed variant must be repaired even if only one choice remains',async()=>{
  fireEvent.click(await load({...existing,rewardVariant:null},[{...single,id:72}]));
  expect(screen.getByText(/Sin presentación válida/)).toBeInTheDocument();
  expect(screen.getByRole('combobox',{name:/Presentación/})).toHaveValue('');
  expect(screen.getByText('Activar')).toBeDisabled();
});

test('the first gift shortcut opens the creation form without saving a promotion', async () => {
  jest.clearAllMocks();
  api.get.mockImplementation(async url=>({data:url.includes('pizzas')?[pizza]:{incentives:[]}}));
  render(<IncentivesPanel partnerId={1} startCreating />);
  expect(await screen.findByText(/programar tu primer regalo/)).toBeInTheDocument();
  expect(screen.getByLabelText('Nombre')).toHaveValue('');
  expect(screen.getByLabelText('Producto de recompensa')).toHaveValue('');
  expect(api.post).not.toHaveBeenCalled();
});

afterEach(() => jest.useRealTimers());

test('expired enabled offers display both dates and leave the weekly agenda', async () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-29T11:00:00Z'));
  await load({...existing, active:true, endsAt:'2026-09-30T15:22:00Z', windowStart:975, windowEnd:1259,
    rewardPizza:{name:'Traditional Panzerotti',selectSize:['M']},rewardVariant:{size:'M',description:''}});
  expect(screen.getByText('Caducado')).toBeInTheDocument();
  expect(screen.queryByText('Activar')).toBeNull();
  expect(screen.getByText('Renovar')).toBeEnabled();
  expect(screen.getByText('Editar')).toBeEnabled();
  expect(screen.getByText('Recompensa: Traditional Panzerotti')).toBeInTheDocument();
  expect(screen.getByText('No hay horarios activos.')).toBeInTheDocument();
  expect(screen.getByText(/30\/09\/2026/)).toHaveAttribute('datetime','2026-09-30T15:22:00Z');
  expect(document.querySelector('time')).toHaveAttribute('datetime',existing.startsAt);
});

test('a scheduled campaign enters and leaves the agenda at the exact validity boundaries', async () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-29T11:00:00Z'));
  await load({...existing,active:true,startsAt:'2026-12-29T11:00:02Z',endsAt:'2026-12-29T11:00:04Z',
    windowStart:1260,windowEnd:1439,daysActive:[2]});
  expect(screen.getByText('Programado')).toBeInTheDocument();
  expect(screen.queryByRole('table')).toBeNull();
  act(()=>jest.advanceTimersByTime(2000));
  expect(screen.getByText('Vigente')).toBeInTheDocument();
  expect(screen.getByRole('table')).toHaveTextContent('21:00');
  act(()=>jest.advanceTimersByTime(2000));
  expect(screen.getByText('Caducado')).toBeInTheDocument();
  expect(screen.queryByRole('table')).toBeNull();
  expect(api.patch).not.toHaveBeenCalled();
});

test.each([[false,'Borrador'],[true,'Vigente']])('unbounded dates are explicit when active=%s', async (active,label)=>{
  await load({...existing,active,startsAt:null,endsAt:null});
  expect(screen.getByText(label)).toBeInTheDocument();
  expect(screen.getByText('Sin fecha de inicio')).toBeInTheDocument();
  expect(screen.getByText('Sin vencimiento')).toBeInTheDocument();
  expect(screen.getByText('Activar').disabled).toBe(active);
});

describe('renewal',()=>{
  const past={...existing,active:true,endsAt:'2020-01-01T10:00:00Z',updatedAt:'2020-01-01T08:30:25.123Z'};
  beforeEach(()=>{
    HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
    HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
  });
  test('cancel does not edit anything and invalid ranges never reach the API',async()=>{
    await load(past);
    fireEvent.click(screen.getByText('Renovar'));
    expect(screen.getByLabelText('Nuevo vencimiento')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('Nuevo vencimiento'),{target:{value:'2020-01-01T12:00'}});
    fireEvent.click(screen.getByText('Confirmar renovación'));
    expect(screen.getByRole('alert')).toHaveTextContent('futuro');
    fireEvent.click(screen.getByText('Cancelar'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.patch).not.toHaveBeenCalled();
  });
  test('a notice opens the right offer and sends only dates, partner and version after confirmation',async()=>{
    jest.clearAllMocks();
    api.get.mockImplementation(async url=>({data:url.includes('pizzas')?[pizza]:{incentives:[{...past,id:2,name:'Otro'},past]}}));
    render(<IncentivesPanel partnerId={1} renewalRequest={{id:1}}/>);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Regalo');
    expect(dialog).not.toHaveTextContent('Otro');
    expect(api.patch).not.toHaveBeenCalled();
    const start='2099-03-15T12:15', end='2099-04-04T22:32';
    fireEvent.change(screen.getByLabelText('Nuevo inicio'),{target:{value:start}});
    fireEvent.change(screen.getByLabelText('Nuevo vencimiento'),{target:{value:end}});
    api.patch.mockRejectedValueOnce({response:{data:{error:'schedule_conflict',conflict:'Otro'}}});
    fireEvent.click(screen.getByText('Confirmar renovación'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Otro');
    fireEvent.click(screen.getByText('Confirmar renovación'));
    expect(await screen.findByText('Regalo renovado.')).toBeInTheDocument();
    expect(api.patch).toHaveBeenLastCalledWith('/api/incentives/1/renew',{partnerId:1,startsAt:new Date(start).toISOString(),
      endsAt:new Date(end).toISOString(),updatedAt:past.updatedAt});
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
