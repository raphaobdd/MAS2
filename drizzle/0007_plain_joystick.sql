CREATE TABLE "execution_authorizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"run_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"asset_identifier" text NOT NULL,
	"scope_url" text NOT NULL,
	"capabilities" text[] NOT NULL,
	"approved_by" text NOT NULL,
	"plan_version" integer NOT NULL,
	"plan_hash" text NOT NULL,
	"valid_from" timestamp with time zone DEFAULT now() NOT NULL,
	"valid_until" timestamp with time zone NOT NULL,
	"max_requests" integer NOT NULL,
	"requests_used" integer DEFAULT 0 NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tool_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"run_id" uuid NOT NULL,
	"authorization_id" uuid NOT NULL,
	"tool_id" text NOT NULL,
	"tool_version" text NOT NULL,
	"capability" text NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"lease_epoch" integer NOT NULL,
	"input_hash" text NOT NULL,
	"output" jsonb,
	"error" text,
	"duration_ms" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "assessment_runs" ADD COLUMN "mode" text DEFAULT 'evidence_only' NOT NULL;--> statement-breakpoint
ALTER TABLE "assessment_runs" ADD COLUMN "scope_url" text;--> statement-breakpoint
ALTER TABLE "assessment_runs" ADD COLUMN "requested_capabilities" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "assessment_runs" ADD COLUMN "declared_authorization" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "assessment_runs" ADD COLUMN "requested_max_requests" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "assessment_runs" ADD COLUMN "agent_config_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "evidence_records" ADD COLUMN "assessment_id" uuid;--> statement-breakpoint
ALTER TABLE "evidence_records" ADD COLUMN "tool_run_id" uuid;--> statement-breakpoint
ALTER TABLE "evidence_records" ADD COLUMN "tool_id" text;--> statement-breakpoint
ALTER TABLE "evidence_records" ADD COLUMN "tool_version" text;--> statement-breakpoint
ALTER TABLE "evidence_records" ADD COLUMN "capability" text;--> statement-breakpoint
ALTER TABLE "evidence_records" ADD COLUMN "target" text;--> statement-breakpoint
ALTER TABLE "evidence_records" ADD COLUMN "provenance" text DEFAULT 'user_supplied' NOT NULL;--> statement-breakpoint
ALTER TABLE "evidence_records" ADD COLUMN "content_hash" text;--> statement-breakpoint
ALTER TABLE "evidence_records" ADD COLUMN "limitations" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "confidence" text DEFAULT 'low' NOT NULL;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "evidence_ids" uuid[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "origin" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "recommendation" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "review_state" text DEFAULT 'needs_review' NOT NULL;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "classification" text DEFAULT 'recorded_finding' NOT NULL;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "fingerprint" text;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "lease_epoch" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "execution_auth_org_run_idx" ON "execution_authorizations" USING btree ("organization_id","run_id");--> statement-breakpoint
CREATE UNIQUE INDEX "execution_auth_org_id_idx" ON "execution_authorizations" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "tool_runs_org_run_tool_idx" ON "tool_runs" USING btree ("organization_id","run_id","tool_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tool_runs_org_run_id_idx" ON "tool_runs" USING btree ("organization_id","run_id","id");--> statement-breakpoint
ALTER TABLE "execution_authorizations" ADD CONSTRAINT "execution_authorizations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "execution_authorizations" ADD CONSTRAINT "execution_authorizations_approved_by_user_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "execution_authorizations" ADD CONSTRAINT "execution_auth_org_run_fk" FOREIGN KEY ("organization_id","run_id") REFERENCES "public"."assessment_runs"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "execution_authorizations" ADD CONSTRAINT "execution_auth_org_asset_fk" FOREIGN KEY ("organization_id","asset_id") REFERENCES "public"."assets"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_runs" ADD CONSTRAINT "tool_runs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_runs" ADD CONSTRAINT "tool_runs_org_run_fk" FOREIGN KEY ("organization_id","run_id") REFERENCES "public"."assessment_runs"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_runs" ADD CONSTRAINT "tool_runs_org_auth_fk" FOREIGN KEY ("organization_id","authorization_id") REFERENCES "public"."execution_authorizations"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_records" ADD CONSTRAINT "evidence_org_assessment_fk" FOREIGN KEY ("organization_id","assessment_id") REFERENCES "public"."assessments"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_records" ADD CONSTRAINT "evidence_org_tool_run_fk" FOREIGN KEY ("organization_id","run_id","tool_run_id") REFERENCES "public"."tool_runs"("organization_id","run_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "findings_org_fingerprint_idx" ON "findings" USING btree ("organization_id","fingerprint");