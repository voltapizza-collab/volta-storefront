import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import api from '../setupAxios';
import StorePauseHistory from './StorePauseHistory';
jest.mock('../setupAxios',()=>({__esModule:true,default:{get:jest.fn()}}));
const asOf = '2026-12-20T09:10:00Z';
const startedAt = '2026-12-20T08:00:00Z';
const history = { storeId:2, storeName:'Norte', asOf, timeZone:'Europe/Madrid', next:10, pauses:[
  {id:10, startedAt, startKnown:true, resumedAt:null, newOrders:1,prior:1,orders:[
    {code:'A1',createdAt:'2026-12-20T07:59:14Z', confirmedAt:asOf,method:'stripe',prior:true},
    {code:'A2',createdAt:asOf,confirmedAt:asOf,method:'cash',prior:false}
  ]}
]};
beforeEach(()=>api.get.mockReset());
test('shows local receipt times, differentiates prior Stripe and supports older unknown starts',async()=>{
  api.get.mockResolvedValueOnce({data:history}).mockResolvedValueOnce({data:{...history,next:null,pauses:[
    {id:9,startedAt:'2026-12-19T13:03:00Z',resumedAt:'2026-12-19T13:15:00Z',startKnown:false,orders:[]}
  ]}});
  render(<StorePauseHistory storeId={2}/>);
  await screen.findByText('Norte');
  expect(screen.getByText('En pausa')).toBeInTheDocument();
  expect(screen.getByText('Pago previo')).toBeInTheDocument();
  expect(screen.getByText('Nuevo pedido')).toBeInTheDocument();
  expect(screen.getByText('A1 · Stripe')).toBeInTheDocument();
  expect(screen.getByText('A2 · Efectivo')).toBeInTheDocument();
  expect(screen.getByText(/08:59:14/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Ver anteriores'}));
  await screen.findByText(/Inicio desconocido/);
  expect(screen.getByText(/14:15:00/)).toBeInTheDocument();
  expect(api.get).toHaveBeenLastCalledWith('/api/stores/2/operations-pause/history',{params:{before:10}});
  expect(screen.getByText('A1 · Stripe')).toBeInTheDocument();
  expect(screen.queryByText('Ver anteriores')).toBeNull();
});
test('failed lookups never show zero and stale results from another store are rejected',async()=>{
  api.get.mockRejectedValueOnce(new Error()).mockResolvedValue({data:history});
  const {rerender}=render(<StorePauseHistory storeId={2}/>);
  await screen.findByRole('alert');
  expect(screen.queryByText('Sin pedidos confirmados')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Actualizar'}));
  await screen.findByText('Norte');
  rerender(<StorePauseHistory storeId={3} language="en"/>);
  expect(screen.queryByText('Norte')).toBeNull();
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load history');
});

test('an unknown end never appears as an active pause or a verified zero', async () => {
  api.get.mockResolvedValue({data:{...history,pauses:[{...history.pauses[0],incomplete:true,orders:[]}]}});
  render(<StorePauseHistory storeId={2}/>);
  await screen.findByText(/Registro incompleto/);
  expect(screen.queryByText('En pausa')).toBeNull();
  expect(screen.queryByText('Sin pedidos confirmados')).toBeNull();
});
