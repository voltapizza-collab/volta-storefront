import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import OrderTracking from "./OrderTracking";
import api from "../setupAxios";

jest.mock("../setupAxios", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));
jest.mock("react-router-dom", () => ({
  useParams: () => ({ code: "WEB-" + "A".repeat(32) }),
  useLocation: () => ({ search: "" }),
  Link: ({ children, to }) => <a href={to}>{children}</a>,
}), { virtual: true });
jest.mock("../utils/storefrontLocale", () => ({
  storefrontLocale: "es",
  sfText: (key, value) => key.replace("{}", value),
}));

const order = {
  status: "PAID", stage: "PREPARING", displayCode: "WEB-12", queuePosition: 2,
  delivery: "PICKUP", currency: "EUR", total: 14, partnerSlug: "brand", storeSlug: "centre",
  boost: { available: true, active: false, maxOptions: 3 },
  receipt: { placedAt: "2026-12-24T11:15:00Z", address: "Calle Central 1", timeZone: "Europe/Madrid", paymentStatus: "cash_pending",
    items: [{ name: "Pizza", size: "M", quantity: 2, subtotal: 14 }] },
};

async function show(changes = {}) {
  api.get.mockResolvedValueOnce({ data: { ...order, ...changes } });
  render(<OrderTracking />);
  await screen.findByText("Pedido WEB-12");
}
afterEach(() => jest.resetAllMocks());

test.each(["PICKUP", "COURIER"])("unscheduled %s shows queue position without order times", async delivery => {
  await show({ delivery, receipt: { ...order.receipt, scheduledFor: null } });
  expect(screen.getByRole("heading", { name: "En cocina" })).toBeInTheDocument();
  expect(screen.getByText("Posición en la cola · 2")).toBeInTheDocument();
  expect(screen.getByText("Calle Central 1")).toBeInTheDocument();
  expect(screen.queryByText(/Pedido inmediato|Pedido realizado|Hora programada|\d+:\d+/)).toBeNull();
  expect(document.querySelector("time")).toBeNull();
});

test("a scheduled delivery shows local time, address, receipt and chat without exposing the private code", async () => {
  await show({ stage: "SCHEDULED", delivery: "COURIER", receipt: {
    ...order.receipt, scheduledFor: "2026-12-24T19:30:00Z", paymentStatus: "card_paid",
  } });
  expect(screen.getByText("Pedido programado")).toBeInTheDocument();
  expect(screen.getByText(/20:30/)).toBeInTheDocument();
  expect(screen.getByText("Hora programada")).toBeInTheDocument();
  expect(screen.queryByText(/Pedido realizado|12:15/)).toBeNull();
  expect(document.querySelectorAll("time")).toHaveLength(1);
  expect(screen.getByText("Calle Central 1")).toBeInTheDocument();
  expect(screen.getByText("Pizza · M")).toBeInTheDocument();
  expect(screen.getByText("Pago recibido")).toBeInTheDocument();
  expect(screen.getByRole("link")).toHaveAttribute("href", "/brand/centre");
  expect(screen.queryByText(/Boost/)).toBeNull();
  expect(document.body.textContent).not.toContain("A".repeat(32));
  fireEvent.click(screen.getByText("Escribir a la tienda"));
  expect(screen.getByRole("textbox")).toBeInTheDocument();
});

test("checking positions and price never initiates a payment", async () => {
  const proto = Object.getPrototypeOf(document.createElement("dialog"));
  const original = proto.showModal;
  proto.showModal = function () { this.setAttribute("open", ""); };
  try {
    await show();
    expect(screen.getByText("Efectivo pendiente")).toBeInTheDocument();
    api.get.mockResolvedValueOnce({ data: { quote: {
      currentPosition: 2, targetPosition: 1, positionsToJump: 1, currency: "EUR", amount: 1.75,
    } } });
    fireEvent.click(screen.getByText("Avanzar con Boost"));
    expect(await screen.findByText("#1")).toBeInTheDocument();
    expect(screen.getByText("#2")).toBeInTheDocument();
    expect(screen.getByText(/Activar Boost.*1,75/)).toBeEnabled();
    fireEvent.click(screen.getByLabelText("Cerrar"));
    expect(screen.queryByText("#1")).toBeNull();
    expect(api.post).not.toHaveBeenCalled();
  } finally {
    if (original) proto.showModal = original;
    else delete proto.showModal;
  }
});

test.each([
  { queuePosition: 1 }, { boost: { available: false } }, { stage: "READY" }, { stage: "CANCELED", status: "CANCELED" },
])("Boost is hidden when ineligible %j", async changes => {
  await show(changes);
  expect(screen.queryByText(/Boost/)).toBeNull();
  expect(api.get).toHaveBeenCalledTimes(1);
});

test("priority is informational and disappears once ready", async () => {
  const boost = { active: true, available: false };
  await show({ boost });
  expect(screen.getByText(/Prioridad activa/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Boost/ })).toBeNull();
  api.get.mockResolvedValueOnce({ data: { ...order, boost, stage: "READY" } });
  fireEvent.click(screen.getByLabelText("Actualizar estado"));
  expect(await screen.findByText("Listo para recoger")).toBeInTheDocument();
  expect(screen.queryByText(/Boost/)).toBeNull();
});


const slot = "2099-12-24T19:30:00.000Z";
const slots = { acceptingOrders: true, serviceOpen: true, timeZone: "Europe/Madrid",
  days: [{date: "2099-12-24", slots: [{ time: "20:30", scheduledFor: slot }]}] };

test("a request leaves the order in the queue until approved and retains Boost", async () => {
  const active = { ...order, boost: { active: true }, canRequestSchedule: true, storeId: 7 };
  await show(active);
  api.get.mockResolvedValueOnce({ data: slots });
  fireEvent.click(screen.getByText("Solicitar programación"));
  expect(api.get).toHaveBeenLastCalledWith("/api/checkout/availability/7");
  fireEvent.click(await screen.findByText("20:30"));
  const request = { id: "request", requestedFor: slot, state: "pending" };
  api.post.mockResolvedValueOnce({data: { scheduleChange: request }});
  api.get.mockResolvedValueOnce({data: { ...active, scheduleChange: request }});
  fireEvent.click(screen.getByText("Enviar solicitud"));
  expect(await screen.findByText("Pendiente de la tienda")).toBeInTheDocument();
  expect(api.post).toHaveBeenCalledWith(expect.stringMatching(/schedule-request$/), {previous:null, requestedFor:slot});
  expect(screen.queryByText("Hora programada")).toBeNull();
  expect(screen.getByText(/Posición en la cola/)).toBeInTheDocument();
  expect(screen.getByText(/Prioridad activa/)).toBeInTheDocument();
  expect(screen.queryByText("Solicitar programación")).toBeNull();
  api.get.mockResolvedValueOnce({data:{...active, stage:"SCHEDULED", scheduleChange: {...request,state:"accepted"},
    receipt:{...order.receipt,scheduledFor:slot}}});
  fireEvent.click(screen.getByLabelText("Actualizar estado"));
  expect(await screen.findByText("La tienda aceptó el cambio de hora.")).toBeInTheDocument();
  expect(screen.getByText("Hora programada")).toBeInTheDocument();
  expect(screen.getByText("Solicitar cambio de hora")).toBeInTheDocument();
  expect(screen.getByText(/Prioridad activa/)).toBeInTheDocument();
  expect(screen.queryByText(/Avanzar con Boost/)).toBeNull();
});

test("canceling a reschedule keeps the old time and excludes the confirmed slot", async () => {
  await show({ canRequestSchedule:true, storeId:7, stage:"SCHEDULED", receipt:{...order.receipt,scheduledFor:slot} });
  api.get.mockResolvedValueOnce({data:slots});
  fireEvent.click(screen.getByText("Solicitar cambio de hora"));
  await screen.findByText(/No hay franjas disponibles/);
  expect(screen.getByText("Enviar solicitud")).toBeDisabled();
  fireEvent.click(screen.getByText("Cancelar"));
  expect(screen.getByText(/20:30/)).toBeInTheDocument();
  expect(api.post).not.toHaveBeenCalled();
});

test("espera confirmación antes de mostrar la cola", async () => {
  await show({ stage: "AWAITING_ACCEPTANCE" });
  expect(screen.getByRole("heading", { name: "Esperando confirmación de la tienda" })).toBeVisible();
  expect(screen.queryByText(/Posición en la cola/)).toBeNull();
});
test("cancelación con reembolso pendiente no promete dinero ya devuelto", async () => {
  await show({ stage: "CANCELED", status: "CANCELED", receipt: null, refundStatus: "PENDING" });
  expect(screen.getByText("La devolución está pendiente.")).toBeVisible();
  expect(screen.queryByText("Escribir a la tienda")).toBeNull();
});
