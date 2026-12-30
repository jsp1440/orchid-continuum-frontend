// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeLabelCode, tamper } from "@/features/product-demos/vendorLabels";

/**
 * The synthetic Conservatory demo modes (#1003): vendor QR labels, scan or
 * manual entry, resolution with refusals, and GrowMatch. They live on the
 * existing /conservatory routes behind a query flag and must never call the
 * API, unlike the live pages beside them.
 */

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(() => ({ session: { access_token: "t" }, user: { id: "u" }, loading: false })),
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: mocks.useAuth }));

vi.stubEnv("VITE_CALYX_API_URL", "https://calyx.example.test");
const { default: MyConservatory } = await import("@/pages/MyConservatory");

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let currentPath = "";
const fetchSpy = vi.fn(() => Promise.reject(new Error("no network in demo mode")));

function PathProbe() {
  const location = useLocation();
  currentPath = location.pathname + location.search;
  return null;
}

async function mount(entry: string) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[entry]}>
        <PathProbe />
        <MyConservatory />
      </MemoryRouter>,
    );
  });
}

const byTestId = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

async function typeInto(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  await act(async () => { input.dispatchEvent(new Event("input", { bubbles: true })); });
}

async function choose(select: HTMLSelectElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, value);
  await act(async () => { select.dispatchEvent(new Event("change", { bubbles: true })); });
}

beforeEach(() => {
  fetchSpy.mockClear();
  vi.stubGlobal("fetch", fetchSpy);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const valid = makeLabelCode("SV1", "P01", "2027-06-30");

describe("vendor label demo", () => {
  it("generates a labelled synthetic QR label with its code", async () => {
    await mount("/conservatory/labels?demo=vendor");
    expect(byTestId("synthetic-demo-banner")).not.toBeNull();
    expect(byTestId("vendor-label-code")?.textContent).toBe(valid);
    expect(byTestId("vendor-label")?.querySelector("svg rect")).not.toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("resolves a scanned code to the plant record without any locality", async () => {
    await mount(`/conservatory/scan/${valid}?demo=vendor`);
    const resolved = byTestId("vendor-scan-resolved")!;
    expect(resolved.textContent).toContain("DEMO-2026-0001");
    expect(byTestId("vendor-scan-locality")?.textContent).toMatch(/^Withheld/);
    expect(resolved.textContent).not.toMatch(/-?\d{1,3}\.\d{3,}/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it.each([
    ["tampered", tamper(valid), /altered/],
    ["expired", makeLabelCode("SV1", "P01", "2026-11-30"), /expired/],
    ["unknown", makeLabelCode("SV1", "P09", "2027-06-30"), /No plant is registered/],
    ["malformed", "NOT-A-CODE", /not a vendor label code/],
  ])("refuses a %s code with a clear message", async (status, code, heading) => {
    await mount(`/conservatory/scan/${encodeURIComponent(code)}?demo=vendor`);
    const refusal = byTestId(`vendor-scan-${status}`)!;
    expect(refusal.getAttribute("role")).toBe("alert");
    expect(refusal.textContent).toMatch(heading);
    expect(byTestId("vendor-scan-resolved")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("takes a manually typed code to the demo resolver", async () => {
    await mount("/conservatory/scan?demo=vendor");
    await typeInto(container.querySelector('input[aria-label="Code from the label"]') as HTMLInputElement, ` ${valid.toLowerCase()} `);
    await act(async () => { (container.querySelector("form") as HTMLFormElement).requestSubmit(); });
    expect(currentPath).toBe(`/conservatory/scan/${valid}?demo=vendor`);
    expect(byTestId("vendor-scan-resolved")).not.toBeNull();
  });

  it.each(["%", "%GG", "%E0%A4"])("shows the refusal for a pasted scan URL ending in invalid encoding (%j)", async (token) => {
    await mount("/conservatory/scan?demo=vendor");
    await typeInto(container.querySelector('input[aria-label="Code from the label"]') as HTMLInputElement, `https://x.example/conservatory/scan/${token}`);
    await act(async () => { (container.querySelector("form") as HTMLFormElement).requestSubmit(); });
    expect(currentPath).toBe(`/conservatory/scan/${encodeURIComponent(token)}?demo=vendor`);
    expect(byTestId("vendor-scan-malformed")?.getAttribute("role")).toBe("alert");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("shows the refusal when the page itself is opened with invalid encoding", async () => {
    await mount("/conservatory/scan/%GG?demo=vendor");
    expect(byTestId("vendor-scan-malformed")).not.toBeNull();
  });

  it("leaves a malformed live code to the server", async () => {
    await mount("/conservatory/scan/%GG");
    const urls = fetchSpy.mock.calls.map((call) => String((call as unknown[])[0]));
    expect(urls).toContain("https://calyx.example.test/api/conservatory/resolve/%25GG");
  });

  it("tells the reader that live labels are signed and verified on the server", async () => {
    await mount("/conservatory/labels?demo=vendor");
    const note = byTestId("vendor-label-verification-note")?.textContent ?? "";
    expect(note).toMatch(/In live mode, vendor labels are signed on the server/);
    expect(note).toMatch(/verified on the server/);
    expect(note).toMatch(/not a signature/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("leaves the live scan route on the existing resolver path only", async () => {
    const signed = "OCV1.SV1.OC-2026-0001.20271231.AAAAAAAAAAAAAAAAAAAAAAAAAA";
    await mount(`/conservatory/scan/${signed}`);
    expect(byTestId("vendor-scan-resolved")).toBeNull();
    expect(byTestId("synthetic-demo-banner")).toBeNull();
    const urls = fetchSpy.mock.calls.map((call) => String((call as unknown[])[0]));
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      expect(url).toBe(`https://calyx.example.test/api/conservatory/resolve/${encodeURIComponent(signed)}`);
    }
  });

  it("offers manual entry on the live route without the demo label", async () => {
    await mount("/conservatory/scan");
    expect(byTestId("scan-entry")).not.toBeNull();
    expect(byTestId("synthetic-demo-banner")).toBeNull();
    expect(byTestId("scan-entry-verification-note")?.textContent).toMatch(/The server verifies every code/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("GrowMatch demo", () => {
  it("shows a summary with its reasons for every location, and switches profile", async () => {
    await mount("/conservatory/could-i-grow-this?demo=growmatch");
    expect(byTestId("synthetic-demo-banner")).not.toBeNull();
    expect(byTestId("growmatch-summary-loc-gh")?.textContent).toContain("Strong match");
    expect(byTestId("growmatch-summary-loc-shade")?.textContent).toContain("Workable with caveats");
    expect(byTestId("growmatch-loc-win-temperature_c")?.textContent).toContain("24 °C is above the known maximum of 22 °C");
    expect(byTestId("growmatch-rules")?.textContent).toMatch(/never averaged into a pass/);
    expect(container.textContent).toMatch(/never a guarantee/);

    await choose(container.querySelector('select[aria-label="Plant requirement profile"]') as HTMLSelectElement, "unknown");
    for (const id of ["loc-gh", "loc-win", "loc-shade", "loc-tent"]) {
      expect(byTestId(`growmatch-summary-${id}`)?.textContent).toContain("Insufficient evidence");
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("opens with the profile a scanned plant hands over", async () => {
    await mount("/conservatory/could-i-grow-this?demo=growmatch&profile=disputed");
    expect((container.querySelector('select[aria-label="Plant requirement profile"]') as HTMLSelectElement).value).toBe("disputed");
    expect(byTestId("growmatch-loc-gh-temperature_c")?.getAttribute("data-outcome")).toBe("conflicting");
  });

  it("is linked from the live comparison page", async () => {
    await mount("/conservatory/could-i-grow-this");
    expect(byTestId("growmatch-demo-link")?.querySelector("a")?.getAttribute("href")).toBe("/conservatory/could-i-grow-this?demo=growmatch");
    expect(byTestId("growmatch-demo")).toBeNull();
  });
});
