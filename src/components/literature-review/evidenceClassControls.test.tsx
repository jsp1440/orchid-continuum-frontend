// @vitest-environment jsdom
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/backendConfig", () => ({ CALYX_BACKEND_BASE_URL: "https://calyx.test" }));
vi.mock("@/components/orchid/PageShell", () => ({
  default: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

import LiteratureReviewCard from "@/pages/LiteratureReviewCard";
import LiteratureCuration from "@/pages/LiteratureCuration";
import { EVIDENCE_CLASSES, REVIEWER_TOKEN_STORAGE_KEY, normaliseItem } from "@/lib/literatureReviewApi";

const DOI = "10.0000/synthetic.1";
const CARD = {
  item_id: "card:f-1",
  kind: "card",
  item_version: 2,
  doi: DOI,
  paper_title: "A synthetic paper",
  citation: "Author A (2020)",
  topic: "mycorrhiza",
  input_note: null,
  paper_item_id: `paper:${DOI}`,
  claim: "Synthetic claim about germination.",
  orchid_name: null,
  evidence_quote: null,
  source_locator: null,
  evidence_type: "experimental",
  evidence_class: {
    value: "demonstrated_effect_candidate",
    basis: "R2 candidate call on an experimental answer",
    assigned_by: "machine: extraction_repairs.stage_evidence_class at card load, not reviewed",
  },
};
const RECEIPT = { submission_id: "s-9", item_id: "card:f-1", item_version: 2, doi: DOI, submitted_at: "2026-12-09T00:00:00Z" };

type Handler = (url: string, init: RequestInit) => { status: number; body: unknown } | undefined;
let calls: Array<{ url: string; init: RequestInit }> = [];

function stubFetch(handler: Handler) {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url, init });
      const hit = handler(url, init) ?? { status: 404, body: { detail: { code: "NOT_FOUND", message: "x" } } };
      return new Response(JSON.stringify(hit.body), { status: hit.status });
    }),
  );
}

function at(path: string, routePath: string, element: ReactNode) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={routePath} element={element} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});
afterEach(() => cleanup());

describe("evidence class vocabulary", () => {
  it("is the canonical ten classes in contract order", () => {
    expect(EVIDENCE_CLASSES).toEqual([
      "observational_association",
      "experimental_evidence",
      "demonstrated_effect_candidate",
      "demonstrated_causal_effect",
      "hypothesis",
      "proposed_mechanism",
      "author_interpretation",
      "ai_generated_inference",
      "cited_prior_work",
      "method",
    ]);
  });

  it("keeps a card without a class unclassified rather than guessing", () => {
    const item = normaliseItem({ ...CARD, evidence_class: null });
    expect(item.kind === "card" && item.evidence_class).toBeNull();
  });
});

describe("card review: evidence class", () => {
  beforeEach(() => {
    localStorage.setItem(REVIEWER_TOKEN_STORAGE_KEY, "tok-synthetic");
    stubFetch((url, init) => {
      if (url.includes("/items/")) return { status: 200, body: CARD };
      if (url.endsWith("/submissions")) return { status: 201, body: RECEIPT };
      if (url.includes("/drafts/")) return init.method === "PUT" ? { status: 200, body: {} } : { status: 404, body: {} };
      if (url.endsWith("/me")) return { status: 200, body: {} };
      return undefined;
    });
  });

  it("shows the machine class as not reviewed", async () => {
    at("/review/card/card%3Af-1", "/review/card/:itemId", <LiteratureReviewCard />);
    const cell = await screen.findByTestId("card-evidence-class");
    expect(cell.textContent).toContain("Demonstrated effect (candidate for review)");
    expect(cell.textContent).toContain("machine-assigned, not reviewed");
    expect(cell.textContent).toContain("R2 candidate call on an experimental answer");
  });

  it("requires a different class and a reason, then sends the proposal with the card's class as from_class", async () => {
    at("/review/card/card%3Af-1", "/review/card/:itemId", <LiteratureReviewCard />);
    await screen.findByText("Synthetic claim about germination.");
    fireEvent.click(screen.getByLabelText("Partly supported"));
    fireEvent.click(screen.getByLabelText("Evidence class"));
    const box = screen.getByTestId("evidence-class-correction");
    const select = within(box).getByLabelText("Class") as HTMLSelectElement;
    const current = Array.from(select.options).find((o) => o.value === "demonstrated_effect_candidate");
    expect(current?.disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Submit this review" }));
    expect(await within(box).findByText(/Choose the evidence class/)).toBeTruthy();
    fireEvent.change(select, { target: { value: "experimental_evidence" } });
    fireEvent.change(within(box).getByLabelText("Why (required)"), { target: { value: "short" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit this review" }));
    expect(await within(box).findByText(/at least 10 characters/)).toBeTruthy();
    expect(calls.filter((c) => c.url.endsWith("/submissions"))).toHaveLength(0);

    fireEvent.change(within(box).getByLabelText("Why (required)"), {
      target: { value: "There is no control group, so this is not a demonstrated effect." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit this review" }));
    await waitFor(() => expect(calls.filter((c) => c.url.endsWith("/submissions"))).toHaveLength(1));
    const body = JSON.parse(String(calls.find((c) => c.url.endsWith("/submissions"))!.init.body));
    expect(body.corrections).toContain("evidence_class");
    expect(body.evidence_class_correction).toEqual({
      from_class: "demonstrated_effect_candidate",
      to_class: "experimental_evidence",
      reason: "There is no control group, so this is not a demonstrated effect.",
    });
  });
});

describe("curation: evidence class", () => {
  const queue = {
    principal_id: "owner",
    items: [
      {
        item: CARD,
        current_item_version: 2,
        submissions: [
          {
            submission_id: "s-1",
            reviewer: { reviewer_id: "rv-1", name: "Reviewer A", email: "reviewer-a@example.org" },
            item_version: 2,
            submitted_at: "2026-12-09T01:00:00Z",
            verdict: "partly_supported",
            corrections: ["evidence_class"],
            evidence_class_correction: {
              from: "demonstrated_effect_candidate",
              to: "experimental_evidence",
              reason: "No control group in the design.",
              kind: "reviewer_proposal",
            },
            verification: null,
          },
        ],
        agreement: { versions: [] },
        decisions: [
          {
            decision_id: "d-1",
            item_version: 2,
            decision: "modify",
            note: "",
            evidence_class: "experimental_evidence",
            evidence_class_reason: "Agrees with the reviewer: no control group.",
            curator_principal: "owner",
            submission_ids: ["s-1"],
            decided_at: "2026-12-09T02:00:00Z",
          },
        ],
        latest_decision: {
          decision_id: "d-1",
          item_version: 2,
          decision: "modify",
          note: "",
          evidence_class: "experimental_evidence",
          evidence_class_reason: "Agrees with the reviewer: no control group.",
          curator_principal: "owner",
          submission_ids: ["s-1"],
          decided_at: "2026-12-09T02:00:00Z",
        },
      },
    ],
  };

  function render_() {
    stubFetch((url) => {
      if (url.includes("/curation/queue")) return { status: 200, body: queue };
      if (url.includes("/curation/reviewers")) return { status: 200, body: { thresholds: { paper_reviews: 3, claim_reviews: 10 }, reviewers: [] } };
      if (url.includes("/curation/decisions")) return { status: 201, body: {} };
      return undefined;
    });
    const check = vi.fn(async () => ({ authenticated: true, status: "ok", owner: "owner", token: "cookie", expires_at: null, allowedActions: {} }));
    at("/curation/literature", "/curation/literature", <LiteratureCuration checkSession={check as never} />);
  }

  it("shows the machine class, the reviewer proposal, the accepted class and the full revision history", async () => {
    render_();
    await screen.findAllByTestId("curation-submission");
    expect(screen.getByTestId("queue-card-class").textContent).toContain("Demonstrated effect (candidate for review) (not reviewed");
    const proposal = screen.getByTestId("class-proposal").textContent ?? "";
    expect(proposal).toContain("reviewer proposal, not a decision");
    expect(proposal).toContain("Demonstrated effect (candidate for review) → Experimental evidence");
    expect(proposal).toContain("No control group in the design.");
    expect(document.body.textContent).toContain("accepted class: Experimental evidence");
    const history = screen.getByTestId("revision-history");
    const rows = within(history).getAllByRole("listitem").map((li) => li.textContent ?? "");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("Review by Reviewer A on version 2");
    expect(rows[0]).toContain("proposed class Experimental evidence");
    expect(rows[1]).toContain("Decision Modify by owner on version 2");
    expect(rows[1]).toContain("Agrees with the reviewer: no control group.");
  });

  it("offers a class only with accept or modify, requires its reason, and sends both", async () => {
    render_();
    await screen.findAllByTestId("curation-submission");
    expect(screen.queryByTestId("decision-evidence-class")).toBeNull();
    fireEvent.click(screen.getByLabelText("Defer"));
    expect(screen.queryByTestId("decision-evidence-class")).toBeNull();
    fireEvent.click(screen.getByLabelText("Modify"));
    const box = screen.getByTestId("decision-evidence-class");
    fireEvent.change(within(box).getByLabelText(/Accepted evidence class/), { target: { value: "experimental_evidence" } });
    const record = screen.getByRole("button", { name: "Record decision" }) as HTMLButtonElement;
    expect(record.disabled).toBe(true);
    fireEvent.change(within(box).getByPlaceholderText(/Reason for the class/), { target: { value: "No control group in the design." } });
    expect(record.disabled).toBe(false);
    fireEvent.click(record);
    await waitFor(() => expect(calls.some((c) => c.url.includes("/curation/decisions"))).toBe(true));
    const body = JSON.parse(String(calls.find((c) => c.url.includes("/curation/decisions"))!.init.body));
    expect(body).toMatchObject({
      item_id: "card:f-1",
      item_version: 2,
      decision: "modify",
      evidence_class: "experimental_evidence",
      evidence_class_reason: "No control group in the design.",
      submission_ids: ["s-1"],
    });
  });
});
