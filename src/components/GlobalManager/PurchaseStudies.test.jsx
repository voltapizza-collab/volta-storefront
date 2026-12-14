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
  daily:[{step:"return_contact",total:3}],steps:["menu"],orders:2,consented:{journeys:0}};

test("recurring blocks rank by distinct days per step, then frequency, even across modes",async()=>{
  api.get.mockImplementation(async url=>({data:url.endsWith("report")?{...data,daily:[
    {localDay:"2026-12-14",step:"submit",reason:"technical",total:8},
    {localDay:"2026-12-14",step:"checkout",reason:"technical",total:1},
    {localDay:"2026-12-14",step:"cart",mode:"pickup",reason:"minimum",total:1},
    {localDay:"2026-12-14",step:"cart",mode:"delivery",reason:"minimum",total:3},
    {localDay:"2026-12-15",step:"cart",reason:"minimum",total:2},
  ]}:{...list,studies:[{...study,stoppedAt:now}]}}));
  render(<PurchaseStudies/>);
  const rows = await screen.findAllByRole("row");
  expect(rows.map(row=>row.textContent)).toEqual([
    "Paso y motivoDíasVeces","CarritoPedido mínimo26","Envío del pedidoError técnico18","ContinuarError técnico11"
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
