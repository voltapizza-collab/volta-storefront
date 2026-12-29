import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import api from '../../../setupAxios';
import OfferPerformance from './OfferPerformance';
import CouponDirectory from './CouponDirectory';

jest.mock('../../../setupAxios',()=>({get:jest.fn(),patch:jest.fn()}));
beforeEach(()=>jest.resetAllMocks());

const date = '2026-12-29';
const period = units => ({ units, start: date, orders: units, amount: 3, issued: 4, rows: units ?
  [{ name: 'Galería · Porcentaje fijo', units, amount:3 }] : [] });
const report = { section:'coupons', today:date, currency:'EUR', timeZone:'Europe/Madrid', asOf:date,
  daily:[{date,units:0}], periods:{ today:period(0), week:period(3), month:period(7) } };
test('the report distinguishes zero from failure and can change period without fetching again',async()=>{
  api.get.mockRejectedValueOnce(new Error()).mockResolvedValue({data:{ok:true,report}});
  render(<OfferPerformance partnerId={13} section="coupons" />);
  fireEvent.click(await screen.findByText('Reintentar'));
  expect(await screen.findByText('Galería · Porcentaje fijo')).toBeInTheDocument();
  expect(api.get.mock.calls[0][0]).toBe('/api/coupons/performance?partnerId=13&section=coupons');
  fireEvent.click(screen.getByRole('button',{name:/Hoy/}));
  expect(screen.getByText(/Sin actividad/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:/Últimos 30 días/}));
  expect(screen.getByText('Galería · Porcentaje fijo')).toBeInTheDocument();
  expect(api.get).toHaveBeenCalledTimes(2);
});

const item={id:123,title:'15%',code:'PRUEBA',type:'FIXED_PERCENT',editable:true,status:'ACTIVE',visibility:'PUBLIC',percent:15,revision:'old'};
test('only available coupons have an editor and only changed fields are submitted',async()=>{
  api.get.mockResolvedValue({data:{ok:true,size:20,total:2,items:[item,{...item,id:124,editable:false}]}});
  api.patch.mockResolvedValue({data:{ok:true}});
  render(<CouponDirectory partnerId={13} />);
  expect(await screen.findByText('Solo lectura')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Editar'));
  fireEvent.change(screen.getByLabelText('Descuento (%)'),{target:{value:'19'}});
  fireEvent.click(screen.getByText('Guardar cambios'));
  await waitFor(()=>expect(api.patch).toHaveBeenCalledWith('/api/coupons/manage',{partnerId:13,id:123,revision:'old',value:19}));
  expect(await screen.findByText('Cambios guardados.')).toBeInTheDocument();
});
test('editing a gallery pool requests the exact group and reports a stale coupon',async()=>{
  api.get.mockResolvedValue({data:{ok:true,size:20,total:1,items:[item]}});
  api.patch.mockRejectedValue({response:{status:409}});
  render(<CouponDirectory partnerId={13} pool={{type:'FIXED_PERCENT',key:'15',gameId:8,title:'Oferta'}} />);
  fireEvent.click(await screen.findByText('Editar'));
  expect(api.get.mock.calls[0][0]).toContain('type=FIXED_PERCENT&key=15&gameId=8');
  fireEvent.change(screen.getByLabelText('Descuento (%)'),{target:{value:'10'}});
  fireEvent.click(screen.getByText('Guardar cambios'));
  expect(await screen.findByRole('alert')).toHaveTextContent(/ya está reservado/);
});
