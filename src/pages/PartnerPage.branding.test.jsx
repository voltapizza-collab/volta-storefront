import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import PartnerPage from "./PartnerPage";
import OrderPortalTransition from "../components/Storefront/OrderPortalTransition";
import api from "../services/api";
import { useNavigate, useParams } from "react-router-dom";

jest.mock("../services/api", () => ({ get: jest.fn() }));
jest.mock("../utils/seo", () => ({ buildPartnerSeo: () => ({}), usePublicSeo: () => {} }));
jest.mock("react-router-dom", () => ({ useNavigate: jest.fn(), useParams: jest.fn() }), { virtual: true });

const partner = { id: 20, slug: "pizzeria-nueva", name: "Pizzería Nueva", brandLogoUrl: "https://example.com/nueva.png",
  brandPrimary: '#164E63', brandSecondary: '#FBBF24', brandAccent: '#0E7490', brandSurface: '#F0FDFA', brandTextColor: '#153E38', brandFontFamily: 'editorial' };
const navigate = jest.fn();

test.each([
  [{ acceptingOrders: true, serviceOpen: true }, 'Disponible ahora', 'Pedir en línea'],
  [{ acceptingOrders: false, serviceOpen: false }, 'Pedidos online cerrados', 'Ver carta'],
  [{ acceptingOrders: false, serviceOpen: false, requiresSchedule: false, operationsPaused: true }, 'Pizzería en pausa', 'Ver carta'],
  [{ acceptingOrders: true, serviceOpen: false, requiresSchedule: true }, 'Fuera de horario', 'Ver carta y programar'],
])('entrance uses server availability and offers the appropriate action: %s', async (availability, title, action) => {
  const store = { id: 8, slug: 'centro', storeName: 'Centro', deliveryEnabled: false };
  api.get.mockImplementation(async path => path.startsWith('/partners/') ? { ...partner, stores: [store] } : {
    ...availability, timeZone: 'Europe/Madrid', days: [{ slots: [{ scheduledFor: '2099-01-02T17:00:00Z' }] }],
  });
  render(<PartnerPage />);
  await screen.findByText(title);
  expect(screen.getByRole('button', { name: `${action} - ${partner.name}` })).toBeEnabled();
  expect(api.get).toHaveBeenCalledWith('/api/checkout/availability/8');
});

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  useParams.mockReturnValue({ partnerSlug: partner.slug });
  useNavigate.mockReturnValue(navigate);
  api.get.mockResolvedValue(partner);
});

test("a new business shows its uploaded logo and opens its own order route", async () => {
  render(<PartnerPage />);
  expect(await screen.findByRole("img", { name: partner.name })).toHaveAttribute("src", partner.brandLogoUrl);
  const entrance = screen.getByRole('main');
  expect(entrance.style.getPropertyValue('--sf-theme-primary')).toBe('#164E63');
  expect(entrance.style.getPropertyValue('--sf-theme-surface')).toBe('#F0FDFA');
  expect(entrance.style.getPropertyValue('--sf-font-family')).toContain('Georgia');
  fireEvent.click(screen.getByRole("button", { name: `Elegir tienda - ${partner.name}` }));
  expect(navigate).toHaveBeenCalledWith(`/${partner.slug}/order`, expect.objectContaining({ state: { orderTrail: "landing", partnerName: partner.name } }));
});

test("a business without a logo displays its own name and can receive orders", async () => {
  api.get.mockResolvedValue({ ...partner, brandLogoUrl: null });
  render(<PartnerPage />);
  expect(await screen.findByRole("heading", { name: partner.name })).toBeVisible();
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: `Elegir tienda - ${partner.name}` })).toBeEnabled();
  expect(screen.queryByText(/MyCrush/)).not.toBeInTheDocument();
});

test("a broken logo disappears while the business name and order button remain", async () => {
  render(<PartnerPage />);
  fireEvent.error(await screen.findByRole("img", { name: partner.name }));
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: partner.name })).toBeVisible();
  expect(screen.getByRole("button", { name: `Elegir tienda - ${partner.name}` })).toBeEnabled();
});

test("MyCrushPizza uses the same gate and gives priority to a new uploaded logo", async () => {
  useParams.mockReturnValue({ partnerSlug: "mycrushpizza" });
  api.get.mockResolvedValue({ ...partner, slug: "mycrushpizza", name: "MyCrushPizza" });
  render(<PartnerPage />);
  expect(await screen.findByRole("img", { name: "MyCrushPizza" })).toHaveAttribute("src", partner.brandLogoUrl);
  expect(screen.getByRole("main")).toHaveClass("mcp-landing");
  expect(screen.getByRole("button", { name: "Elegir tienda - MyCrushPizza" })).toHaveClass("mcp-orderButton");
});

test("a slow response never flashes a temporary MyCrushPizza logo before the definitive image", async () => {
  useParams.mockReturnValue({ partnerSlug: "mycrushpizza" });
  let resolvePartner;
  api.get.mockReturnValue(new Promise(resolve => { resolvePartner = resolve; }));
  render(<PartnerPage />);
  expect(screen.getByRole("status")).toHaveTextContent("Cargando pizzería");
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(screen.getByRole("button")).toBeDisabled();
  await act(async () => resolvePartner({ ...partner, slug: "mycrushpizza", name: "MyCrushPizza" }));
  expect(screen.getByRole("img", { name: "MyCrushPizza" })).toHaveAttribute("src", partner.brandLogoUrl);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(screen.getByRole("button")).toBeEnabled();
});

test("every new business uses the same entrance design and Spanish order button", async () => {
  render(<PartnerPage />);
  await screen.findByRole("img", { name: partner.name });
  expect(screen.getByRole("main")).toHaveClass("mcp-landing");
  expect(screen.getByRole("button", { name: `Elegir tienda - ${partner.name}` })).toHaveClass("mcp-orderButton");
  expect(screen.queryByText("Order Here")).not.toBeInTheDocument();
});

test("failed loading shows an error without presenting another business or enabling orders", async () => {
  api.get.mockRejectedValue(new Error("offline"));
  render(<PartnerPage />);
  expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo cargar la pizzería");
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(screen.getByRole("button")).toBeDisabled();
});

test("the entrance uses the saved logo without substituting a bundled image", async () => {
  useParams.mockReturnValue({ partnerSlug: "mycrushpizza" });
  api.get.mockResolvedValue({ ...partner, slug: "mycrushpizza", name: "MyCrushPizza",
    brandLogoUrl: "https://res.cloudinary.com/dkgqrt7uk/image/upload/v1780562892/volta/partners/1/branding/nzhcyoyqrzpg1wtsb6hg.jpg" });
  render(<PartnerPage />);
  expect(await screen.findByRole("img", { name: "MyCrushPizza" })).toHaveAttribute("src", "https://res.cloudinary.com/dkgqrt7uk/image/upload/v1780562892/volta/partners/1/branding/nzhcyoyqrzpg1wtsb6hg.jpg");
});

test("switching businesses cannot restore the previous business from a late response", async () => {
  let finishFirst;
  api.get.mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve; }));
  const { rerender } = render(<PartnerPage />);
  useParams.mockReturnValue({ partnerSlug: "segunda" });
  api.get.mockResolvedValue({ ...partner, slug: "segunda", name: "Segunda", brandLogoUrl: null, brandPrimary: '#78350F', brandFontFamily: 'compacto' });
  rerender(<PartnerPage />);
  await screen.findByRole("heading", { name: "Segunda" });
  finishFirst(partner);
  await waitFor(() => expect(screen.getByRole("heading", { name: "Segunda" })).toBeVisible());
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(screen.getByRole('main').style.getPropertyValue('--sf-theme-primary')).toBe('#78350F');
  expect(screen.getByRole('main').style.getPropertyValue('--sf-font-family')).toContain('Trebuchet');
});

test('switching from a loaded business clears its theme during loading and on failure', async () => {
  const { rerender } = render(<PartnerPage />);
  await screen.findByRole('img', { name: partner.name });
  expect(screen.getByRole('main').style.getPropertyValue('--sf-font-family')).toContain('Georgia');
  useParams.mockReturnValue({ partnerSlug: 'otra' });
  let rejectNext;
  api.get.mockReturnValue(new Promise((resolve, reject) => { rejectNext = reject; }));
  rerender(<PartnerPage />);
  expect(screen.getByRole('main').style.getPropertyValue('--sf-theme-primary')).toBe('#3B008B');
  expect(screen.getByRole('main').style.getPropertyValue('--sf-font-family')).not.toContain('Georgia');
  expect(screen.getByRole('button')).toBeDisabled();
  await act(async () => rejectNext(new Error('offline')));
  expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar');
  expect(screen.getByRole('main').style.getPropertyValue('--sf-theme-primary')).toBe('#3B008B');
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
});

test('missing branding and unknown font use existing defaults while low contrast is corrected', async () => {
  api.get.mockResolvedValue({ id: 25, slug: partner.slug, name: 'Sin logo', brandPrimary: '#FFFFFF', brandSurface: '#000000', brandTextColor: '#FFFFFF', brandFontFamily: 'unknown' });
  render(<PartnerPage />);
  await screen.findByRole('heading', { name: 'Sin logo' });
  const entrance = screen.getByRole('main');
  expect(entrance.style.getPropertyValue('--sf-theme-on-primary')).toBe('#171717');
  expect(entrance.style.getPropertyValue('--sf-theme-on-surface')).toBe('#FFFFFF');
  expect(entrance.style.getPropertyValue('--sf-theme-secondary')).toBe('#FFB61C');
  expect(entrance.style.getPropertyValue('--sf-font-family')).toContain('Avenir Next');
  expect(document.documentElement.style.getPropertyValue('--sf-theme-primary')).toBe('');
});

test("welcome uses the uploaded logo, tolerates failure, and can show a replacement", () => {
  const { rerender } = render(<OrderPortalTransition mode="brand" partnerName={partner.name} partnerLogoUrl={partner.brandLogoUrl} />);
  fireEvent.error(screen.getByRole("img", { name: partner.name }));
  expect(screen.getByText(partner.name)).toBeVisible();
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  rerender(<OrderPortalTransition mode="brand" partnerName={partner.name} partnerLogoUrl="https://example.com/replacement.png" />);
  expect(screen.getByRole("img", { name: partner.name })).toHaveAttribute("src", "https://example.com/replacement.png");
});

test.each([
  ["es", "Ver carta y programar"], ["en", "View menu and schedule"], ["it", "Vedi menu e programma"],
  ["fr", "Voir la carte et programmer"], ["pt", "Ver menu e agendar"],
])("landing button follows browser %s and keeps the configured store", async (language, action) => {
  const prior = navigator.languages;
  const react = require("react");
  const router = require("react-router-dom");
  try {
    Object.defineProperty(navigator, "languages", { configurable: true, value: [language] });
    let Gate;
    jest.isolateModules(() => {
      jest.doMock("react", () => react);
      jest.doMock("react-router-dom", () => router, { virtual: true });
      jest.doMock("../services/api", () => api);
      Gate = require("../components/StoreGate").default;
    });
    api.get.mockResolvedValue({ acceptingOrders: true, serviceOpen: false, requiresSchedule: true,
      days: [{ slots: [{ scheduledFor: new Date(Date.now() + 3600000).toISOString() }] }] });
    render(<Gate partner={{ ...partner, stores: [{ id: 8, slug: "centro", storeName: "Centro", deliveryEnabled: false }] }} />);
    const button = await screen.findByRole("button", { name: action + " - " + partner.name });
    expect(button.closest("main")).toHaveAttribute("lang", language);
    fireEvent.click(button);
    expect(navigate).toHaveBeenCalledWith("/pizzeria-nueva/centro", expect.any(Object));
  } finally {
    Object.defineProperty(navigator, "languages", { configurable: true, value: prior });
  }
});

const branch = (id, fields = {}) => ({
  id, slug: "store-" + id, storeName: "Local " + id, city: "León", zipCode: "2400" + id,
  latitude: 42 + id / 100, longitude: -5.6, orderStatus: "open", ...fields,
});
const entrance = (stores, serviceOpen = true) => {
  api.get.mockImplementation(async path => path.startsWith("/partners/") ? { ...partner, stores } : {
    acceptingOrders: true, serviceOpen, requiresSchedule: !serviceOpen,
    timeZone: "Europe/Madrid", days: [{ slots: [{ scheduledFor: "2099-01-02T17:00:00Z" }] }],
  });
  return render(<PartnerPage />);
};

test("one schedulable store goes directly to its catalog without listing closed or disabled stores", async () => {
  entrance([branch(1, {orderStatus:"outside_hours"}), branch(2,{acceptingOrders:false}), branch(3,{active:false}),
    branch(4,{orderStatus:"hours_missing"}), branch(5,{pickupEnabled:false,deliveryEnabled:false})], false);
  await screen.findByText("Fuera de horario");
  expect(screen.getByRole("button", { name: "A domicilio" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Recogida" })).toBeVisible();
  const cta = screen.getByRole("button", {name:"Ver carta"});
  expect(document.querySelector(".mcp-logoRipples")).toBeNull();
  expect(screen.queryByRole("searchbox")).toBeNull();
  expect(screen.queryByText("Local 2")).toBeNull();
  expect(api.get.mock.calls.filter(([url]) => url.includes("/availability/"))).toEqual([["/api/checkout/availability/1"]]);
  fireEvent.click(cta);
  expect(navigate.mock.calls[0][0]).toBe("/pizzeria-nueva/store-1");
  expect(navigate.mock.calls[0][1].state.pickupOrigin).toBe("automatic");
});

test.each([2, 3])("%i eligible stores show directly without search or location", async count => {
  const prior = Object.getOwnPropertyDescriptor(navigator, "geolocation");
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: jest.fn() } });
  try {
    entrance([...Array.from({ length: count }, (_, i) => branch(i+1)), branch(4, {active:false}), branch(5,{acceptingOrders:false})]);
    expect(await screen.findAllByRole("button", { name: /Local / })).toHaveLength(count);
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByText("Usar mi ubicación")).toBeNull();
    expect(screen.queryByText("Ver más tiendas")).toBeNull();
  } finally {
    if (prior) Object.defineProperty(navigator, "geolocation", prior);
    else delete navigator.geolocation;
  }
});

const historyKey = "volta-pickup-stores:pizzeria-nueva";
test("four branches use pages of three and remember only the explicit choice for this business", async () => {
  const stores = [branch(1), branch(2), branch(3), branch(4)];
  localStorage.setItem("volta-pickup-stores:other", '["store-2"]');
  const first = entrance(stores);
  await screen.findByRole("searchbox");
  expect(screen.queryByText("Local 4")).toBeNull();
  fireEvent.click(screen.getByText("Ver más tiendas"));
  expect(screen.getAllByRole("button", { name: /Local / })).toHaveLength(1);
  expect(screen.getByText("4 / 4")).toBeVisible();
  fireEvent.click(screen.getByText("Anteriores"));
  expect(screen.getByText("Local 1")).toBeVisible();
  fireEvent.click(screen.getByText("Ver más tiendas"));
  fireEvent.click(screen.getByText("Local 4"));
  await screen.findByText("Disponible ahora");
  expect(localStorage.getItem(historyKey)).toBe('["store-4"]');
  first.unmount();
  entrance(stores);
  await screen.findByText("Disponible ahora");
  expect(screen.getByText("Local 4")).toBeVisible();
  expect(screen.queryByRole("searchbox")).toBeNull();
  expect(screen.getByText("A domicilio")).toBeVisible();
  fireEvent.click(screen.getByText("Otras tiendas"));
  fireEvent.click(screen.getByText("Local 2"));
  fireEvent.click(await screen.findByRole("button", { name: "Recogida" }));
  expect(navigate.mock.calls[0][0]).toBe("/pizzeria-nueva/store-2");
  expect(localStorage.getItem(historyKey)).toBe('["store-2","store-4"]');
  expect(localStorage.getItem("volta-pickup-stores:other")).toBe('["store-2"]');
});

test("a previous choice that stopped taking orders does not force another store", async () => {
  localStorage.setItem(historyKey, '["store-3","store-2"]');
  entrance([branch(1), branch(2), branch(3, {acceptingOrders:false})]);
  expect(await screen.findAllByRole("button", { name: /Local / })).toHaveLength(2);
  expect(screen.queryByText("Local 3")).toBeNull();
  expect(api.get).toHaveBeenCalledTimes(1);
});

test("corrupt or blocked storage cannot prevent branch selection", async () => {
  localStorage.setItem(historyKey, "invalid");
  entrance([branch(1), branch(2)]);
  const item = await screen.findByText("Local 2");
  const save = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  try {
    fireEvent.click(item);
    await screen.findByText("Disponible ahora");
    expect(screen.getByText("Local 2")).toBeVisible();
  } finally { save.mockRestore(); }
});

test("ten branches share one searchable list and only the selected branch loads live slots", async () => {
  entrance([...Array.from({ length: 10 }, (_, i) => branch(i+1)), branch(11, { orderStatus:"outside_hours" })]);
  const input = await screen.findByRole("searchbox");
  expect(screen.queryByText("Local 11")).toBeNull();
  expect(api.get).toHaveBeenCalledTimes(1);
  fireEvent.change(input, {target:{value:"leon"}});
  expect(screen.getAllByRole("button", {name:/Local /})).toHaveLength(3);
  fireEvent.click(screen.getByText("Ver más tiendas"));
  expect(screen.getByText("Local 6")).toBeVisible();
  fireEvent.change(input, {target:{value:"99999"}});
  expect(screen.getByText(/Sin coincidencias/)).toBeVisible();
  fireEvent.change(input, {target:{value:"24008"}});
  fireEvent.click(screen.getByRole("button", {name:/Local 8/}));
  await screen.findByText("Disponible ahora");
  expect(api.get.mock.calls[1]).toEqual(["/api/checkout/availability/8"]);
  fireEvent.click(screen.getByRole("button", {name:"Otras tiendas"}));
  expect(screen.getByRole("searchbox")).toBeVisible();
  fireEvent.click(screen.getByRole("button", {name:"Enviar a casa"}));
  expect(navigate).toHaveBeenCalledWith("/pizzeria-nueva/order", expect.objectContaining({
    state: expect.objectContaining({startServiceMode:"delivery"})
  }));
});

test("location ranks open stores by distance without auto-selection and denial leaves manual search", async () => {
  const prior = Object.getOwnPropertyDescriptor(navigator, "geolocation");
  const locate = jest.fn().mockImplementationOnce((ok, fail) => fail()).mockImplementationOnce(ok =>
    ok({ coords: {latitude:42.019, longitude:-5.6} }));
  Object.defineProperty(navigator, "geolocation", {configurable:true, value:{getCurrentPosition:locate}});
  try {
    entrance([branch(1), branch(2), branch(3, {latitude:42.019, acceptingOrders:false}), branch(4,{latitude:null}), branch(5)]);
    const button = await screen.findByRole("button", {name:"Usar mi ubicación"});
    expect(locate).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(screen.getByText(/No pudimos localizarte/)).toBeInTheDocument();
    expect(screen.getByRole("searchbox")).toBeEnabled();
    fireEvent.click(button);
    const ranked = screen.getAllByRole("button", {name:/Local /});
    expect(ranked).toHaveLength(3);
    expect(ranked[0]).toHaveTextContent("Local 2");
    expect(ranked[0]).toHaveTextContent("0,1 km");
    expect(ranked[2]).toHaveTextContent("Local 5");
    expect(localStorage.getItem(historyKey)).toBeNull();
    fireEvent.click(ranked[0]);
    expect(localStorage.getItem(historyKey)).toBe('["store-2"]');
    fireEvent.click(await screen.findByRole("button",{name:"Recogida"}));
    expect(navigate.mock.calls[0][0]).toBe("/pizzeria-nueva/store-2");
    expect(api.get.mock.calls.map(([url])=>url)).toEqual(["/partners/pizzeria-nueva","/api/checkout/availability/2"]);
  } finally {
    if (prior) Object.defineProperty(navigator,"geolocation",prior);
    else delete navigator.geolocation;
  }
});

test("closed branches are not listed or offered for online orders", async () => {
  entrance([branch(1,{acceptingOrders:false}),branch(2,{orderStatus:"reception_closed"})]);
  await screen.findByText("Pedidos online cerrados");
  expect(screen.queryByRole("searchbox")).toBeNull();
  expect(screen.queryByText(/Local [12]/)).toBeNull();
  expect(screen.queryByRole("button", {name:/Pedir en línea|Elegir tienda/})).toBeNull();
});

test("ENT-06 explicit pickup clears the earlier address and records a customer choice", async () => {
  sessionStorage.setItem("volta_storefront_delivery_selection", "old");
  entrance([branch(1)]);
  fireEvent.click(await screen.findByRole("button", {name:"Recogida"}));
  expect(sessionStorage.getItem("volta_storefront_delivery_selection")).toBeNull();
  expect(navigate).toHaveBeenCalledWith("/pizzeria-nueva/store-1", {
    state: expect.objectContaining({serviceMode:"pickup", pickupOrigin:"chosen", deliveryResolution:null})
  });
});

test("ENT-06 only the selected branch can offer delivery and start its address check", async () => {
  entrance([branch(1, {deliveryEnabled:false}), branch(2)]);
  fireEvent.click(await screen.findByText("Local 1"));
  await screen.findByText("Disponible ahora");
  expect(screen.getByText("Solo recogida")).toBeVisible();
  expect(screen.queryByText(/Enviar a casa|A domicilio/)).toBeNull();
  fireEvent.click(screen.getByText("Otras tiendas"));
  fireEvent.click(screen.getByText("Local 2"));
  fireEvent.click(await screen.findByRole("button", {name:"A domicilio"}));
  expect(navigate).toHaveBeenCalledWith("/pizzeria-nueva/order", {
    state: expect.objectContaining({startServiceMode:"delivery", currentStoreSlug:"store-2"})
  });
});

test("ENT-06 delivery only goes straight to the address editor", async () => {
  entrance([branch(1, {pickupEnabled:false})]);
  fireEvent.click(await screen.findByRole("button", {name:/Pedir en línea/}));
  expect(screen.getByText("Solo reparto")).toBeVisible();
  expect(screen.queryByText("Recogida")).toBeNull();
  expect(navigate.mock.calls[0][1].state).toMatchObject({startServiceMode:"delivery", currentStoreSlug:"store-1"});
});

test("ENT-06 no service choice when all scheduled slots have passed", async () => {
  api.get.mockImplementation(async path => path.startsWith("/partners/") ? { ...partner, stores:[branch(1)] } : {
    acceptingOrders:true, serviceOpen:false, requiresSchedule:true, days:[{slots:[{scheduledFor:"2000-01-02T17:00:00Z"}]}],
  });
  render(<PartnerPage />);
  await screen.findByText("Fuera de horario");
  expect(screen.queryByText(/Recogida|A domicilio/)).toBeNull();
  expect(screen.getByText("Ver carta")).toBeEnabled();
});

test("ENT-06 a delivery-only store without hours allows browsing without an address or a pickup event", async () => {
  entrance([branch(1, {pickupEnabled:false, orderStatus:"hours_missing"})]);
  await screen.findByText("Horario pendiente de confirmar");
  fireEvent.click(screen.getByText("Ver carta"));
  const [path, {state}] = navigate.mock.calls[0];
  expect(path).toBe("/pizzeria-nueva/store-1");
  expect(state.serviceMode).toBe("delivery");
  expect(state.pickupOrigin).toBeUndefined();
  expect(api.get).toHaveBeenCalledTimes(1);
});

test("paused branch keeps its menu available, then reopens without a reload", async () => {
  const store = { id: 8, slug: "centro", active: true, acceptingOrders: true, operationsPaused: true, orderStatus: "paused", deliveryEnabled: false };
  let live = { status: "paused", operationsPaused: true, acceptingOrders: false, serviceOpen: false };
  api.get.mockImplementation(async path => path.startsWith("/partners/")
    ? { ...partner, stores: [store, { id: 9, active: true, acceptingOrders: false }] } : live);
  render(<PartnerPage />);
  await screen.findByText("Pizzería en pausa");
  expect(screen.getByRole("button", { name: `Ver carta - ${partner.name}` })).toBeEnabled();
  expect(screen.queryByText(/Puedes programar/)).toBeNull();
  live = { status: "open", operationsPaused: false, acceptingOrders: true, serviceOpen: true };
  fireEvent(window, new Event("focus"));
  await screen.findByText("Disponible ahora");
  expect(screen.getByRole("button", { name: `Pedir en línea - ${partner.name}` })).toBeEnabled();
});
