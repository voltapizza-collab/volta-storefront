import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import StorePage from "./StorePage";
import api from "../services/api";

jest.mock("../services/api", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));
jest.mock("../utils/seo", () => ({ buildStorefrontSeo: () => ({}), usePublicSeo: () => {} }));
jest.mock("react-router-dom", () => {
  const location = { pathname: "/test/centro/menu", search: "", state: null };
  const navigate = jest.fn();
  return { useParams: () => ({ partnerSlug: "test", storeSlug: "centro" }), useLocation: () => location,
    useNavigate: () => navigate, Link: ({ children }) => children };
}, { virtual: true });

const originalFetch = global.fetch;
function measureCart() {
  localStorage.setItem("volta_storefront_terms_2026-12-platform-identity-v4","accepted");
  global.fetch = jest.fn().mockResolvedValue({ok:true,json:async()=>({studyId:11,remainingMs:60000})});
  return () => global.fetch.mock.calls.filter(([url])=>String(url).endsWith("/count"))
    .map(([,options])=>JSON.parse(options.body));
}
afterEach(()=>{ global.fetch=originalFetch; });
function timeSignals(hits) {
  const events=hits().filter(r=>r.step.startsWith("schedule"));
  expect(JSON.stringify(events)).not.toMatch(/scheduledFor|20:30|21:00|timeZone/);
  return events.map(r=>[r.step,r.reason]);
}

const draftKey = "volta-repeat-cart-draft:test:centro";
let availability;
let slot;

beforeEach(() => {
  jest.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.scrollTo = jest.fn();
  Element.prototype.scrollTo = jest.fn();
  const tomorrow = new Date(Date.now() + 86400000);
  tomorrow.setUTCHours(18, 30, 0, 0);
  slot = { time: "20:30", scheduledFor: tomorrow.toISOString() };
  availability = { acceptingOrders: true, serviceOpen: false, requiresSchedule: true, timeZone: "Europe/Madrid",
    days: [{ date: tomorrow.toISOString().slice(0, 10), slots: [slot] }] };
  window.localStorage.setItem(draftKey, JSON.stringify({ items: [
    { id: "pizza-1", pizzaId: 1, name: "Margherita", qty: 1, unitPrice: 10, subtotal: 10, source: "menu", size: "M" },
  ] }));
  window.localStorage.setItem("volta-checkout-customer:test", JSON.stringify({ name: "Test", phone: "612345678" }));
  api.get.mockImplementation(async (path) => {
    if (path.includes("/availability/")) return availability;
    if (path === "/partners/test") return { country: "ES", id: 1, slug: "test", name: "Test", currency: "EUR" };
    if (path.endsWith("/menu")) return { store: { id: 1, partnerId: 1, storeName: "Centro", pickupEnabled: true }, menu: [] };
    return {};
  });
  api.post.mockResolvedValue({});
});

async function openCart() {
  render(<StorePage />);
  const buttons = await screen.findAllByRole("button", { name: "Abrir carrito" }, { timeout: 4000 });
  fireEvent.click(buttons[0]);
}

test("the open menu leaves the cutoff in the cart and restores the banner on pause", async () => {
  const scheduled = availability;
  availability = { ...availability, serviceOpen: true, requiresSchedule: false, serviceClosesAt: "2099-01-03T23:17:00.000Z" };
  await openCart();
  const cutoff = await screen.findByText(/Pedidos inmediatos hasta las 00:17.*4 ene/);
  expect(cutoff.closest(".sf-cartModal")).not.toBeNull();
  expect(document.querySelector(".sf-menu > .sf-availabilityNotice")).toBeNull();
  expect(screen.queryByText("Disponible ahora")).not.toBeInTheDocument();
  expect(document.querySelector(".sf-catalogMobileToolbar .sf-deliveryChoice")).toHaveTextContent("Recogida");
  availability = { ...scheduled, status: "paused", operationsPaused: true, acceptingOrders: false, requiresSchedule: false, days: [] };
  fireEvent(window, new Event("focus"));
  await screen.findByText(/Conservamos tu carrito. Podrás pedir/);
  expect(document.querySelector(".sf-menu > .sf-availabilityNotice")).toHaveTextContent("Pizzería en pausa");
  expect(screen.queryByText(/Pedidos inmediatos hasta/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Pizzería en pausa" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: /Programar/ })).toBeNull();
  availability = scheduled;
  fireEvent(window, new Event("focus"));
  expect(await screen.findByRole("button", { name: "Programar y continuar" })).toBeEnabled();
  expect(JSON.parse(localStorage.getItem(draftKey)).items).toHaveLength(1);
  expect(api.post.mock.calls.filter(([path]) => path === "/api/checkout/session")).toHaveLength(0);
});

test("opening removes the menu notice and a failed refresh brings back the retry action", async () => {
  render(<StorePage />);
  await screen.findByText("Fuera de horario");
  availability = { ...availability, serviceOpen: true, requiresSchedule: false };
  fireEvent(window, new Event("focus"));
  await waitFor(() => expect(document.querySelector(".sf-menu > .sf-availabilityNotice")).toBeNull());
  const open = availability;
  availability = null;
  fireEvent(window, new Event("focus"));
  const retry = await screen.findByRole("button", { name: "Reintentar disponibilidad" });
  expect(screen.getByText("Disponibilidad sin confirmar")).toBeInTheDocument();
  availability = open;
  fireEvent.click(retry);
  await waitFor(() => expect(document.querySelector(".sf-menu > .sf-availabilityNotice")).toBeNull());
});

test("an open store keeps the selected time without showing the availability banner", async () => {
  availability = { ...availability, serviceOpen: true, requiresSchedule: false };
  const draft = JSON.parse(localStorage.getItem(draftKey));
  localStorage.setItem(draftKey, JSON.stringify({ ...draft, scheduledFor: slot.scheduledFor }));
  render(<StorePage />);
  await waitFor(() => expect(document.querySelector(".sf-menu > .sf-availabilityNotice__schedule")).toHaveTextContent("Pedido programado:"));
  expect(document.querySelector(".sf-menu > .sf-availabilityNotice")).toBeNull();
});

test("off-hours checkout requires a selected slot; closing the modal cannot submit payment", async () => {
  const hits=measureCart();
  await openCart();
  fireEvent.click(await screen.findByRole("button", { name: "Programar y continuar" }));
  const modal = await screen.findByRole("dialog", { name: "Programar pedido" });
  expect(within(modal).getByRole("button", { name: "Confirmar y continuar" })).toBeDisabled();
  fireEvent.click(within(modal).getByRole("button", { name: "Volver al carrito" }));
  expect(api.post.mock.calls.filter(([path]) => path === "/api/checkout/session")).toHaveLength(0);
  fireEvent.click(await screen.findByRole("button", { name: "Programar y continuar" }));
  const reopened = await screen.findByRole("dialog", { name: "Programar pedido" });
  fireEvent.click(await within(reopened).findByRole("button", { name: "20:30" }));
  fireEvent.click(within(reopened).getByRole("button", { name: "Confirmar y continuar" }));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/checkout/session", expect.objectContaining({ scheduledFor: slot.scheduledFor })));
  expect(JSON.parse(window.localStorage.getItem(draftKey)).scheduledFor).toBe(slot.scheduledFor);
  expect(timeSignals(hits)).toEqual([["schedule","cart_first"],["schedule_cancel","cart_first"],
    ["schedule","cart_first"],["schedule_done","cart_first"]]);
});

const savedCart = () => JSON.parse(localStorage.getItem(draftKey));
const checkoutCalls = () => api.post.mock.calls.filter(([path]) => path === '/api/checkout/session');
const scheduler = () => screen.findByRole('dialog',{name:'Programar pedido'});
const clickSlot = async (dialog,name) => fireEvent.click(await within(dialog).findByRole('button',{name}));

test('HOR-01 selecting then returning never saves or submits an unconfirmed time',async()=>{
 await openCart();
 fireEvent.click(await screen.findByRole('button',{name:'Programar y continuar'}));
 const modal=await scheduler();
 await clickSlot(modal,'20:30');
 expect(savedCart().scheduledFor).toBeNull();
 await clickSlot(modal,'Volver al carrito');
 expect(savedCart().scheduledFor).toBeNull();
 expect(savedCart().items).toHaveLength(1);
 fireEvent.click(await screen.findByRole('button',{name:'Programar y continuar'}));
 const reopened=await scheduler();
 expect(within(reopened).getByRole('button',{name:'Confirmar y continuar'})).toBeDisabled();
 expect(checkoutCalls()).toHaveLength(0);
});

test('HOR-01 editing a restored slot only changes it on confirmation and never initiates checkout',async()=>{
 const hits=measureCart();
 const later={time:'21:00',scheduledFor:new Date(Date.parse(slot.scheduledFor)+1800000).toISOString()};
 availability.days[0].slots.push(later);
 localStorage.setItem(draftKey,JSON.stringify({...savedCart(),scheduledFor:slot.scheduledFor}));
 await openCart();
 const edit=async()=>{fireEvent.click(await screen.findByRole('button',{name:'Cambiar hora'}));return scheduler()};
 for(const action of ['Cerrar programación','Confirmar']){
   const modal=await edit();
   expect(within(modal).getByRole('button',{name:'20:30'})).toHaveAttribute('aria-pressed','true');
   await clickSlot(modal,'21:00');
   expect(savedCart().scheduledFor).toBe(slot.scheduledFor);
   await clickSlot(modal,action);
   expect(savedCart().scheduledFor).toBe(action==='Confirmar'?later.scheduledFor:slot.scheduledFor);
   expect(checkoutCalls()).toHaveLength(0);
 }
 expect(timeSignals(hits)).toEqual([['schedule','cart_edit'],['schedule_cancel','cart_edit'],
   ['schedule','cart_edit'],['schedule_done','cart_edit']]);
});

test('HOR-01 when a slot disappears the next time is never accepted automatically',async()=>{
 const hits=measureCart();
 await openCart();
 fireEvent.click(await screen.findByRole('button',{name:'Programar y continuar'}));
 const modal=await scheduler();
 await clickSlot(modal,'20:30');
 availability={...availability,days:[{...availability.days[0],slots:[]},
   {date:new Date(Date.parse(slot.scheduledFor)+86400000).toISOString().slice(0,10),
    slots:[{time:'21:00',scheduledFor:new Date(Date.parse(slot.scheduledFor)+86400000).toISOString()}]}]};
 fireEvent(window,new Event('focus'));
 await within(modal).findByText(/La fecha ya no está disponible/);
 fireEvent(window,new Event('focus'));
 await waitFor(()=>expect(timeSignals(hits)).toEqual([['schedule','cart_first'],['schedule_invalid','cart_first']]));
 expect(within(modal).getByRole('button',{name:'21:00'})).toHaveAttribute('aria-pressed','false');
 expect(within(modal).getByRole('button',{name:'Confirmar y continuar'})).toBeDisabled();
 expect(savedCart().scheduledFor).toBeNull();
 expect(checkoutCalls()).toHaveLength(0);
});

test('HOR-01 closes without payment when the customer explicitly removes a schedule during service',async()=>{
 const hits=measureCart();
 availability={...availability,serviceOpen:true,requiresSchedule:false};
 localStorage.setItem(draftKey,JSON.stringify({...savedCart(),scheduledFor:slot.scheduledFor}));
 await openCart();
 fireEvent.click(await screen.findByRole('button',{name:'Cambiar hora'}));
 await clickSlot(await scheduler(),'Quitar programación');
 expect(timeSignals(hits)).toEqual([['schedule','cart_edit'],['schedule_remove','cart_edit']]);
 expect(savedCart().scheduledFor).toBeNull();
 expect(savedCart().items).toHaveLength(1);
 expect(checkoutCalls()).toHaveLength(0);
});

test('HOR-01 closing reception while editing blocks even an already selected time',async()=>{
 await openCart();
 fireEvent.click(await screen.findByRole('button',{name:'Programar y continuar'}));
 const modal=await scheduler();
 await clickSlot(modal,'20:30');
 availability={...availability,acceptingOrders:false,serviceOpen:false};
 fireEvent(window,new Event('focus'));
 await within(modal).findByText(/La tienda ha cerrado/);
 expect(within(modal).getByRole('button',{name:'Confirmar y continuar'})).toBeDisabled();
 expect(savedCart().scheduledFor).toBeNull();
 expect(checkoutCalls()).toHaveLength(0);
});

test("no available slots keeps checkout blocked with a return to the cart", async () => {
  availability = { ...availability, days: availability.days.map((day) => ({ ...day, slots: [] })) };
  await openCart();
  fireEvent.click(await screen.findByRole("button", { name: "Programar y continuar" }));
  const modal = await screen.findByRole("dialog", { name: "Programar pedido" });
  expect(within(modal).getByText(/No hay franjas disponibles/)).toBeInTheDocument();
  expect(within(modal).getByRole("button", { name: "Confirmar y continuar" })).toBeDisabled();
  expect(api.post.mock.calls.filter(([path]) => path === "/api/checkout/session")).toHaveLength(0);
});

const missingHours = () => ({ ...availability, acceptingOrders:false, serviceOpen:false, hoursConfigured:false,
  status:'hours_missing', requiresSchedule:false, days:[] });

test('missing hours keeps the catalog and cart but disables payment and offers no invented slots', async () => {
  availability = missingHours();
  await openCart();
  expect(await screen.findByRole('button',{name:'Horario pendiente de confirmar'})).toBeDisabled();
  expect(screen.getByText(/Puedes seguir consultando la carta; conservamos tu carrito/)).toBeInTheDocument();
  expect(screen.queryByText('Cierra en')).not.toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem(draftKey)).items).toHaveLength(1);
  fireEvent.click(screen.getByRole('button',{name:'Seguir comprando'}));
  fireEvent.click(screen.getAllByRole('button',{name:'Programar pedido'})[0]);
  const modal = await screen.findByRole('dialog',{name:'Programar pedido'});
  expect(within(modal).getByText(/No se pueden programar pedidos/)).toBeInTheDocument();
  expect(within(modal).getByRole('button',{name:'Confirmar',exact:true})).toBeDisabled();
  expect(within(modal).queryByRole('button',{name:'14:30'})).not.toBeInTheDocument();
  expect(api.post).not.toHaveBeenCalledWith('/api/checkout/session',expect.anything());
});

test('hours removed after review block checkout on recheck and saved hours restore the same cart', async () => {
  availability = { ...availability,serviceOpen:true,requiresSchedule:false };
  await openCart();
  const pay = await screen.findByRole('button',{name:'Pagar ahora'});
  availability = missingHours();
  fireEvent.click(pay);
  await screen.findByText(/Conservamos tu carrito; no se puede pedir/);
  expect(api.post).not.toHaveBeenCalledWith('/api/checkout/session',expect.anything());
  expect(screen.queryByRole('dialog',{name:'Programar pedido'})).not.toBeInTheDocument();
  availability = { ...availability,acceptingOrders:true,serviceOpen:true,hoursConfigured:true,status:'open',requiresSchedule:false };
  fireEvent(window,new Event('focus'));
  expect(await screen.findByRole('button',{name:'Pagar ahora'})).toBeEnabled();
  expect(JSON.parse(localStorage.getItem(draftKey)).items).toHaveLength(1);
});

test('server reports removed hours after the last client check without clearing the cart', async () => {
  availability = { ...availability,serviceOpen:true,requiresSchedule:false };
  api.post.mockImplementation(async path => {
    if(path==='/api/checkout/session') throw {response:{data:{error:'store_hours_not_configured',availability:missingHours()}}};
    return {};
  });
  await openCart();
  fireEvent.click(await screen.findByRole('button',{name:'Pagar ahora'}));
  await screen.findByText(/Conservamos tu carrito; no se puede pedir/);
  expect(screen.getByRole('button',{name:'Horario pendiente de confirmar'})).toBeDisabled();
  expect(JSON.parse(localStorage.getItem(draftKey)).items).toHaveLength(1);
});

test("a store closing after the cart opened is rechecked before payment", async () => {
  availability = { ...availability, serviceOpen: true, requiresSchedule: false };
  await openCart();
  const pay = await screen.findByRole("button", { name: "Pagar ahora" });
  availability = { ...availability, serviceOpen: false, requiresSchedule: true };
  fireEvent.click(pay);
  expect(await screen.findByRole("dialog", { name: "Programar pedido" })).toBeInTheDocument();
  expect(api.post.mock.calls.filter(([path]) => path === "/api/checkout/session")).toHaveLength(0);
});

test("during service the existing immediate checkout remains available", async () => {
  availability = { ...availability, serviceOpen: true, requiresSchedule: false };
  await openCart();
  fireEvent.click(await screen.findByRole("button", { name: "Pagar ahora" }));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/checkout/session", expect.objectContaining({ scheduledFor: null })));
  expect(screen.queryByRole("dialog", { name: "Programar pedido" })).not.toBeInTheDocument();
});

test("restored schedules survive reload and are sent as the same instant", async () => {
  const draft = JSON.parse(window.localStorage.getItem(draftKey));
  window.localStorage.setItem(draftKey, JSON.stringify({ ...draft, scheduledFor: slot.scheduledFor }));
  await openCart();
  expect((await screen.findAllByText(/Pedido programado:/)).length).toBeGreaterThan(0);
  expect(document.querySelector(".sf-menu > .sf-availabilityNotice")).toHaveTextContent("Pedido programado:");
  const method = document.querySelector(".sf-catalogMobileToolbar .sf-deliveryChoice");
  expect(method).toHaveAccessibleName(/Pedido programado:/);
  expect(method).not.toHaveTextContent("Pedido programado:");
  fireEvent.click(await screen.findByRole("button", { name: "Pagar ahora" }));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/checkout/session", expect.objectContaining({ scheduledFor: slot.scheduledFor })));
});

test("manual closure blocks checkout even with a previously selected schedule", async () => {
  const draft = JSON.parse(window.localStorage.getItem(draftKey));
  window.localStorage.setItem(draftKey, JSON.stringify({ ...draft, scheduledFor: slot.scheduledFor }));
  await openCart();
  const pay = await screen.findByRole("button", { name: "Pagar ahora" });
  availability = { ...availability, acceptingOrders: false, days: [] };
  fireEvent.click(pay);
  await screen.findAllByText("La tienda ha cerrado los pedidos online temporalmente.");
  expect(api.post.mock.calls.filter(([path]) => path === "/api/checkout/session")).toHaveLength(0);
});

test('a known reception closure disables checkout instead of offering scheduling', async () => {
  availability = { ...availability, acceptingOrders: false, days: [] };
  await openCart();
  expect(await screen.findByRole('button', { name: 'Pedidos online cerrados' })).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'Programar y continuar' })).not.toBeInTheDocument();
  expect(api.post.mock.calls.filter(([path]) => path === '/api/checkout/session')).toHaveLength(0);
});

test("a POS pause overrides the open scheduler without deleting the confirmed time or cart", async () => {
  const draft = JSON.parse(localStorage.getItem(draftKey));
  localStorage.setItem(draftKey, JSON.stringify({ ...draft, scheduledFor: slot.scheduledFor }));
  const original = availability;
  await openCart();
  fireEvent.click(await screen.findByRole("button", { name: "Cambiar hora" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Programar pedido" }));
  expect(dialog.getByRole("button", { name: "Confirmar" })).toBeEnabled();
  availability = { ...original, status: "paused", operationsPaused: true, acceptingOrders: false, requiresSchedule: false, days: [] };
  fireEvent(window, new Event("focus"));
  await dialog.findByText(/Ahora no aceptamos pedidos/);
  expect(dialog.getByRole("button", { name: "Confirmar" })).toBeDisabled();
  fireEvent.click(dialog.getByRole("button", { name: "Volver al carrito" }));
  expect(await screen.findByRole("button", { name: "Pizzería en pausa" })).toBeDisabled();
  availability = original;
  fireEvent(window, new Event("focus"));
  await screen.findByRole("button", { name: "Cambiar hora" });
  expect(JSON.parse(localStorage.getItem(draftKey)).scheduledFor).toBe(slot.scheduledFor);
  expect(api.post.mock.calls.filter(([url]) => url.includes("/checkout/session"))).toHaveLength(0);
});
