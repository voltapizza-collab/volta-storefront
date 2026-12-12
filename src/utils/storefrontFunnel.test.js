import { consent, finishJourney, optedIn, record } from "./storefrontFunnel";
import { funnelCopy } from "../components/GlobalManager/funnelCopy";

const send = (id, step = "menu") => record(id, 1, "pickup", step);
const original = global.fetch;
beforeEach(() => {
  sessionStorage.clear();
  global.fetch = jest.fn().mockResolvedValue({});
  Object.defineProperty(window, "crypto", { configurable: true, value: require("crypto").webcrypto });
});
afterEach(() => {
  global.fetch = original;
  jest.restoreAllMocks();
  window.history.replaceState({}, "", "/");
});

test("consent is per business, survives refresh in tab, expires by inactivity and rotates on conversion", () => {
  expect(send(7)).toBeUndefined();
  expect(fetch).not.toHaveBeenCalled();
  consent(7, true);
  const a = send(7);
  expect(send(7)).toEqual(a);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(send(8)).toBeUndefined();
  consent(8, true);
  expect(send(8).token).not.toBe(a.token);
  const cart = record(7, 2, "delivery", "cart");
  expect(cart.token).toBe(a.token);
  expect(JSON.parse(fetch.mock.calls.at(-1)[1].body)).toEqual({
    partnerId: 7, storeId: 2, mode: "delivery", token: a.token, step: "cart", sequence: 2, consent: true, reason: null,
  });
  finishJourney(7);
  const b = send(7);
  expect(b.token).not.toBe(a.token);
  jest.spyOn(Date, "now").mockReturnValue(Date.now() + 1800001);
  expect(send(7).token).not.toBe(b.token);
  consent(7, false);
  expect(send(7)).toBeUndefined();
  expect(optedIn(8)).toBe(true);
});

test("storage and network failures do not block checkout and QA is excluded for the tab", () => {
  consent(7, true);
  fetch.mockRejectedValue(new Error("offline"));
  expect(send(7)).toBeDefined();
  jest.spyOn(Storage.prototype, "getItem").mockImplementationOnce(() => { throw Error("blocked"); });
  expect(send(7)).toBeUndefined();
  window.history.replaceState({}, "", "/?volta_qa=1");
  expect(send(7)).toBeUndefined();
  window.history.replaceState({}, "", "/");
  expect(send(7)).toBeUndefined();
  expect(fetch).toHaveBeenCalledTimes(1);
});

test.each(["es","en","it","fr","pt"])("all dashboard fields available in %s", lang => {
  expect(Object.values(funnelCopy(lang)).every(Boolean)).toBe(true);
});
