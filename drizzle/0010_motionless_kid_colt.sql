CREATE TABLE "ai_execution_policies" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"allowed_providers" text[] DEFAULT '{}' NOT NULL,
	"data_categories" text[] DEFAULT '{}' NOT NULL,
	"max_calls_per_run" integer DEFAULT 4 NOT NULL,
	"max_input_tokens_per_run" integer,
	"confirmed_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_usage" ALTER COLUMN "input_tokens" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "ai_usage" ALTER COLUMN "input_tokens" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_usage" ALTER COLUMN "output_tokens" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "ai_usage" ALTER COLUMN "output_tokens" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_provider_configs" ADD COLUMN "tested_fingerprint" text;--> statement-breakpoint
ALTER TABLE "ai_provider_configs" ADD COLUMN "test_lease_id" uuid;--> statement-breakpoint
ALTER TABLE "ai_provider_configs" ADD COLUMN "test_lease_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ai_provider_configs" ADD COLUMN "last_test_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "assessment_runs" ADD COLUMN "ai_data_authorization_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "assessment_runs" ADD COLUMN "ai_data_authorization_by" text;--> statement-breakpoint
ALTER TABLE "ai_execution_policies" ADD CONSTRAINT "ai_execution_policies_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_runs" ADD CONSTRAINT "assessment_runs_ai_data_authorization_by_user_id_fk" FOREIGN KEY ("ai_data_authorization_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;