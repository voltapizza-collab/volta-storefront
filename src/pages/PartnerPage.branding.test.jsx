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
  [{ acceptingOrders: true, serviceOpen: false, requiresSchedule: true, operationsPaused: true }, 'Pedidos para ahora en pausa', 'Ver carta y programar'],
  [{ acceptingOrders: true, serviceOpen: false, requiresSchedule: true }, 'Fuera de horario', 'Ver carta y programar'],
])('entrance uses server availability and offers the appropriate action: %s', async (availability, title, action) => {
  const store = { id: 8, slug: 'centro', storeName: 'Centro' };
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
    render(<Gate partner={{ ...partner, stores: [{ id: 8, slug: "centro", storeName: "Centro" }] }} />);
    const button = await screen.findByRole("button", { name: action + " - " + partner.name });
    expect(button.closest("main")).toHaveAttribute("lang", language);
    fireEvent.click(button);
    expect(navigate).toHaveBeenCalledWith("/pizzeria-nueva/centro", expect.any(Object));
  } finally {
    Object.defineProperty(navigator, "languages", { configurable: true, value: prior });
  }
});
