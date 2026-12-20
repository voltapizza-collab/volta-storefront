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
const deal={id:8,isClearance:true,remainingQuantity:10,kind:'FIXED_PRICE',value:5};
const liquidated={cartLineId:'clearance',pizzaId:1,name:'Pizza liquidación',category:'Pizzas',size:'M',qty:1,price:5,subtotal:5,directDiscount:deal};
const regular={cartLineId:'normal',pizzaId:2,name:'Pizza normal',category:'Pizzas',size:'M',qty:1,price:3,subtotal:3};
const originalFetch = global.fetch;
function measureCart() {
  localStorage.setItem("volta_storefront_terms_2026-12-platform-identity-v4","accepted");
  global.fetch = jest.fn().mockResolvedValue({ok:true,json:async()=>({studyId:11,remainingMs:60000})});
  return () => global.fetch.mock.calls.filter(([url])=>String(url).endsWith("/count"))
    .map(([,options])=>JSON.parse(options.body));
}
afterEach(()=>{ global.fetch=originalFetch; });
let menu, partner;
const calls=()=>api.post.mock.calls.filter(([path])=>path==='/api/checkout/session');
function setupCart(serviceMode='pickup',items=[liquidated,regular]) {
 sessionStorage.setItem('volta_storefront_delivery_selection',JSON.stringify({partnerSlug:'test',storeSlug:'centro',serviceMode,...(serviceMode==='delivery'?{deliveryAddress:'Calle ejemplo 1',deliveryResolution:{deliveryFee:2.5}}:{})}));
 localStorage.setItem('volta-repeat-cart-draft:test:centro',JSON.stringify({items}));
}
beforeEach(()=>{
 jest.clearAllMocks();localStorage.clear();sessionStorage.clear();window.scrollTo=jest.fn();Element.prototype.scrollTo=jest.fn();
 partner={country: "ES", id:1,slug:'test',name:'Test',currency:'EUR',minimumPaymentAmount:9.99,deliveryPricingMode:'FIXED',deliveryFeeFixed:2.5,deliveryFeeBlockSize:5};
 menu=[{...liquidated,selectSize:['M'],priceBySize:{M:5}},{...regular,selectSize:['M'],priceBySize:{M:3}}];
 localStorage.setItem('volta-checkout-customer:test',JSON.stringify({name:'Test',phone:'612345678'}));
 api.get.mockImplementation(async path=>{
  if(path.includes('/availability/'))return {acceptingOrders:true,serviceOpen:true,days:[],paymentMethods:['card']};
  if(path==='/partners/test')return partner;
  if(path.endsWith('/menu'))return {store:{id:1,partnerId:1,storeName:'Centro',deliveryEnabled:true,pickupEnabled:true},menu};
  return {};
 });
 api.post.mockResolvedValue({});
 jest.spyOn(console,'error').mockImplementation(()=>{});jest.spyOn(console,'warn').mockImplementation(()=>{});
});
afterEach(()=>jest.restoreAllMocks());
async function openCart(){render(<StorePage/>);fireEvent.click((await screen.findAllByRole('button',{name:'Abrir carrito'}))[0]);}
test('a pickup with clearance products does not advertise an inapplicable minimum on the menu',async()=>{
 localStorage.setItem('volta_storefront_terms_2026-12-platform-identity-v4','accepted');
 setupCart();render(<StorePage/>);
 const button=await screen.findByRole('button',{name:/^Ver pedido,/});
 expect(button).not.toHaveAttribute('aria-describedby');
 expect(button).not.toHaveTextContent('Faltan');
});
test('mixed pickup below minimum reaches checkout with the clearance price intact',async()=>{
 setupCart();await openCart();
 await screen.findByText('Tu pedido incluye liquidación: recogida sin pedido mínimo.');
 fireEvent.click(screen.getByRole('button',{name:'Pagar ahora'}));
 await waitFor(()=>expect(calls()).toHaveLength(1));
 expect(calls()[0][1].total).toBe(8);
 expect(calls()[0][1].delivery.method).toBe('PICKUP');
});
test('delivery below minimum offers both actions and cannot submit payment',async()=>{
 setupCart('delivery');await openCart();
 const notice = within(await screen.findByText(/Faltan.*1,99/));
 expect(screen.getByRole('button',{name:'Pagar ahora'})).toBeDisabled();
 expect(notice.getByRole('button',{name:'Seguir comprando'})).toBeEnabled();
 fireEvent.click(notice.getByRole('button',{name:'Cambiar a recogida'}));
 expect(mockNavigate).toHaveBeenCalledWith('/test/order',expect.objectContaining({state:expect.objectContaining({startServiceMode:'pickup'})}));
 expect(calls()).toHaveLength(0);
});
test('without clearance the ordinary pickup minimum returns',async()=>{
 setupCart('pickup',[regular]);await openCart();
 await screen.findByText(/Faltan.*6,99/);
 expect(screen.getByRole('button',{name:'Pagar ahora'})).toBeDisabled();
 expect(screen.queryByText('Tu pedido incluye liquidación: recogida sin pedido mínimo.')).not.toBeInTheDocument();
});
test('CAR-05 shows the right size, restores the cart on cancel and only adds on confirmation',async()=>{
 const hits=measureCart();
 menu.push({pizzaId:3,name:'Postre',category:'Postres',selectSize:['S','L'],priceBySize:{S:2,L:7}});
 setupCart('delivery',[regular]);await openCart();
 const options=()=>screen.findByRole('group',{name:'Completa tu pedido'});
 const open=async()=>fireEvent.click(within(await options()).getByRole('button',{name:/Postre.*L.*7,00/}));
 expect(within(await screen.findByText(/Faltan.*6,99/)).queryByRole('button',{name:'Cambiar a recogida'})).toBeNull();
 await open();
 fireEvent.click(screen.getByRole('button',{name:'Volver al carrito'}));
 expect(screen.getByRole('button',{name:'Pagar ahora'})).toBeDisabled();
 await open();
 fireEvent.click(screen.getByRole('button',{name:/Añadir.*7,00/}));
 expect(screen.queryByRole('group',{name:'Completa tu pedido'})).toBeNull();
 expect(screen.getByRole('button',{name:'Pagar ahora'})).toBeEnabled();
 const draft=JSON.parse(localStorage.getItem('volta-repeat-cart-draft:test:centro'));
 expect(document.querySelector('.sf-cartFootLine--total')).toHaveFocus();
 expect(draft.items).toHaveLength(2);
 expect(draft.items[1]).toMatchObject({pizzaId:3,size:'L',qty:1,subtotal:7});
 await waitFor(()=>expect(hits().some(r=>r.step==='minimum_met')).toBe(true));
 const events=hits().filter(r=>r.reason==='minimum_notice'||['product','added','minimum_offer','minimum_met'].includes(r.step));
 expect(events.map(r=>[r.step,r.reason])).toEqual([
   ['cart','minimum_notice'],['minimum_offer',null],['product','suggestion'],['product','suggestion'],
   ['added','suggestion'],['minimum_met','suggestion'],
 ]);
 expect(events.every(r=>r.mode==='delivery')).toBe(true);
 expect(JSON.stringify(events)).not.toMatch(/Postre|pizzaId|subtotal|address/);
 expect(calls()).toHaveLength(0);
});
test('CAR-05 keeps the minimum notice without suggestions when a coupon can change the discount',async()=>{
 menu.push({pizzaId:3,name:'Postre',category:'Postres',selectSize:['M'],priceBySize:{M:9}});
 setupCart('pickup',[regular,{cartLineId:'coupon',type:'COUPON',source:'coupon',couponCode:'TEST',subtotal:-1,qty:1}]);
 api.post.mockResolvedValue({valid:false,status:'not_found'});
 await openCart();
 await screen.findByText(/Pedido mínimo.*Faltan/);
 expect(screen.queryByRole('group',{name:'Completa tu pedido'})).toBeNull();
 expect(screen.getByRole('button',{name:'Seguir comprando'})).toBeEnabled();
 expect(calls()).toHaveLength(0);
});
test('six physical pizzas send two delivery blocks to checkout',async()=>{
 setupCart('delivery',[{...regular,qty:5,subtotal:15},liquidated]);await openCart();
 fireEvent.click(await screen.findByRole('button',{name:'Pagar ahora'}));
 await waitFor(()=>expect(calls()).toHaveLength(1));
 expect(calls()[0][1].delivery.deliveryFee).toBe(5);
 expect(calls()[0][1].total).toBe(25);
});
test('a corrected delivery block size is retained on the next payment attempt',async()=>{
 setupCart('delivery',[{...regular,qty:5,subtotal:15},liquidated]);
 let attempts=0;
 api.post.mockImplementation(async path=>{
  if(path==='/api/checkout/session' && ++attempts===1)throw {response:{data:{error:'delivery_price_changed',deliveryQuote:{baseFee:2.5,deliveryFee:7.5,deliveryBlocks:3,deliveryFeeBlockSize:2}}}};
  return {};
 });
 await openCart();fireEvent.click(await screen.findByRole('button',{name:'Pagar ahora'}));
 await screen.findByText(/Hemos actualizado el coste del reparto/);
 fireEvent.click(screen.getByRole('button',{name:'Pagar ahora'}));
 await waitFor(()=>expect(calls()).toHaveLength(2));
 expect(calls()[1][1].delivery.deliveryFee).toBe(7.5);
});

test.each(['none','exempt','discount'])('MET-06 minimum signal respects %s and excludes shipping',async kind=>{
 const hits=measureCart();
 if(kind==='none') partner.minimumPaymentAmount=0;
 const coupon={cartLineId:'coupon',type:'COUPON',source:'coupon',couponCode:'TEST',subtotal:-2,qty:1};
 if(kind==='discount'){
   api.post.mockResolvedValue({valid:true,discount:2,status:'valid',coupon:{id:2,code:'TEST',kind:'AMOUNT',amount:2}});
   setupCart('delivery',[{...regular,qty:3,price:3.5,subtotal:10.5},coupon]);
 } else setupCart('pickup',kind==='none'?[regular]:[liquidated]);
 await openCart();
 await waitFor(()=>expect(hits().some(r=>r.step==='cart')).toBe(true));
 if(kind==='discount') await screen.findByText(/Pedido mínimo.*Faltan/);
 await waitFor(()=>expect(hits().some(r=>r.reason==='minimum_notice')).toBe(kind==='discount'));
 expect(screen.queryByRole('group',{name:'Completa tu pedido'})).toBeNull();
 expect(hits().filter(r=>r.step.startsWith('minimum_'))).toEqual([]);
 expect(calls()).toHaveLength(0);
});
