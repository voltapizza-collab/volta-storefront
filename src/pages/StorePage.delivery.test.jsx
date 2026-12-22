import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import StorePage from './StorePage';
import api from '../services/api';
jest.mock('../services/api',()=>({__esModule:true,default:{get:jest.fn(),post:jest.fn()}}));
jest.mock('../utils/seo',()=>({buildStorefrontSeo:()=>({}),usePublicSeo:()=>{}}));
const mockNavigate=jest.fn();
jest.mock('react-router-dom',()=>{
 const location={pathname:'/test/centro/menu',search:'',state:null};
 return {useParams:()=>({partnerSlug:'test',storeSlug:'centro'}),useLocation:()=>location,useNavigate:()=>mockNavigate,Link:({children,to})=><a href={to}>{children}</a>};
},{virtual:true});
const calls=()=>api.post.mock.calls.filter(([path])=>path==='/api/checkout/session');
beforeEach(()=>{
 jest.clearAllMocks();localStorage.clear();sessionStorage.clear();window.scrollTo=jest.fn();Element.prototype.scrollTo=jest.fn();
 sessionStorage.setItem('volta_storefront_delivery_selection',JSON.stringify({partnerSlug:'test',storeSlug:'centro',serviceMode:'delivery',deliveryAddress:'Calle de prueba 1',deliveryResolution:{deliveryFee:3,coords:{lat:40,lng:-3}}}));
 localStorage.setItem('volta-checkout-customer:test',JSON.stringify({name:'Test',phone:'612345678'}));
 localStorage.setItem('volta-repeat-cart-draft:test:centro',JSON.stringify({items:[{cartLineId:'saved',pizzaId:1,name:'Pizza',size:'M',qty:1,price:10,subtotal:10}]}));
 api.get.mockImplementation(async path=>{
  if(path.includes('/availability/'))return {acceptingOrders:true,serviceOpen:true,days:[],paymentMethods:['card']};
  if(path==='/partners/test')return {country: "ES", id:1,slug:'test',name:'Test',currency:'EUR',deliveryPricingMode:'VARIABLE',deliveryFeeBase:3};
  if(path.endsWith('/menu'))return {store:{id:1,partnerId:1,storeName:'Centro',deliveryEnabled:true},menu:[]};
  return {};
 });
 jest.spyOn(console,'error').mockImplementation(()=>{});jest.spyOn(console,'warn').mockImplementation(()=>{});
});
afterEach(()=>jest.restoreAllMocks());
test.each(['', '2B'])('checkout reuses the existing optional address supplement %j', async addressLine2=>{
 const selection=JSON.parse(sessionStorage.getItem('volta_storefront_delivery_selection'));
 sessionStorage.setItem('volta_storefront_delivery_selection',JSON.stringify({...selection,deliveryAddressLine2:addressLine2}));
 api.post.mockResolvedValue({});
 render(<StorePage/>);
 fireEvent.click((await screen.findAllByRole('button',{name:'Abrir carrito'}))[0]);
 expect(screen.getByRole('region',{name:'Modalidad del pedido'})).toHaveTextContent('Calle de prueba 1');
 fireEvent.click(await screen.findByRole('button',{name:'Pagar ahora'}));
 await waitFor(()=>expect(calls()).toHaveLength(1));
 expect(calls()[0][1].delivery).toEqual(expect.objectContaining({address:'Calle de prueba 1',addressLine2,method:'COURIER',deliveryFee:3}));
 expect(calls()[0][1].total).toBe(13);
});
test.each([false,true])('delivery correction preserves the cart and requires another click, manual=%s',async manual=>{
 let submitted=0;
 api.post.mockImplementation(async path=>{
  if(path!=='/api/checkout/session')return {};
  if(++submitted===1)throw {response:{data:{error:'delivery_price_changed',deliveryQuote:{deliveryFee:manual?3:6.75,manualReviewRequired:manual,source:manual?'MANUAL_FALLBACK':'DRIVING_ROUTE'}}}};
  return {};
 });
 render(<StorePage/>);
 fireEvent.click((await screen.findAllByRole('button',{name:'Abrir carrito'}))[0]);
 fireEvent.click(await screen.findByRole('button',{name:'Pagar ahora'}));
 await screen.findByText(manual?/No pudimos validar la ruta/:/Hemos actualizado el coste del reparto/);
 expect(calls()).toHaveLength(1);
 expect(JSON.parse(localStorage.getItem('volta-repeat-cart-draft:test:centro')).items).toHaveLength(1);
 if(manual)expect(screen.getByText(/Reparto pendiente de confirmación por la tienda/)).toHaveAttribute('role','status');
 fireEvent.click(screen.getByRole('button',{name:'Pagar ahora'}));
 await waitFor(()=>expect(calls()).toHaveLength(2));
 expect(calls()[1][1].delivery.deliveryFee).toBe(manual?3:6.75);
 expect(calls()[1][1].delivery.manualReviewAccepted).toBe(manual);
 expect(calls()[1][1].total).toBe(manual?13:16.75);
});
test('an empty address offers correction before sending a checkout request',async()=>{
 api.post.mockResolvedValue({});
 const selection=JSON.parse(sessionStorage.getItem('volta_storefront_delivery_selection'));
 sessionStorage.setItem('volta_storefront_delivery_selection',JSON.stringify({...selection,deliveryAddress:'',deliveryResolution:null}));
 render(<StorePage/>);
 fireEvent.click((await screen.findAllByRole('button',{name:'Abrir carrito'}))[0]);
 expect(await screen.findByRole('button',{name:'Pagar ahora'})).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:'Revisar dirección de entrega'}));
 expect(mockNavigate).toHaveBeenCalledWith('/test/order',{state:expect.objectContaining({
   currentStoreSlug:'centro',startServiceMode:'delivery',reviewDelivery:true
 })});
 expect(calls()).toHaveLength(0);
});

test('outside coverage keeps the cart and offers the address selection screen',async()=>{
 api.post.mockImplementation(async path=>{if(path==='/api/checkout/session')throw {response:{data:{error:'delivery_outside_area'}}};return {}});
 render(<StorePage/>);
 fireEvent.click((await screen.findAllByRole('button',{name:'Abrir carrito'}))[0]);
 fireEvent.click(await screen.findByRole('button',{name:'Pagar ahora'}));
 const alert=await screen.findByText(/Esta dirección está fuera del área de reparto/);
 expect(alert).toHaveFocus();
 fireEvent.click(screen.getByRole('button',{name:'Revisar dirección de entrega'}));
 expect(mockNavigate).toHaveBeenCalledWith('/test/order',{state:expect.objectContaining({
   currentStoreSlug:'centro',startServiceMode:'delivery',currentServiceMode:'delivery',reviewDelivery:true,
   currentSelection:expect.objectContaining({deliveryAddress:'Calle de prueba 1'}),
   checkoutResume:expect.objectContaining({sourcePartnerSlug:'test',sourceStoreSlug:'centro',open:true,
     items:[expect.objectContaining({cartLineId:'saved'})]})
 })});
 fireEvent.click(within(alert).getByRole('button',{name:'Cambiar a recogida'}));
 expect(mockNavigate).toHaveBeenLastCalledWith('/test/order',{state:expect.objectContaining({
   startServiceMode:'pickup',reviewDelivery:true,currentStoreSlug:'centro'
 })});
 expect(calls()).toHaveLength(1);
 expect(JSON.parse(localStorage.getItem('volta-repeat-cart-draft:test:centro')).items).toHaveLength(1);
});

test.each([
 ['ADDRESS_NOT_VERIFIED',/Revisa la calle y la ciudad/],
 ['ROUTE_UNAVAILABLE',/Vuelve a intentarlo. Tu carrito sigue guardado/],
])('reuses the verified destination and preserves cart after %s',async(deliveryReason,message)=>{
 const key='volta_storefront_delivery_selection';
 const stored=JSON.parse(sessionStorage.getItem(key));
 const destinationProof={expires:12345,signature:'proof'};
 stored.deliveryResolution.destinationProof=destinationProof;
 sessionStorage.setItem(key,JSON.stringify(stored));
 api.post.mockImplementation(async path=>{
   if(path==='/api/checkout/session') throw {response:{status:409,data:{error:'delivery_unavailable',deliveryReason}}};
   return {};
 });
 render(<StorePage/>);
 fireEvent.click((await screen.findAllByRole('button',{name:'Abrir carrito'}))[0]);
 fireEvent.click(await screen.findByRole('button',{name:'Pagar ahora'}));
 expect(await screen.findByText(message)).toHaveFocus();
 expect(calls()[0][1].delivery).toMatchObject({destinationProof,lat:40,lng:-3,address:'Calle de prueba 1'});
 expect(screen.getByRole('button',{name:'Revisar dirección de entrega'})).toBeEnabled();
 expect(screen.getByRole('button',{name:'Pagar ahora'})).toBeEnabled();
 expect(JSON.parse(localStorage.getItem('volta-repeat-cart-draft:test:centro')).items).toHaveLength(1);
});
