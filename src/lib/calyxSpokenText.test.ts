import { describe, expect, it } from "vitest";

import { calyxSpokenText, splitForSpeech } from "./calyxSpokenText";

describe("calyxSpokenText", () => {
  it("keeps every sentence, uncertainty included, and says where the links are", () => {
    const written = [
      "I cannot establish the answer from an unreviewed source.",
      "Aerial roots of a stub: the velamen — https://doi.org/10.1007/s00442-012-2575-6\nSummary unavailable; inspect original source.",
      "It is **not reviewed**. See [the paper](https://example.org/a_(b)).",
    ].join("\n\n");
    expect(calyxSpokenText(written)).toBe(
      [
        "I cannot establish the answer from an unreviewed source.",
        "Aerial roots of a stub: the velamen.",
        "Summary unavailable; inspect original source.",
        "It is not reviewed. See the paper.",
        "The source links are on the screen.",
      ].join("\n"),
    );
  });

  it("never reads a chart or map block, whose points are coordinates", () => {
    const spoken = calyxSpokenText('Here it is.\n```calyx-map\n{"points":[{"lat":1.25,"lon":2.5}]}\n```');
    expect(spoken).toBe("Here it is.\nThere is also a figure on the screen.");
    expect(calyxSpokenText('Cut off.\n```calyx-map\n{"points":[{"lat":1.25')).not.toContain("1.25");
  });

  it("says aloud that a quotation leaves sentences out", () => {
    expect(calyxSpokenText("One. [...] Two.")).toBe("One. Some sentences are left out here. Two.");
    expect(calyxSpokenText("One. […] Two.")).toBe("One. Some sentences are left out here. Two.");
  });

  it("drops markup but not a name with an underscore or a times sign", () => {
    expect(calyxSpokenText("## Heading\n- *Laelia anceps* and <i>Vanda</i>\n1 * 2 is snake_case_name")).toBe(
      "Heading.\nLaelia anceps and Vanda.\n1 * 2 is snake_case_name.",
    );
  });

  it("says nothing for an empty reply", () => {
    expect(calyxSpokenText(" \n ")).toBe("");
  });
});

describe("splitForSpeech", () => {
  it("splits at sentences and never loses or cuts a word", () => {
    const long = `First sentence. Then ${"many words, ".repeat(60)}end. Not reviewed.`;
    const chunks = splitForSpeech(long);
    expect(chunks[0]).toBe("First sentence.");
    expect(chunks[chunks.length - 1]).toBe("Not reviewed.");
    expect(chunks.every((chunk) => chunk.length <= 200)).toBe(true);
    expect(chunks.join(" ").split(/\s+/)).toEqual(long.split(/\s+/));
  });
});
