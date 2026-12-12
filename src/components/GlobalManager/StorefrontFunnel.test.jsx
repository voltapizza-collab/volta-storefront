import { act, fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import StorefrontFunnel from "./StorefrontFunnel";
import api from "../../setupAxios";
jest.mock("../../setupAxios", () => ({ get: jest.fn() }));

const empty = { journeys: 0 };
const data = {
  current: { journeys: 4, converted: 2, active: 1, exits: 1,
    steps: { contact: { seen: 4, eligible: 3, exits: 1 } }, blocks: { phone: { seen: 2, advanced: 1 } } },
  before: { steps: { contact: { eligible: 0, exits: 0 } } }, unlinked: 2,
};

test("filter sends the current tenant, replaces stale results, and separates exits and corrections", async () => {
  let release;
  api.get.mockResolvedValueOnce({ data }).mockImplementationOnce(() => new Promise(resolve => { release = resolve; }))
    .mockResolvedValueOnce({ data: {current: empty, unlinked: 0 } });
  const { rerender } = render(<StorefrontFunnel partnerId={1} storeId={2} />);
  const row = await screen.findByRole("row", { name: /Contacto/ });
  expect(within(row).getByText(/33,3/)).toBeInTheDocument();
  expect(screen.getByRole("row", { name: /Teléfono 2 1/ })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Modalidad"), { target: { value: "delivery" } });
  expect(api.get.mock.calls[1][1].params).toEqual({ partnerId: 1, storeId: 2, mode: "delivery", days: "7" });
  expect(screen.queryByText("Teléfono")).not.toBeInTheDocument();
  rerender(<StorefrontFunnel partnerId={3} storeId={4} language="en" />);
  expect(await screen.findByText("No data")).toBeInTheDocument();
  await act(async () => release({ data }));
  expect(screen.queryByText("Phone")).not.toBeInTheDocument();
});
