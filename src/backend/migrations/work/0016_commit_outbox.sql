CREATE TABLE "commit_outbox" (
	"commit_id" text PRIMARY KEY NOT NULL,
	"idempotency_key" text NOT NULL,
	"approved_by" text NOT NULL,
	"catalog_id" text NOT NULL,
	"dataset_id" text NOT NULL,
	"work_table" text NOT NULL,
	"targets" jsonb NOT NULL,
	"total_rows" integer NOT NULL,
	"response" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"relayed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "commit_outbox_idempotency_uidx" ON "commit_outbox" USING btree ("approved_by","idempotency_key");--> statement-breakpoint
CREATE INDEX "commit_outbox_waiting_idx" ON "commit_outbox" USING btree ("created_at") WHERE relayed_at IS NULL;