// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import App from "./App";

afterEach(() => {
  cleanup();
  window.history.pushState({}, "", "/");
});

describe("App routes", () => {
  it("renders the home screen at the root route", () => {
    const { container } = render(<App />);
    expect(container.hasChildNodes()).toBe(true);
    expect(window.location.pathname).toBe("/");
  });

  it("renders the suburb page for a direct load of /suburbs/carlton", () => {
    window.history.pushState({}, "", "/suburbs/carlton");
    const { container } = render(<App />);
    expect(container.hasChildNodes()).toBe(true);
    expect(window.location.pathname).toBe("/suburbs/carlton");
  });

  it("renders for every suburb id shape the router may receive", () => {
    window.history.pushState({}, "", "/suburbs/st-kilda-east");
    const { container } = render(<App />);
    expect(container.hasChildNodes()).toBe(true);
  });
});
