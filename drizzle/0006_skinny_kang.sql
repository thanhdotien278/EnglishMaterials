ALTER TABLE "assignments" DROP CONSTRAINT "assignments_class_id_classes_id_fk";
--> statement-breakpoint
ALTER TABLE "submissions" DROP CONSTRAINT "submissions_assignment_id_assignments_id_fk";
--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_assignment_id_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."assignments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assignments_class_status_idx" ON "assignments" USING btree ("class_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "grades_submission_grader_type_uidx" ON "grades" USING btree ("submission_id","grader_type");--> statement-breakpoint
CREATE UNIQUE INDEX "grades_submission_released_uidx" ON "grades" USING btree ("submission_id") WHERE "grades"."is_released" = true;--> statement-breakpoint
CREATE INDEX "submissions_assignment_status_idx" ON "submissions" USING btree ("assignment_id","status");--> statement-breakpoint
CREATE INDEX "submissions_student_status_idx" ON "submissions" USING btree ("student_id","status");--> statement-breakpoint
CREATE INDEX "submissions_class_flagged_idx" ON "submissions" USING btree ("class_id","is_flagged") WHERE "submissions"."is_flagged" = true;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_module_type_check" CHECK (btrim("assignments"."module_type") <> '');--> statement-breakpoint
ALTER TABLE "grades" ADD CONSTRAINT "grades_ai_grader_id_check" CHECK ("grades"."grader_type" <> 'ai' OR "grades"."grader_id" IS NULL);--> statement-breakpoint
ALTER TABLE "grades" ADD CONSTRAINT "grades_released_at_check" CHECK (("grades"."is_released" = false AND "grades"."released_at" IS NULL) OR ("grades"."is_released" = true AND "grades"."released_at" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_submitted_at_check" CHECK (("submissions"."status" = 'draft' AND "submissions"."submitted_at" IS NULL) OR ("submissions"."status" <> 'draft' AND "submissions"."submitted_at" IS NOT NULL));