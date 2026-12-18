import { suggestDeliveryAddress } from "./suggestDeliveryAddress";

const original = window.google;
const location = { lat: () => 41.1, lng: () => -8.4 };
const result = { formatted_address: "Rua A 1, Porto", types:["street_address"], geometry:{location} };
function provider(reply) {
  const handler = jest.fn(reply);
  window.google = {maps:{Geocoder:class { geocode = handler; }}};
  return handler;
}
afterEach(() => {
  window.google = original;
  jest.useRealTimers();
});

test("uses the current partner country, returns coordinates, never uses a default market", async () => {
  const handler = provider((query,done) => done([result],"OK"));
  expect(await suggestDeliveryAddress("Rua A 1","pt")).toEqual({suggestion:{address:result.formatted_address,coords:{lat:41.1,lng:-8.4}}});
  expect(handler.mock.calls[0][0]).toEqual({address:"Rua A 1",componentRestrictions:{country:"PT"}});
  await suggestDeliveryAddress("Rua A 1");
  expect(handler.mock.calls[1][0]).toEqual({address:"Rua A 1"});
});

test.each([
  [[], "ZERO_RESULTS"], [[result,result], "OK"], [[result], "REQUEST_DENIED"],
  [[{...result, types:["route"]}], "OK"], [[{...result, partial_match:true}], "OK"],
  [[{...result, geometry:{location:{...location,lat:()=>91}}}], "OK"],
  [[{...result, geometry:null}], "OK"],
])("does not suggest an unverified location %#", async (results,status) => {
  provider((query,done)=>done(results,status));
  expect(await suggestDeliveryAddress("A","ES")).toEqual(status === "REQUEST_DENIED" ? {unavailable:true} : {suggestion:null});
});

test("missing, failed or slow geocoding returns control to the address editor", async () => {
  window.google = undefined;
  expect(await suggestDeliveryAddress("A")).toEqual({unavailable:true});
  provider(()=>{throw Error("unavailable")});
  expect(await suggestDeliveryAddress("A")).toEqual({unavailable:true});
  jest.useFakeTimers();
  let callback;
  provider((query,done)=>{callback=done;});
  const pending = suggestDeliveryAddress("A");
  jest.advanceTimersByTime(8100);
  callback([result],"OK");
  expect(await pending).toEqual({unavailable:true});
});
