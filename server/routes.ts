import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import { insertCoinSchema, insertAlertSchema, insertSettingsSchema } from "@shared/schema";
import { initMexcClient, getMexcScanStats, fetchOrderbook, fetchLongShortRatio, fetchRecentTrades } from "./mexc-client";

const clients: Set<WebSocket> = new Set();

function broadcast(type: string, data: unknown) {
  const message = JSON.stringify({ type, data });
  clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  initMexcClient(broadcast);

  // Authentication route
  app.post("/api/auth/verify", (req, res) => {
    try {
      const { accessKey } = req.body;
      const validKey = process.env.APP_ACCESS_KEY;
      
      if (!validKey) {
        console.warn("APP_ACCESS_KEY not set in environment");
        return res.status(500).json({ error: "Authentication not configured" });
      }
      
      const isValid = accessKey === validKey;
      res.json({ valid: isValid });
    } catch (error) {
      res.status(500).json({ error: "Authentication failed" });
    }
  });

  wss.on("connection", (ws) => {
    clients.add(ws);
    
    ws.on("close", () => {
      clients.delete(ws);
    });
    
    ws.on("error", () => {
      clients.delete(ws);
    });
  });

  app.get("/api/stats", async (_req, res) => {
    try {
      const stats = await storage.getDashboardStats();
      res.json(stats);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch stats" });
    }
  });

  app.get("/api/scan-stats", (_req, res) => {
    try {
      const scanStats = getMexcScanStats();
      res.json(scanStats);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch scan stats" });
    }
  });

  app.get("/api/coins", async (req, res) => {
    try {
      const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
      const ageFilter = req.query.age as string;
      
      let coins = await storage.getAllCoins(limit);
      
      if (ageFilter) {
        const now = Date.now();
        let maxAgeMs: number;
        
        switch (ageFilter) {
          case "24h":
            maxAgeMs = 24 * 60 * 60 * 1000;
            break;
          case "7d":
            maxAgeMs = 7 * 24 * 60 * 60 * 1000;
            break;
          case "15d":
            maxAgeMs = 15 * 24 * 60 * 60 * 1000;
            break;
          default:
            maxAgeMs = Infinity;
        }
        
        if (maxAgeMs !== Infinity) {
          coins = coins.filter(coin => {
            // Use futuresListedAt if available, otherwise fall back to spotListedAt or createdAt
            const listedAt = coin.futuresListedAt 
              ? new Date(coin.futuresListedAt).getTime() 
              : (coin.spotListedAt 
                ? new Date(coin.spotListedAt).getTime() 
                : (coin.createdAt ? new Date(coin.createdAt).getTime() : 0));
            
            // Include coins with valid timestamps that fall within the range
            // Also include coins with no valid timestamp (they may be new)
            if (listedAt === 0) return true;
            return (now - listedAt) <= maxAgeMs;
          });
        }
      }
      
      res.json(coins);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch coins" });
    }
  });

  app.get("/api/coins/suspicious", async (req, res) => {
    try {
      const minScore = parseInt(req.query.minScore as string) || 5;
      const coins = await storage.getSuspiciousCoins(minScore);
      res.json(coins);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch suspicious coins" });
    }
  });

  app.get("/api/coins/:id", async (req, res) => {
    try {
      const coin = await storage.getCoin(req.params.id);
      if (!coin) {
        return res.status(404).json({ error: "Coin not found" });
      }
      res.json(coin);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch coin" });
    }
  });

  app.post("/api/coins", async (req, res) => {
    try {
      const parsed = insertCoinSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.message });
      }
      const coin = await storage.createCoin(parsed.data);
      broadcast("coin_added", coin);
      res.status(201).json(coin);
    } catch (error) {
      res.status(500).json({ error: "Failed to create coin" });
    }
  });

  app.patch("/api/coins/:id/toggle-monitor", async (req, res) => {
    try {
      const coin = await storage.toggleCoinMonitor(req.params.id);
      if (!coin) {
        return res.status(404).json({ error: "Coin not found" });
      }
      broadcast("coin_updated", coin);
      res.json(coin);
    } catch (error) {
      res.status(500).json({ error: "Failed to toggle monitor" });
    }
  });

  app.delete("/api/coins/:id", async (req, res) => {
    try {
      await storage.deleteCoin(req.params.id);
      broadcast("coin_deleted", { id: req.params.id });
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete coin" });
    }
  });

  app.post("/api/coins/bulk-delete", async (req, res) => {
    try {
      const { ids } = req.body;
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ error: "ids array required" });
      }
      
      for (const id of ids) {
        await storage.deleteCoin(id);
      }
      
      broadcast("coins_bulk_deleted", { ids });
      res.json({ success: true, deleted: ids.length });
    } catch (error) {
      res.status(500).json({ error: "Failed to bulk delete coins" });
    }
  });

  app.post("/api/coins/add-manual", async (req, res) => {
    try {
      const { symbol } = req.body;
      if (!symbol || typeof symbol !== "string") {
        return res.status(400).json({ error: "symbol required" });
      }
      
      const cleanSymbol = symbol.toUpperCase().replace("_USDT", "").replace("USDT", "");
      
      const existingCoins = await storage.getAllCoins(1000);
      const existing = existingCoins.find(c => c.symbol === cleanSymbol);
      if (existing) {
        return res.status(400).json({ error: "Coin already exists" });
      }
      
      // Verify $1 price limit by fetching current price from MEXC
      // Also try futures contract price if spot price not available
      let verifiedPrice: number | null = null;
      
      // Try spot price first
      try {
        const priceResp = await fetch(`https://api.mexc.com/api/v3/ticker/price?symbol=${cleanSymbol}USDT`);
        if (priceResp.ok) {
          const priceData = await priceResp.json();
          const price = parseFloat(priceData.price);
          if (!isNaN(price)) {
            verifiedPrice = price;
          }
        }
      } catch (err) {
        // Spot price lookup failed, try futures
      }
      
      // Try futures price if spot failed
      if (verifiedPrice === null) {
        try {
          const futuresResp = await fetch(`https://contract.mexc.com/api/v1/contract/ticker?symbol=${cleanSymbol}_USDT`);
          if (futuresResp.ok) {
            const futuresData = await futuresResp.json();
            const price = parseFloat(futuresData?.data?.lastPrice);
            if (!isNaN(price)) {
              verifiedPrice = price;
            }
          }
        } catch (err) {
          // Futures price lookup also failed
        }
      }
      
      // Enforce $1 price limit
      if (verifiedPrice === null) {
        return res.status(400).json({ 
          error: `Unable to verify price for ${cleanSymbol}. Please ensure the symbol is valid and exists on MEXC.` 
        });
      }
      
      if (verifiedPrice > 1) {
        return res.status(400).json({ 
          error: `Coin price ($${verifiedPrice.toFixed(4)}) exceeds $1 limit. Only coins priced at $1 or below are tracked.` 
        });
      }
      
      const coin = await storage.createCoin({
        symbol: cleanSymbol,
        name: cleanSymbol,
        hasFutures: true,
        isMonitored: true,
        status: "watching",
        spotListedAt: new Date(),
        futuresListedAt: new Date(),
      });
      
      broadcast("coin_added", coin);
      res.status(201).json(coin);
    } catch (error) {
      res.status(500).json({ error: "Failed to add coin manually" });
    }
  });

  app.get("/api/coins/:id/alerts", async (req, res) => {
    try {
      const alerts = await storage.getAlertsForCoin(req.params.id);
      res.json(alerts);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch alerts" });
    }
  });

  app.get("/api/alerts", async (_req, res) => {
    try {
      const alerts = await storage.getActiveAlerts();
      res.json(alerts);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch alerts" });
    }
  });

  app.get("/api/alerts/history", async (_req, res) => {
    try {
      const alerts = await storage.getAlertHistory();
      res.json(alerts);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch alert history" });
    }
  });

  app.post("/api/alerts", async (req, res) => {
    try {
      const parsed = insertAlertSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.message });
      }
      const alert = await storage.createAlert(parsed.data);
      broadcast("new_alert", alert);
      res.status(201).json(alert);
    } catch (error) {
      res.status(500).json({ error: "Failed to create alert" });
    }
  });

  app.patch("/api/alerts/:id/dismiss", async (req, res) => {
    try {
      const alert = await storage.dismissAlert(req.params.id);
      if (!alert) {
        return res.status(404).json({ error: "Alert not found" });
      }
      broadcast("alert_dismissed", alert);
      res.json(alert);
    } catch (error) {
      res.status(500).json({ error: "Failed to dismiss alert" });
    }
  });

  app.patch("/api/alerts/:id/read", async (req, res) => {
    try {
      const alert = await storage.markAlertRead(req.params.id);
      if (!alert) {
        return res.status(404).json({ error: "Alert not found" });
      }
      broadcast("alert_read", alert);
      res.json(alert);
    } catch (error) {
      res.status(500).json({ error: "Failed to mark alert as read" });
    }
  });

  app.post("/api/alerts/mark-all-read", async (_req, res) => {
    try {
      await storage.markAllAlertsRead();
      broadcast("alerts_all_read", {});
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to mark all alerts as read" });
    }
  });

  app.post("/api/alerts/dismiss-all", async (_req, res) => {
    try {
      await storage.dismissAllAlerts();
      broadcast("alerts_all_dismissed", {});
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to dismiss all alerts" });
    }
  });

  app.delete("/api/alerts/clear-all", async (_req, res) => {
    try {
      await storage.clearAllAlerts();
      broadcast("alerts_all_cleared", {});
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to clear all alerts" });
    }
  });

  app.get("/api/settings", async (_req, res) => {
    try {
      const settings = await storage.getSettings();
      res.json(settings);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch settings" });
    }
  });

  app.put("/api/settings", async (req, res) => {
    try {
      const parsed = insertSettingsSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.message });
      }
      const settings = await storage.updateSettings(parsed.data);
      broadcast("settings_updated", settings);
      res.json(settings);
    } catch (error) {
      res.status(500).json({ error: "Failed to update settings" });
    }
  });

  app.get("/api/coins/:id/orderbook", async (req, res) => {
    try {
      const coin = await storage.getCoin(req.params.id);
      if (!coin) {
        return res.status(404).json({ error: "Coin not found" });
      }
      const orderbook = await fetchOrderbook(coin.symbol);
      res.json(orderbook);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch orderbook" });
    }
  });

  app.get("/api/coins/:id/long-short", async (req, res) => {
    try {
      const coin = await storage.getCoin(req.params.id);
      if (!coin) {
        return res.status(404).json({ error: "Coin not found" });
      }
      const ratio = await fetchLongShortRatio(coin.symbol);
      res.json(ratio);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch long/short ratio" });
    }
  });

  app.get("/api/coins/:id/trades", async (req, res) => {
    try {
      const coin = await storage.getCoin(req.params.id);
      if (!coin) {
        return res.status(404).json({ error: "Coin not found" });
      }
      const trades = await fetchRecentTrades(coin.symbol);
      res.json(trades);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch trades" });
    }
  });

  app.post("/api/seed", async (_req, res) => {
    try {
      const sampleCoins = [
        { symbol: "PEPE", name: "Pepe", chain: "ETH", hasFutures: true, isMonitored: true, status: "alert" },
        { symbol: "WIF", name: "dogwifhat", chain: "SOL", hasFutures: true, isMonitored: true, status: "watching" },
        { symbol: "BONK", name: "Bonk", chain: "SOL", hasFutures: true, isMonitored: true, status: "normal" },
        { symbol: "FLOKI", name: "Floki Inu", chain: "ETH", hasFutures: true, isMonitored: true, status: "alert" },
        { symbol: "MEME", name: "Memecoin", chain: "ETH", hasFutures: false, isMonitored: true, status: "watching" },
        { symbol: "SHIB", name: "Shiba Inu", chain: "ETH", hasFutures: true, isMonitored: false, status: "normal" },
      ];

      const createdCoins = [];
      for (const coinData of sampleCoins) {
        const coin = await storage.createCoin(coinData);
        createdCoins.push(coin);
        
        await storage.createMetrics({
          coinId: coin.id,
          spotVolume24h: Math.random() * 50000000,
          spotVolumeChange: (Math.random() - 0.3) * 500,
          spotPrice: Math.random() * 0.01,
          spotPriceChange: (Math.random() - 0.4) * 100,
          futuresOI: coin.hasFutures ? Math.random() * 20000000 : 0,
          futuresOIChange: coin.hasFutures ? (Math.random() - 0.3) * 200 : 0,
          futuresFundingRate: coin.hasFutures ? (Math.random() - 0.5) * 0.1 : 0,
          takerBuyRatio: 0.3 + Math.random() * 0.5,
          orderbookImbalance: (Math.random() - 0.5) * 2,
          riskScore: Math.floor(Math.random() * 100),
          volumeBaseline: Math.random() * 10000000,
          volumeMultiplier: 1 + Math.random() * 5,
          volumeHistory: Array.from({ length: 24 }, () => Math.random() * 5000000),
          priceHistory: Array.from({ length: 24 }, () => Math.random() * 0.01),
          oiHistory: coin.hasFutures ? Array.from({ length: 24 }, () => Math.random() * 10000000) : [],
        });
      }

      const alertTypes = ["volume_surge", "oi_surge", "high_risk", "price_spike"];
      const priorities = ["critical", "high", "medium", "low"];
      
      for (let i = 0; i < 8; i++) {
        const coin = createdCoins[Math.floor(Math.random() * createdCoins.length)];
        const type = alertTypes[Math.floor(Math.random() * alertTypes.length)];
        const priority = priorities[Math.floor(Math.random() * priorities.length)];
        
        await storage.createAlert({
          coinId: coin.id,
          type,
          priority,
          title: `${type.replace("_", " ").toUpperCase()} detected for ${coin.symbol}`,
          message: `Unusual ${type.replace("_", " ")} activity detected. Risk assessment in progress.`,
          metrics: { value: Math.random() * 100, threshold: 50 },
          isRead: Math.random() > 0.5,
          isDismissed: false,
        });
      }

      res.json({ success: true, coins: createdCoins.length, alerts: 8 });
    } catch (error) {
      res.status(500).json({ error: "Failed to seed data" });
    }
  });

  return httpServer;
}
