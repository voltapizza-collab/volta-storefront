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
