CREATE TABLE "ai_usage_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"class_id" text,
	"submission_id" text,
	"provider" text NOT NULL,
	"model" text DEFAULT '' NOT NULL,
	"tokens_used" integer DEFAULT 0 NOT NULL,
	"prompt_tokens" integer,
	"completion_tokens" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_usage_logs_provider_check" CHECK ("ai_usage_logs"."provider" IN ('gemini', 'openai', 'anthropic')),
	CONSTRAINT "ai_usage_logs_tokens_used_check" CHECK ("ai_usage_logs"."tokens_used" >= 0),
	CONSTRAINT "ai_usage_logs_prompt_tokens_check" CHECK ("ai_usage_logs"."prompt_tokens" IS NULL OR "ai_usage_logs"."prompt_tokens" >= 0),
	CONSTRAINT "ai_usage_logs_completion_tokens_check" CHECK ("ai_usage_logs"."completion_tokens" IS NULL OR "ai_usage_logs"."completion_tokens" >= 0)
);
--> statement-breakpoint
ALTER TABLE "ai_usage_logs" ADD CONSTRAINT "ai_usage_logs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_usage_logs" ADD CONSTRAINT "ai_usage_logs_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_usage_logs" ADD CONSTRAINT "ai_usage_logs_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_usage_logs_user_class_created_idx" ON "ai_usage_logs" USING btree ("user_id","class_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_usage_logs_submission_id_idx" ON "ai_usage_logs" USING btree ("submission_id");--> statement-breakpoint
CREATE INDEX "ai_usage_logs_created_at_idx" ON "ai_usage_logs" USING btree ("created_at");