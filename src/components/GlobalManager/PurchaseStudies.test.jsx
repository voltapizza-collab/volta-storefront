import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
  const rows = within(await screen.findByRole("table",{name:"Bloqueos por pantalla"})).getAllByRole("row");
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

function withReport(stats, daily = data.daily) {
  api.get.mockImplementation(async url=>({data:url.endsWith("report")?{...data,daily,recovery:stats}:{...list,studies:[study]}}));
  render(<PurchaseStudies/>);
}

test("Stripe report separates same session, new attempt, cash and incomplete windows, including CSV",async()=>{
  withReport({...recovery,retries:{
    retried:6,same:3,changed:2,unknown:1,stripeRetries:5,newSessions:1,recoveredAfterChange:1,
    resumedUnconfirmed:1,failureObserved:2,recoveredAfterFailure:1,expired:2,unknownCause:4,
    paths:[
      {from:"card",to:"card",kind:"same",purchases:3,stripe:2,cash:0,unresolved:1,pending:0},
      {from:"card",to:"klarna",kind:"changed",purchases:1,stripe:1,cash:0,unresolved:0,pending:0},
      {from:"card",to:"cash",kind:"changed",purchases:1,stripe:0,cash:1,unresolved:0,pending:0},
      {from:"unknown",to:"unknown",kind:"unknown",purchases:1,stripe:0,cash:0,unresolved:0,pending:1},
    ],
  }}, [
    {localDay:data.from,mode:"pickup",step:"submit",total:9},
    {localDay:data.from,mode:"pickup",pickupOrigin:"chosen",step:"added",cartContext:"suggestion",total:2},
    {localDay:data.from,mode:"delivery",step:"minimum_met",cartContext:"suggestion",total:2},
    {localDay:data.from,mode:"delivery",step:"minimum_met",cartContext:"minimum",total:1},
    {localDay:data.from,mode:"delivery",step:"schedule_cancel",cartContext:"cart_first",total:2},
    {localDay:data.from,mode:"pickup",step:"schedule_done",cartContext:"cart_edit",total:1},
    {localDay:data.from,mode:"pickup",step:"submit",reason:"technical",total:7},
    {localDay:data.from,mode:"pickup",step:"return_cart",total:2},
    {localDay:data.from,mode:"pickup",step:"menu",pickupOrigin:"automatic",total:23},
    {localDay:data.from,mode:"pickup",step:"menu",pickupOrigin:"chosen",total:5},
    {localDay:data.from,mode:"delivery",step:"from_auto_pickup",total:4,selectorSource:"cart",serviceOptions:"both"},
    {localDay:data.from,mode:"pickup",step:"menu",pickupOrigin:"automatic",total:6,serviceOptions:"both"},
    {localDay:data.from,mode:"pickup",step:"selector_open",pickupOrigin:"automatic",total:7,selectorSource:"cart",serviceOptions:"both"},
  ]);
  const panel=await screen.findByRole("region",{name:"Recuperación en Stripe"});
  expect(panel).toHaveTextContent("3 de 6");
  expect(panel).toHaveTextContent("2 en la misma sesión · 1 en una nueva");
  expect(panel).toHaveTextContent("50 %");
  expect(panel).toHaveTextContent("2 de 4 con 24 h completas");
  expect(panel).toHaveTextContent("Confirmadas en efectivo1");
  expect(panel).toHaveTextContent("2Con cambio de método");
  expect(panel).toHaveTextContent("Causa desconocida4");
  expect(panel).toHaveTextContent("Reintentos observados en Stripe5");
  expect(screen.getByRole("table",{name:"Resultado por método solicitado"})).toHaveTextContent("Tarjeta → Klarna");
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
  expect(csv).toContain('"Carrito · Pedido mínimo";"Añadido desde sugerencia";"";"2";"Elegida"');
  expect(csv).toContain('"Carrito · Pedido mínimo";"Alcanzado con la sugerencia";"";"2"');
  expect(csv).toContain('"Carrito · Pedido mínimo";"Alcanzado por otra vía";"";"1"');
  expect(csv).toContain('"Carrito · Primera programación";"Cerrar sin guardar";"";"2"');
  expect(csv).toContain('"Carrito · Editar hora";"Confirmar hora";"";"1"');
  expect(csv).toContain('"Origen de la recogida";"Acceso al selector";"Disponibilidad al abrir"');
  expect(csv).toContain('"Selector de modalidad";"Abrir selector";"";"7";"Automática";"Carrito";"Recogida y reparto"');
  expect(csv).toContain('"Carta";"";"6";"Automática";"";"Recogida y reparto"');
  expect(csv).toContain('"Carta";"";"23";"Automática";"";"Sin desglose"');
  expect(csv).toContain('"Recogida automática → reparto";"";"4";"";"Carrito";"Recogida y reparto"');
  expect(csv.trim().split(/\r?\n/).every(row=>row.split('";"').length===15)).toBe(true);
  expect(csv).toContain('"Cambios de modalidad";"Recogida automática → reparto";"";"4";""');
  expect(csv).toContain('"Acciones";"Carta";"";"23";"Automática"');
  expect(csv).toContain('"Acciones";"Carta";"";"5";"Elegida"');
  expect(csv).toContain('"Vueltas a la carta";"Desde carrito";"";"2";"Sin identificar"');
  expect(csv).toContain('"Acciones";"Intentos de envío";"";"9"');
  expect(csv).toContain('"Bloqueos";"Envío del pedido";"Error técnico";"7"');
  expect(csv).toContain('"Vueltas a la carta";"Desde carrito";"";"2"');
  expect(csv).toContain('"Recuperadas en Stripe";"";"3"');
  expect(csv).toContain('"Tasa de recuperación en Stripe (%)";"";"50"');
  expect(csv).toContain('"Confirmadas en efectivo";"";"1"');
  expect(csv).toContain('"Reintentos · 24 h";"Con cambio de método";"";"2"');
  expect(csv).toContain('"Método solicitado · 24 h · Tarjeta → Klarna";"Stripe";"";"1"');
  expect(csv).toContain('"Método solicitado · 24 h · Tarjeta → Efectivo";"Stripe";"";"0"');
  expect(csv).toContain('"Método solicitado · 24 h · Desconocido → Desconocido";"En curso";"";"1"');
});

test("incomplete 24 hour windows do not show zero percent and changing filters requests a new report",async()=>{
  withReport({...recovery,rate:null,mature:0,matureStripe:0,incomplete:6,unresolved:0});
  expect(await screen.findByText(/Aún no hay compras con 24 h/)).toBeInTheDocument();
  expect(screen.queryByText("0 %")).not.toBeInTheDocument();
  expect(screen.queryByText("Reintentos y cambios de método")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Modalidad"),{target:{value:"delivery"}});
  await waitFor(()=>expect(api.get.mock.calls.at(-1)[1].params).toEqual({mode:"delivery"}));
  await screen.findByText("Recuperación en Stripe");
});

test("zero interruptions and unavailable measurement remain distinct",async()=>{
  withReport({...recovery,interrupted:0});
  expect(await screen.findByText(/Sin interrupciones registradas/)).toBeInTheDocument();
  expect(screen.queryByText(/aún no está disponible en este servidor/)).not.toBeInTheDocument();
});

function renderCounts(overrides) {
  api.get.mockImplementation(async url=>({data:url.endsWith("report")
    ? {...data,...overrides} : {...list,studies:[study]}}));
  render(<PurchaseStudies/>);
}

test("submission warnings, cart blocks and explicit returns are separate from regular actions",async()=>{
  const counts=[
    ["delivery","submit","",9],["delivery","submit","technical",7],
    ["delivery","cart","",16],["pickup","cart","",14],
    ["delivery","cart","minimum",6],["pickup","cart","minimum",7],
    ["delivery","cart","coupon",2],["pickup","cart","coupon",3],
    ["delivery","menu","",5],["pickup","menu","",31],
    ["pickup","return_cart","",20],["delivery","checkout","",9],
    ["delivery","checkout","technical",1],
  ];
  renderCounts({daily:counts.map(([mode,step,reason,total])=>({localDay:data.from,mode,step,reason,total})),
    steps:["menu","cart","checkout","submit"]});
  const summary=await screen.findByRole("table",{name:"Acciones por modalidad"});
  expect(screen.getByText("Aperturas de carta",{selector:"div"})).toHaveTextContent("Aperturas de carta36");
  expect(screen.getByText("Desde carrito")).toHaveTextContent("Desde carrito20");
  const bars=screen.getByText("Acciones por pantalla").parentElement;
  expect(within(bars).getByText("Intentos de envío").parentElement).toHaveTextContent("Intentos de envío9");
  expect(within(bars).getByText("Carrito sin aviso").parentElement).toHaveTextContent("Carrito sin aviso30");
  expect(within(bars).getAllByText("Continuar")[0].parentElement).toHaveTextContent("Continuar9");
  expect(summary).toHaveTextContent("Avisos de mínimo en carrito76");
  expect(summary).toHaveTextContent("Avisos de cupón en carrito32");
  expect(summary).toHaveTextContent("Intentos de envío09");
  expect(summary).toHaveTextContent("Avisos al enviar07");
  expect(screen.getByLabelText(/Solo días completos/)).toBeDisabled();
  fireEvent.click(within(summary).getByText("Avisos al enviar"));
  expect(screen.getByRole("table",{name:"Detalle por día"})).toHaveTextContent(/Parcial07/);
});

test("complete days respect the study timezone across DST and do not request new data",async()=>{
  const daily=["2026-03-28","2026-03-29","2026-03-30"].map((localDay,i)=>
    ({localDay,mode:"pickup",step:"cart",reason:"minimum",total:i+1}));
  renderCounts({daily,from:daily[0].localDay,to:daily[2].localDay,start:"2026-03-28T15:00:00Z",cutoff:"2026-03-30T12:00:00Z"});
  const table=await screen.findByRole("table",{name:"Acciones por modalidad"});
  expect(table).toHaveTextContent("Avisos de mínimo en carrito6—");
  const requests=api.get.mock.calls.length;
  fireEvent.click(screen.getByLabelText("Solo días completos (1)"));
  expect(table).toHaveTextContent("Avisos de mínimo en carrito2—");
  expect(screen.getByRole("table",{name:"Detalle por día"})).toHaveTextContent("29 mar");
  expect(screen.queryByText("Parcial")).not.toBeInTheDocument();
  expect(api.get.mock.calls).toHaveLength(requests);
});

test("full dates from the period filter exclude the midnight after the last day",async()=>{
  renderCounts({daily:[],start:"2026-12-13T23:00:00Z",cutoff:"2026-12-14T23:00:00Z"});
  expect(await screen.findByLabelText("Solo días completos (1)")).toBeEnabled();
  expect(screen.getByRole("table",{name:"Detalle por día"})).toHaveTextContent("14 dic");
  expect(screen.queryByText("Parcial")).not.toBeInTheDocument();
});

test("pickup origins reconcile, switches respect complete days and never inflate the action totals",async()=>{
  const counts=[
    ["pickup","menu","automatic",8],["pickup","menu","chosen",3],["pickup","menu",undefined,9],
    ["pickup","cart","chosen",2],["pickup","from_delivery","chosen",5],
    ["delivery","from_auto_pickup",undefined,6],["delivery","from_chosen_pickup",undefined,4],
  ];
  const daily=counts.map(([mode,step,pickupOrigin,total])=>({localDay:data.from,mode,step,pickupOrigin,total}));
  daily.push({localDay:"2026-12-15",mode:"delivery",step:"from_auto_pickup",total:1});
  renderCounts({daily,to:"2026-12-15",cutoff:"2026-12-15T23:00:00Z"});
  const table=await screen.findByRole("table",{name:"Origen de la recogida"});
  expect(table).toHaveTextContent("Aperturas de carta839");
  expect(table).toHaveTextContent("Carrito sin aviso020");
  expect(screen.getByText("Aperturas de carta",{selector:"div"})).toHaveTextContent("Aperturas de carta20");
  expect(screen.getByText("Recogida automática → reparto").parentElement).toHaveTextContent("reparto7");
  expect(screen.getByText("Reparto → recogida").parentElement).toHaveTextContent("recogida5");
  fireEvent.click(screen.getByLabelText("Solo días completos (1)"));
  expect(screen.getByText("Recogida automática → reparto").parentElement).toHaveTextContent("reparto1");
  expect(screen.queryByText("Reparto → recogida")).not.toBeInTheDocument();
  expect(screen.getByRole("table",{name:"Acciones por modalidad"})).toHaveTextContent("Añadidos——");
});

test("MET-05 separates availability and selector decisions without adding openings or blocks",async()=>{
  const base={localDay:"2026-12-15",mode:"pickup",pickupOrigin:"automatic",total:1};
  const choice={...base,selectorSource:"menu",serviceOptions:"both"};
  const daily=[
    {...base,step:"menu",total:9},
    ...["both","single","catalog","unknown"].map((serviceOptions,i)=>({...base,serviceOptions,step:"menu",total:i+1})),
    {...choice,step:"selector_open",total:8}, {...choice,step:"selector_cancel",total:2},
    {...choice,step:"selector_same",total:3},
    {localDay:base.localDay,step:"from_auto_pickup",mode:"delivery",selectorSource:"menu",serviceOptions:"both",total:3},
    {...choice,step:"selector_open",selectorSource:"cart",localDay:data.from,total:4},
  ];
  renderCounts({daily,to:"2026-12-15",cutoff:"2026-12-15T23:00:00Z"});
  const section=within(await screen.findByRole("region",{name:"Decisiones de modalidad"}));
  expect(section.getByText("Solo recogida")).toHaveTextContent("Solo recogida2");
  expect(section.getByText("Solo consulta")).toHaveTextContent("Solo consulta3");
  expect(section.getByText("Sin verificar")).toHaveTextContent("Sin verificar4");
  expect(section.getByText("Sin desglose")).toHaveTextContent("Sin desglose9");
  expect(screen.getByText("Aperturas de carta",{selector:"div"})).toHaveTextContent("Aperturas de carta19");
  expect(screen.getByRole("table",{name:"Origen de la recogida"})).toHaveTextContent("Aperturas de carta19");
  expect(screen.queryByRole("table",{name:"Bloqueos por pantalla"})).toBeNull();
  const row=section.getByRole("row",{name:/Carta · Recogida automática/});
  expect(within(row).getAllByRole("cell").map(c=>c.textContent)).toEqual(["8","3","2","3"]);
  expect(section.getByText("Carrito · Recogida automática")).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("Solo días completos (1)"));
  expect(section.queryByText("Carrito · Recogida automática")).toBeNull();
  expect(section.getByText("Carta · Recogida automática")).toBeInTheDocument();
});

test("MET-06 keeps historical totals, separates missing activity and filters all cart outcomes by full day",async()=>{
  const counts=[
    [28,"pickup","cart","minimum_notice",2],[28,"pickup","minimum_offer","minimum",2],
    [28,"pickup","product","suggestion",2],[28,"pickup","added","suggestion",1],
    [28,"pickup","minimum_met","suggestion",1],[28,"pickup","minimum_met","minimum",1],
    [29,"delivery","schedule","cart_first",3],[29,"delivery","schedule_done","cart_first",1],
    [29,"delivery","schedule","cart_edit",2],[29,"delivery","schedule_invalid","cart_edit",1],
    [29,"delivery","schedule_cancel","cart_edit",1],[29,"delivery","schedule_remove","cart_edit",1],
    [29,"delivery","schedule_done",undefined,9],[29,"pickup","cart",undefined,2],
    [29,"pickup","added",undefined,4],[30,"delivery","schedule_done","cart_edit",2],
  ];
  renderCounts({from:"2026-03-28",to:"2026-03-30",start:"2026-03-28T15:00:00Z",cutoff:"2026-03-30T12:00:00Z",
    steps:["cart","added","product","schedule","schedule_done"],daily:counts.map(([day,mode,step,cartContext,total])=>
      ({localDay:"2026-03-"+day,mode,step,cartContext,total,reason:step==="cart"?"minimum":""}))});
  const section=await screen.findByRole("region",{name:"Mínimo y horario en el carrito"});
  const table=name=>within(section).getByRole("table",{name});
  expect(screen.getByRole("table",{name:"Acciones por modalidad"})).toHaveTextContent("Avisos de mínimo en carrito40");
  expect(screen.getByRole("table",{name:"Acciones por modalidad"})).toHaveTextContent("Añadidos50");
  expect(table("Pedido mínimo")).toHaveTextContent("Mínimo alcanzado2—");
  expect(table("Pedido mínimo")).toHaveTextContent("Alcanzado con la sugerencia1—");
  expect(table("Editar hora")).toHaveTextContent("Confirmar hora—2");
  fireEvent.click(within(table("Editar hora")).getByText("Confirmar hora"));
  fireEvent.click(screen.getByLabelText("Solo días completos (1)"));
  expect(table("Pedido mínimo")).toHaveTextContent("Mínimo alcanzado——");
  expect(table("Primera programación")).toHaveTextContent("Confirmar hora—1");
  expect(table("Editar hora")).toHaveTextContent("Confirmar hora—0");
  expect(table("Editar hora")).toHaveTextContent("Franja invalidada—1");
  expect(table("Carrito por día")).toHaveTextContent(/29 mar.*—0/);
  expect(within(table("Carrito por día")).queryByText("Parcial")).toBeNull();
});
