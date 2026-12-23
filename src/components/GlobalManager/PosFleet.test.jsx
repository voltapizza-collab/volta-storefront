import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import api from "../../setupAxios";
import PosFleet from "./PosFleet";

jest.mock("../../setupAxios", () => ({ get: jest.fn() }));

const device = {
  status: "AUTHORIZED", name: "Terminal 01", id: "1", model: "V3",
  partner: "Volta", store: "Centro", lastSeenAt: "2026-12-22T11:39:03Z",
  lastReportAt: "2026-12-20T14:10:00Z", recent: true,
  installedCode: 32, installedVersion: "0.3.29", assignedVersion: "0.3.30", update: "pending",
};
const result = devices => ({ data: { devices, observedAt: "2026-12-22T11:40:00Z", recentMinutes: 15 } });
beforeEach(() => api.get.mockReset());

test("shows the recorded version and filters by branch or communication, without claiming an unknown installation", async () => {
  api.get.mockResolvedValueOnce(result([device, {
    ...device, name: "Terminal 02", id: "2", store: "Estación", installedCode: null,
    installedVersion: null, update: "unknown", lastReportAt: null, lastSeenAt: null, recent: false,
  }]));
  render(<PosFleet />);
  const row = await screen.findByRole("row", { name: /Terminal 01/ });
  expect(within(row).getByText("0.3.29")).toBeVisible();
  expect(within(row).getByText("0.3.30")).toBeVisible();
  expect(screen.getByText("Instalación sin confirmar")).toBeVisible();
  expect(screen.getByText("Sin registro")).toBeVisible();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "ESTACION" } });
  expect(screen.queryByText("Terminal 01")).toBeNull();
  expect(screen.getByText("Terminal 02")).toBeVisible();
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "pending" } });
  expect(screen.getByText(/No hay coincidencias/)).toBeVisible();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
  expect(screen.getByText("Terminal 01")).toBeVisible();
  expect(api.get).toHaveBeenCalledTimes(1);
});

test("refresh updates the version, preserves data on temporary failures and clears it on denial", async () => {
  api.get.mockResolvedValueOnce(result([device]))
    .mockRejectedValueOnce(new Error("network"))
    .mockResolvedValueOnce(result([{ ...device, installedVersion: "0.3.30", update: "current" }]))
    .mockRejectedValueOnce({ response: { status: 403 } });
  render(<PosFleet />);
  await screen.findByText("Terminal 01");
  const refresh = () => fireEvent.click(screen.getByRole("button", { name: "Actualizar datos" }));
  refresh();
  expect(await screen.findByRole("alert")).toHaveTextContent("últimos datos disponibles");
  expect(screen.getByText("0.3.29")).toBeVisible();
  refresh();
  expect(await within(screen.getByRole("table")).findByText("Al día")).toBeVisible();
  expect(screen.queryByText("0.3.29")).toBeNull();
  refresh();
  expect(await screen.findByRole("alert")).toHaveTextContent("administración global");
  expect(screen.queryByText("Terminal 01")).toBeNull();
});

test("handles paginated results, suspended terminals and missing catalogue entries", async () => {
  api.get.mockResolvedValueOnce(result([...Array.from({ length: 25 }, (_, id) => ({ ...device, id, name: "POS " + id })),
    { ...device, id: "last", name: "Reserva", installedVersion: null, status: "SUSPENDED", update: "unassigned" },
  ]));
  render(<PosFleet />);
  fireEvent.click(await screen.findByRole("button", { name: "Siguiente" }));
  expect(screen.getByText("Suspendido")).toBeVisible();
  expect(screen.getByText("Código 32")).toBeVisible();
  expect(screen.getByText("No disponible")).toBeVisible();
});

test("reports an empty fleet separately from a missing endpoint", async () => {
  api.get.mockRejectedValueOnce({ response: { status: 404 } }).mockResolvedValueOnce(result([]));
  render(<PosFleet />);
  expect(await screen.findByRole("alert")).toHaveTextContent("este servidor");
  fireEvent.click(screen.getByRole("button", { name: "Actualizar datos" }));
  expect(await screen.findByText(/Aún no hay terminales/)).toBeVisible();
});

const failed = { ...device, incident: {
  kind: "failure", reason: "installation_timeout", at: device.lastReportAt, approvalExpired: true,
} };

test("separates loss of contact from update errors and actions across businesses", async () => {
  const stale = { ...device, recent: false, lastSeenAt: "2026-12-22T11:19:00Z" };
  api.get.mockResolvedValueOnce(result([
    { ...stale, id: "2", name: "Reserva", status: "SUSPENDED", update: "unassigned" },
    { ...stale, id: "3", name: "Retirado", status: "REVOKED", update: "unassigned" },
    { ...stale, id: "4", name: "Nuevo", lastSeenAt: null },
    { ...stale, id: "5", name: "Norte", partner: "Otro negocio",
      incident: { kind: "action", reason: "battery_below_30", at: device.lastReportAt } },
    failed,
  ]));
  render(<PosFleet />);
  const incidents = await screen.findByRole("button", { name: /Incidencias de actualización 2/ });
  expect(screen.getAllByRole("rowheader")[0]).toHaveTextContent("Terminal 01");
  expect(screen.getByText(/La autorización también caducó/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /Sin señal 2/ }));
  expect(screen.getByText("Sin primer contacto")).toBeVisible();
  expect(screen.getByText("Sin señal desde hace 21 min")).toBeVisible();
  expect(screen.getAllByRole("rowheader")).toHaveLength(2);
  fireEvent.click(incidents);
  expect(screen.getByText("Terminal 01")).toBeVisible();
  expect(screen.getByText("Otro negocio")).toBeVisible();
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "failures" } });
  expect(screen.getByText("Instalación sin confirmar")).toBeVisible();
  expect(screen.queryByText("Norte")).toBeNull();
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "action" } });
  expect(screen.getByText("Batería baja")).toBeVisible();
  expect(screen.queryByText("Terminal 01")).toBeNull();
  expect(api.get).toHaveBeenCalledTimes(1);
});

test("visible panel polls after a minute without overlap and clears resolved incidents", async () => {
  jest.useFakeTimers();
  const original = Object.getOwnPropertyDescriptor(document, "hidden");
  const visibility = hidden => {
    Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
    fireEvent(document, new Event("visibilitychange"));
  };
  let finish;
  api.get.mockResolvedValueOnce(result([failed]))
    .mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce(result([device]));
  try {
    visibility(false);
    const { unmount } = render(<PosFleet />);
    await screen.findByText("Instalación sin confirmar");
    act(() => jest.advanceTimersByTime(60000));
    expect(api.get).toHaveBeenCalledTimes(2);
    act(() => jest.advanceTimersByTime(120000));
    expect(api.get).toHaveBeenCalledTimes(2);
    await act(async () => { finish(result([{ ...device, update: "current", installedVersion: "0.3.30" }])); });
    expect(within(screen.getByRole("table")).getByText("Al día")).toBeVisible();
    expect(screen.queryByText("Instalación sin confirmar")).toBeNull();
    visibility(true);
    act(() => jest.advanceTimersByTime(120000));
    expect(api.get).toHaveBeenCalledTimes(2);
    await act(async () => { visibility(false); });
    expect(api.get).toHaveBeenCalledTimes(3);
    unmount();
    visibility(false);
    act(() => jest.advanceTimersByTime(60000));
    expect(api.get).toHaveBeenCalledTimes(3);
  } finally {
    if (original) Object.defineProperty(document, "hidden", original);
    else delete document.hidden;
    jest.useRealTimers();
  }
});
