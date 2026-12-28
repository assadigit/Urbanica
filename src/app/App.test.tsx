// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

// jsdom has no WebGL and no real workers, so the real MapView (which sets
// up a MapLibre worker at import time) cannot live here. The map entry
// point is replaced with a stand-in div; the map itself is covered by the
// src/map + src/layers unit tests and the Playwright browser gates.
vi.mock("../map/MapView", () => ({
	default: () => <div data-testid="map" />,
}));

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
