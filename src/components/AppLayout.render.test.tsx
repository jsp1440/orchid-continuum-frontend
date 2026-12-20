// @vitest-environment jsdom

/**
 * AppLayout renders the public homepage. It collapsed in production with
 * `ReferenceError: useState is not defined` — the component called useState
 * while importing only the React default, so every visitor saw the
 * RootErrorBoundary's "Something went wrong" instead of the homepage.
 *
 * Nothing caught it. The suite had four tests naming AppLayout, but all four
 * read it as *text*; none rendered it. `npm run build` is `vite build`, which
 * does not typecheck, and `tsc --noEmit` against the root tsconfig checks
 * nothing at all because that config is `"files": []` plus project references.
 *
 * This test renders the real tree, so an undefined identifier anywhere in the
 * homepage's own component surfaces as a failure here rather than in a browser.
 */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ session: null }),
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

// The homepage's sections fetch on mount. This test is about the layout
// rendering at all, so every request resolves to an empty, well-formed body:
// a section with no data must still not take the page down.
vi.stubGlobal(
  "fetch",
  vi.fn(async () => new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } })),
);

const { default: AppLayout } = await import("@/components/AppLayout");

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let queryClient: QueryClient;

function homepage() {
  return (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/"]}>
        <AppLayout />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

class ObserverStub {
  observe() {}
  disconnect() {}
  unobserve() {}
}

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", ObserverStub);
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  queryClient.clear();
  container.remove();
  vi.clearAllMocks();
});

describe("AppLayout renders the public homepage", () => {
  it("mounts without throwing", () => {
    expect(() =>
      act(() => {
        root.render(homepage());
      }),
    ).not.toThrow();
  });

  it("produces real homepage content rather than an empty tree", () => {
    act(() => {
      root.render(homepage());
    });
    expect(container.querySelector("main")).not.toBeNull();
    expect(container.textContent?.length ?? 0).toBeGreaterThan(200);
  });

  it("does not fall through to the root error boundary", () => {
    act(() => {
      root.render(homepage());
    });
    expect(container.textContent).not.toContain("Something went wrong");
    expect(container.textContent).not.toContain("The page encountered an unexpected error");
  });

  it("opens on the recovered design and keeps the public graph and app links", () => {
    act(() => {
      root.render(homepage());
    });
    const intro = container.querySelector("#what-is-the-continuum");
    expect(intro).not.toBeNull();
    expect(intro?.querySelector("h2")?.textContent).toContain("Connecting the world's orchid knowledge");
    expect(intro?.querySelector('a[href="/knowledge-graph"]')?.textContent).toBe("Explore the Graph");
    expect(intro?.querySelector('a[href="/calyx"]')?.textContent).toBe("Meet Calyx");

    const opening = container.querySelector("main h1");
    expect(opening?.textContent).toContain("Discover the hidden relationships");
    expect(container.querySelectorAll("main h1")).toHaveLength(1);
    expect(container.querySelectorAll("#featured-genus")).toHaveLength(1);
    expect(container.querySelector("#living-atlas")).not.toBeNull();
    expect(container.querySelector(".recovery-preview-label")).toBeNull();

    const links = Array.from(intro!.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(links).toEqual(expect.arrayContaining(["/species", "/atlas", "/calyx", "/lexicon"]));
  });
});
