CREATE UNIQUE INDEX "agent_runs_org_run_id_idx" ON "agent_runs" USING btree ("organization_id","run_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_plans_org_run_id_idx" ON "assessment_plans" USING btree ("organization_id","run_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "jobs_org_id_idx" ON "jobs" USING btree ("organization_id","id");
--> statement-breakpoint
ALTER TABLE "agent_messages" ADD CONSTRAINT "agent_messages_org_agent_run_fk" FOREIGN KEY ("organization_id","run_id","agent_run_id") REFERENCES "public"."agent_runs"("organization_id","run_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_org_agent_run_fk" FOREIGN KEY ("organization_id","run_id","agent_run_id") REFERENCES "public"."agent_runs"("organization_id","run_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "assessment_runs" ADD CONSTRAINT "assessment_runs_org_job_fk" FOREIGN KEY ("organization_id","job_id") REFERENCES "public"."jobs"("organization_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "plan_approvals" ADD CONSTRAINT "plan_approvals_org_plan_fk" FOREIGN KEY ("organization_id","run_id","plan_id") REFERENCES "public"."assessment_plans"("organization_id","run_id","id") ON DELETE no action ON UPDATE no action;