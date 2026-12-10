import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
export const organizations = pgTable("organizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  logoUrl: text("logo_url"),
  description: text("description"),
  createdBy: text("created_by")
    .notNull()
    .references(() => user.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("memberships_org_user_idx").on(t.organizationId, t.userId),
    index("memberships_user_idx").on(t.userId),
  ],
);
export const invitations = pgTable(
  "invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at").notNull(),
    acceptedAt: timestamp("accepted_at"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("invitations_org_idx").on(t.organizationId)],
);
export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    resource: text("resource").notNull(),
    resourceId: text("resource_id").notNull(),
    result: text("result").notNull().default("success"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("audit_org_time_idx").on(t.organizationId, t.createdAt)],
);
export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    activeOrganizationId: uuid("active_organization_id").references(
      () => organizations.id,
      { onDelete: "set null" },
    ),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);
export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);
export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const assets = pgTable(
  "assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    name: text("name").notNull(),
    type: text("type").notNull(),
    identifier: text("identifier").notNull(),
    description: text("description").notNull().default(""),
    environment: text("environment").notNull(),
    criticality: text("criticality").notNull(),
    status: text("status").notNull().default("Pending"),
    tags: text("tags").array().notNull().default([]),
    archivedAt: timestamp("archived_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("assets_owner_idx").on(t.ownerId),
    index("assets_org_idx").on(t.organizationId),
    uniqueIndex("assets_org_id_idx").on(t.organizationId, t.id),
    uniqueIndex("assets_org_type_identifier_idx").on(
      t.organizationId,
      t.type,
      t.identifier,
    ),
  ],
);
export const assessments = pgTable(
  "assessments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    status: text("status").notNull().default("Planned"),
    progress: integer("progress").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("assessments_owner_idx").on(t.ownerId),
    index("assessments_org_idx").on(t.organizationId),
    uniqueIndex("assessments_org_id_idx").on(t.organizationId, t.id),
    foreignKey({
      name: "assessments_org_asset_fk",
      columns: [t.organizationId, t.assetId],
      foreignColumns: [assets.organizationId, assets.id],
    }),
  ],
);
export const findings = pgTable(
  "findings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    assessmentId: uuid("assessment_id").references(() => assessments.id, {
      onDelete: "set null",
    }),
    runId: uuid("run_id"),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    severity: text("severity").notNull(),
    status: text("status").notNull().default("Open"),
    evidence: text("evidence"),
    description: text("description").notNull().default(""),
    category: text("category").notNull().default("Uncategorized"),
    location: text("location").notNull().default(""),
    ruleId: text("rule_id").notNull().default(""),
    impact: text("impact").notNull().default(""),
    severityRationale: text("severity_rationale")
      .notNull()
      .default("Not yet assessed"),
    assigneeId: text("assignee_id").references(() => user.id),
    confidence: text("confidence").notNull().default("low"),
    evidenceIds: uuid("evidence_ids").array().notNull().default([]),
    origin: text("origin").notNull().default("manual"),
    recommendation: text("recommendation").notNull().default(""),
    reviewState: text("review_state").notNull().default("Pending Review"),
    classification: text("classification").notNull().default("Observation"),
    fingerprint: text("fingerprint"),
    occurrenceCount: integer("occurrence_count").notNull().default(1),
    firstObservedAt: timestamp("first_observed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastObservedAt: timestamp("last_observed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolutionVerifiedAt: timestamp("resolution_verified_at", {
      withTimezone: true,
    }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("findings_owner_idx").on(t.ownerId),
    index("findings_org_idx").on(t.organizationId),
    uniqueIndex("findings_org_id_idx").on(t.organizationId, t.id),
    uniqueIndex("findings_org_fingerprint_idx").on(
      t.organizationId,
      t.fingerprint,
    ),
    foreignKey({
      name: "findings_org_asset_fk",
      columns: [t.organizationId, t.assetId],
      foreignColumns: [assets.organizationId, assets.id],
    }),
    foreignKey({
      name: "findings_org_assessment_fk",
      columns: [t.organizationId, t.assessmentId],
      foreignColumns: [assessments.organizationId, assessments.id],
    }),
    foreignKey({
      name: "findings_org_run_fk",
      columns: [t.organizationId, t.runId],
      foreignColumns: [assessmentRuns.organizationId, assessmentRuns.id],
    }),
  ],
);
export const findingHistory = pgTable(
  "finding_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    findingId: uuid("finding_id").notNull(),
    actorId: text("actor_id").references(() => user.id),
    runId: uuid("run_id"),
    event: text("event").notNull(),
    fromValue: text("from_value"),
    toValue: text("to_value"),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("finding_history_org_finding_idx").on(
      t.organizationId,
      t.findingId,
      t.createdAt,
    ),
    foreignKey({
      name: "finding_history_org_finding_fk",
      columns: [t.organizationId, t.findingId],
      foreignColumns: [findings.organizationId, findings.id],
    }),
    foreignKey({
      name: "finding_history_org_run_fk",
      columns: [t.organizationId, t.runId],
      foreignColumns: [assessmentRuns.organizationId, assessmentRuns.id],
    }),
  ],
);
export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    assessmentId: uuid("assessment_id"),
    name: text("name").notNull(),
    type: text("type").notNull().default("Executive"),
    status: text("status").notNull().default("Draft"),
    content: text("content"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("reports_owner_idx").on(t.ownerId),
    index("reports_org_idx").on(t.organizationId),
    uniqueIndex("reports_org_id_idx").on(t.organizationId, t.id),
    foreignKey({
      name: "reports_org_assessment_fk",
      columns: [t.organizationId, t.assessmentId],
      foreignColumns: [assessments.organizationId, assessments.id],
    }),
  ],
);
export const reportVersions = pgTable(
  "report_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    reportId: uuid("report_id").notNull(),
    assessmentId: uuid("assessment_id").notNull(),
    version: integer("version").notNull(),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id),
    language: text("language").notNull(),
    type: text("type").notNull(),
    snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
    contentHash: text("content_hash").notNull(),
    configuration: jsonb("configuration")
      .$type<Record<string, unknown>>()
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("report_versions_org_report_version_idx").on(
      t.organizationId,
      t.reportId,
      t.version,
    ),
    uniqueIndex("report_versions_org_id_idx").on(t.organizationId, t.id),
    foreignKey({
      name: "report_versions_org_report_fk",
      columns: [t.organizationId, t.reportId],
      foreignColumns: [reports.organizationId, reports.id],
    }),
    foreignKey({
      name: "report_versions_org_assessment_fk",
      columns: [t.organizationId, t.assessmentId],
      foreignColumns: [assessments.organizationId, assessments.id],
    }),
  ],
);
export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    kind: text("kind").notNull(),
    status: text("status").notNull().default("queued"),
    input: jsonb("input").$type<Record<string, string>>().notNull(),
    result: jsonb("result").$type<Record<string, string>>(),
    error: text("error"),
    attempts: integer("attempts").notNull().default(0),
    leaseOwner: text("lease_owner"),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
    heartbeatAt: timestamp("heartbeat_at", { withTimezone: true }),
    leaseEpoch: integer("lease_epoch").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("jobs_status_idx").on(t.status),
    index("jobs_owner_idx").on(t.ownerId),
    index("jobs_org_idx").on(t.organizationId),
    uniqueIndex("jobs_org_id_idx").on(t.organizationId, t.id),
  ],
);
export const connectors = pgTable(
  "connectors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    name: text("name").notNull(),
    baseUrl: text("base_url").notNull(),
    status: text("status").notNull().default("disabled"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("connectors_owner_idx").on(t.ownerId),
    index("connectors_org_idx").on(t.organizationId),
  ],
);

// MAS2-003: every run artifact is scoped to its organization.
export const assessmentRuns = pgTable(
  "assessment_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    assessmentId: uuid("assessment_id").notNull(),
    requestedBy: text("requested_by")
      .notNull()
      .references(() => user.id),
    objective: text("objective").notNull(),
    mode: text("mode").notNull().default("evidence_only"),
    scopeUrl: text("scope_url"),
    requestedCapabilities: text("requested_capabilities")
      .array()
      .notNull()
      .default([]),
    declaredAuthorization: boolean("declared_authorization")
      .notNull()
      .default(false),
    requestedMaxRequests: integer("requested_max_requests")
      .notNull()
      .default(2),
    aiDataAuthorizationAt: timestamp("ai_data_authorization_at", {
      withTimezone: true,
    }),
    aiDataAuthorizationBy: text("ai_data_authorization_by").references(
      () => user.id,
    ),
    agentConfigSnapshot: jsonb("agent_config_snapshot"),
    status: text("status").notNull().default("DRAFT"),
    provider: text("provider").notNull().default("mock"),
    planVersion: integer("plan_version").notNull().default(0),
    jobId: uuid("job_id"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("assessment_runs_org_idx").on(t.organizationId),
    uniqueIndex("assessment_runs_org_id_idx").on(t.organizationId, t.id),
    foreignKey({
      name: "assessment_runs_org_assessment_fk",
      columns: [t.organizationId, t.assessmentId],
      foreignColumns: [assessments.organizationId, assessments.id],
    }),
    foreignKey({
      name: "assessment_runs_org_job_fk",
      columns: [t.organizationId, t.jobId],
      foreignColumns: [jobs.organizationId, jobs.id],
    }),
  ],
);

export const assessmentPlans = pgTable(
  "assessment_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    runId: uuid("run_id").notNull(),
    version: integer("version").notNull(),
    content: jsonb("content").notNull(),
    hash: text("hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("assessment_plans_run_version_idx").on(t.runId, t.version),
    uniqueIndex("assessment_plans_org_run_id_idx").on(
      t.organizationId,
      t.runId,
      t.id,
    ),
    foreignKey({
      name: "assessment_plans_org_run_fk",
      columns: [t.organizationId, t.runId],
      foreignColumns: [assessmentRuns.organizationId, assessmentRuns.id],
    }),
  ],
);
export const planApprovals = pgTable(
  "plan_approvals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    planId: uuid("plan_id")
      .notNull()
      .references(() => assessmentPlans.id),
    runId: uuid("run_id").notNull(),
    planHash: text("plan_hash").notNull(),
    decision: text("decision").notNull(),
    approvedBy: text("approved_by")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "plan_approvals_org_run_fk",
      columns: [t.organizationId, t.runId],
      foreignColumns: [assessmentRuns.organizationId, assessmentRuns.id],
    }),
    foreignKey({
      name: "plan_approvals_org_plan_fk",
      columns: [t.organizationId, t.runId, t.planId],
      foreignColumns: [
        assessmentPlans.organizationId,
        assessmentPlans.runId,
        assessmentPlans.id,
      ],
    }),
  ],
);
export const agentRuns = pgTable(
  "agent_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    runId: uuid("run_id").notNull(),
    agentId: text("agent_id").notNull(),
    instructionVersion: integer("instruction_version").notNull(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    status: text("status").notNull(),
    input: jsonb("input"),
    output: jsonb("output"),
    error: text("error"),
    durationMs: integer("duration_ms"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [
    index("agent_runs_org_run_idx").on(t.organizationId, t.runId),
    uniqueIndex("agent_runs_org_run_id_idx").on(
      t.organizationId,
      t.runId,
      t.id,
    ),
    foreignKey({
      name: "agent_runs_org_run_fk",
      columns: [t.organizationId, t.runId],
      foreignColumns: [assessmentRuns.organizationId, assessmentRuns.id],
    }),
  ],
);
export const agentMessages = pgTable(
  "agent_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    runId: uuid("run_id").notNull(),
    agentRunId: uuid("agent_run_id")
      .notNull()
      .references(() => agentRuns.id),
    kind: text("kind").notNull(),
    content: jsonb("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "agent_messages_org_run_fk",
      columns: [t.organizationId, t.runId],
      foreignColumns: [assessmentRuns.organizationId, assessmentRuns.id],
    }),
    foreignKey({
      name: "agent_messages_org_agent_run_fk",
      columns: [t.organizationId, t.runId, t.agentRunId],
      foreignColumns: [agentRuns.organizationId, agentRuns.runId, agentRuns.id],
    }),
  ],
);
export const evidenceRecords = pgTable(
  "evidence_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    runId: uuid("run_id").notNull(),
    submittedBy: text("submitted_by")
      .notNull()
      .references(() => user.id),
    source: text("source").notNull(),
    content: text("content").notNull(),
    assessmentId: uuid("assessment_id"),
    toolRunId: uuid("tool_run_id"),
    toolId: text("tool_id"),
    toolVersion: text("tool_version"),
    capability: text("capability"),
    target: text("target"),
    provenance: text("provenance").notNull().default("user_supplied"),
    contentHash: text("content_hash"),
    limitations: text("limitations").array().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("evidence_org_run_idx").on(t.organizationId, t.runId),
    foreignKey({
      name: "evidence_org_run_fk",
      columns: [t.organizationId, t.runId],
      foreignColumns: [assessmentRuns.organizationId, assessmentRuns.id],
    }),
    foreignKey({
      name: "evidence_org_assessment_fk",
      columns: [t.organizationId, t.assessmentId],
      foreignColumns: [assessments.organizationId, assessments.id],
    }),
    foreignKey({
      name: "evidence_org_tool_run_fk",
      columns: [t.organizationId, t.runId, t.toolRunId],
      foreignColumns: [toolRuns.organizationId, toolRuns.runId, toolRuns.id],
    }),
  ],
);
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    runId: uuid("run_id").notNull(),
    agentRunId: uuid("agent_run_id")
      .notNull()
      .references(() => agentRuns.id),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    durationMs: integer("duration_ms").notNull(),
    costStatus: text("cost_status").notNull().default("unavailable"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "ai_usage_org_run_fk",
      columns: [t.organizationId, t.runId],
      foreignColumns: [assessmentRuns.organizationId, assessmentRuns.id],
    }),
    foreignKey({
      name: "ai_usage_org_agent_run_fk",
      columns: [t.organizationId, t.runId, t.agentRunId],
      foreignColumns: [agentRuns.organizationId, agentRuns.runId, agentRuns.id],
    }),
  ],
);
export const executionEvents = pgTable(
  "execution_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    runId: uuid("run_id").notNull(),
    kind: text("kind").notNull(),
    detail: jsonb("detail").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("execution_events_org_run_idx").on(
      t.organizationId,
      t.runId,
      t.createdAt,
    ),
    foreignKey({
      name: "execution_events_org_run_fk",
      columns: [t.organizationId, t.runId],
      foreignColumns: [assessmentRuns.organizationId, assessmentRuns.id],
    }),
  ],
);
export const agentSettings = pgTable(
  "agent_settings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    agentId: text("agent_id").notNull(),
    provider: text("provider").notNull().default("mock"),
    model: text("model").notNull().default("mock-v1"),
    inheritDefault: boolean("inherit_default").notNull().default(false),
    limits: jsonb("limits").notNull().default({}),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("agent_settings_org_agent_idx").on(t.organizationId, t.agentId),
  ],
);

export const aiProviderConfigs = pgTable(
  "ai_provider_configs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    provider: text("provider").notNull(),
    encryptedKey: text("encrypted_key"),
    keyVersion: integer("key_version").notNull().default(1),
    keySuffix: text("key_suffix"),
    model: text("model").notNull(),
    enabled: boolean("enabled").notNull().default(false),
    isDefault: boolean("is_default").notNull().default(false),
    testStatus: text("test_status").notNull().default("untested"),
    testedAt: timestamp("tested_at", { withTimezone: true }),
    testedFingerprint: text("tested_fingerprint"),
    testLeaseId: uuid("test_lease_id"),
    testLeaseUntil: timestamp("test_lease_until", { withTimezone: true }),
    lastTestStartedAt: timestamp("last_test_started_at", {
      withTimezone: true,
    }),
    limits: jsonb("limits").notNull().default({}),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("ai_provider_configs_org_provider_idx").on(
      t.organizationId,
      t.provider,
    ),
  ],
);

export const aiExecutionPolicies = pgTable("ai_execution_policies", {
  organizationId: uuid("organization_id")
    .primaryKey()
    .references(() => organizations.id, { onDelete: "cascade" }),
  enabled: boolean("enabled").notNull().default(false),
  allowedProviders: text("allowed_providers").array().notNull().default([]),
  dataCategories: text("data_categories").array().notNull().default([]),
  maxCallsPerRun: integer("max_calls_per_run").notNull().default(4),
  maxInputTokensPerRun: integer("max_input_tokens_per_run"),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const executionAuthorizations = pgTable(
  "execution_authorizations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    runId: uuid("run_id").notNull(),
    assetId: uuid("asset_id").notNull(),
    assetIdentifier: text("asset_identifier").notNull(),
    scopeUrl: text("scope_url").notNull(),
    capabilities: text("capabilities").array().notNull(),
    approvedBy: text("approved_by")
      .notNull()
      .references(() => user.id),
    planVersion: integer("plan_version").notNull(),
    planHash: text("plan_hash").notNull(),
    validFrom: timestamp("valid_from", { withTimezone: true })
      .notNull()
      .defaultNow(),
    validUntil: timestamp("valid_until", { withTimezone: true }).notNull(),
    maxRequests: integer("max_requests").notNull(),
    requestsUsed: integer("requests_used").notNull().default(0),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("execution_auth_org_run_idx").on(t.organizationId, t.runId),
    uniqueIndex("execution_auth_org_id_idx").on(t.organizationId, t.id),
    foreignKey({
      name: "execution_auth_org_run_fk",
      columns: [t.organizationId, t.runId],
      foreignColumns: [assessmentRuns.organizationId, assessmentRuns.id],
    }),
    foreignKey({
      name: "execution_auth_org_asset_fk",
      columns: [t.organizationId, t.assetId],
      foreignColumns: [assets.organizationId, assets.id],
    }),
  ],
);

export const toolRuns = pgTable(
  "tool_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    runId: uuid("run_id").notNull(),
    authorizationId: uuid("authorization_id").notNull(),
    toolId: text("tool_id").notNull(),
    toolVersion: text("tool_version").notNull(),
    capability: text("capability").notNull(),
    status: text("status").notNull().default("PENDING"),
    leaseEpoch: integer("lease_epoch").notNull(),
    inputHash: text("input_hash").notNull(),
    output: jsonb("output"),
    error: text("error"),
    durationMs: integer("duration_ms"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("tool_runs_org_run_tool_idx").on(
      t.organizationId,
      t.runId,
      t.toolId,
    ),
    uniqueIndex("tool_runs_org_run_id_idx").on(t.organizationId, t.runId, t.id),
    foreignKey({
      name: "tool_runs_org_run_fk",
      columns: [t.organizationId, t.runId],
      foreignColumns: [assessmentRuns.organizationId, assessmentRuns.id],
    }),
    foreignKey({
      name: "tool_runs_org_auth_fk",
      columns: [t.organizationId, t.authorizationId],
      foreignColumns: [
        executionAuthorizations.organizationId,
        executionAuthorizations.id,
      ],
    }),
  ],
);
