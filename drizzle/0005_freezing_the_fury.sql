CREATE TABLE "assignments" (
	"id" text PRIMARY KEY NOT NULL,
	"course_id" text NOT NULL,
	"class_id" text,
	"rubric_id" text NOT NULL,
	"module_type" text NOT NULL,
	"title" text NOT NULL,
	"prompt_config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"time_limit_sec" integer,
	"allow_revision" boolean DEFAULT false NOT NULL,
	"max_attempts" integer DEFAULT 1 NOT NULL,
	"strict_mode" boolean DEFAULT false NOT NULL,
	"block_paste" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"legacy_ref" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assignments_legacy_ref_unique" UNIQUE("legacy_ref"),
	CONSTRAINT "assignments_status_check" CHECK ("assignments"."status" IN ('draft', 'open', 'closed')),
	CONSTRAINT "assignments_max_attempts_check" CHECK ("assignments"."max_attempts" >= 1),
	CONSTRAINT "assignments_time_limit_sec_check" CHECK ("assignments"."time_limit_sec" IS NULL OR "assignments"."time_limit_sec" > 0)
);
--> statement-breakpoint
CREATE TABLE "grades" (
	"id" text PRIMARY KEY NOT NULL,
	"submission_id" text NOT NULL,
	"grader_type" text NOT NULL,
	"grader_id" text,
	"total_score" numeric(5, 2) NOT NULL,
	"max_score" numeric(5, 2) NOT NULL,
	"criteria_scores" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"inline_annotations" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"model_rewrite" text DEFAULT '' NOT NULL,
	"overall_feedback" text DEFAULT '' NOT NULL,
	"is_released" boolean DEFAULT false NOT NULL,
	"released_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grades_grader_type_check" CHECK ("grades"."grader_type" IN ('ai', 'teacher')),
	CONSTRAINT "grades_max_score_check" CHECK ("grades"."max_score" > 0),
	CONSTRAINT "grades_total_score_check" CHECK ("grades"."total_score" >= 0 AND "grades"."total_score" <= "grades"."max_score")
);
--> statement-breakpoint
CREATE TABLE "rubrics" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"title" text NOT NULL,
	"max_score" numeric(5, 2) NOT NULL,
	"criteria" jsonb NOT NULL,
	"error_codes" jsonb NOT NULL,
	"ai_system_prompt" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rubrics_code_unique" UNIQUE("code"),
	CONSTRAINT "rubrics_max_score_check" CHECK ("rubrics"."max_score" > 0)
);
--> statement-breakpoint
CREATE TABLE "submissions" (
	"id" text PRIMARY KEY NOT NULL,
	"assignment_id" text NOT NULL,
	"student_id" text NOT NULL,
	"class_id" text,
	"attempt_no" integer DEFAULT 1 NOT NULL,
	"content" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"word_count" integer DEFAULT 0 NOT NULL,
	"duration_sec" integer DEFAULT 0 NOT NULL,
	"telemetry" jsonb DEFAULT '{"tabSwitches":0,"pasteEvents":[]}'::jsonb NOT NULL,
	"is_flagged" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "submissions_attempt_no_check" CHECK ("submissions"."attempt_no" >= 1),
	CONSTRAINT "submissions_word_count_check" CHECK ("submissions"."word_count" >= 0),
	CONSTRAINT "submissions_duration_sec_check" CHECK ("submissions"."duration_sec" >= 0),
	CONSTRAINT "submissions_status_check" CHECK ("submissions"."status" IN ('draft', 'submitted', 'ai_graded', 'teacher_reviewed', 'released'))
);
--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_rubric_id_rubrics_id_fk" FOREIGN KEY ("rubric_id") REFERENCES "public"."rubrics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grades" ADD CONSTRAINT "grades_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grades" ADD CONSTRAINT "grades_grader_id_user_id_fk" FOREIGN KEY ("grader_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_assignment_id_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."assignments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assignments_course_id_idx" ON "assignments" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "assignments_class_id_idx" ON "assignments" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "assignments_rubric_id_idx" ON "assignments" USING btree ("rubric_id");--> statement-breakpoint
CREATE INDEX "assignments_status_idx" ON "assignments" USING btree ("status");--> statement-breakpoint
CREATE INDEX "grades_submission_id_idx" ON "grades" USING btree ("submission_id");--> statement-breakpoint
CREATE INDEX "grades_grader_id_idx" ON "grades" USING btree ("grader_id");--> statement-breakpoint
CREATE INDEX "grades_submission_released_idx" ON "grades" USING btree ("submission_id","is_released");--> statement-breakpoint
CREATE UNIQUE INDEX "submissions_assignment_student_attempt_uidx" ON "submissions" USING btree ("assignment_id","student_id","attempt_no");--> statement-breakpoint
CREATE INDEX "submissions_assignment_id_idx" ON "submissions" USING btree ("assignment_id");--> statement-breakpoint
CREATE INDEX "submissions_student_id_idx" ON "submissions" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "submissions_class_id_idx" ON "submissions" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "submissions_status_idx" ON "submissions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "submissions_class_status_idx" ON "submissions" USING btree ("class_id","status");