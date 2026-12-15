import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import api from "../../setupAxios";
import PurchaseStudies from "./PurchaseStudies";

jest.mock("../../setupAxios", () => ({ get:jest.fn(), post:jest.fn() }));

const now = "2026-12-14T13:00:00.000Z";
const study = {id:5,startsAt:"2026-12-14T12:00:00.000Z",endsAt:"2026-12-28T12:00:00.000Z"};
const list = {
  now,zone:"Europe/Madrid",durations:[1,7,14,30],
  partners:[{id:2,name:"Pizzería A",slug:"a",stores:[{id:4,storeName:"Centro"}]}],
};
const data = {zone:list.zone, start:study.startsAt, cutoff:now, from:"2026-12-14", to:"2026-12-14",
  daily:[{step:"return_contact",total:3}],steps:["menu"],orders:2,consented:{journeys:0,converted:0,exits:0,active:0,pending:0,unavailable:0,switched:0,steps:{}}};

test("recurring blocks rank by distinct days per step, then frequency, even across modes",async()=>{
  api.get.mockImplementation(async url=>({data:url.endsWith("report")?{...data,daily:[
    {localDay:"2026-12-14",step:"submit",reason:"technical",total:8},
    {localDay:"2026-12-14",step:"submit",reason:"price_changed",total:3},
    {localDay:"2026-12-14",step:"checkout",reason:"technical",total:1},
    {localDay:"2026-12-14",step:"cart",mode:"pickup",reason:"minimum",total:1},
    {localDay:"2026-12-14",step:"cart",mode:"delivery",reason:"minimum",total:3},
    {localDay:"2026-12-15",step:"cart",reason:"minimum",total:2},
  ]}:{...list,studies:[{...study,stoppedAt:now}]}}));
  render(<PurchaseStudies/>);
  const rows = await screen.findAllByRole("row");
  expect(rows.map(row=>row.textContent)).toEqual([
    "Paso y motivoDíasVeces","CarritoPedido mínimo26","Envío del pedidoError técnico18",
    "Envío del pedidoCambio de precio13","ContinuarError técnico11"
  ]);
});

test("a single switch starts Volta without a tenant, filters only reports and retains history on stop",async()=>{
  let studies=[];
  api.get.mockImplementation(async url=>({data:url.endsWith("report")?data:{...list,studies}}));
  api.post.mockImplementation(async url=>{
    studies=[url.endsWith("/stop")?{...study,stoppedAt:now}:study];
    return {data:study};
  });
  render(<PurchaseStudies/>);
  const control = await screen.findByRole("switch");
  expect(control).toHaveAttribute("aria-checked","false");
  expect(screen.queryByLabelText("Pizzería")).not.toBeInTheDocument();
  fireEvent.click(control);
  const filter = await screen.findByLabelText("Pizzería");
  expect(api.post).toHaveBeenCalledWith("/api/storefront-studies",{days:14});
  expect(api.get.mock.calls.at(-1)[1].params).toEqual({});
  expect(screen.getByText("Desde contacto")).toHaveTextContent("Desde contacto3");
  expect(screen.getByText("Pedidos web confirmados")).toHaveTextContent("Pedidos web confirmados2");
  expect(screen.getByText("Sin recorridos medidos")).toBeInTheDocument();
  fireEvent.change(filter,{target:{value:"2"}});
  fireEvent.change(await screen.findByLabelText("Sucursal del informe"),{target:{value:"4"}});
  await waitFor(()=>expect(api.get.mock.calls.at(-1)[1].params).toEqual({partnerId:"2",storeId:"4"}));
  expect(api.post).toHaveBeenCalledTimes(1);
  fireEvent.click(await screen.findByText("Detener estudio"));
  await screen.findByText("Activar estudio");
  expect(api.post).toHaveBeenLastCalledWith("/api/storefront-studies/5/stop",{});
  expect(await screen.findByText("Descargar CSV")).toBeEnabled();
});

const recovery = {windowHours:24,interrupted:6,resumed:4,sameSession:2,newSession:1,cash:1,
  mature:4,matureStripe:2,unresolved:1,incomplete:2,stripe:3,rate:50};

function withReport(stats) {
  api.get.mockImplementation(async url=>({data:url.endsWith("report")?{...data,recovery:stats}:{...list,studies:[study]}}));
  render(<PurchaseStudies/>);
}

test("Stripe report separates same session, new attempt, cash and incomplete windows, including CSV",async()=>{
  withReport(recovery);
  const panel=await screen.findByRole("region",{name:"Recuperación en Stripe"});
  expect(panel).toHaveTextContent("3 de 6");
  expect(panel).toHaveTextContent("2 en la misma sesión · 1 en una nueva");
  expect(panel).toHaveTextContent("50 %");
  expect(panel).toHaveTextContent("2 de 4 con 24 h completas");
  expect(panel).toHaveTextContent("Confirmadas en efectivo1");
  const create = URL.createObjectURL, revoke=URL.revokeObjectURL;
  let blob;
  URL.createObjectURL=b=>{blob=b;return "blob:test";};
  URL.revokeObjectURL=jest.fn();
  const click=jest.spyOn(HTMLAnchorElement.prototype,"click").mockImplementation(()=>{});
  jest.useFakeTimers();
  try {
    fireEvent.click(screen.getByText("Descargar CSV"));
    expect(click).toHaveBeenCalledTimes(1);
    jest.runOnlyPendingTimers();
  } finally {
    jest.useRealTimers();click.mockRestore();URL.createObjectURL=create;URL.revokeObjectURL=revoke;
  }
  const csv=await new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.readAsText(blob);});
  expect(csv).toContain('"Recuperadas en Stripe";"";"3"');
  expect(csv).toContain('"Tasa de recuperación en Stripe (%)";"";"50"');
  expect(csv).toContain('"Confirmadas en efectivo";"";"1"');
});

test("incomplete 24 hour windows do not show zero percent and changing filters requests a new report",async()=>{
  withReport({...recovery,rate:null,mature:0,matureStripe:0,incomplete:6,unresolved:0});
  expect(await screen.findByText(/Aún no hay compras con 24 h/)).toBeInTheDocument();
  expect(screen.queryByText("0 %")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Modalidad"),{target:{value:"delivery"}});
  await waitFor(()=>expect(api.get.mock.calls.at(-1)[1].params).toEqual({mode:"delivery"}));
  await screen.findByText("Recuperación en Stripe");
});

test("zero interruptions and unavailable measurement remain distinct",async()=>{
  withReport({...recovery,interrupted:0});
  expect(await screen.findByText(/Sin interrupciones registradas/)).toBeInTheDocument();
  expect(screen.queryByText(/aún no está disponible en este servidor/)).not.toBeInTheDocument();
});
