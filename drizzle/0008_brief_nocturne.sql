CREATE TABLE "finding_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"finding_id" uuid NOT NULL,
	"actor_id" text,
	"run_id" uuid,
	"event" text NOT NULL,
	"from_value" text,
	"to_value" text,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"report_id" uuid NOT NULL,
	"assessment_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"author_id" text NOT NULL,
	"language" text NOT NULL,
	"type" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"content_hash" text NOT NULL,
	"configuration" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "findings" ALTER COLUMN "review_state" SET DEFAULT 'Pending Review';--> statement-breakpoint
ALTER TABLE "findings" ALTER COLUMN "classification" SET DEFAULT 'Observation';--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "run_id" uuid;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "category" text DEFAULT 'Uncategorized' NOT NULL;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "location" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "rule_id" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "impact" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "severity_rationale" text DEFAULT 'Not yet assessed' NOT NULL;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "assignee_id" text;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "occurrence_count" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "first_observed_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "last_observed_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "resolved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "findings" ADD COLUMN "resolution_verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "assessment_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "findings_org_id_idx" ON "findings" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "reports_org_id_idx" ON "reports" USING btree ("organization_id","id");--> statement-breakpoint
UPDATE "findings" SET "review_state"='Pending Review' WHERE "review_state"='needs_review';--> statement-breakpoint
UPDATE "findings" SET "classification"='Observation' WHERE "classification" IN ('observation','recorded_finding');--> statement-breakpoint
UPDATE "findings" SET "classification"='Hypothesis' WHERE "classification"='hypothesis';--> statement-breakpoint
UPDATE "findings" SET "severity"='Informational' WHERE "severity"='Info';--> statement-breakpoint
UPDATE "findings" SET "status"='In Progress' WHERE "status"='In review';--> statement-breakpoint
UPDATE "findings" SET "confidence"=INITCAP("confidence") WHERE "confidence" IN ('low','medium','high');--> statement-breakpoint
UPDATE "findings" SET "first_observed_at"="created_at" AT TIME ZONE current_setting('TIMEZONE'), "last_observed_at"="updated_at";--> statement-breakpoint
ALTER TABLE "finding_history" ADD CONSTRAINT "finding_history_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finding_history" ADD CONSTRAINT "finding_history_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finding_history" ADD CONSTRAINT "finding_history_org_finding_fk" FOREIGN KEY ("organization_id","finding_id") REFERENCES "public"."findings"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finding_history" ADD CONSTRAINT "finding_history_org_run_fk" FOREIGN KEY ("organization_id","run_id") REFERENCES "public"."assessment_runs"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_versions" ADD CONSTRAINT "report_versions_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_versions" ADD CONSTRAINT "report_versions_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_versions" ADD CONSTRAINT "report_versions_org_report_fk" FOREIGN KEY ("organization_id","report_id") REFERENCES "public"."reports"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_versions" ADD CONSTRAINT "report_versions_org_assessment_fk" FOREIGN KEY ("organization_id","assessment_id") REFERENCES "public"."assessments"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "finding_history_org_finding_idx" ON "finding_history" USING btree ("organization_id","finding_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "report_versions_org_report_version_idx" ON "report_versions" USING btree ("organization_id","report_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "report_versions_org_id_idx" ON "report_versions" USING btree ("organization_id","id");--> statement-breakpoint
ALTER TABLE "findings" ADD CONSTRAINT "findings_assignee_id_user_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "findings" ADD CONSTRAINT "findings_org_run_fk" FOREIGN KEY ("organization_id","run_id") REFERENCES "public"."assessment_runs"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_org_assessment_fk" FOREIGN KEY ("organization_id","assessment_id") REFERENCES "public"."assessments"("organization_id","id") ON DELETE no action ON UPDATE no action;
