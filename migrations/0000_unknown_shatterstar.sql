CREATE TABLE "alerts" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"coin_id" varchar NOT NULL,
	"type" text NOT NULL,
	"priority" text NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"metrics" jsonb DEFAULT '{}'::jsonb,
	"is_read" boolean DEFAULT false,
	"is_dismissed" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "coin_metrics" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"coin_id" varchar NOT NULL,
	"spot_volume_24h" double precision DEFAULT 0,
	"spot_volume_change" double precision DEFAULT 0,
	"spot_price" double precision DEFAULT 0,
	"spot_price_change" double precision DEFAULT 0,
	"futures_oi" double precision DEFAULT 0,
	"futures_oi_change" double precision DEFAULT 0,
	"futures_funding_rate" double precision DEFAULT 0,
	"taker_buy_ratio" double precision DEFAULT 0.5,
	"orderbook_imbalance" double precision DEFAULT 0,
	"risk_score" integer DEFAULT 0,
	"volume_baseline" double precision DEFAULT 0,
	"volume_multiplier" double precision DEFAULT 1,
	"volume_history" jsonb DEFAULT '[]'::jsonb,
	"price_history" jsonb DEFAULT '[]'::jsonb,
	"oi_history" jsonb DEFAULT '[]'::jsonb,
	"timestamp" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "coins" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"symbol" text NOT NULL,
	"name" text NOT NULL,
	"chain" text,
	"spot_listed_at" timestamp,
	"futures_listed_at" timestamp,
	"has_futures" boolean DEFAULT false,
	"is_monitored" boolean DEFAULT true,
	"status" text DEFAULT 'watching',
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "coins_symbol_unique" UNIQUE("symbol")
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"volume_surge_threshold" double precision DEFAULT 5,
	"oi_surge_threshold" double precision DEFAULT 3,
	"taker_buy_threshold" double precision DEFAULT 0.8,
	"orderbook_imbalance_threshold" double precision DEFAULT 0.7,
	"min_risk_score_alert" integer DEFAULT 60,
	"alert_on_volume_surge" boolean DEFAULT true,
	"alert_on_oi_surge" boolean DEFAULT true,
	"alert_on_futures_listing" boolean DEFAULT true,
	"alert_on_high_risk" boolean DEFAULT true,
	"monitoring_enabled" boolean DEFAULT true,
	"refresh_interval" integer DEFAULT 5000,
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"username" text NOT NULL,
	"password" text NOT NULL,
	CONSTRAINT "users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_coin_id_coins_id_fk" FOREIGN KEY ("coin_id") REFERENCES "public"."coins"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coin_metrics" ADD CONSTRAINT "coin_metrics_coin_id_coins_id_fk" FOREIGN KEY ("coin_id") REFERENCES "public"."coins"("id") ON DELETE no action ON UPDATE no action;