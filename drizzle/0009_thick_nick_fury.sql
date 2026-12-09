CREATE TABLE "lesson_class_access" (
	"lesson_id" text NOT NULL,
	"class_id" text NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_class_access_lesson_id_class_id_pk" PRIMARY KEY("lesson_id","class_id")
);
--> statement-breakpoint
CREATE TABLE "lesson_user_access" (
	"lesson_id" text NOT NULL,
	"user_id" text NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_user_access_lesson_id_user_id_pk" PRIMARY KEY("lesson_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "lessons" (
	"id" text PRIMARY KEY NOT NULL,
	"course_id" text NOT NULL,
	"slug" text NOT NULL,
	"type" text DEFAULT 'lesson' NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"unit" text,
	"url" text NOT NULL,
	"access_scope" text DEFAULT 'course' NOT NULL,
	"allowed_course_slugs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lessons_slug_unique" UNIQUE("slug"),
	CONSTRAINT "lessons_type_check" CHECK ("lessons"."type" IN ('handbook', 'lesson', 'review-test', 'mock-test', 'guide', 'practice', 'speaking', 'library')),
	CONSTRAINT "lessons_access_scope_check" CHECK ("lessons"."access_scope" IN ('public', 'course', 'restricted')),
	CONSTRAINT "lessons_title_check" CHECK (btrim("lessons"."title") <> ''),
	CONSTRAINT "lessons_url_check" CHECK (btrim("lessons"."url") <> '')
);
--> statement-breakpoint
ALTER TABLE "lesson_class_access" ADD CONSTRAINT "lesson_class_access_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_class_access" ADD CONSTRAINT "lesson_class_access_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_user_access" ADD CONSTRAINT "lesson_user_access_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_user_access" ADD CONSTRAINT "lesson_user_access_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lesson_class_access_class_id_idx" ON "lesson_class_access" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "lesson_user_access_user_id_idx" ON "lesson_user_access" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "lessons_course_id_idx" ON "lessons" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "lessons_sort_order_idx" ON "lessons" USING btree ("sort_order");--> statement-breakpoint
CREATE INDEX "lessons_access_scope_idx" ON "lessons" USING btree ("access_scope");