CREATE TABLE "wish_savings" (
	"id" serial PRIMARY KEY NOT NULL,
	"wish_id" integer NOT NULL,
	"amount" bigint NOT NULL,
	"date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "wish_savings" ADD CONSTRAINT "wish_savings_wish_id_wishes_id_fk" FOREIGN KEY ("wish_id") REFERENCES "public"."wishes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "wish_savings_date_idx" ON "wish_savings" USING btree ("date");--> statement-breakpoint
CREATE INDEX "wish_savings_wish_idx" ON "wish_savings" USING btree ("wish_id");--> statement-breakpoint
-- Reprise de l'existant : l'épargne déjà saisie devient un versement daté du jour de création du souhait
INSERT INTO "wish_savings" ("wish_id", "amount", "date")
SELECT "id", "saved_amount", ("created_at" AT TIME ZONE 'Africa/Libreville')::date FROM "wishes" WHERE "saved_amount" > 0;
