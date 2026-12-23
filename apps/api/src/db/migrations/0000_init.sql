CREATE TABLE "ai_usage" (
	"day" text NOT NULL,
	"model" text NOT NULL,
	"requests" integer NOT NULL,
	CONSTRAINT "ai_usage_day_model_pk" PRIMARY KEY("day","model")
);
--> statement-breakpoint
ALTER TABLE "ai_usage" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ask_messages" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"match_id" text NOT NULL,
	"fixture" integer NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ask_messages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "balls" (
	"match_id" text NOT NULL,
	"seq" integer NOT NULL,
	"fixture" integer NOT NULL,
	"innings" smallint NOT NULL,
	"over" smallint NOT NULL,
	"ball" smallint NOT NULL,
	"batter" text NOT NULL,
	"non_striker" text NOT NULL,
	"bowler" text NOT NULL,
	"bat_runs" smallint NOT NULL,
	"extras" smallint NOT NULL,
	"extra_type" text,
	"wicket" jsonb,
	"detail" jsonb NOT NULL,
	"total_runs" smallint NOT NULL,
	"total_wickets" smallint NOT NULL,
	"total_legal_balls" smallint NOT NULL,
	"commentary" text NOT NULL,
	"commentary_by" text DEFAULT 'auto' NOT NULL,
	"bowled_at" timestamp with time zone NOT NULL,
	CONSTRAINT "balls_match_id_seq_pk" PRIMARY KEY("match_id","seq")
);
--> statement-breakpoint
ALTER TABLE "balls" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "chat_messages" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"match_id" text NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"text" text NOT NULL,
	"at" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chat_messages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "fixtures" (
	"match_id" text NOT NULL,
	"number" integer NOT NULL,
	"data" jsonb NOT NULL,
	"first_seq" integer NOT NULL,
	"last_seq" integer,
	"outcome" jsonb,
	"finished_at" timestamp with time zone,
	CONSTRAINT "fixtures_match_id_number_pk" PRIMARY KEY("match_id","number")
);
--> statement-breakpoint
ALTER TABLE "fixtures" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "innings_summaries" (
	"match_id" text NOT NULL,
	"fixture" integer NOT NULL,
	"innings" smallint NOT NULL,
	"headline" text NOT NULL,
	"body" text NOT NULL,
	"highlights" jsonb NOT NULL,
	"written_by" text NOT NULL,
	CONSTRAINT "innings_summaries_match_id_fixture_innings_pk" PRIMARY KEY("match_id","fixture","innings")
);
--> statement-breakpoint
ALTER TABLE "innings_summaries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "matches" (
	"id" text PRIMARY KEY NOT NULL,
	"last_seq" integer DEFAULT 0 NOT NULL,
	"fixture_number" integer DEFAULT 0 NOT NULL,
	"live_innings" smallint DEFAULT 1 NOT NULL,
	"live_over" smallint DEFAULT -1 NOT NULL,
	"runner_id" text,
	"lease_token" integer DEFAULT 0 NOT NULL,
	"lease_until" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "matches" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "predictions" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"match_id" text NOT NULL,
	"fixture" integer NOT NULL,
	"innings" smallint NOT NULL,
	"over" smallint NOT NULL,
	"user_id" uuid NOT NULL,
	"bucket" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"points" smallint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "one_prediction_per_over" UNIQUE("match_id","fixture","innings","over","user_id")
);
--> statement-breakpoint
ALTER TABLE "predictions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"endpoint" text PRIMARY KEY NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"active_until" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "push_subscriptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" text DEFAULT 'fan' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ask_messages" ADD CONSTRAINT "ask_messages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixtures" ADD CONSTRAINT "fixtures_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "predictions" ADD CONSTRAINT "predictions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ask_by_user" ON "ask_messages" USING btree ("user_id","match_id","id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "chat_by_match" ON "chat_messages" USING btree ("match_id","id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "predictions_by_user" ON "predictions" USING btree ("user_id","match_id","fixture");