// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ session: null }) }));
vi.mock("@/features/homepage-recovery/FeaturedGenusExperience", () => ({
  default: () => { throw new Error("gallery failed"); },
}));
vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { default: AppLayout } = await import("@/components/AppLayout");

let root: ReturnType<typeof createRoot> | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; vi.restoreAllMocks(); });

it("keeps the featured genus and its evidence links when the gallery fails", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const container = document.createElement("div");
  root = createRoot(container);
  act(() => root!.render(
    <QueryClientProvider client={new QueryClient()}><MemoryRouter><AppLayout /></MemoryRouter></QueryClientProvider>,
  ));
  const section = container.querySelector('section[aria-labelledby="featured-genus-title"]');
  const genus = section?.querySelector("#featured-genus-title")?.textContent;
  const routes = Array.from(section?.querySelectorAll("a") ?? []).map((a) => a.getAttribute("href")?.split("?")[0]);
  expect(genus).toMatch(/^[A-Z][a-z]+/);
  expect(routes).toEqual(expect.arrayContaining(["/atlas-next", "/calyx", "/species", "/research", `/genus/${genus}`]));
});
