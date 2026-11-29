CREATE UNIQUE INDEX "account_provider_account_uidx" ON "account" USING btree ("provider_id","account_id");--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_role_check" CHECK ("user"."role" IN ('student', 'teacher', 'admin'));--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_preferred_lang_check" CHECK ("user"."preferred_lang" IN ('vi', 'en'));