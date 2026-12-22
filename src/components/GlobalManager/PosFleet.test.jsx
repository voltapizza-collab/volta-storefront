import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";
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
  expect(await screen.findByText("Al día")).toBeVisible();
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
