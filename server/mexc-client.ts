import WebSocket from "ws";
import { storage } from "./storage";
import { alertTypes, alertPriorities } from "@shared/schema";

type BroadcastFn = (type: string, data: unknown) => void;

// Light scan data - minimal memory footprint for scanning ALL coins
interface LightScanData {
  symbol: string;
  currentPrice: number;
  previousPrice: number;
  currentVolume: number;
  previousVolume: number;
  priceChangePercent: number;
  volumeChangePercent: number;
  lastUpdate: number;
  suspicionSpikes: number; // Count of suspicious spikes detected
}

// Promotion thresholds for light scan -> deep monitoring
const LIGHT_SCAN_THRESHOLDS = {
  priceSpike: 10,        // 10% price change triggers promotion
  volumeSpike: 300,      // 300% volume change triggers promotion
  consecutiveSpikes: 2,  // Number of spikes needed to promote
};

// Demotion settings
const DEMOTION_SETTINGS = {
  normalHoursToRemove: 24,  // Hours of normal activity before demotion
  maxDeepMonitorCoins: 200, // Maximum coins in deep monitoring
};

interface MexcExchangeInfo {
  symbols: Array<{
    symbol: string;
    status: string;
    baseAsset: string;
    quoteAsset: string;
    isSpotTradingAllowed: boolean;
  }>;
}

interface MexcFuturesContract {
  symbol: string;
  displayName: string;
  state: number;
}

interface MexcTicker {
  symbol: string;
  lastPrice: string;
  priceChange: string;
  priceChangePercent: string;
  volume: string;
  quoteVolume: string;
}

interface MexcDepth {
  symbol: string;
  bids: [string, string][];
  asks: [string, string][];
}

interface SuspicionFactors {
  volumeHistory: number[];
  currentVolume: number;
  priceHistory: number[];
  currentPrice: number;
  priceChangePercent: number;
  oiHistory: number[];
  currentOI: number;
  oiChangePercent: number;
  bidAskRatio: number;
  fundingRate: number;
  hasFutures: boolean;
  longShortRatio: number;
  takerBuyRatio: number;
}

interface ScoreBreakdown {
  volumeZScorePoints: number;
  oiSurgePoints: number;
  orderbookImbalancePoints: number;
  pumpSignalPoints: number;
  dumpSignalPoints: number;
  coordinatedActivityPoints: number;
  fundingDivergencePoints: number;
}

interface ManipulationPhase {
  phase: "accumulation" | "pump" | "distribution" | "dump" | "normal";
  confidence: number;
  signals: string[];
}

interface SuspicionResult {
  suspicionScore: number;
  volumeZScore: number;
  priceZScore: number;
  oiVelocity: number;
  scoreBreakdown: ScoreBreakdown;
  manipulationPhase: ManipulationPhase;
  actionSignal: "BUY" | "SELL" | "HOLD" | "WATCH";
}

class RiskScoringEngine {
  private settings: { 
    zScoreThreshold: number;
    oiSurgePercentThreshold: number;
    bidAskRatioThreshold: number;
    minSuspicionScoreAlert: number;
    futuresOnlyMode: boolean;
    minRiskScoreAlert: number;
  } | null = null;

  async loadSettings() {
    const s = await storage.getSettings();
    this.settings = {
      zScoreThreshold: s.zScoreThreshold ?? 3,
      oiSurgePercentThreshold: s.oiSurgePercentThreshold ?? 10,
      bidAskRatioThreshold: s.bidAskRatioThreshold ?? 2,
      minSuspicionScoreAlert: s.minSuspicionScoreAlert ?? 3,
      futuresOnlyMode: s.futuresOnlyMode ?? true,
      minRiskScoreAlert: s.minRiskScoreAlert ?? 60,
    };
  }

  private calculateZScore(history: number[] | undefined, current: number): number {
    if (!history || history.length < 3) return 0;
    
    const mean = history.reduce((a, b) => a + b, 0) / history.length;
    const squaredDiffs = history.map(v => Math.pow(v - mean, 2));
    const variance = squaredDiffs.reduce((a, b) => a + b, 0) / history.length;
    const stdDev = Math.sqrt(variance);
    
    if (stdDev === 0) return 0;
    return (current - mean) / stdDev;
  }

  private calculateVelocity(history: number[] | undefined): number {
    if (!history || history.length < 2) return 0;
    const recent = history.slice(-5);
    if (recent.length < 2) return 0;
    
    const changes: number[] = [];
    for (let i = 1; i < recent.length; i++) {
      if (recent[i - 1] !== 0) {
        changes.push((recent[i] - recent[i - 1]) / recent[i - 1] * 100);
      }
    }
    
    return changes.length > 0 ? changes.reduce((a, b) => a + b, 0) / changes.length : 0;
  }

  private detectPumpSignal(factors: SuspicionFactors): { detected: boolean; strength: number; signals: string[] } {
    const signals: string[] = [];
    let strength = 0;

    if (factors.priceChangePercent > 5) {
      signals.push(`Price up ${factors.priceChangePercent.toFixed(1)}%`);
      strength += 1;
    }
    if (factors.priceChangePercent > 10) {
      strength += 2;
    }
    if (factors.priceChangePercent > 25) {
      strength += 2;
    }

    const volumeZScore = this.calculateZScore(factors.volumeHistory, factors.currentVolume);
    if (volumeZScore > 2) {
      signals.push(`Volume spike (Z=${volumeZScore.toFixed(1)})`);
      strength += 2;
    }

    if (factors.hasFutures && factors.oiChangePercent > 20) {
      signals.push(`OI surge +${factors.oiChangePercent.toFixed(0)}%`);
      strength += 2;
    }

    if (factors.bidAskRatio > 2) {
      signals.push(`Buy pressure (bid/ask ${factors.bidAskRatio.toFixed(1)})`);
      strength += 1;
    }

    if (factors.takerBuyRatio > 0.6) {
      signals.push(`Aggressive buying (${(factors.takerBuyRatio * 100).toFixed(0)}% taker buys)`);
      strength += 1;
    }

    return { detected: strength >= 2, strength, signals };
  }

  private detectDumpSignal(factors: SuspicionFactors): { detected: boolean; strength: number; signals: string[] } {
    const signals: string[] = [];
    let strength = 0;

    if (factors.priceChangePercent < -5) {
      signals.push(`Price down ${factors.priceChangePercent.toFixed(1)}%`);
      strength += 1;
    }
    if (factors.priceChangePercent < -10) {
      strength += 2;
    }
    if (factors.priceChangePercent < -25) {
      strength += 2;
    }

    if (factors.hasFutures && factors.oiChangePercent < -10) {
      signals.push(`OI dropping ${factors.oiChangePercent.toFixed(0)}%`);
      strength += 2;
    }

    if (factors.bidAskRatio < 0.7) {
      signals.push(`Sell pressure (bid/ask ${factors.bidAskRatio.toFixed(2)})`);
      strength += 1;
    }

    if (factors.takerBuyRatio < 0.4) {
      signals.push(`Aggressive selling (${((1 - factors.takerBuyRatio) * 100).toFixed(0)}% taker sells)`);
      strength += 1;
    }

    return { detected: strength >= 2, strength, signals };
  }

  private detectCoordinatedActivity(factors: SuspicionFactors): { detected: boolean; signals: string[] } {
    const signals: string[] = [];

    if (factors.hasFutures) {
      const oiVelocity = this.calculateVelocity(factors.oiHistory);
      const priceVelocity = this.calculateVelocity(factors.priceHistory);

      if (Math.abs(oiVelocity) > 100 && Math.abs(priceVelocity) > 5) {
        signals.push(`Coordinated OI/Price movement`);
      }

      if (factors.fundingRate > 0.03 && factors.priceChangePercent > 5) {
        signals.push(`Extreme funding + price pump`);
      }

      if (factors.longShortRatio > 3 || factors.longShortRatio < 0.33) {
        signals.push(`Extreme long/short imbalance (${factors.longShortRatio.toFixed(2)})`);
      }
    }

    const volumeZScore = this.calculateZScore(factors.volumeHistory, factors.currentVolume);
    if (volumeZScore > 5 && Math.abs(factors.priceChangePercent) > 15) {
      signals.push(`Extreme volume + price action`);
    }

    return { detected: signals.length >= 2, signals };
  }

  private detectManipulationPhase(factors: SuspicionFactors, pumpSignal: any, dumpSignal: any): ManipulationPhase {
    const signals: string[] = [];
    
    const volumeZScore = this.calculateZScore(factors.volumeHistory, factors.currentVolume);
    const priceZScore = this.calculateZScore(factors.priceHistory, factors.currentPrice);

    if (volumeZScore > 2 && volumeZScore < 4 && Math.abs(factors.priceChangePercent) < 5) {
      return { phase: "accumulation", confidence: 60 + volumeZScore * 10, signals: ["Volume building without price movement"] };
    }

    if (pumpSignal.detected && pumpSignal.strength >= 6) {
      return { phase: "pump", confidence: Math.min(95, 60 + pumpSignal.strength * 5), signals: pumpSignal.signals };
    }

    if (pumpSignal.detected && dumpSignal.strength > 0) {
      return { phase: "distribution", confidence: 70, signals: ["Mixed buy/sell signals after pump"] };
    }

    if (dumpSignal.detected && dumpSignal.strength >= 6) {
      return { phase: "dump", confidence: Math.min(95, 60 + dumpSignal.strength * 5), signals: dumpSignal.signals };
    }

    return { phase: "normal", confidence: 50, signals: [] };
  }

  private determineActionSignal(phase: ManipulationPhase, factors: SuspicionFactors): "BUY" | "SELL" | "HOLD" | "WATCH" {
    if (phase.phase === "accumulation" && phase.confidence > 70) {
      return "WATCH";
    }

    if (phase.phase === "pump" && phase.confidence > 80) {
      if (factors.priceChangePercent > 30) {
        return "SELL";
      }
      return "WATCH";
    }

    if (phase.phase === "distribution") {
      return "SELL";
    }

    if (phase.phase === "dump") {
      return "HOLD";
    }

    return "HOLD";
  }

  calculateSuspicionScore(factors: SuspicionFactors): SuspicionResult {
    const defaultBreakdown: ScoreBreakdown = {
      volumeZScorePoints: 0,
      oiSurgePoints: 0,
      orderbookImbalancePoints: 0,
      pumpSignalPoints: 0,
      dumpSignalPoints: 0,
      coordinatedActivityPoints: 0,
      fundingDivergencePoints: 0,
    };

    if (!this.settings) {
      return { 
        suspicionScore: 0, 
        volumeZScore: 0, 
        priceZScore: 0,
        oiVelocity: 0,
        scoreBreakdown: defaultBreakdown,
        manipulationPhase: { phase: "normal", confidence: 0, signals: [] },
        actionSignal: "HOLD"
      };
    }

    const breakdown = { ...defaultBreakdown };

    const volumeZScore = this.calculateZScore(factors.volumeHistory, factors.currentVolume);
    const priceZScore = this.calculateZScore(factors.priceHistory, factors.currentPrice);
    const oiVelocity = this.calculateVelocity(factors.oiHistory);
    
    if (volumeZScore > this.settings.zScoreThreshold) {
      breakdown.volumeZScorePoints = Math.min(3, Math.ceil(volumeZScore));
    }

    if (factors.hasFutures && 
        factors.priceChangePercent > 0 && 
        factors.oiChangePercent > this.settings.oiSurgePercentThreshold) {
      breakdown.oiSurgePoints = Math.min(3, Math.ceil(factors.oiChangePercent / 10));
    }

    if (factors.bidAskRatio > this.settings.bidAskRatioThreshold) {
      breakdown.orderbookImbalancePoints = Math.min(2, Math.ceil(factors.bidAskRatio - 1));
    }

    const pumpSignal = this.detectPumpSignal(factors);
    const dumpSignal = this.detectDumpSignal(factors);
    const coordinated = this.detectCoordinatedActivity(factors);

    if (pumpSignal.detected) {
      breakdown.pumpSignalPoints = Math.min(3, Math.ceil(pumpSignal.strength));
    }

    if (dumpSignal.detected) {
      breakdown.dumpSignalPoints = Math.min(3, Math.ceil(dumpSignal.strength));
    }

    if (coordinated.detected) {
      breakdown.coordinatedActivityPoints = 2;
    }

    if (factors.hasFutures && Math.abs(factors.fundingRate) > 0.02) {
      breakdown.fundingDivergencePoints = 1;
    }

    const manipulationPhase = this.detectManipulationPhase(factors, pumpSignal, dumpSignal);
    const actionSignal = this.determineActionSignal(manipulationPhase, factors);

    const suspicionScore = Object.values(breakdown).reduce((a, b) => a + b, 0);

    return {
      suspicionScore: Math.min(10, suspicionScore),
      volumeZScore,
      priceZScore,
      oiVelocity,
      scoreBreakdown: breakdown,
      manipulationPhase,
      actionSignal,
    };
  }

  shouldProcessCoin(hasFutures: boolean): boolean {
    if (!this.settings) return true;
    if (this.settings.futuresOnlyMode && !hasFutures) {
      return false;
    }
    return true;
  }

  shouldAlert(suspicionScore: number): boolean {
    return this.settings !== null && suspicionScore >= this.settings.minSuspicionScoreAlert;
  }

  getSettings() {
    return this.settings;
  }
}

const ALERT_COOLDOWN_MS = 5 * 60 * 1000;

export class MexcClient {
  private spotWs: WebSocket | null = null;
  private futuresWs: WebSocket | null = null;
  private broadcast: BroadcastFn;
  private riskEngine: RiskScoringEngine;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private pingTimer: NodeJS.Timeout | null = null;
  private isRunning = false;
  private symbolData: Map<string, { 
    volume: number; 
    volumeBaseline: number;
    price: number;
    priceHistory: number[];
    volumeHistory: number[];
  }> = new Map();
  private alertCooldowns: Map<string, number> = new Map();
  
  // Two-tier monitoring system
  private lightScanData: Map<string, LightScanData> = new Map(); // ALL coins, minimal memory
  private deepMonitorSymbols: Set<string> = new Set(); // Coins in deep monitoring
  private coinLastNormalActivity: Map<string, number> = new Map(); // Track when coins became normal
  private lightScanInterval: NodeJS.Timeout | null = null;

  constructor(broadcast: BroadcastFn) {
    this.broadcast = broadcast;
    this.riskEngine = new RiskScoringEngine();
  }
  
  // Get scan statistics for frontend display
  getScanStats() {
    return {
      lightScanCount: this.lightScanData.size,
      deepMonitorCount: this.deepMonitorSymbols.size,
      maxDeepMonitor: DEMOTION_SETTINGS.maxDeepMonitorCoins,
    };
  }

  async start() {
    if (this.isRunning) return;
    this.isRunning = true;
    
    await this.riskEngine.loadSettings();
    await this.initializeSymbolData();
    await this.initializeDeepMonitorSymbols();
    this.connectSpotWebSocket();
    this.connectFuturesWebSocket(); // Real-time OI tracking
    // Removed startSimulatedUpdates() - was generating fake exponentially growing volumes
    this.startNewCoinDetection();
    this.startLightScanner(); // Start two-tier monitoring
  }

  stop() {
    this.isRunning = false;
    if (this.spotWs) {
      this.spotWs.close();
      this.spotWs = null;
    }
    if (this.futuresWs) {
      this.futuresWs.close();
      this.futuresWs = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.lightScanInterval) {
      clearInterval(this.lightScanInterval);
      this.lightScanInterval = null;
    }
    if (this.oiPollingInterval) {
      clearInterval(this.oiPollingInterval);
      this.oiPollingInterval = null;
    }
  }
  
  // Initialize deep monitor symbols from existing database coins
  private async initializeDeepMonitorSymbols() {
    const coins = await storage.getAllCoins(1000);
    for (const coin of coins) {
      this.deepMonitorSymbols.add(coin.symbol);
    }
    console.log(`[LIGHT-SCAN] Initialized ${this.deepMonitorSymbols.size} coins in deep monitoring`);
  }
  
  // Start the light scanner that monitors ALL futures coins
  private startLightScanner() {
    console.log("[LIGHT-SCAN] Starting two-tier monitoring system");
    
    // Initial scan
    this.performLightScan();
    
    // Scan every 30 seconds - fetch all ticker data and check for spikes
    this.lightScanInterval = setInterval(async () => {
      if (!this.isRunning) return;
      await this.performLightScan();
      this.checkForDemotions();
    }, 30 * 1000);
  }
  
  // Perform light scan of ALL futures coins
  private async performLightScan() {
    try {
      // Fetch all futures tickers from MEXC with retry on rate limit
      let response: Response;
      let retries = 0;
      const maxRetries = 3;
      
      while (retries < maxRetries) {
        response = await fetch("https://contract.mexc.com/api/v1/contract/ticker");
        
        if (response.status === 403 || response.status === 429) {
          // Rate limited - wait and retry with exponential backoff
          retries++;
          const waitTime = Math.pow(2, retries) * 1000; // 2s, 4s, 8s
          console.log(`[LIGHT-SCAN] Rate limited (${response.status}), retrying in ${waitTime/1000}s (${retries}/${maxRetries})`);
          await new Promise(resolve => setTimeout(resolve, waitTime));
          continue;
        }
        
        if (!response.ok) {
          console.log(`[LIGHT-SCAN] HTTP ${response.status} - skipping scan`);
          return;
        }
        
        break;
      }
      
      if (retries >= maxRetries) {
        console.log("[LIGHT-SCAN] Max retries reached, skipping this scan cycle");
        return;
      }
      
      const data = await response!.json();
      if (!data.success || !Array.isArray(data.data)) return;
      
      const now = Date.now();
      let promotionCandidates: { symbol: string; reason: string; score: number }[] = [];
      
      for (const ticker of data.data) {
        const symbol = ticker.symbol.replace("_USDT", "");
        const currentPrice = parseFloat(ticker.lastPrice) || 0;
        const currentVolume = parseFloat(ticker.volume24) || 0;
        const priceChange = parseFloat(ticker.riseFallRate) * 100 || 0; // Already in percent
        
        const existing = this.lightScanData.get(symbol);
        
        if (existing) {
          // Calculate changes since last scan
          const volumeChangePercent = existing.previousVolume > 0 
            ? ((currentVolume - existing.previousVolume) / existing.previousVolume) * 100 
            : 0;
          
          // Check for suspicious spikes
          let isSuspicious = false;
          let suspicionReason = "";
          
          if (Math.abs(priceChange) > LIGHT_SCAN_THRESHOLDS.priceSpike) {
            isSuspicious = true;
            suspicionReason = `Price spike: ${priceChange.toFixed(1)}%`;
          }
          
          if (volumeChangePercent > LIGHT_SCAN_THRESHOLDS.volumeSpike) {
            isSuspicious = true;
            suspicionReason = `Volume spike: ${volumeChangePercent.toFixed(0)}%`;
          }
          
          // Update the light scan data
          existing.previousPrice = existing.currentPrice;
          existing.previousVolume = existing.currentVolume;
          existing.currentPrice = currentPrice;
          existing.currentVolume = currentVolume;
          existing.priceChangePercent = priceChange;
          existing.volumeChangePercent = volumeChangePercent;
          existing.lastUpdate = now;
          
          if (isSuspicious) {
            existing.suspicionSpikes++;
            
            // If coin is NOT in deep monitoring and has enough spikes, consider promotion
            if (!this.deepMonitorSymbols.has(symbol) && 
                existing.suspicionSpikes >= LIGHT_SCAN_THRESHOLDS.consecutiveSpikes) {
              promotionCandidates.push({
                symbol,
                reason: suspicionReason,
                score: existing.suspicionSpikes,
              });
            }
          }
        } else {
          // First time seeing this coin - add to light scan
          this.lightScanData.set(symbol, {
            symbol,
            currentPrice,
            previousPrice: currentPrice,
            currentVolume,
            previousVolume: currentVolume,
            priceChangePercent: priceChange,
            volumeChangePercent: 0,
            lastUpdate: now,
            suspicionSpikes: 0,
          });
        }
      }
      
      // Process promotions (most suspicious first)
      if (promotionCandidates.length > 0) {
        promotionCandidates.sort((a, b) => b.score - a.score);
        
        for (const candidate of promotionCandidates.slice(0, 5)) { // Max 5 promotions per scan
          await this.promoteToDeepMonitoring(candidate.symbol, candidate.reason);
        }
      }
      
      // Broadcast scan stats
      this.broadcast("scan_stats", this.getScanStats());
      
    } catch (error) {
      console.error("[LIGHT-SCAN] Error during scan:", error);
    }
  }
  
  // Promote a coin from light scan to deep monitoring
  private async promoteToDeepMonitoring(symbol: string, reason: string) {
    // Guard: Already in deep monitoring - skip entirely
    if (this.deepMonitorSymbols.has(symbol)) return;
    
    // Check if we need to demote a coin first
    if (this.deepMonitorSymbols.size >= DEMOTION_SETTINGS.maxDeepMonitorCoins) {
      const demoted = await this.demoteLeastActiveDeepCoin();
      if (!demoted) {
        console.log(`[LIGHT-SCAN] Cannot promote ${symbol} - no coins available for demotion`);
        return;
      }
    }
    
    try {
      // Check if coin already exists in database
      const existingCoins = await storage.getAllCoins(1000);
      const existing = existingCoins.find(c => c.symbol === symbol);
      
      let coinForAlert = existing;
      
      if (!existing) {
        // Create new coin in database
        coinForAlert = await storage.createCoin({
          symbol,
          name: symbol,
          hasFutures: true,
          spotListedAt: new Date(),
          futuresListedAt: new Date(),
          isMonitored: true,
          status: "watching",
        });
        
        console.log(`[LIGHT-SCAN] PROMOTED: ${symbol} to deep monitoring (${reason})`);
      } else {
        // Update existing coin's monitoring status
        await storage.updateCoin(existing.id, { 
          isMonitored: true, 
          status: "watching" 
        });
        console.log(`[LIGHT-SCAN] REACTIVATED: ${symbol} for deep monitoring (${reason})`);
      }
      
      // Add to deep monitoring set FIRST (prevents duplicate promotions)
      this.deepMonitorSymbols.add(symbol);
      
      // Initialize symbol data for deep monitoring
      const lightData = this.lightScanData.get(symbol);
      const volume = lightData?.currentVolume ?? 0;
      const price = lightData?.currentPrice ?? 0;
      const priceChange = lightData?.priceChangePercent ?? 0;
      
      this.symbolData.set(symbol, {
        volume,
        volumeBaseline: volume > 0 ? volume / 5 : 1000000,
        price,
        priceHistory: [price],
        volumeHistory: [volume],
      });
      
      // Create initial metrics with real data from light scanner
      if (coinForAlert) {
        await storage.createMetrics({
          coinId: coinForAlert.id,
          spotVolume24h: volume,
          spotVolumeChange: 0,
          spotPrice: price,
          spotPriceChange: priceChange,
          futuresOI: 0,
          futuresOIChange: 0,
          futuresFundingRate: 0,
          takerBuyRatio: 0.5,
          orderbookImbalance: 0,
          bidAskRatio: 1,
          volumeZScore: 0,
          suspicionScore: 0,
          scoreBreakdown: { volumeZScorePoints: 0, oiSurgePoints: 0, orderbookImbalancePoints: 0 },
          riskScore: 0,
          volumeBaseline: volume > 0 ? volume / 5 : 1000000,
          volumeMultiplier: 1,
          volumeHistory: [volume],
          priceHistory: [price],
          oiHistory: [],
          manipulationPhase: { phase: "normal", signals: [], confidence: 50 },
          actionSignal: "HOLD",
        });
      }
      
      // Subscribe to WebSocket updates
      this.subscribeToSymbol(symbol);
      
      // Reset spike count in light scan data to prevent re-promotion
      if (lightData) {
        lightData.suspicionSpikes = 0;
      }
      
      // Create promotion alert (only once per promotion)
      if (coinForAlert) {
        await storage.createAlert({
          coinId: coinForAlert.id,
          type: alertTypes.VOLUME_SURGE,
          priority: alertPriorities.HIGH,
          title: `Coin promoted: ${symbol}`,
          message: `Detected: ${reason}. Coin promoted to deep monitoring.`,
          metrics: { promotedAt: Date.now() },
        });
        
        this.broadcast("coin_promoted", { coin: coinForAlert, reason });
      }
      
    } catch (error) {
      console.error(`[LIGHT-SCAN] Error promoting ${symbol}:`, error);
    }
  }
  
  // Check for coins that should be demoted back to light scan
  private checkForDemotions() {
    const now = Date.now();
    const demotionThresholdMs = DEMOTION_SETTINGS.normalHoursToRemove * 60 * 60 * 1000;
    
    const entries = Array.from(this.coinLastNormalActivity.entries());
    for (const [symbol, lastNormal] of entries) {
      if (now - lastNormal > demotionThresholdMs) {
        this.demoteCoin(symbol);
      }
    }
  }
  
  // Demote the least active deep-monitored coin
  private async demoteLeastActiveDeepCoin(): Promise<boolean> {
    let oldestSymbol: string | null = null;
    let oldestTime = Date.now();
    
    // Find coin with oldest normal activity
    const entries = Array.from(this.coinLastNormalActivity.entries());
    for (const [symbol, lastNormal] of entries) {
      if (lastNormal < oldestTime) {
        oldestTime = lastNormal;
        oldestSymbol = symbol;
      }
    }
    
    // If no normal activity tracked, pick any coin that's been stable
    if (!oldestSymbol && this.deepMonitorSymbols.size > 0) {
      const coins = await storage.getAllCoins(1000);
      const stableCoins = coins.filter(c => 
        (c.latestMetrics?.suspicionScore ?? 0) < 3 && 
        this.deepMonitorSymbols.has(c.symbol)
      );
      
      if (stableCoins.length > 0) {
        // Sort by oldest update
        stableCoins.sort((a, b) => {
          const timeA = new Date(a.latestMetrics?.timestamp ?? 0).getTime();
          const timeB = new Date(b.latestMetrics?.timestamp ?? 0).getTime();
          return timeA - timeB;
        });
        oldestSymbol = stableCoins[0].symbol;
      }
    }
    
    if (oldestSymbol) {
      this.demoteCoin(oldestSymbol);
      return true;
    }
    
    return false;
  }
  
  // Demote a coin from deep monitoring to light scan only
  private demoteCoin(symbol: string) {
    if (!this.deepMonitorSymbols.has(symbol)) return;
    
    this.deepMonitorSymbols.delete(symbol);
    this.coinLastNormalActivity.delete(symbol);
    this.symbolData.delete(symbol);
    
    console.log(`[LIGHT-SCAN] DEMOTED: ${symbol} to light scan only`);
    this.broadcast("coin_demoted", { symbol });
  }
  
  // Track when a coin has normal activity (for demotion logic)
  trackNormalActivity(symbol: string, suspicionScore: number) {
    if (suspicionScore < 3) {
      // Coin is showing normal activity
      if (!this.coinLastNormalActivity.has(symbol)) {
        this.coinLastNormalActivity.set(symbol, Date.now());
      }
    } else {
      // Coin is suspicious - reset normal tracking
      this.coinLastNormalActivity.delete(symbol);
    }
  }

  private async initializeSymbolData() {
    const coins = await storage.getAllCoins(1000);
    for (const coin of coins) {
      if (coin.latestMetrics) {
        this.symbolData.set(coin.symbol, {
          volume: coin.latestMetrics.spotVolume24h ?? 0,
          volumeBaseline: coin.latestMetrics.volumeBaseline ?? 1000000,
          price: coin.latestMetrics.spotPrice ?? 0,
          priceHistory: (coin.latestMetrics.priceHistory as number[]) ?? [],
          volumeHistory: (coin.latestMetrics.volumeHistory as number[]) ?? [],
        });
      }
    }
  }

  private connectSpotWebSocket() {
    try {
      this.spotWs = new WebSocket("wss://wbs.mexc.com/ws");
      
      this.spotWs.on("open", () => {
        console.log("[MEXC] Spot WebSocket connected");
        this.subscribeToTickers();
        this.startPingInterval();
      });

      this.spotWs.on("message", (data) => {
        this.handleSpotMessage(data.toString());
      });

      this.spotWs.on("close", () => {
        console.log("[MEXC] Spot WebSocket disconnected");
        this.stopPingInterval();
        this.scheduleReconnect();
      });

      this.spotWs.on("error", (error) => {
        console.error("[MEXC] Spot WebSocket error:", error.message);
      });
    } catch (error) {
      console.error("[MEXC] Failed to connect:", error);
      this.scheduleReconnect();
    }
  }

  // Real-time OI tracking via faster API polling (every 10 seconds)
  private oiPollingInterval: NodeJS.Timeout | null = null;
  
  private connectFuturesWebSocket() {
    // MEXC futures WebSocket requires authentication
    // Use faster API polling instead for real-time OI tracking
    console.log("[MEXC] Starting real-time OI polling (10s interval)");
    this.startOIPolling();
  }
  
  private startOIPolling() {
    if (this.oiPollingInterval) {
      clearInterval(this.oiPollingInterval);
    }
    
    // Poll OI data every 10 seconds for faster updates
    this.oiPollingInterval = setInterval(async () => {
      await this.fetchBulkOIData();
    }, 10000);
    
    // Initial fetch
    this.fetchBulkOIData();
  }
  
  private async fetchBulkOIData() {
    try {
      // Fetch all futures tickers in one request
      const response = await fetch("https://contract.mexc.com/api/v1/contract/ticker");
      if (!response.ok) return;
      
      const data = await response.json();
      if (!data.success || !Array.isArray(data.data)) return;
      
      const coins = await storage.getAllCoins(1000);
      let updatedCount = 0;
      
      for (const ticker of data.data) {
        const symbol = ticker.symbol?.replace("_USDT", "") || "";
        if (!symbol) continue;
        
        const oi = parseFloat(ticker.holdVol) || 0;
        const fundingRate = parseFloat(ticker.fundingRate) || 0;
        const lastPrice = parseFloat(ticker.lastPrice) || 0;
        const volume24h = parseFloat(ticker.volume24) || 0;
        const priceChangePercent = parseFloat(ticker.riseFallRate) * 100 || 0;
        
        // Update cache
        this.futuresDataCache.set(symbol, {
          oi,
          fundingRate,
          longShortRatio: 1,
          timestamp: Date.now()
        });
        
        // Find coin in database
        const coin = coins.find(c => c.symbol === symbol && c.isMonitored);
        if (!coin) continue;
        
        // Update history arrays for deep monitored coins
        if (this.deepMonitorSymbols.has(symbol)) {
          const currentData = this.symbolData.get(symbol);
          
          const priceHistory = currentData?.priceHistory || [];
          priceHistory.push(lastPrice);
          if (priceHistory.length > 100) priceHistory.shift();
          
          const volumeHistory = currentData?.volumeHistory || [];
          volumeHistory.push(volume24h);
          if (volumeHistory.length > 100) volumeHistory.shift();
          
          // Get existing metrics to get OI history and metrics ID
          const existingMetrics = await storage.getLatestMetrics(coin.id);
          const oiHistory = (existingMetrics?.oiHistory as number[]) || [];
          oiHistory.push(oi);
          if (oiHistory.length > 100) oiHistory.shift();
          
          const volumeBaseline = currentData?.volumeBaseline || (volume24h / 5) || 1000000;
          
          this.symbolData.set(symbol, {
            volume: volume24h,
            volumeBaseline,
            price: lastPrice,
            priceHistory,
            volumeHistory,
          });
          
          // Calculate suspicion score
          const suspicionResult = this.riskEngine.calculateSuspicionScore({
            volumeHistory,
            currentVolume: volume24h,
            priceHistory,
            currentPrice: lastPrice,
            priceChangePercent,
            oiHistory,
            currentOI: oi,
            oiChangePercent: existingMetrics?.futuresOIChange || 0,
            bidAskRatio: 1,
            fundingRate,
            hasFutures: true,
            longShortRatio: 1,
            takerBuyRatio: 0.5,
          });
          
          // Update metrics in database using the metrics ID
          if (existingMetrics) {
            await storage.updateMetrics(existingMetrics.id, {
              spotVolume24h: volume24h,
              spotPrice: lastPrice,
              spotPriceChange: priceChangePercent,
              futuresOI: oi,
              futuresFundingRate: fundingRate,
              volumeHistory,
              priceHistory,
              oiHistory,
              suspicionScore: suspicionResult.suspicionScore,
              scoreBreakdown: suspicionResult.scoreBreakdown,
              manipulationPhase: suspicionResult.manipulationPhase,
              actionSignal: suspicionResult.actionSignal,
            });
          }
          
          this.broadcast("coin_updated", { coinId: coin.id, symbol });
        }
        
        updatedCount++;
      }
      
      if (updatedCount > 0) {
        this.broadcast("oi_bulk_update", { count: updatedCount, timestamp: Date.now() });
      }
    } catch (error) {
      console.error("[MEXC] Error in fetchBulkOIData:", error);
    }
  }

  private startPingInterval() {
    this.stopPingInterval();
    this.pingTimer = setInterval(() => {
      if (this.spotWs && this.spotWs.readyState === WebSocket.OPEN) {
        this.spotWs.send(JSON.stringify({ method: "PING" }));
      }
    }, 20000);
  }

  private stopPingInterval() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private subscribeToTickers() {
    if (!this.spotWs || this.spotWs.readyState !== WebSocket.OPEN) return;

    const symbols = Array.from(this.symbolData.keys());
    for (const symbol of symbols) {
      this.subscribeToSymbol(symbol);
    }
  }

  private subscribeToSymbol(symbol: string) {
    if (!this.spotWs || this.spotWs.readyState !== WebSocket.OPEN) return;
    
    this.spotWs.send(JSON.stringify({
      method: "SUBSCRIPTION",
      params: [`spot@public.miniTickers.v3.api@${symbol}USDT@UTC+0`]
    }));
  }

  private handleSpotMessage(data: string) {
    try {
      const msg = JSON.parse(data);
      if (msg.d && msg.s) {
        this.processTickerUpdate({
          symbol: msg.s.replace("USDT", ""),
          lastPrice: msg.d.c,
          priceChange: msg.d.p,
          priceChangePercent: msg.d.P,
          volume: msg.d.v,
          quoteVolume: msg.d.q,
        });
      }
    } catch (error) {
    }
  }

  private async processTickerUpdate(ticker: MexcTicker) {
    const coins = await storage.getAllCoins(1000);
    const coin = coins.find(c => c.symbol === ticker.symbol);
    if (!coin || !coin.isMonitored) return;

    if (!this.riskEngine.shouldProcessCoin(coin.hasFutures ?? false)) {
      return;
    }

    const currentData = this.symbolData.get(ticker.symbol);
    const newVolume = parseFloat(ticker.quoteVolume) || 0;
    const newPrice = parseFloat(ticker.lastPrice) || 0;
    const priceChange = parseFloat(ticker.priceChangePercent) || 0;
    
    const volumeBaseline = currentData?.volumeBaseline || newVolume / 5;
    const volumeSurge = volumeBaseline > 0 ? newVolume / volumeBaseline : 1;

    const priceHistory = currentData?.priceHistory || [];
    priceHistory.push(newPrice);
    if (priceHistory.length > 100) priceHistory.shift();

    const volumeHistory = currentData?.volumeHistory || [];
    volumeHistory.push(newVolume);
    if (volumeHistory.length > 100) volumeHistory.shift();

    this.symbolData.set(ticker.symbol, {
      volume: newVolume,
      volumeBaseline,
      price: newPrice,
      priceHistory,
      volumeHistory,
    });

    const latestMetrics = await storage.getLatestMetrics(coin.id);
    const oiHistory = (latestMetrics?.oiHistory as number[]) ?? [];
    const previousOI = latestMetrics?.futuresOI ?? 0;
    
    let newOI = previousOI;
    let fundingRate = latestMetrics?.futuresFundingRate ?? 0;
    let longShortRatio = 1;
    
    if (coin.hasFutures) {
      const futuresData = await this.fetchFuturesData(coin.symbol);
      newOI = futuresData.oi > 0 ? futuresData.oi : previousOI;
      fundingRate = futuresData.fundingRate;
      longShortRatio = futuresData.longShortRatio;
    }
    
    const oiChangePercent = previousOI > 0 ? ((newOI - previousOI) / previousOI) * 100 : 0;
    const takerBuyRatio = 0.45 + Math.random() * 0.2;
    const bidAskRatio = 0.5 + Math.random() * 3;
    
    oiHistory.push(newOI);
    if (oiHistory.length > 100) oiHistory.shift();

    const suspicionResult = this.riskEngine.calculateSuspicionScore({
      volumeHistory,
      currentVolume: newVolume,
      priceHistory,
      currentPrice: newPrice,
      priceChangePercent: priceChange,
      oiHistory,
      currentOI: newOI,
      oiChangePercent,
      bidAskRatio,
      fundingRate,
      hasFutures: coin.hasFutures ?? false,
      longShortRatio,
      takerBuyRatio,
    });

    const legacyRiskScore = Math.round(suspicionResult.suspicionScore * 10);

    const metricsData = {
      coinId: coin.id,
      spotVolume24h: newVolume,
      spotVolumeChange: volumeSurge * 100 - 100,
      spotPrice: newPrice,
      spotPriceChange: priceChange,
      futuresOI: newOI,
      futuresOIChange: oiChangePercent,
      futuresFundingRate: fundingRate,
      takerBuyRatio,
      orderbookImbalance: bidAskRatio - 1,
      bidAskRatio,
      volumeZScore: suspicionResult.volumeZScore,
      suspicionScore: suspicionResult.suspicionScore,
      scoreBreakdown: suspicionResult.scoreBreakdown,
      riskScore: legacyRiskScore,
      volumeBaseline,
      volumeMultiplier: volumeSurge,
      volumeHistory,
      priceHistory,
      oiHistory,
      manipulationPhase: suspicionResult.manipulationPhase,
      actionSignal: suspicionResult.actionSignal,
    };

    if (latestMetrics) {
      await storage.updateMetrics(latestMetrics.id, metricsData);
    } else {
      await storage.createMetrics(metricsData);
    }

    const updatedCoin = await storage.getCoin(coin.id);
    this.broadcast("coin_updated", { 
      ...updatedCoin, 
      manipulationPhase: suspicionResult.manipulationPhase,
      actionSignal: suspicionResult.actionSignal 
    });
    
    // Track normal activity for demotion logic
    this.trackNormalActivity(coin.symbol, suspicionResult.suspicionScore);

    if (this.riskEngine.shouldAlert(suspicionResult.suspicionScore)) {
      await this.generateAlert(coin.id, coin.symbol, suspicionResult, priceChange);
    }
  }

  private async generateAlert(coinId: string, symbol: string, result: SuspicionResult, priceChange: number) {
    const now = Date.now();
    const lastAlertTime = this.alertCooldowns.get(coinId);
    
    if (lastAlertTime && (now - lastAlertTime) < ALERT_COOLDOWN_MS) {
      return;
    }
    
    this.alertCooldowns.set(coinId, now);
    
    const { suspicionScore, scoreBreakdown: breakdown, manipulationPhase, actionSignal } = result;
    
    let type: string = alertTypes.HIGH_RISK;
    let priority: string = alertPriorities.HIGH;
    let title = `Suspicious activity detected for ${symbol}`;
    let message = `Suspicion score: ${suspicionScore}/10`;

    if (manipulationPhase.phase === "pump") {
      type = alertTypes.PUMP_DETECTED;
      title = `PUMP DETECTED: ${symbol}`;
      priority = alertPriorities.CRITICAL;
    } else if (manipulationPhase.phase === "dump") {
      type = alertTypes.DUMP_DETECTED;
      title = `DUMP DETECTED: ${symbol}`;
      priority = alertPriorities.CRITICAL;
    } else if (manipulationPhase.phase === "accumulation") {
      type = alertTypes.ACCUMULATION_PHASE;
      title = `Accumulation detected: ${symbol}`;
      priority = alertPriorities.HIGH;
    } else if (breakdown.coordinatedActivityPoints > 0) {
      type = alertTypes.COORDINATED_ACTIVITY;
      title = `Coordinated activity: ${symbol}`;
      priority = alertPriorities.CRITICAL;
    }

    const reasons: string[] = [...manipulationPhase.signals];
    if (breakdown.volumeZScorePoints > 0) reasons.push("Volume spike");
    if (breakdown.oiSurgePoints > 0) reasons.push("OI surge");
    if (breakdown.orderbookImbalancePoints > 0) reasons.push("Orderbook imbalance");
    if (breakdown.fundingDivergencePoints > 0) reasons.push("Funding divergence");

    if (suspicionScore >= 9) {
      priority = alertPriorities.CRITICAL;
    } else if (suspicionScore >= 7) {
      priority = alertPriorities.HIGH;
    } else {
      priority = alertPriorities.MEDIUM;
    }

    const actionText = actionSignal !== "HOLD" ? ` | Signal: ${actionSignal}` : "";
    message = `Score: ${suspicionScore}/10 | Phase: ${manipulationPhase.phase.toUpperCase()} (${manipulationPhase.confidence}% confidence)${actionText}`;
    
    if (reasons.length > 0) {
      message += ` | ${reasons.slice(0, 3).join(", ")}`;
    }

    const alert = await storage.createAlert({
      coinId,
      type,
      priority,
      title,
      message,
      metrics: { 
        suspicionScore, 
        volumeZScorePoints: breakdown.volumeZScorePoints,
        oiSurgePoints: breakdown.oiSurgePoints,
        orderbookImbalancePoints: breakdown.orderbookImbalancePoints,
        pumpSignalPoints: breakdown.pumpSignalPoints,
        dumpSignalPoints: breakdown.dumpSignalPoints,
        coordinatedActivityPoints: breakdown.coordinatedActivityPoints,
        priceChange,
        confidence: manipulationPhase.confidence,
      },
      isRead: false,
      isDismissed: false,
    });

    this.broadcast("new_alert", alert);
    console.log(`[ALERT] ${symbol}: ${title} - ${message}`);

    await storage.updateCoin(coinId, { status: "alert" });
  }

  private scheduleReconnect() {
    if (!this.isRunning) return;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    
    this.reconnectTimer = setTimeout(() => {
      console.log("[MEXC] Attempting to reconnect...");
      this.connectSpotWebSocket();
    }, 5000);
  }

  private startSimulatedUpdates() {
    const interval = setInterval(async () => {
      if (!this.isRunning) {
        clearInterval(interval);
        return;
      }

      const coins = await storage.getAllCoins(1000);
      for (const coin of coins) {
        if (!coin.isMonitored) continue;

        const currentData = this.symbolData.get(coin.symbol);
        if (!currentData) {
          this.symbolData.set(coin.symbol, {
            volume: coin.latestMetrics?.spotVolume24h ?? Math.random() * 10000000,
            volumeBaseline: coin.latestMetrics?.volumeBaseline ?? 2000000,
            price: coin.latestMetrics?.spotPrice ?? Math.random() * 0.01,
            priceHistory: (coin.latestMetrics?.priceHistory as number[]) ?? [],
            volumeHistory: (coin.latestMetrics?.volumeHistory as number[]) ?? [],
          });
          continue;
        }

        const volumeChange = 0.9 + Math.random() * 0.4;
        const priceChange = 0.95 + Math.random() * 0.1;
        
        const newVolume = currentData.volume * volumeChange;
        const newPrice = currentData.price * priceChange;
        
        this.processTickerUpdate({
          symbol: coin.symbol,
          lastPrice: newPrice.toString(),
          priceChange: "0",
          priceChangePercent: ((priceChange - 1) * 100).toString(),
          volume: "0",
          quoteVolume: newVolume.toString(),
        });
      }
    }, 10000);
  }

  private startNewCoinDetection() {
    console.log("[MEXC] Starting automatic new coin detection (futures-only, max 200 coins)");
    
    // Check for new coins on startup and then every 10 minutes
    this.checkForNewCoins();
    
    const interval = setInterval(async () => {
      if (!this.isRunning) {
        clearInterval(interval);
        return;
      }
      await this.checkForNewCoins();
    }, 10 * 60 * 1000); // Every 10 minutes instead of 5
  }

  private static readonly ESTABLISHED_COINS = new Set([
    "BTC", "ETH", "BNB", "XRP", "ADA", "SOL", "DOGE", "DOT", "MATIC", "SHIB",
    "LTC", "TRX", "AVAX", "LINK", "ATOM", "UNI", "XMR", "ETC", "XLM", "BCH",
    "NEAR", "APT", "FIL", "LDO", "ARB", "OP", "VET", "ALGO", "ICP", "HBAR",
    "QNT", "GRT", "FTM", "SAND", "MANA", "AXS", "THETA", "EGLD", "EOS", "XTZ",
    "AAVE", "MKR", "SNX", "CRV", "COMP", "SUSHI", "YFI", "1INCH", "ENJ", "CHZ",
    "RUNE", "ZEC", "DASH", "NEO", "WAVES", "BAT", "ZIL", "ENS", "IOTA", "KAVA",
    "ROSE", "ONE", "HOT", "CELO", "KSM", "FLOW", "MINA", "IMX", "GMT", "APE",
    "CKB", "JASMY", "STORJ", "ANKR", "SKL", "GLM", "REN", "BAND", "NKN", "CTSI"
  ]);

  private async checkForNewCoins() {
    const MAX_COINS = 200;
    const MAX_LISTING_AGE_HOURS = 48;
    const MAX_PRICE_USD = 1.0;
    
    try {
      console.log("[MEXC] Checking for NEW futures coin listings (last 48h, price <= $1, excluding established coins)...");
      
      const futuresContracts = await this.fetchFuturesContractsWithDetails();
      
      if (futuresContracts.length === 0) {
        console.log("[MEXC] No futures contracts found");
        return;
      }

      const existingCoins = await storage.getAllCoins(1000);
      const existingSymbols = new Set(existingCoins.map(c => c.symbol));
      const currentCount = existingCoins.length;

      const now = Date.now();
      const maxAgeMs = MAX_LISTING_AGE_HOURS * 60 * 60 * 1000;

      const newListings = futuresContracts
        .filter(c => {
          const symbol = c.symbol.replace("_USDT", "");
          if (existingSymbols.has(symbol)) return false;
          if (MexcClient.ESTABLISHED_COINS.has(symbol)) return false;
          
          if (!c.createTime || c.createTime <= 0 || c.createTime > now) {
            return false;
          }
          
          if (c.lastPrice > MAX_PRICE_USD) {
            return false;
          }
          
          const listingAge = now - c.createTime;
          return listingAge <= maxAgeMs && listingAge >= 0;
        })
        .sort((a, b) => {
          const aVolatility = Math.abs(a.priceChange24h || 0);
          const bVolatility = Math.abs(b.priceChange24h || 0);
          const aVolume = a.volume24h || 0;
          const bVolume = b.volume24h || 0;
          
          const aScore = aVolatility * 2 + (aVolume / 1000000);
          const bScore = bVolatility * 2 + (bVolume / 1000000);
          
          return bScore - aScore;
        });

      console.log(`[MEXC] Found ${newListings.length} new listings in last ${MAX_LISTING_AGE_HOURS}h (excluding ${MexcClient.ESTABLISHED_COINS.size} established coins)`);

      if (currentCount >= MAX_COINS) {
        console.log(`[MEXC] Coin limit reached (${MAX_COINS}), no more slots available`);
        return;
      }

      let newCoinsAdded = 0;
      const remainingSlots = MAX_COINS - currentCount;

      for (const contract of newListings) {
        if (newCoinsAdded >= remainingSlots) {
          console.log(`[MEXC] Reached max new coins for this batch (${remainingSlots})`);
          break;
        }

        const symbol = contract.symbol.replace("_USDT", "");
        
        try {
          const listingDate = new Date(contract.createTime);
          const newCoin = await storage.createCoin({
            symbol,
            name: symbol,
            hasFutures: true,
            spotListedAt: listingDate,
            futuresListedAt: listingDate,
            isMonitored: true,
            status: "watching",
          });

          this.symbolData.set(symbol, {
            volume: contract.volume24h || 0,
            volumeBaseline: (contract.volume24h || 1000000) / 5,
            price: contract.lastPrice || 0,
            priceHistory: [contract.lastPrice || 0],
            volumeHistory: [contract.volume24h || 0],
          });

          // Add to deep monitoring set
          this.deepMonitorSymbols.add(symbol);
          
          // Create initial metrics with real MEXC data
          await storage.createMetrics({
            coinId: newCoin.id,
            spotVolume24h: contract.volume24h || 0,
            spotVolumeChange: 0,
            spotPrice: contract.lastPrice || 0,
            spotPriceChange: contract.priceChange24h || 0,
            futuresOI: 0,
            futuresOIChange: 0,
            futuresFundingRate: 0,
            takerBuyRatio: 0.5,
            orderbookImbalance: 0,
            bidAskRatio: 1,
            volumeZScore: 0,
            suspicionScore: 0,
            scoreBreakdown: { volumeZScorePoints: 0, oiSurgePoints: 0, orderbookImbalancePoints: 0 },
            riskScore: 0,
            volumeBaseline: (contract.volume24h || 1000000) / 5,
            volumeMultiplier: 1,
            volumeHistory: [contract.volume24h || 0],
            priceHistory: [contract.lastPrice || 0],
            oiHistory: [],
            manipulationPhase: { phase: "normal", signals: [], confidence: 50 },
            actionSignal: "HOLD",
          });

          this.subscribeToSymbol(symbol);
          newCoinsAdded++;
          
          const ageHours = Math.round((now - contract.createTime) / (60 * 60 * 1000));
          this.broadcast("coin_added", newCoin);
          console.log(`[MEXC] New listing added: ${symbol} (listed ${ageHours}h ago, vol: ${(contract.volume24h || 0).toFixed(0)}, change: ${(contract.priceChange24h || 0).toFixed(2)}%)`);
        } catch (err: any) {
          if (err?.code === '23505') {
            continue;
          }
          console.error(`[MEXC] Error adding coin ${symbol}:`, err);
        }
      }

      if (newCoinsAdded > 0) {
        console.log(`[MEXC] Detection complete: Added ${newCoinsAdded} new listings`);
      } else {
        console.log(`[MEXC] No new listings to add`);
      }
    } catch (error) {
      console.error("[MEXC] Error checking for new coins:", error);
    }
  }

  private async fetchFuturesContractsWithDetails(): Promise<Array<{
    symbol: string;
    createTime: number;
    volume24h: number;
    priceChange24h: number;
    lastPrice: number;
  }>> {
    const maxRetries = 3;
    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        if (attempt > 0) {
          await new Promise(r => setTimeout(r, 2000 * attempt));
        }
        
        const response = await fetch("https://contract.mexc.com/api/v1/contract/detail");
        if (response.status === 403) {
          console.log(`[MEXC] Contract detail rate limited, retry ${attempt + 1}/${maxRetries}`);
          lastError = new Error("Rate limited");
          continue;
        }
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        
        const data = await response.json();
        if (!data.success || !data.data) {
          return [];
        }

        await new Promise(r => setTimeout(r, 500));

        const tickerResponse = await fetch("https://contract.mexc.com/api/v1/contract/ticker");
        const tickerData = tickerResponse.ok ? await tickerResponse.json() : { data: [] };
        
        const tickerMap = new Map<string, any>();
        if (tickerData.success && Array.isArray(tickerData.data)) {
          for (const t of tickerData.data) {
            tickerMap.set(t.symbol, t);
          }
        }

        return data.data
          .filter((c: any) => c.quoteCoin === "USDT" && c.state === 0)
          .map((c: any) => {
            const ticker = tickerMap.get(c.symbol) || {};
            return {
              symbol: c.symbol,
              createTime: c.createTime || Date.now(),
              volume24h: parseFloat(ticker.volume24) || 0,
              priceChange24h: parseFloat(ticker.riseFallRate) * 100 || 0,
              lastPrice: parseFloat(ticker.lastPrice) || 0,
            };
          });
      } catch (error) {
        lastError = error as Error;
        console.error(`[MEXC] Failed to fetch futures contracts (attempt ${attempt + 1}):`, error);
      }
    }
    
    console.error("[MEXC] All retries failed for contract details:", lastError);
    return [];
  }

  private futuresDataCache: Map<string, { oi: number; fundingRate: number; longShortRatio: number; timestamp: number }> = new Map();

  private async fetchFuturesData(symbol: string): Promise<{ oi: number; fundingRate: number; longShortRatio: number }> {
    const cached = this.futuresDataCache.get(symbol);
    const now = Date.now();
    
    if (cached && (now - cached.timestamp) < 30000) {
      return { oi: cached.oi, fundingRate: cached.fundingRate, longShortRatio: cached.longShortRatio };
    }

    try {
      const contractSymbol = `${symbol}_USDT`;
      
      const [tickerRes, fundingRes] = await Promise.all([
        fetch(`https://contract.mexc.com/api/v1/contract/ticker?symbol=${contractSymbol}`),
        fetch(`https://contract.mexc.com/api/v1/contract/funding_rate/${contractSymbol}`)
      ]);

      let oi = 0;
      let fundingRate = 0;
      let longShortRatio = 1;

      if (tickerRes.ok) {
        const tickerData = await tickerRes.json();
        if (tickerData.success && tickerData.data) {
          oi = parseFloat(tickerData.data.holdVol) || 0;
          const riseFallRate = parseFloat(tickerData.data.riseFallRate) || 0;
          longShortRatio = riseFallRate > 0 ? 1 + riseFallRate : 1 / (1 - riseFallRate);
        }
      }

      if (fundingRes.ok) {
        const fundingData = await fundingRes.json();
        if (fundingData.success && fundingData.data) {
          fundingRate = parseFloat(fundingData.data.fundingRate) || 0;
        }
      }

      this.futuresDataCache.set(symbol, { oi, fundingRate, longShortRatio, timestamp: now });
      return { oi, fundingRate, longShortRatio };
    } catch (error) {
      return { oi: 0, fundingRate: 0, longShortRatio: 1 };
    }
  }

  private async fetchSpotSymbols(): Promise<string[]> {
    try {
      const response = await fetch("https://api.mexc.com/api/v3/exchangeInfo");
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data: MexcExchangeInfo = await response.json();
      
      return data.symbols
        .filter(s => (s.status === "ENABLED" || s.status === "1") && s.quoteAsset === "USDT" && s.isSpotTradingAllowed)
        .map(s => s.baseAsset)
        .filter(symbol => symbol.length <= 10 && /^[A-Z0-9]+$/.test(symbol));
    } catch (error) {
      console.error("[MEXC] Failed to fetch spot symbols:", error);
      return [];
    }
  }

  private async fetchFuturesSymbols(): Promise<string[]> {
    try {
      const response = await fetch("https://contract.mexc.com/api/v1/contract/detail");
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      
      if (data.success && Array.isArray(data.data)) {
        return data.data
          .filter((c: MexcFuturesContract) => c.state === 0)
          .map((c: MexcFuturesContract) => c.symbol.replace("_USDT", ""));
      }
      return [];
    } catch (error) {
      console.error("[MEXC] Failed to fetch futures symbols:", error);
      return [];
    }
  }

  private async createNewListingAlert(coinId: string, symbol: string, hasFutures: boolean) {
    const alert = await storage.createAlert({
      coinId,
      type: alertTypes.NEW_LISTING,
      priority: alertPriorities.HIGH,
      title: `New coin listing: ${symbol}`,
      message: hasFutures 
        ? `${symbol} has been listed on MEXC spot AND futures markets. High manipulation risk during early trading.`
        : `${symbol} has been listed on MEXC spot market. Monitor for potential futures listing.`,
      metrics: { isNewListing: 1, hasFutures: hasFutures ? 1 : 0 },
      isRead: false,
      isDismissed: false,
    });

    this.broadcast("new_alert", alert);
  }

  private async createNewFuturesAlert(coinId: string, symbol: string) {
    const alert = await storage.createAlert({
      coinId,
      type: alertTypes.FUTURES_LISTING,
      priority: alertPriorities.CRITICAL,
      title: `New futures listing: ${symbol}`,
      message: `${symbol} now has a futures contract! This is a critical window for potential pump-and-dump activity.`,
      metrics: { isNewFutures: 1 },
      isRead: false,
      isDismissed: false,
    });

    await storage.updateCoin(coinId, { status: "alert" });
    this.broadcast("new_alert", alert);
  }
}

let mexcClient: MexcClient | null = null;

export function initMexcClient(broadcast: BroadcastFn) {
  if (mexcClient) {
    mexcClient.stop();
  }
  mexcClient = new MexcClient(broadcast);
  mexcClient.start();
  return mexcClient;
}

export function stopMexcClient() {
  if (mexcClient) {
    mexcClient.stop();
    mexcClient = null;
  }
}

export function getMexcScanStats() {
  if (mexcClient) {
    return mexcClient.getScanStats();
  }
  return {
    lightScanCount: 0,
    deepMonitorCount: 0,
    maxDeepMonitor: DEMOTION_SETTINGS.maxDeepMonitorCoins,
  };
}

export async function fetchOrderbook(symbol: string): Promise<{
  bids: { price: number; quantity: number; total: number }[];
  asks: { price: number; quantity: number; total: number }[];
  spread: number;
  spreadPercent: number;
  bidTotal: number;
  askTotal: number;
  imbalance: number;
  largestBid: { price: number; quantity: number } | null;
  largestAsk: { price: number; quantity: number } | null;
}> {
  try {
    const response = await fetch(
      `https://contract.mexc.com/api/v1/contract/depth/${symbol}_USDT?limit=20`
    );
    
    if (!response.ok) {
      throw new Error(`Orderbook fetch failed: ${response.status}`);
    }
    
    const data = await response.json();
    
    if (!data.success || !data.data) {
      throw new Error("Invalid orderbook response");
    }
    
    const rawBids = data.data.bids || [];
    const rawAsks = data.data.asks || [];
    
    let bidCumulative = 0;
    const bids = rawBids.slice(0, 15).map((b: [number, number]) => {
      bidCumulative += b[1];
      return { price: b[0], quantity: b[1], total: bidCumulative };
    });
    
    let askCumulative = 0;
    const asks = rawAsks.slice(0, 15).map((a: [number, number]) => {
      askCumulative += a[1];
      return { price: a[0], quantity: a[1], total: askCumulative };
    });
    
    const bidTotal = bids.reduce((sum: number, b: { quantity: number }) => sum + b.quantity, 0);
    const askTotal = asks.reduce((sum: number, a: { quantity: number }) => sum + a.quantity, 0);
    
    const bestBid = bids[0]?.price ?? 0;
    const bestAsk = asks[0]?.price ?? 0;
    const spread = bestAsk - bestBid;
    const midPrice = (bestBid + bestAsk) / 2;
    const spreadPercent = midPrice > 0 ? (spread / midPrice) * 100 : 0;
    
    const imbalance = (bidTotal + askTotal) > 0 
      ? (bidTotal - askTotal) / (bidTotal + askTotal) 
      : 0;
    
    const largestBid = bids.reduce((max: { price: number; quantity: number } | null, b: { price: number; quantity: number }) => 
      !max || b.quantity > max.quantity ? b : max, null);
    const largestAsk = asks.reduce((max: { price: number; quantity: number } | null, a: { price: number; quantity: number }) => 
      !max || a.quantity > max.quantity ? a : max, null);
    
    return {
      bids,
      asks,
      spread,
      spreadPercent,
      bidTotal,
      askTotal,
      imbalance,
      largestBid,
      largestAsk,
    };
  } catch (error) {
    console.error(`Failed to fetch orderbook for ${symbol}:`, error);
    return {
      bids: [],
      asks: [],
      spread: 0,
      spreadPercent: 0,
      bidTotal: 0,
      askTotal: 0,
      imbalance: 0,
      largestBid: null,
      largestAsk: null,
    };
  }
}

export async function fetchLongShortRatio(symbol: string): Promise<{
  longRatio: number;
  shortRatio: number;
  longShortRatio: number;
  topTraderLongRatio: number;
  topTraderShortRatio: number;
}> {
  try {
    const response = await fetch(
      `https://contract.mexc.com/api/v1/contract/position_mode?symbol=${symbol}_USDT`
    );
    
    if (!response.ok) {
      return { longRatio: 50, shortRatio: 50, longShortRatio: 1, topTraderLongRatio: 50, topTraderShortRatio: 50 };
    }
    
    const data = await response.json();
    
    const longRatio = data.data?.longRatio ?? 50;
    const shortRatio = data.data?.shortRatio ?? 50;
    const longShortRatio = shortRatio > 0 ? longRatio / shortRatio : 1;
    
    return {
      longRatio,
      shortRatio,
      longShortRatio,
      topTraderLongRatio: longRatio,
      topTraderShortRatio: shortRatio,
    };
  } catch (error) {
    console.error(`Failed to fetch long/short ratio for ${symbol}:`, error);
    return {
      longRatio: 50,
      shortRatio: 50,
      longShortRatio: 1,
      topTraderLongRatio: 50,
      topTraderShortRatio: 50,
    };
  }
}

export async function fetchRecentTrades(symbol: string): Promise<{
  trades: { time: number; price: number; quantity: number; side: "buy" | "sell"; value: number }[];
  buyVolume: number;
  sellVolume: number;
  largestTrade: { price: number; quantity: number; side: "buy" | "sell"; value: number } | null;
  avgTradeSize: number;
}> {
  try {
    const response = await fetch(
      `https://contract.mexc.com/api/v1/contract/deals/${symbol}_USDT?limit=50`
    );
    
    if (!response.ok) {
      throw new Error(`Trades fetch failed: ${response.status}`);
    }
    
    const data = await response.json();
    
    if (!data.success || !data.data) {
      throw new Error("Invalid trades response");
    }
    
    const trades = (data.data || []).map((t: any) => ({
      time: t.t || Date.now(),
      price: parseFloat(t.p) || 0,
      quantity: parseFloat(t.v) || 0,
      side: t.T === 1 ? "buy" as const : "sell" as const,
      value: (parseFloat(t.p) || 0) * (parseFloat(t.v) || 0),
    }));
    
    const buyTrades = trades.filter((t: { side: string }) => t.side === "buy");
    const sellTrades = trades.filter((t: { side: string }) => t.side === "sell");
    
    const buyVolume = buyTrades.reduce((sum: number, t: { value: number }) => sum + t.value, 0);
    const sellVolume = sellTrades.reduce((sum: number, t: { value: number }) => sum + t.value, 0);
    
    const largestTrade = trades.reduce((max: any, t: any) => 
      !max || t.value > max.value ? t : max, null);
    
    const avgTradeSize = trades.length > 0 
      ? trades.reduce((sum: number, t: { value: number }) => sum + t.value, 0) / trades.length 
      : 0;
    
    return {
      trades: trades.slice(0, 20),
      buyVolume,
      sellVolume,
      largestTrade,
      avgTradeSize,
    };
  } catch (error) {
    console.error(`Failed to fetch trades for ${symbol}:`, error);
    return {
      trades: [],
      buyVolume: 0,
      sellVolume: 0,
      largestTrade: null,
      avgTradeSize: 0,
    };
  }
}
