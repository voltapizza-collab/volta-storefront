import { act, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import IncentiveBanner from "./IncentiveBanner";

afterEach(() => jest.useRealTimers());

test.each(["mobile", "desktop"])("%s clock counts down once per second and warns in the last five minutes", placement => {
  jest.useFakeTimers();
  const deadline = Date.now() + 301000;
  const { unmount } = render(<IncentiveBanner placement={placement} deadline={deadline} progress={0.75} />);
  expect(screen.getByText("Fin en 00:05:01")).toHaveAttribute("data-urgent", "false");
  act(() => jest.advanceTimersByTime(1000));
  expect(screen.getByText("Fin en 00:05:00")).toHaveAttribute("data-urgent", "true");
  act(() => jest.advanceTimersByTime(301000));
  expect(screen.getByText("Fin en 00:00:00")).toBeInTheDocument();
  unmount();
  expect(jest.getTimerCount()).toBe(0);
});

test("an open-ended offer carries no artificial deadline", () => {
  const { container } = render(<IncentiveBanner placement="mobile" progress={0.9999} />);
  expect(container.querySelector(".sf-giftClock")).toBeNull();
  expect(container.querySelector(".sf-giftTrack span")).toHaveStyle({ width: "99%" });
});

test("a future campaign does not advertise today's window", () => {
  const upcoming = { windowStart: 1200, startsInMs: 86400000 };
  const { container } = render(<IncentiveBanner placement="mobile" upcoming={upcoming} headline="¡Pronto, un regalo!" />);
  expect(container.querySelector(".sf-giftHeadline")).toBeNull();
  expect(screen.getByText("¡Pronto, un regalo!")).toBeInTheDocument();
});

test("a single fixed headline is replaced by the live clock after activation", () => {
  const props = { placement: "mobile", product: "Helado — 2 bolas", threshold: "12 €", progress: 0 };
  const { container, rerender } = render(<IncentiveBanner {...props} upcoming={{ windowStart: 540, startsInMs: 120000 }} />);
  const headline = container.querySelector(".sf-giftHeadline");
  expect(headline).toHaveTextContent("Hoy, regalo a las 09 h");
  expect(headline).not.toHaveTextContent("Helado");
  expect(screen.getByText("Gratis desde 12 €")).toBeInTheDocument();
  rerender(<IncentiveBanner {...props} deadline={Date.now() + 120000} />);
  expect(container.querySelector(".sf-giftHeadline")).toBeNull();
  expect(container.querySelector(".sf-giftClock")).toHaveAttribute("data-urgent", "true");
  expect(screen.getByText("Helado — 2 bolas")).toBeInTheDocument();
});

test.each(["mobile", "desktop"])("%s retains the exact scheduled minute on one headline", placement => {
  const {container} = render(<IncentiveBanner placement={placement}
    product="Mix" threshold="15 €" upcoming={{windowStart:1295, startsInMs:120000}} />);
  const headline = container.querySelector(".sf-giftHeadline");
  expect(headline).toHaveTextContent("Hoy, regalo a las 21:35");
  expect(headline.querySelector("time")).toHaveAttribute("datetime", "21:35");
  expect(container.querySelectorAll(".sf-giftHeadline")).toHaveLength(1);
  expect(container.querySelector(".sf-giftClock")).toBeNull();
});

test.each([
  ["2026-12-29T22:59:59Z", "Mañana"],
  ["2026-12-29T23:00:00Z", "Hoy"],
  ["2026-12-28T19:00:00Z", "Miércoles"],
  ["2026-12-20T19:00:00Z", "30 dic"],
])("a shop in Madrid shows the actual start on the correct day at %s", (now, label) => {
  const scheduledAt = "2026-12-30T20:35:00Z";
  const upcoming = { scheduledAt, timeZone: "Europe/Madrid", windowStart: 1200,
    startsInMs: Date.parse(scheduledAt) - Date.parse(now) };
  const {container} = render(<IncentiveBanner placement="mobile" upcoming={upcoming} />);
  expect(screen.getByRole("button").getAttribute("aria-label")).toContain(label);
  expect(container.querySelector("time")).toHaveTextContent("21:35");
  expect(container.querySelector("time")).toHaveAttribute("datetime", scheduledAt);
});
