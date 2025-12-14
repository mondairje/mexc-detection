import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, real, doublePrecision, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

export const coins = pgTable("coins", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  symbol: text("symbol").notNull().unique(),
  name: text("name").notNull(),
  chain: text("chain"),
  spotListedAt: timestamp("spot_listed_at"),
  futuresListedAt: timestamp("futures_listed_at"),
  hasFutures: boolean("has_futures").default(false),
  isMonitored: boolean("is_monitored").default(true),
  status: text("status").default("watching"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const coinsRelations = relations(coins, ({ many }) => ({
  metrics: many(coinMetrics),
  alerts: many(alerts),
}));

export const insertCoinSchema = createInsertSchema(coins).omit({ id: true, createdAt: true });
export type InsertCoin = z.infer<typeof insertCoinSchema>;
export type Coin = typeof coins.$inferSelect;

export const coinMetrics = pgTable("coin_metrics", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  coinId: varchar("coin_id").references(() => coins.id).notNull(),
  spotVolume24h: doublePrecision("spot_volume_24h").default(0),
  spotVolumeChange: doublePrecision("spot_volume_change").default(0),
  spotPrice: doublePrecision("spot_price").default(0),
  spotPriceChange: doublePrecision("spot_price_change").default(0),
  futuresOI: doublePrecision("futures_oi").default(0),
  futuresOIChange: doublePrecision("futures_oi_change").default(0),
  futuresFundingRate: doublePrecision("futures_funding_rate").default(0),
  takerBuyRatio: doublePrecision("taker_buy_ratio").default(0.5),
  orderbookImbalance: doublePrecision("orderbook_imbalance").default(0),
  bidAskRatio: doublePrecision("bid_ask_ratio").default(1),
  volumeZScore: doublePrecision("volume_z_score").default(0),
  suspicionScore: doublePrecision("suspicion_score").default(0),
  scoreBreakdown: jsonb("score_breakdown").$type<{
    volumeZScorePoints: number;
    oiSurgePoints: number;
    orderbookImbalancePoints: number;
    pumpSignalPoints?: number;
    dumpSignalPoints?: number;
    coordinatedActivityPoints?: number;
    fundingDivergencePoints?: number;
  }>().default({ volumeZScorePoints: 0, oiSurgePoints: 0, orderbookImbalancePoints: 0, pumpSignalPoints: 0, dumpSignalPoints: 0, coordinatedActivityPoints: 0, fundingDivergencePoints: 0 }),
  riskScore: integer("risk_score").default(0),
  volumeBaseline: doublePrecision("volume_baseline").default(0),
  volumeMultiplier: doublePrecision("volume_multiplier").default(1),
  volumeHistory: jsonb("volume_history").$type<number[]>().default([]),
  priceHistory: jsonb("price_history").$type<number[]>().default([]),
  oiHistory: jsonb("oi_history").$type<number[]>().default([]),
  manipulationPhase: jsonb("manipulation_phase").$type<{
    phase: string;
    confidence: number;
    signals: string[];
  }>().default({ phase: "normal", confidence: 0, signals: [] }),
  actionSignal: text("action_signal").default("HOLD"),
  timestamp: timestamp("timestamp").defaultNow(),
});

export const coinMetricsRelations = relations(coinMetrics, ({ one }) => ({
  coin: one(coins, {
    fields: [coinMetrics.coinId],
    references: [coins.id],
  }),
}));

export const insertCoinMetricsSchema = createInsertSchema(coinMetrics).omit({ id: true, timestamp: true });
export type InsertCoinMetrics = z.infer<typeof insertCoinMetricsSchema>;
export type CoinMetrics = typeof coinMetrics.$inferSelect;

export const alerts = pgTable("alerts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  coinId: varchar("coin_id").references(() => coins.id).notNull(),
  type: text("type").notNull(),
  priority: text("priority").notNull(),
  title: text("title").notNull(),
  message: text("message").notNull(),
  metrics: jsonb("metrics").$type<Record<string, number>>().default({}),
  isRead: boolean("is_read").default(false),
  isDismissed: boolean("is_dismissed").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const alertsRelations = relations(alerts, ({ one }) => ({
  coin: one(coins, {
    fields: [alerts.coinId],
    references: [coins.id],
  }),
}));

export const insertAlertSchema = createInsertSchema(alerts).omit({ id: true, createdAt: true });
export type InsertAlert = z.infer<typeof insertAlertSchema>;
export type Alert = typeof alerts.$inferSelect;

export const settings = pgTable("settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  volumeSurgeThreshold: doublePrecision("volume_surge_threshold").default(5),
  oiSurgeThreshold: doublePrecision("oi_surge_threshold").default(3),
  takerBuyThreshold: doublePrecision("taker_buy_threshold").default(0.8),
  orderbookImbalanceThreshold: doublePrecision("orderbook_imbalance_threshold").default(0.7),
  minRiskScoreAlert: integer("min_risk_score_alert").default(60),
  zScoreThreshold: doublePrecision("z_score_threshold").default(3),
  oiSurgePercentThreshold: doublePrecision("oi_surge_percent_threshold").default(10),
  bidAskRatioThreshold: doublePrecision("bid_ask_ratio_threshold").default(2),
  minSuspicionScoreAlert: doublePrecision("min_suspicion_score_alert").default(6),
  futuresOnlyMode: boolean("futures_only_mode").default(true),
  alertOnVolumeSurge: boolean("alert_on_volume_surge").default(true),
  alertOnOISurge: boolean("alert_on_oi_surge").default(true),
  alertOnFuturesListing: boolean("alert_on_futures_listing").default(true),
  alertOnHighRisk: boolean("alert_on_high_risk").default(true),
  monitoringEnabled: boolean("monitoring_enabled").default(true),
  refreshInterval: integer("refresh_interval").default(5000),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertSettingsSchema = createInsertSchema(settings).omit({ id: true, updatedAt: true });
export type InsertSettings = z.infer<typeof insertSettingsSchema>;
export type Settings = typeof settings.$inferSelect;

export type CoinWithMetrics = Coin & {
  latestMetrics?: CoinMetrics;
  alertCount?: number;
};

export type AlertWithCoin = Alert & {
  coin?: Coin;
};

export type DashboardStats = {
  totalCoins: number;
  activeAlerts: number;
  highRiskCoins: number;
  avgRiskScore: number;
};

export const alertTypes = {
  VOLUME_SURGE: "volume_surge",
  OI_SURGE: "oi_surge",
  FUTURES_LISTING: "futures_listing",
  NEW_LISTING: "new_listing",
  HIGH_RISK: "high_risk",
  PRICE_SPIKE: "price_spike",
  ORDERBOOK_IMBALANCE: "orderbook_imbalance",
  PUMP_DETECTED: "pump_detected",
  DUMP_DETECTED: "dump_detected",
  COORDINATED_ACTIVITY: "coordinated_activity",
  ACCUMULATION_PHASE: "accumulation_phase",
  WHALE_MOVEMENT: "whale_movement",
} as const;

export const alertPriorities = {
  CRITICAL: "critical",
  HIGH: "high",
  MEDIUM: "medium",
  LOW: "low",
} as const;

export const coinStatuses = {
  WATCHING: "watching",
  ALERT: "alert",
  NORMAL: "normal",
} as const;
