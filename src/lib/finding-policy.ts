import { createHash } from "node:crypto";

export const severities = [
  "Critical",
  "High",
  "Medium",
  "Low",
  "Informational",
] as const;
export const classifications = [
  "Observation",
  "Hypothesis",
  "Supported Finding",
  "Inconclusive",
  "Technically Verified Vulnerability",
] as const;
export const reviewStates = [
  "Pending Review",
  "Confirmed",
  "Inconclusive",
  "False Positive",
] as const;
export const resolutionStates = [
  "Open",
  "In Progress",
  "Resolved",
  "Risk Accepted",
] as const;
export type ReviewState = (typeof reviewStates)[number];
export type ResolutionState = (typeof resolutionStates)[number];
const reviewTransitions: Record<ReviewState, ReviewState[]> = {
  "Pending Review": ["Confirmed", "Inconclusive", "False Positive"],
  Confirmed: ["Inconclusive", "False Positive", "Pending Review"],
  Inconclusive: ["Pending Review", "Confirmed", "False Positive"],
  "False Positive": ["Pending Review"],
};
const resolutionTransitions: Record<ResolutionState, ResolutionState[]> = {
  Open: ["In Progress", "Resolved", "Risk Accepted"],
  "In Progress": ["Open", "Resolved", "Risk Accepted"],
  Resolved: ["Open"],
  "Risk Accepted": ["Open", "In Progress"],
};
export function canReview(from: string, to: ReviewState) {
  return (
    from !== to && (reviewTransitions[from as ReviewState] ?? []).includes(to)
  );
}
export function canResolve(from: string, to: ResolutionState) {
  return (
    from !== to &&
    (resolutionTransitions[from as ResolutionState] ?? []).includes(to)
  );
}
export function findingFingerprint(value: {
  organizationId: string;
  assetId: string;
  location: string;
  ruleId: string;
  context: string;
}) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        value.organizationId,
        value.assetId,
        value.location,
        value.ruleId,
        value.context,
      ]),
    )
    .digest("hex");
}
export function evidenceIntegrity(content: string, expected: string | null) {
  if (!expected) return "unavailable" as const;
  return createHash("sha256").update(content).digest("hex") === expected
    ? ("valid" as const)
    : ("mismatch" as const);
}
const severityRank: Record<string, number> = {
  Critical: 5,
  High: 4,
  Medium: 3,
  Low: 2,
  Informational: 1,
};
const criticalityRank: Record<string, number> = {
  Critical: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};
export function comparePriority(
  a: { severity: string; criticality: string },
  b: { severity: string; criticality: string },
) {
  return (
    (severityRank[b.severity] ?? 0) - (severityRank[a.severity] ?? 0) ||
    (criticalityRank[b.criticality] ?? 0) -
      (criticalityRank[a.criticality] ?? 0)
  );
}
export function csvCell(value: unknown) {
  const raw = String(value ?? "");
  const safe = /^[\s]*[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}
