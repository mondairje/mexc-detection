import { useQuery } from "@tanstack/react-query";
import { StatCard } from "@/components/stat-card";
import { CoinCard } from "@/components/coin-card";
import { AlertItem } from "@/components/alert-item";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { 
  Coins, 
  AlertTriangle, 
  Activity, 
  BarChart3,
  ArrowRight,
  RefreshCw,
  Radar,
  Eye
} from "lucide-react";
import { Link } from "wouter";
import type { CoinWithMetrics, AlertWithCoin, DashboardStats } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";

interface ScanStats {
  lightScanCount: number;
  deepMonitorCount: number;
  maxDeepMonitor: number;
}

export default function Dashboard() {
  const { data: stats, isLoading: statsLoading } = useQuery<DashboardStats>({
    queryKey: ["/api/stats"],
  });

  const { data: coins, isLoading: coinsLoading } = useQuery<CoinWithMetrics[]>({
    queryKey: ["/api/coins"],
  });

  const { data: alerts, isLoading: alertsLoading } = useQuery<AlertWithCoin[]>({
    queryKey: ["/api/alerts"],
  });

  const { data: scanStats } = useQuery<ScanStats>({
    queryKey: ["/api/scan-stats"],
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  const activeAlerts = alerts?.filter(a => !a.isDismissed).slice(0, 5) ?? [];
  const topCoins = coins?.slice(0, 6) ?? [];

  const handleDismissAlert = async (alertId: string) => {
    await apiRequest("PATCH", `/api/alerts/${alertId}/dismiss`);
    queryClient.invalidateQueries({ queryKey: ["/api/alerts"] });
    queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
  };

  const handleMarkRead = async (alertId: string) => {
    await apiRequest("PATCH", `/api/alerts/${alertId}/read`);
    queryClient.invalidateQueries({ queryKey: ["/api/alerts"] });
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold" data-testid="text-page-title">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Real-time market manipulation detection</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            queryClient.invalidateQueries({ queryKey: ["/api/coins"] });
            queryClient.invalidateQueries({ queryKey: ["/api/alerts"] });
            queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
          }}
          data-testid="button-refresh"
        >
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statsLoading ? (
          <>
            {[...Array(4)].map((_, i) => (
              <Card key={i} className="p-4">
                <Skeleton className="h-4 w-24 mb-2" />
                <Skeleton className="h-8 w-16" />
              </Card>
            ))}
          </>
        ) : (
          <>
            <StatCard
              label="Total Coins"
              value={stats?.totalCoins ?? 0}
              icon={<Coins className="h-5 w-5" />}
            />
            <StatCard
              label="Active Alerts"
              value={stats?.activeAlerts ?? 0}
              icon={<AlertTriangle className="h-5 w-5" />}
            />
            <StatCard
              label="High Suspicion"
              value={stats?.highRiskCoins ?? 0}
              icon={<Activity className="h-5 w-5" />}
            />
            <StatCard
              label="Avg Score"
              value={(stats?.avgRiskScore ?? 0).toFixed(1) + "/10"}
              icon={<BarChart3 className="h-5 w-5" />}
            />
          </>
        )}
      </div>

      {scanStats && (
        <Card className="border-dashed">
          <CardContent className="py-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-6">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-md bg-primary/10">
                  <Radar className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-medium">Two-Tier Monitoring</p>
                  <p className="text-xs text-muted-foreground">Scanning all MEXC futures for suspicious activity</p>
                </div>
              </div>
              
              <div className="flex-1 w-full sm:w-auto space-y-2">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2 text-sm">
                    <Radar className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Light Scan:</span>
                    <span className="font-mono font-medium" data-testid="text-light-scan-count">{scanStats.lightScanCount}</span>
                    <span className="text-muted-foreground">coins</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Eye className="h-4 w-4 text-primary" />
                    <span className="text-muted-foreground">Deep Monitor:</span>
                    <span className="font-mono font-medium text-primary" data-testid="text-deep-monitor-count">{scanStats.deepMonitorCount}</span>
                    <span className="text-muted-foreground">/ {scanStats.maxDeepMonitor}</span>
                  </div>
                </div>
                <Progress 
                  value={(scanStats.deepMonitorCount / scanStats.maxDeepMonitor) * 100} 
                  className="h-2"
                />
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-lg font-medium">Monitored Coins</CardTitle>
            <Link href="/coins">
              <Button variant="ghost" size="sm" data-testid="link-view-all-coins">
                View All
                <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {coinsLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[...Array(4)].map((_, i) => (
                  <Card key={i} className="p-4">
                    <Skeleton className="h-5 w-20 mb-3" />
                    <div className="grid grid-cols-3 gap-3">
                      <Skeleton className="h-8 w-full" />
                      <Skeleton className="h-8 w-full" />
                      <Skeleton className="h-8 w-full" />
                    </div>
                  </Card>
                ))}
              </div>
            ) : topCoins.length === 0 ? (
              <div className="text-center py-12">
                <Coins className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">No coins being monitored</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Coins will appear here when detected from MEXC listings
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {topCoins.map((coin) => (
                  <CoinCard key={coin.id} coin={coin} />
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-2">
              <CardTitle className="text-lg font-medium">Recent Alerts</CardTitle>
              {activeAlerts.length > 0 && (
                <Badge variant="destructive" className="text-[10px]">
                  {activeAlerts.length}
                </Badge>
              )}
            </div>
            <Link href="/alerts">
              <Button variant="ghost" size="sm" data-testid="link-view-all-alerts">
                View All
                <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {alertsLoading ? (
              <div className="space-y-3">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="p-3 rounded-md bg-muted/50">
                    <Skeleton className="h-4 w-32 mb-2" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                ))}
              </div>
            ) : activeAlerts.length === 0 ? (
              <div className="text-center py-12">
                <AlertTriangle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">No active alerts</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Alerts will appear when suspicious activity is detected
                </p>
              </div>
            ) : (
              <ScrollArea className="h-[400px] pr-4">
                <div className="space-y-3">
                  {activeAlerts.map((alert) => (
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
  );
}
