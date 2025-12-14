import { useState, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams, Link } from "wouter";
import { VolumeChart } from "@/components/volume-chart";
import { PriceChart } from "@/components/price-chart";
import { OIChartDetailed } from "@/components/oi-chart-detailed";
import { OrderbookDepth } from "@/components/orderbook-depth";
import { LongShortRatio } from "@/components/long-short-ratio";
import { TradeFlow } from "@/components/trade-flow";
import { AlertItem } from "@/components/alert-item";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { 
  ArrowLeft, 
  Eye, 
  EyeOff,
  Clock,
  TrendingUp,
  TrendingDown,
  Activity,
  BarChart3,
  RefreshCw,
  ArrowUpCircle,
  ArrowDownCircle,
  AlertCircle,
  Zap
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { CoinWithMetrics, AlertWithCoin } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { cn } from "@/lib/utils";

type TimeRange = "1m" | "5m" | "15m" | "1h" | "12h" | "24h";

export default function CoinDetailPage() {
  const params = useParams<{ id: string }>();
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  const [isLive, setIsLive] = useState(false);
  const [chartTimeRange, setChartTimeRange] = useState<TimeRange>("24h");

  const { data: coin, isLoading: coinLoading, dataUpdatedAt } = useQuery<CoinWithMetrics>({
    queryKey: ["/api/coins", params.id],
    refetchInterval: 5000,
  });

  const { data: alerts } = useQuery<AlertWithCoin[]>({
    queryKey: ["/api/coins", params.id, "alerts"],
    refetchInterval: 10000,
  });

  useEffect(() => {
    if (dataUpdatedAt) {
      setLastUpdate(new Date(dataUpdatedAt));
      setIsLive(true);
    }
  }, [dataUpdatedAt]);

  const metrics = coin?.latestMetrics;
  const coinAlerts = alerts?.filter(a => !a.isDismissed).slice(0, 5) ?? [];

  // Filter chart data based on selected time range
  // Assuming data is collected every ~5 minutes for volume/price, every 10 seconds for OI
  const getSliceCount = (range: TimeRange, intervalSeconds: number) => {
    const rangeSeconds: Record<TimeRange, number> = {
      "1m": 60,
      "5m": 300,
      "15m": 900,
      "1h": 3600,
      "12h": 43200,
      "24h": 86400,
    };
    return Math.max(1, Math.ceil(rangeSeconds[range] / intervalSeconds));
  };

  const filteredVolumeData = useMemo(() => {
    const data = metrics?.volumeHistory ?? [];
    if (chartTimeRange === "24h") return data;
    const sliceCount = getSliceCount(chartTimeRange, 300); // 5 min intervals
    return data.slice(-sliceCount);
  }, [metrics?.volumeHistory, chartTimeRange]);

  const filteredPriceData = useMemo(() => {
    const data = metrics?.priceHistory ?? [];
    if (chartTimeRange === "24h") return data;
    const sliceCount = getSliceCount(chartTimeRange, 300); // 5 min intervals
    return data.slice(-sliceCount);
  }, [metrics?.priceHistory, chartTimeRange]);

  const filteredOIData = useMemo(() => {
    const data = metrics?.oiHistory ?? [];
    if (chartTimeRange === "24h") return data;
    const sliceCount = getSliceCount(chartTimeRange, 10); // 10 second intervals
    return data.slice(-sliceCount);
  }, [metrics?.oiHistory, chartTimeRange]);

  const handleToggleMonitor = async () => {
    if (!coin) return;
    await apiRequest("PATCH", `/api/coins/${coin.id}/toggle-monitor`);
    queryClient.invalidateQueries({ queryKey: ["/api/coins", params.id] });
  };

  const handleDismissAlert = async (alertId: string) => {
    await apiRequest("PATCH", `/api/alerts/${alertId}/dismiss`);
    queryClient.invalidateQueries({ queryKey: ["/api/coins", params.id, "alerts"] });
  };

  const handleMarkRead = async (alertId: string) => {
    await apiRequest("PATCH", `/api/alerts/${alertId}/read`);
    queryClient.invalidateQueries({ queryKey: ["/api/coins", params.id, "alerts"] });
  };

  const formatValue = (value: number, type: "volume" | "price" | "oi") => {
    if (type === "volume") {
      if (value >= 1000000) return `$${(value / 1000000).toFixed(2)}M`;
      if (value >= 1000) return `$${(value / 1000).toFixed(2)}K`;
      return `$${value.toFixed(2)}`;
    }
    if (type === "price") {
      if (value >= 1) return `$${value.toFixed(4)}`;
      return `$${value.toFixed(8)}`;
    }
    if (value >= 1000000) return `${(value / 1000000).toFixed(2)}M`;
    if (value >= 1000) return `${(value / 1000).toFixed(2)}K`;
    return value.toFixed(2);
  };

  if (coinLoading) {
    return (
      <div className="p-6 space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-8 w-48" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <Skeleton className="h-[280px] w-full" />
            <Skeleton className="h-[280px] w-full" />
          </div>
          <Skeleton className="h-[400px] w-full" />
        </div>
      </div>
    );
  }

  if (!coin) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="text-center py-16">
            <p className="text-muted-foreground">Coin not found</p>
            <Link href="/coins">
              <Button variant="outline" className="mt-4">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Coins
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-4">
          <Link href="/coins">
            <Button variant="outline" size="sm" data-testid="button-back">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold font-mono" data-testid="text-coin-symbol">
                {coin.symbol}
              </h1>
              {coin.hasFutures && (
                <Badge variant="outline">Futures</Badge>
              )}
              <Badge 
                variant={(metrics?.suspicionScore ?? 0) >= 6 ? "destructive" : "secondary"}
                className="text-xs"
              >
                Score: {(metrics?.suspicionScore ?? 0).toFixed(0)}/10
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">{coin.name}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              queryClient.invalidateQueries({ queryKey: ["/api/coins", params.id] });
              queryClient.invalidateQueries({ queryKey: ["/api/coins", params.id, "alerts"] });
            }}
            data-testid="button-refresh"
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          <Button
            variant={coin.isMonitored ? "secondary" : "outline"}
            size="sm"
            onClick={handleToggleMonitor}
            data-testid="button-toggle-monitor"
          >
            {coin.isMonitored ? (
              <>
                <Eye className="h-4 w-4 mr-2" />
                Monitoring
              </>
            ) : (
              <>
                <EyeOff className="h-4 w-4 mr-2" />
                Not Monitoring
              </>
            )}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="p-4">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Spot Price</p>
          <p className="font-mono text-lg font-medium" data-testid="text-spot-price">
            {formatValue(metrics?.spotPrice ?? 0, "price")}
          </p>
          <div className={cn(
            "flex items-center gap-1 text-xs font-mono",
            (metrics?.spotPriceChange ?? 0) >= 0 ? "text-green-500" : "text-red-500"
          )}>
            {(metrics?.spotPriceChange ?? 0) >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
            {(metrics?.spotPriceChange ?? 0) >= 0 ? "+" : ""}{(metrics?.spotPriceChange ?? 0).toFixed(2)}%
          </div>
        </Card>

        <Card className="p-4">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">24h Volume</p>
          <p className="font-mono text-lg font-medium" data-testid="text-spot-volume">
            {formatValue(metrics?.spotVolume24h ?? 0, "volume")}
          </p>
          <div className={cn(
            "flex items-center gap-1 text-xs font-mono",
            (metrics?.spotVolumeChange ?? 0) >= 0 ? "text-green-500" : "text-red-500"
          )}>
            {(metrics?.spotVolumeChange ?? 0) >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
            {(metrics?.spotVolumeChange ?? 0) >= 0 ? "+" : ""}{(metrics?.spotVolumeChange ?? 0).toFixed(2)}%
          </div>
        </Card>

        <Card className="p-4">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Futures OI</p>
          <p className="font-mono text-lg font-medium" data-testid="text-futures-oi">
            {coin.hasFutures ? formatValue(metrics?.futuresOI ?? 0, "oi") : "-"}
          </p>
          {coin.hasFutures && (
            <div className={cn(
              "flex items-center gap-1 text-xs font-mono",
              (metrics?.futuresOIChange ?? 0) >= 0 ? "text-green-500" : "text-red-500"
            )}>
              {(metrics?.futuresOIChange ?? 0) >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
              {(metrics?.futuresOIChange ?? 0) >= 0 ? "+" : ""}{(metrics?.futuresOIChange ?? 0).toFixed(2)}%
            </div>
          )}
        </Card>

        <Card className="p-4">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Suspicion Score</p>
          <p className={cn(
            "font-mono text-lg font-medium",
            (metrics?.suspicionScore ?? 0) >= 8 ? "text-red-500" :
            (metrics?.suspicionScore ?? 0) >= 6 ? "text-orange-500" :
            (metrics?.suspicionScore ?? 0) >= 4 ? "text-yellow-500" : ""
          )} data-testid="text-suspicion-score">
            {(metrics?.suspicionScore ?? 0).toFixed(0)}/10
          </p>
          <p className="text-xs text-muted-foreground">
            Z-Score: {(metrics?.volumeZScore ?? 0).toFixed(2)}
          </p>
        </Card>
      </div>

      {/* Trading Signal Card */}
      {(() => {
        const actionSignal = metrics?.actionSignal as string | undefined;
        const phase = (metrics?.manipulationPhase as any)?.phase;
        const confidence = (metrics?.manipulationPhase as any)?.confidence ?? 0;
        const signals = (metrics?.manipulationPhase as any)?.signals ?? [];
        
        const getSignalConfig = () => {
          if (actionSignal === "BUY") {
            return {
              icon: ArrowUpCircle,
              color: "bg-green-500/10 border-green-500/30 text-green-600 dark:text-green-400",
              label: "BUY SIGNAL",
              description: "Favorable entry conditions detected based on volume, OI, and price patterns"
            };
          }
          if (actionSignal === "SELL") {
            return {
              icon: ArrowDownCircle,
              color: "bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400",
              label: "SELL SIGNAL",
              description: "Exit conditions detected - potential dump or distribution phase"
            };
          }
          if (actionSignal === "WATCH") {
            return {
              icon: AlertCircle,
              color: "bg-yellow-500/10 border-yellow-500/30 text-yellow-600 dark:text-yellow-400",
              label: "WATCH",
              description: "Elevated activity detected - monitor closely for entry/exit opportunities"
            };
          }
          return {
            icon: Activity,
            color: "bg-muted border-border text-muted-foreground",
            label: "HOLD",
            description: "No strong signals detected - market conditions appear normal"
          };
        };
        
        const config = getSignalConfig();
        const Icon = config.icon;
        
        return (
          <Card className={cn("p-4 border-2", config.color)} data-testid="card-trading-signal">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-full bg-background/50">
                <Icon className="h-8 w-8" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="text-xl font-bold" data-testid="text-signal-label">{config.label}</h3>
                  {phase && phase !== "normal" && (
                    <Badge variant="outline" className="text-xs">
                      {phase.toUpperCase()} ({confidence.toFixed(0)}%)
                    </Badge>
                  )}
                </div>
                <p className="text-sm opacity-80">{config.description}</p>
                {signals.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {signals.map((signal: string, i: number) => (
                      <Badge key={i} variant="secondary" className="text-[10px]">
                        {signal}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </Card>
        );
      })()}

      {/* Chart Time Range Filter */}
      <Card className="p-3">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <span className="text-sm text-muted-foreground">Chart Time Range:</span>
          <ToggleGroup 
            type="single" 
            value={chartTimeRange} 
            onValueChange={(v) => v && setChartTimeRange(v as TimeRange)}
            className="gap-1"
            data-testid="toggle-chart-time-range"
          >
            <ToggleGroupItem value="1m" size="sm" data-testid="toggle-1m">1m</ToggleGroupItem>
            <ToggleGroupItem value="5m" size="sm" data-testid="toggle-5m">5m</ToggleGroupItem>
            <ToggleGroupItem value="15m" size="sm" data-testid="toggle-15m">15m</ToggleGroupItem>
            <ToggleGroupItem value="1h" size="sm" data-testid="toggle-1h">1h</ToggleGroupItem>
            <ToggleGroupItem value="12h" size="sm" data-testid="toggle-12h">12h</ToggleGroupItem>
            <ToggleGroupItem value="24h" size="sm" data-testid="toggle-24h">24h</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <VolumeChart data={filteredVolumeData} title={`Volume (${chartTimeRange})`} />
          <PriceChart data={filteredPriceData} title={`Price (${chartTimeRange})`} />
          {coin.hasFutures && (
            <OIChartDetailed 
              data={filteredOIData} 
              currentOI={metrics?.futuresOI ?? 0}
              oiChange={metrics?.futuresOIChange ?? 0}
              fundingRate={metrics?.futuresFundingRate ?? 0}
              symbol={coin.symbol}
              isLive={isLive}
              lastUpdate={lastUpdate}
            />
          )}
          <OrderbookDepth
            coinId={coin.id}
            takerBuyRatio={metrics?.takerBuyRatio ?? 0.5}
            orderbookImbalance={metrics?.orderbookImbalance ?? 0}
          />
          {coin.hasFutures && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <LongShortRatio coinId={coin.id} />
              <TradeFlow coinId={coin.id} />
            </div>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Coin Info</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Chain</span>
                <span className="text-sm font-mono">{coin.chain ?? "Unknown"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Spot Listed</span>
                <span className="text-sm font-mono flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {coin.spotListedAt 
                    ? formatDistanceToNow(new Date(coin.spotListedAt), { addSuffix: true })
                    : "Unknown"
                  }
                </span>
              </div>
              {coin.hasFutures && coin.futuresListedAt && (
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Futures Listed</span>
                  <span className="text-sm font-mono flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatDistanceToNow(new Date(coin.futuresListedAt), { addSuffix: true })}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Funding Rate</span>
                <span className={cn(
                  "text-sm font-mono",
                  (metrics?.futuresFundingRate ?? 0) > 0 ? "text-green-500" : (metrics?.futuresFundingRate ?? 0) < 0 ? "text-red-500" : ""
                )}>
                  {coin.hasFutures ? `${((metrics?.futuresFundingRate ?? 0) * 100).toFixed(4)}%` : "-"}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                Recent Alerts
                {coinAlerts.length > 0 && (
                  <Badge variant="destructive" className="text-[10px]">
                    {coinAlerts.length}
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {coinAlerts.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No recent alerts for this coin
                </p>
              ) : (
                <ScrollArea className="h-[300px] pr-2">
                  <div className="space-y-2">
                    {coinAlerts.map((alert) => (
                      <AlertItem
                        key={alert.id}
                        alert={alert}
                        onDismiss={handleDismissAlert}
                        onMarkRead={handleMarkRead}
                      />
                    ))}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
