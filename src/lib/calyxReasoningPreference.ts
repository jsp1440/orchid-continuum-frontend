export type CalyxReasoningAccess =
  | { state: "source_only"; detail: string }
  | { state: "checking"; detail: string }
  | { state: "held"; detail: string }
  | { state: "eligible"; detail: string };

export const SOURCE_ONLY_ACCESS: CalyxReasoningAccess = {
  state: "source_only", detail: "Source-only reasoning is selected. No generative answer is requested.",
};

export function inspectCalyxReasoningAccess(value: unknown): CalyxReasoningAccess {
  const held = (detail: string): CalyxReasoningAccess => ({ state: "held", detail });
  if (!value || typeof value !== "object") return held("AI-assisted availability is unknown; source-only remains selected.");
  const envelope = value as Record<string, unknown>;
  const decision = envelope.decision;
  if (!decision || typeof decision !== "object") return held("AI-assisted availability is unknown; source-only remains selected.");
  const d = decision as Record<string, unknown>;
  if (d.policy_version !== "calyx-access-economics/v1" || d.tier !== "privileged")
    return held("AI-assisted reasoning requires confirmed owner entitlement; source-only remains selected.");
  if (d.generative_provider_configured !== true)
    return held("The server does not report a configured generative provider; source-only remains selected.");
  if (d.generative_allowed !== true || d.provider_class !== "generative" || d.generative_requested !== true)
    return held("The server did not permit AI-assisted reasoning; source-only remains selected.");
  if (!Array.isArray(d.reserved) || d.reserved.length !== 0 || d.public_budget_isolation !== true || d.development_budget_governor_charged !== false)
    return held("The server did not supply a safe non-spending entitlement preview; source-only remains selected.");
  const ledger = d.ledger;
  if (!ledger || typeof ledger !== "object" || (ledger as Record<string, unknown>).status !== "ok")
    return held("The server budget ledger could not be verified; source-only remains selected.");
  if (!d.ceiling || typeof d.ceiling !== "object") return held("The server did not report its budget ceiling; source-only remains selected.");
  const ceiling = d.ceiling as Record<string, unknown>;
  const remaining = ceiling.remaining_today;
  const daily = ceiling.daily_turns;
  const used = ceiling.used_today;
  const validNumber = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && Number.isSafeInteger(v) && v >= 0;
  if (daily === null && remaining === null && used === null) {
    return { state: "eligible", detail: "AI-assisted reasoning requested for the next reply only. No daily ceiling or monetary price was reported. A generative response may use credits; the server checks eligibility again when you send." };
  }
  if (!validNumber(daily) || !validNumber(remaining) || !validNumber(used) || remaining !== Math.max(0, daily - used) || remaining === 0)
    return held("The server budget ceiling is exhausted or unverified; source-only remains selected.");
  return { state: "eligible", detail: `AI-assisted reasoning requested for the next reply only. Server reports ${remaining} of ${daily} daily turns remaining; monetary price not reported. Eligibility is checked again on Send.` };
}

export function nextCalyxGenerativeMode(access: CalyxReasoningAccess): "auto" | "never" {
  return access.state === "eligible" ? "auto" : "never";
}

export function calyxReplyReasoningOutcome(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object") return null;
  const access = (metadata as Record<string, unknown>).access_policy;
  if (!access || typeof access !== "object") return null;
  switch ((access as Record<string, unknown>).provider_outcome) {
    case "generative": return "Server-reported AI-assisted reply";
    case "deterministic": return "Server-reported source-only reply";
    case "deterministic_fallback_after_provider_error": return "Server-reported fallback to source-only after a provider error";
    default: return null;
  }
}
