export type Role = "OWNER" | "ADMIN" | "ANALYST" | "VIEWER";
export type Permission =
  | "organization.manage"
  | "members.manage"
  | "assets.write"
  | "assessments.create"
  | "assessments.update"
  | "assessment_runs.approve"
  | "agents.configure"
  | "findings.write"
  | "reports.write"
  | "connectors.write"
  | "jobs.create"
  | "audit.read";

const grants: Record<Role, readonly Permission[]> = {
  OWNER: [
    "organization.manage",
    "members.manage",
    "assets.write",
    "assessments.create",
    "assessments.update",
    "assessment_runs.approve",
    "agents.configure",
    "findings.write",
    "reports.write",
    "connectors.write",
    "jobs.create",
    "audit.read",
  ],
  ADMIN: [
    "members.manage",
    "assets.write",
    "assessments.create",
    "assessments.update",
    "assessment_runs.approve",
    "agents.configure",
    "findings.write",
    "reports.write",
    "connectors.write",
    "jobs.create",
    "audit.read",
  ],
  ANALYST: [
    "assets.write",
    "assessments.create",
    "findings.write",
    "reports.write",
    "jobs.create",
  ],
  VIEWER: [],
};

export function can(role: Role, permission: Permission) {
  return grants[role].includes(permission);
}

export function canManageRole(actor: Role, target: Role, next?: Role) {
  if (actor === "OWNER") return true;
  if (actor !== "ADMIN") return false;
  return (
    (target === "ANALYST" || target === "VIEWER") &&
    (!next || next === "ANALYST" || next === "VIEWER")
  );
}
