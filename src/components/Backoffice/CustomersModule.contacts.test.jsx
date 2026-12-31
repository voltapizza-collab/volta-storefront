import "@testing-library/jest-dom";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { CustomerModal } from "./CustomersModule";

jest.mock("../../setupAxios", () => ({}));
jest.mock("./Coupons/OfferCreatePanelCustomer", () => () => null);

test("editing another field preserves international and historical contacts", () => {
  const onSubmit = jest.fn();
  const initial = { id: 2, name: "Test", phone: "+33612345678", email: "legacy" };
  render(<CustomerModal initial={initial} onSubmit={onSubmit} />);
  const phone = screen.getByLabelText("Phone");
  expect(phone).toHaveValue(initial.phone);
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "New name" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  const payload = onSubmit.mock.calls[0][0];
  expect(payload.name).toBe("New name");
  expect(payload).not.toHaveProperty("phone");
  expect(payload).not.toHaveProperty("email");
  fireEvent.change(phone, { target: { value: "+39 06 12345678" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(onSubmit.mock.calls[1][0].phone).toBe("+39 06 12345678");
});

test("a conflict stays visible inside the open form", () => {
  render(<CustomerModal initial={null} onSubmit={jest.fn()} error="Ya existe una ficha" />);
  expect(screen.getByRole("alert")).toHaveTextContent("Ya existe una ficha");
});
