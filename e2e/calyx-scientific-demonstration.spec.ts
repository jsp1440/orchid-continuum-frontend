import { expect, test, type Page } from "@playwright/test";

/**
 * The scientific demonstration, in a real browser.
 *
 * The question is the one the product is meant to be able to take seriously:
 *
 *   "Which traits distinguish cool-growing Phalaenopsis from warm-growing
 *    Phalaenopsis?"
 *
 * Every surface this exercises was already built and mounted — synthesis,
 * supporting and contradicting evidence, gaps, governance. None of it had
 * browser evidence, because the reference backend modelled no Calyx endpoint,
 * so the whole path could only ever be reasoned about from source.
 *
 * WHAT THIS PROVES: that a governed mission renders as a governed mission —
 * conclusions kept apart from evidence, evidence against the conclusion shown
 * beside evidence for it, gaps stated, and publication never automatic.
 *
 * WHAT THIS DOES NOT PROVE: anything whatsoever about Phalaenopsis. The
 * reference backend's corpus is invented fixture material, labelled as such at
 * its definition. A passing run here is evidence about the frontend, never
 * about the Continuum's science, and never about the deployed Brain.
 *
 * The second question matters as much as the first. A demonstration that only
 * shows the answering case cannot show that the product declines to answer,
 * and declining is the behaviour most easily lost.
 */

test.describe.configure({ mode: "serial" });

let page: Page;

const DEMONSTRATION_QUESTION =
  "Which traits distinguish cool-growing Phalaenopsis from warm-growing Phalaenopsis?";
const UNANSWERABLE_QUESTION = "What colour is the moon made of?";

function minimalPdf(text: string) {
  const stream = `BT /F1 12 Tf 72 720 Td (${text.replace(/[\\()]/g, "\\$&")}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return pdf;
}

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await page.route("**/*", (route) => {
    const host = new URL(route.request().url()).hostname;
    return host === "127.0.0.1" || host === "localhost" ? route.continue() : route.abort();
  });
  page.on("pageerror", (error) => console.error(`[pageerror] ${error.message}`));
});

test.afterAll(async () => {
  await page?.close();
});

async function ask(question: string, options: { freshThread?: boolean } = {}) {
  if (options.freshThread) {
    // The workspace resumes its last thread from storage. For the abstention
    // case that would leave the previous mission on the page, and the
    // assertions that nothing leaked between them would be meaningless.
    //
    // Storage is cleared from a static same-origin file, not from the
    // workspace: a workspace still restoring its thread writes the thread id
    // back once the restore resolves, which intermittently undid the clear
    // and put both missions in one thread.
    await page.goto("/robots.txt", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => window.localStorage.clear());
  }
  await page.goto("/speak-with-calyx", { waitUntil: "domcontentloaded" });
  const input = page.locator("#calyx-message");
  await expect(input).toBeVisible({ timeout: 20_000 });
  await input.fill(question);
  await page.getByRole("button", { name: /^send$/i }).click();
  // The mission renders inside a collapsed <details> labelled "Research
  // details", so the synthesis exists in the DOM but is not visible until the
  // reader opens it. Open it, the way a reader would.
  const disclosure = page.getByRole("group").filter({ hasText: /Research details · mission/ }).last();
  await expect(disclosure).toBeAttached({ timeout: 30_000 });
  await disclosure.getByText(/Research details · mission/).click();
  await expect(page.getByTestId("scientific-synthesis")).toBeVisible({ timeout: 15_000 });
}

/* ----------------------------------------------------------------- 1 ----- */

test("1. the demonstration question returns a bounded conclusion, not an assertion", async () => {
  await ask(DEMONSTRATION_QUESTION);

  // The conclusion is the Brain's interpretation, and is rendered as its own
  // kind of claim rather than as another evidence record.
  // The conclusion is the Brain's interpretation, and is rendered as its own
  // kind of claim rather than as another evidence record.
  await expect(page.getByTestId("scientific-synthesis")).toBeVisible();
  const body = await page.locator("body").innerText();
  expect(body).toContain("cool-growing accessions are associated with lower recorded night temperatures");

  // Confidence is shown as reported, not rescaled or invented.
  expect(body).toContain("0.42");
});

/* ----------------------------------------------------------------- 2 ----- */

test("2. evidence against the conclusion is shown beside evidence for it", async () => {
  // The property that separates a synthesis from a summary. A product that
  // renders only supporting evidence is not showing its work; it is agreeing
  // with itself.
  const supporting = page.getByRole("heading", { name: "Supporting evidence" });
  const contradicting = page.getByRole("heading", { name: "Contradicting evidence" });
  await expect(supporting).toBeVisible();
  await expect(contradicting).toBeVisible();

  const body = await page.locator("body").innerText();
  expect(body).toContain("no consistent difference observed");

  // And the conclusion itself says which trait the corpus does not separate,
  // rather than quietly reporting only the trait that worked.
  expect(body).toMatch(/Leaf texture is NOT separated/i);
});

/* ----------------------------------------------------------------- 3 ----- */

test("3. the gaps in the evidence are stated, not left implicit", async () => {
  const body = await page.locator("body").innerText();
  expect(body).toContain("No fixture source measures both groups under one protocol");
  expect(body).toContain("No fixture source reports provenance elevation");
});

/* ----------------------------------------------------------------- 4 ----- */

test("4. nothing is published automatically, whatever the answer was", async () => {
  const body = await page.locator("body").innerText();
  expect(body).toContain("Automatic publication: never");
  expect(body).toMatch(/Publication eligible:\s*no/i);
  expect(body).toMatch(/Review:\s*awaiting review/i);
});

/* ----------------------------------------------------------------- 5 ----- */

test("5. a question the corpus cannot answer produces no conclusion at all", async () => {
  // The case that is easiest to lose and worst to lose. Abstention has to be
  // visible as abstention — not a hedged sentence, and not an empty panel that
  // reads as though nothing was asked.
  await ask(UNANSWERABLE_QUESTION, { freshThread: true });

  const body = await page.locator("body").innerText();
  expect(body).toContain("The fixture corpus holds no record addressing this question");
  expect(body).toContain("No conclusion is offered, because none is supported");

  // No conclusion text leaked from the previous mission into this one, and no
  // confidence was manufactured for an answer that was not given.
  expect(body).not.toContain("cool-growing accessions are associated");
  expect(body).not.toContain("0.42");

  // Governance still holds on a mission that concluded nothing.
  expect(body).toContain("Automatic publication: never");
});

/* ----------------------------------------------------------------- 6 ----- */

test("6. selected PDF text can be added to a CALYX message while the paper stays visible", async () => {
  await page.goto("/robots.txt", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => window.localStorage.clear());
  await page.goto("/speak-with-calyx", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#calyx-message")).toBeVisible({ timeout: 20_000 });

  await page.locator('input[type="file"]').setInputFiles({
    name: "calyx-paper.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(minimalPdf("CALYX PDF selection proof")),
  });

  await expect(page.getByText("Extracted text · select an excerpt to ask CALYX")).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.locator("iframe[title='calyx-paper.pdf']")).toBeVisible();
  await page.locator("pre").filter({ hasText: "CALYX PDF selection proof" }).evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    element.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  });
  await page.getByRole("button", { name: "Ask CALYX about selection" }).click();
  await expect(page.locator("#calyx-message")).toHaveValue(
    '[From "calyx-paper.pdf"]\nCALYX PDF selection proof',
  );
});

/* ----------------------------------------------------------------- 7 ----- */

test("7. an HTML file named .pdf is never opened as a page inside CALYX", async () => {
  const hostile = "<!doctype html><script>parent.document.documentElement.dataset.ran = 'yes'</script>";
  for (const mimeType of ["text/html", "application/pdf", ""]) {
    await page.goto("/speak-with-calyx", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#calyx-message")).toBeVisible({ timeout: 20_000 });
    await page.locator('input[type="file"]').setInputFiles({
      name: "disguised.pdf",
      mimeType,
      buffer: Buffer.from(hostile),
    });
    await expect(page.getByText("disguised.pdf").first()).toBeVisible();
    await page.waitForTimeout(1_000);
    await expect(page.locator("iframe[title='disguised.pdf']")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.dataset.ran ?? "no")).toBe("no");
  }
});
