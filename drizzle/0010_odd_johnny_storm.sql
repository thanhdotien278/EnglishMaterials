CREATE TABLE "system_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "system_settings_key_check" CHECK (char_length("system_settings"."key") BETWEEN 1 AND 64 AND "system_settings"."key" ~ '^[a-z][a-z0-9_.]*$'),
	CONSTRAINT "system_settings_value_size_check" CHECK (octet_length("system_settings"."value"::text) <= 8192)
);
--> statement-breakpoint
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;