import { 
  type User, type InsertUser,
  type Coin, type InsertCoin,
  type CoinMetrics, type InsertCoinMetrics,
  type Alert, type InsertAlert,
  type Settings, type InsertSettings,
  type CoinWithMetrics, type AlertWithCoin, type DashboardStats,
  users, coins, coinMetrics, alerts, settings
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, and, sql, count, avg } from "drizzle-orm";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  getAllCoins(limit?: number): Promise<CoinWithMetrics[]>;
  getSuspiciousCoins(minScore: number): Promise<CoinWithMetrics[]>;
  getCoin(id: string): Promise<CoinWithMetrics | undefined>;
  createCoin(coin: InsertCoin): Promise<Coin>;
  updateCoin(id: string, updates: Partial<InsertCoin>): Promise<Coin | undefined>;
  deleteCoin(id: string): Promise<void>;
  toggleCoinMonitor(id: string): Promise<Coin | undefined>;
  
  getLatestMetrics(coinId: string): Promise<CoinMetrics | undefined>;
  createMetrics(metrics: InsertCoinMetrics): Promise<CoinMetrics>;
  updateMetrics(id: string, updates: Partial<InsertCoinMetrics>): Promise<CoinMetrics | undefined>;
  
  getActiveAlerts(): Promise<AlertWithCoin[]>;
  getAlertHistory(): Promise<AlertWithCoin[]>;
  getAlertsForCoin(coinId: string): Promise<Alert[]>;
  createAlert(alert: InsertAlert): Promise<Alert>;
  dismissAlert(id: string): Promise<Alert | undefined>;
  markAlertRead(id: string): Promise<Alert | undefined>;
  markAllAlertsRead(): Promise<void>;
  dismissAllAlerts(): Promise<void>;
  clearAllAlerts(): Promise<void>;
  
  getSettings(): Promise<Settings>;
  updateSettings(updates: Partial<InsertSettings>): Promise<Settings>;
  
  getDashboardStats(): Promise<DashboardStats>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async getAllCoins(limit: number = 50): Promise<CoinWithMetrics[]> {
    // Use a single optimized query with lateral join for latest metrics
    const result = await db.execute(sql`
      SELECT 
        c.*,
        m.id as metrics_id,
        m.spot_volume_24h,
        m.spot_volume_change,
        m.spot_price,
        m.spot_price_change,
        m.futures_oi,
        m.futures_oi_change,
        m.futures_funding_rate,
        m.taker_buy_ratio,
        m.orderbook_imbalance,
        m.bid_ask_ratio,
        m.volume_z_score,
        m.suspicion_score,
        m.score_breakdown,
        m.risk_score,
        m.volume_baseline,
        m.volume_multiplier,
        m.manipulation_phase,
        m.action_signal,
        m.timestamp as metrics_timestamp,
        COALESCE(a.alert_count, 0) as alert_count
      FROM coins c
      LEFT JOIN LATERAL (
        SELECT * FROM coin_metrics cm 
        WHERE cm.coin_id = c.id 
        ORDER BY cm.timestamp DESC 
        LIMIT 1
      ) m ON true
      LEFT JOIN (
        SELECT coin_id, COUNT(*) as alert_count 
        FROM alerts 
        WHERE is_dismissed = false 
        GROUP BY coin_id
      ) a ON a.coin_id = c.id
      WHERE c.has_futures = true
      ORDER BY c.created_at DESC
      LIMIT ${limit}
    `);
    
    return (result.rows as any[]).map(row => ({
      id: row.id,
      symbol: row.symbol,
      name: row.name,
      chain: row.chain,
      spotListedAt: row.spot_listed_at,
      futuresListedAt: row.futures_listed_at,
      hasFutures: row.has_futures,
      isMonitored: row.is_monitored,
      status: row.status,
      createdAt: row.created_at,
      latestMetrics: row.metrics_id ? {
        id: row.metrics_id,
        coinId: row.id,
        spotVolume24h: row.spot_volume_24h,
        spotVolumeChange: row.spot_volume_change,
        spotPrice: row.spot_price,
        spotPriceChange: row.spot_price_change,
        futuresOI: row.futures_oi,
        futuresOIChange: row.futures_oi_change,
        futuresFundingRate: row.futures_funding_rate,
        takerBuyRatio: row.taker_buy_ratio,
        orderbookImbalance: row.orderbook_imbalance,
        bidAskRatio: row.bid_ask_ratio,
        volumeZScore: row.volume_z_score,
        suspicionScore: row.suspicion_score,
        scoreBreakdown: row.score_breakdown,
        riskScore: row.risk_score,
        volumeBaseline: row.volume_baseline,
        volumeMultiplier: row.volume_multiplier,
        manipulationPhase: row.manipulation_phase,
        actionSignal: row.action_signal,
        timestamp: row.metrics_timestamp,
      } : undefined,
      alertCount: Number(row.alert_count) || 0,
    }));
  }

  async getSuspiciousCoins(minScore: number = 5): Promise<CoinWithMetrics[]> {
    // Use optimized query with filter on suspicion score
    const result = await db.execute(sql`
      SELECT 
        c.*,
        m.id as metrics_id,
        m.spot_volume_24h,
        m.spot_volume_change,
        m.spot_price,
        m.spot_price_change,
        m.futures_oi,
        m.futures_oi_change,
        m.futures_funding_rate,
        m.taker_buy_ratio,
        m.orderbook_imbalance,
        m.bid_ask_ratio,
        m.volume_z_score,
        m.suspicion_score,
        m.score_breakdown,
        m.risk_score,
        m.volume_baseline,
        m.volume_multiplier,
        m.manipulation_phase,
        m.action_signal,
        m.timestamp as metrics_timestamp,
        COALESCE(a.alert_count, 0) as alert_count
      FROM coins c
      INNER JOIN LATERAL (
        SELECT * FROM coin_metrics cm 
        WHERE cm.coin_id = c.id 
        ORDER BY cm.timestamp DESC 
        LIMIT 1
      ) m ON m.suspicion_score >= ${minScore}
      LEFT JOIN (
        SELECT coin_id, COUNT(*) as alert_count 
        FROM alerts 
        WHERE is_dismissed = false 
        GROUP BY coin_id
      ) a ON a.coin_id = c.id
      WHERE c.has_futures = true
      ORDER BY m.suspicion_score DESC
      LIMIT 50
    `);
    
    return (result.rows as any[]).map(row => ({
      id: row.id,
      symbol: row.symbol,
      name: row.name,
      chain: row.chain,
      spotListedAt: row.spot_listed_at,
      futuresListedAt: row.futures_listed_at,
      hasFutures: row.has_futures,
      isMonitored: row.is_monitored,
      status: row.status,
      createdAt: row.created_at,
      latestMetrics: {
        id: row.metrics_id,
        coinId: row.id,
        spotVolume24h: row.spot_volume_24h,
        spotVolumeChange: row.spot_volume_change,
        spotPrice: row.spot_price,
        spotPriceChange: row.spot_price_change,
        futuresOI: row.futures_oi,
        futuresOIChange: row.futures_oi_change,
        futuresFundingRate: row.futures_funding_rate,
        takerBuyRatio: row.taker_buy_ratio,
        orderbookImbalance: row.orderbook_imbalance,
        bidAskRatio: row.bid_ask_ratio,
        volumeZScore: row.volume_z_score,
        suspicionScore: row.suspicion_score,
        scoreBreakdown: row.score_breakdown,
        riskScore: row.risk_score,
        volumeBaseline: row.volume_baseline,
        volumeMultiplier: row.volume_multiplier,
        manipulationPhase: row.manipulation_phase,
        actionSignal: row.action_signal,
        timestamp: row.metrics_timestamp,
      },
      alertCount: Number(row.alert_count) || 0,
    }));
  }

  async getCoin(id: string): Promise<CoinWithMetrics | undefined> {
    const [coin] = await db.select().from(coins).where(eq(coins.id, id));
    if (!coin) return undefined;
    
    const [latestMetrics] = await db.select().from(coinMetrics)
      .where(eq(coinMetrics.coinId, id))
      .orderBy(desc(coinMetrics.timestamp))
      .limit(1);
    
    const [alertCountResult] = await db.select({ count: count() }).from(alerts)
      .where(and(eq(alerts.coinId, id), eq(alerts.isDismissed, false)));
    
    return {
      ...coin,
      latestMetrics,
      alertCount: alertCountResult?.count ?? 0,
    };
  }

  async createCoin(insertCoin: InsertCoin): Promise<Coin> {
    const [coin] = await db.insert(coins).values(insertCoin).returning();
    return coin;
  }

  async updateCoin(id: string, updates: Partial<InsertCoin>): Promise<Coin | undefined> {
    const [coin] = await db.update(coins).set(updates).where(eq(coins.id, id)).returning();
    return coin;
  }

  async toggleCoinMonitor(id: string): Promise<Coin | undefined> {
    const [coin] = await db.select().from(coins).where(eq(coins.id, id));
    if (!coin) return undefined;
    
    const [updated] = await db.update(coins)
      .set({ isMonitored: !coin.isMonitored })
      .where(eq(coins.id, id))
      .returning();
    return updated;
  }

  async deleteCoin(id: string): Promise<void> {
    await db.delete(coinMetrics).where(eq(coinMetrics.coinId, id));
    await db.delete(alerts).where(eq(alerts.coinId, id));
    await db.delete(coins).where(eq(coins.id, id));
  }

  async getLatestMetrics(coinId: string): Promise<CoinMetrics | undefined> {
    const [metrics] = await db.select().from(coinMetrics)
      .where(eq(coinMetrics.coinId, coinId))
      .orderBy(desc(coinMetrics.timestamp))
      .limit(1);
    return metrics;
  }

  async createMetrics(insertMetrics: InsertCoinMetrics): Promise<CoinMetrics> {
    const [metrics] = await db.insert(coinMetrics).values(insertMetrics).returning();
    return metrics;
  }

  async updateMetrics(id: string, updates: Partial<InsertCoinMetrics>): Promise<CoinMetrics | undefined> {
    const [metrics] = await db.update(coinMetrics).set(updates).where(eq(coinMetrics.id, id)).returning();
    return metrics;
  }

  async getActiveAlerts(): Promise<AlertWithCoin[]> {
    // Use JOIN instead of N+1 queries - limit to 100 most recent
    const result = await db.execute(sql`
      SELECT 
        a.*,
        c.id as coin_id,
        c.symbol as coin_symbol,
        c.name as coin_name,
        c.chain as coin_chain,
        c.has_futures as coin_has_futures,
        c.is_monitored as coin_is_monitored,
        c.status as coin_status
      FROM alerts a
      LEFT JOIN coins c ON c.id = a.coin_id
      WHERE a.is_dismissed = false
      ORDER BY a.created_at DESC
      LIMIT 100
    `);
    
    return (result.rows as any[]).map(row => ({
      id: row.id,
      coinId: row.coin_id,
      type: row.type,
      priority: row.priority,
      message: row.message,
      details: row.details,
      isRead: row.is_read,
      isDismissed: row.is_dismissed,
      createdAt: row.created_at,
      coin: row.coin_id ? {
        id: row.coin_id,
        symbol: row.coin_symbol,
        name: row.coin_name,
        chain: row.coin_chain,
        hasFutures: row.coin_has_futures,
        isMonitored: row.coin_is_monitored,
        status: row.coin_status,
      } : undefined,
    }));
  }

  async getAlertHistory(): Promise<AlertWithCoin[]> {
    // Use JOIN instead of N+1 queries - limit to 200 most recent
    const result = await db.execute(sql`
      SELECT 
        a.*,
        c.id as coin_id,
        c.symbol as coin_symbol,
        c.name as coin_name,
        c.chain as coin_chain,
        c.has_futures as coin_has_futures,
        c.is_monitored as coin_is_monitored,
        c.status as coin_status
      FROM alerts a
      LEFT JOIN coins c ON c.id = a.coin_id
      ORDER BY a.created_at DESC
      LIMIT 200
    `);
    
    return (result.rows as any[]).map(row => ({
      id: row.id,
      coinId: row.coin_id,
      type: row.type,
      priority: row.priority,
      message: row.message,
      details: row.details,
      isRead: row.is_read,
      isDismissed: row.is_dismissed,
      createdAt: row.created_at,
      coin: row.coin_id ? {
        id: row.coin_id,
        symbol: row.coin_symbol,
        name: row.coin_name,
        chain: row.coin_chain,
        hasFutures: row.coin_has_futures,
        isMonitored: row.coin_is_monitored,
        status: row.coin_status,
      } : undefined,
    }));
  }

  async getAlertsForCoin(coinId: string): Promise<Alert[]> {
    return await db.select().from(alerts)
      .where(eq(alerts.coinId, coinId))
      .orderBy(desc(alerts.createdAt));
  }

  async createAlert(insertAlert: InsertAlert): Promise<Alert> {
    const [alert] = await db.insert(alerts).values(insertAlert).returning();
    return alert;
  }

  async dismissAlert(id: string): Promise<Alert | undefined> {
    const [alert] = await db.update(alerts)
      .set({ isDismissed: true })
      .where(eq(alerts.id, id))
      .returning();
    return alert;
  }

  async markAlertRead(id: string): Promise<Alert | undefined> {
    const [alert] = await db.update(alerts)
      .set({ isRead: true })
      .where(eq(alerts.id, id))
      .returning();
    return alert;
  }

  async markAllAlertsRead(): Promise<void> {
    await db.update(alerts).set({ isRead: true }).where(eq(alerts.isDismissed, false));
  }

  async dismissAllAlerts(): Promise<void> {
    await db.update(alerts).set({ isDismissed: true }).where(eq(alerts.isDismissed, false));
  }

  async clearAllAlerts(): Promise<void> {
    await db.delete(alerts);
  }

  async getSettings(): Promise<Settings> {
    const [existingSettings] = await db.select().from(settings).limit(1);
    if (existingSettings) return existingSettings;
    
    const [newSettings] = await db.insert(settings).values({}).returning();
    return newSettings;
  }

  async updateSettings(updates: Partial<InsertSettings>): Promise<Settings> {
    const currentSettings = await this.getSettings();
    const [updated] = await db.update(settings)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(settings.id, currentSettings.id))
      .returning();
    return updated;
  }

  async getDashboardStats(): Promise<DashboardStats> {
    // Use optimized single query for stats
    const result = await db.execute(sql`
      SELECT 
        (SELECT COUNT(*) FROM coins) as total_coins,
        (SELECT COUNT(*) FROM alerts WHERE is_dismissed = false) as active_alerts,
        COALESCE((
          SELECT COUNT(*) FROM (
            SELECT DISTINCT ON (coin_id) suspicion_score 
            FROM coin_metrics 
            ORDER BY coin_id, timestamp DESC
          ) latest WHERE suspicion_score >= 6
        ), 0) as high_risk_coins,
        COALESCE((
          SELECT AVG(suspicion_score) FROM (
            SELECT DISTINCT ON (coin_id) suspicion_score 
            FROM coin_metrics 
            ORDER BY coin_id, timestamp DESC
          ) latest
        ), 0) as avg_risk_score
    `);
    
    const row = (result.rows as any[])[0];
    return {
      totalCoins: Number(row?.total_coins) || 0,
      activeAlerts: Number(row?.active_alerts) || 0,
      highRiskCoins: Number(row?.high_risk_coins) || 0,
      avgRiskScore: Number(row?.avg_risk_score) || 0,
    };
  }
}

export const storage = new DatabaseStorage();
