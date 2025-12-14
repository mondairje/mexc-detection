import { useQuery } from "@tanstack/react-query";
import { CoinCard } from "@/components/coin-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  AlertTriangle,
  RefreshCw
} from "lucide-react";
import { useLocation } from "wouter";
import type { CoinWithMetrics } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";

export default function SuspiciousCoinsPage() {
  const [, setLocation] = useLocation();

  const { data: coins, isLoading } = useQuery<CoinWithMetrics[]>({
    queryKey: ["/api/coins/suspicious"],
  });

  const handleToggleMonitor = async (coinId: string) => {
    await apiRequest("PATCH", `/api/coins/${coinId}/toggle-monitor`);
    queryClient.invalidateQueries({ queryKey: ["/api/coins/suspicious"] });
  };

  const handleCoinClick = (coinId: string) => {
    setLocation(`/coins/${coinId}`);
  };

  const sortedCoins = [...(coins ?? [])].sort((a, b) => {
    return (b.latestMetrics?.suspicionScore ?? 0) - (a.latestMetrics?.suspicionScore ?? 0);
  });

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2" data-testid="text-page-title">
            <AlertTriangle className="h-6 w-6 text-destructive" />
            Suspicious Coins
          </h1>
          <p className="text-sm text-muted-foreground">
            {sortedCoins.length} coins with high suspicion scores
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/coins/suspicious"] })}
          data-testid="button-refresh"
        >
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[...Array(6)].map((_, i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <Skeleton className="h-24 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : sortedCoins.length === 0 ? (
        <Card>
          <CardContent className="py-12 flex flex-col items-center justify-center text-center">
            <AlertTriangle className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="font-medium text-lg">No Suspicious Coins</h3>
            <p className="text-sm text-muted-foreground mt-1">
              No coins currently have suspicion scores above the threshold.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {sortedCoins.map(coin => (
            <CoinCard
              key={coin.id}
              coin={coin}
              onToggleMonitor={handleToggleMonitor}
              onClick={() => handleCoinClick(coin.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
