import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import api from "../../setupAxios";
import { OrdersMovementsModule } from "./MyOrdersModule";

jest.mock("../../setupAxios", () => ({ __esModule:true,default:{get:jest.fn()} }));
test("Movimientos separates rejected tickets and shows acceptance, reason and refund", async () => {
  const sale = { id:10,code:"VOL-10",date:"2026-12-26T14:30:00Z",status:"PAID",total:15,currency:"EUR",products:[],customerName:"Ana" };
  api.get.mockResolvedValue({data:{ recentSales:[sale], incidents:[{...sale,id:11,code:"VOL-11",status:"CANCELED",
    incident:{acceptedAt:sale.date,canceledAt:sale.date,acceptedBy:"POS web",canceledBy:"SUNMI TEST",
      reason:"kitchen",refundStatus:"PENDING",refunds:[{source:"ORDER",state:"QUEUED"}]}}] }});
  render(<OrdersMovementsModule partner={{id:1}}/>);
  await screen.findByText("Rechazado tras aceptar");
  expect(screen.getByText("Ver ticket")).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("Solo incidencias"));
  expect(screen.queryByText("Ver ticket")).toBeNull();
  fireEvent.click(screen.getByText("Restablecer"));
  expect(screen.getByText("Ver ticket")).toBeInTheDocument();
  expect(screen.getByLabelText("Solo incidencias")).not.toBeChecked();
  fireEvent.click(screen.getByText("Ver incidencia"));
  expect(screen.getByLabelText("Incidencia del pedido")).toHaveTextContent("Incidencia en cocina");
  expect(screen.getByText(/SUNMI TEST/)).toBeInTheDocument();
  expect(screen.getByText("Pedido · Reembolso pendiente")).toBeInTheDocument();
  expect(screen.getByText("Importe original cancelado")).toBeInTheDocument();
});
