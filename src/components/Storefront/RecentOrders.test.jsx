import { act, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import RecentOrders from "./RecentOrders";
import { recentOrders, rememberOrder } from "../../auth/recentOrders";

jest.mock("react-router-dom", () => ({ Link: ({ children, to }) => <a href={to}>{children}</a> }), { virtual: true });
const order = (saleId = 1) => ({
  saleId, orderCode: "WEB-" + String(saleId).repeat(32), trackingUntil: Date.now() + 2000,
  customer: { name: "Private", phone: "123" }, total: 14, email: "private@example.org"
});
beforeEach(() => localStorage.clear());
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

test("same partner entrance, store isolation, no private contact data, deduplication and remove", () => {
  rememberOrder(1, 2, order());
  rememberOrder(1, 2, order());
  rememberOrder(1, 3, order(2));
  expect(JSON.stringify(recentOrders(1))).not.toMatch(/customer|email|total|phone|Private/);
  const { rerender } = render(<RecentOrders partnerId={1} />);
  expect(screen.getAllByRole("link")).toHaveLength(2);
  rerender(<RecentOrders partnerId={2} />);
  expect(screen.queryByRole("link")).toBeNull();
  rerender(<RecentOrders partnerId={1} storeId={2} />);
  expect(screen.getByRole("link")).toHaveAttribute("href", "/seguimiento/" + order().orderCode);
  fireEvent.click(screen.getByRole("button", { name: /Quitar el acceso a WEB-1/ }));
  expect(screen.queryByRole("link")).toBeNull();
  expect(recentOrders(1).map(item => item.saleId)).toEqual([2]);
});

test("cleans expired shortcuts while the store is open, including other tabs", () => {
  jest.useFakeTimers();
  render(<RecentOrders partnerId={1} />);
  act(() => rememberOrder(1, 2, order()));
  expect(screen.getByRole("link")).toBeInTheDocument();
  act(() => jest.advanceTimersByTime(2001));
  expect(screen.queryByRole("link")).toBeNull();
  expect(localStorage.getItem("volta-tracking:1")).toBeNull();
  localStorage.setItem("volta-tracking:1", JSON.stringify([{...order(), storeId: 2}]));
  fireEvent(window, new StorageEvent("storage", { key: "volta-tracking:1" }));
  expect(screen.getByRole("link")).toBeInTheDocument();
});

test("ignores broken data, short references, missing expiry and unavailable browser storage", () => {
  localStorage.setItem("volta-tracking:1", "{");
  rememberOrder(1, 2, { ...order(), orderCode: "WEB-1" });
  rememberOrder(1, 2, { ...order(), trackingUntil: undefined });
  expect(recentOrders(1)).toEqual([]);
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw Error("blocked"); });
  expect(() => rememberOrder(1, 2, order())).not.toThrow();
  expect(recentOrders(1)).toEqual([]);
});
