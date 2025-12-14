import { useQuery } from "@tanstack/react-query";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { Activity, ArrowUp, ArrowDown, Zap } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

interface Trade {
  time: number;
  price: number;
  quantity: number;
  side: "buy" | "sell";
  value: number;
}

interface TradeFlowData {
  trades: Trade[];
  buyVolume: number;
  sellVolume: number;
  largestTrade: Trade | null;
  avgTradeSize: number;
}

interface TradeFlowProps {
  coinId: string;
  className?: string;
}

export function TradeFlow({ coinId, className }: TradeFlowProps) {
  const { data, isLoading } = useQuery<TradeFlowData>({
    queryKey: ["/api/coins", coinId, "trades"],
    refetchInterval: 5000,
  });

  const formatValue = (value: number) => {
    if (value >= 1000000) return `$${(value / 1000000).toFixed(2)}M`;
    if (value >= 1000) return `$${(value / 1000).toFixed(2)}K`;
    return `$${value.toFixed(2)}`;
  };

  const formatPrice = (price: number) => {
    if (price >= 1) return price.toFixed(4);
    if (price >= 0.01) return price.toFixed(6);
    return price.toFixed(8);
  };

  if (isLoading) {
    return (
      <Card className={className}>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Activity className="h-4 w-4" />
            Trade Flow
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-40 w-full" />
        </CardContent>
      </Card>
    );
  }

  const buyVolume = data?.buyVolume ?? 0;
  const sellVolume = data?.sellVolume ?? 0;
  const totalVolume = buyVolume + sellVolume;
  const buyPercent = totalVolume > 0 ? (buyVolume / totalVolume) * 100 : 50;

  return (
    <Card className={className}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Activity className="h-4 w-4" />
            Trade Flow
          </CardTitle>
          <Badge variant="outline" className="text-[10px]">
            {(data?.trades ?? []).length} trades
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="p-2 rounded bg-green-500/10 text-center">
            <p className="text-[10px] text-muted-foreground">Buy Volume</p>
            <p className="font-mono text-sm font-medium text-green-500">{formatValue(buyVolume)}</p>
          </div>
          <div className="p-2 rounded bg-red-500/10 text-center">
            <p className="text-[10px] text-muted-foreground">Sell Volume</p>
            <p className="font-mono text-sm font-medium text-red-500">{formatValue(sellVolume)}</p>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1 text-[10px]">
            <span className="text-green-500">Buy {buyPercent.toFixed(1)}%</span>
            <span className="text-red-500">Sell {(100 - buyPercent).toFixed(1)}%</span>
          </div>
          <div className="h-2 rounded-full overflow-hidden bg-muted flex">
            <div className="bg-green-500" style={{ width: `${buyPercent}%` }} />
            <div className="bg-red-500" style={{ width: `${100 - buyPercent}%` }} />
          </div>
        </div>

        {data?.largestTrade && (
          <div className="p-2 rounded border bg-muted/30">
            <div className="flex items-center gap-2 mb-1">
              <Zap className="h-3 w-3 text-yellow-500" />
              <span className="text-[10px] uppercase text-muted-foreground">Largest Trade</span>
            </div>
            <div className="flex items-center justify-between">
              <span className={cn(
                "font-mono text-sm font-medium",
                data.largestTrade.side === "buy" ? "text-green-500" : "text-red-500"
              )}>
                {formatValue(data.largestTrade.value)}
              </span>
              <Badge variant={data.largestTrade.side === "buy" ? "default" : "destructive"} className={cn(
                "text-[10px]",
                data.largestTrade.side === "buy" ? "bg-green-500/20 text-green-500" : "bg-red-500/20 text-red-500"
              )}>
                {data.largestTrade.side.toUpperCase()}
              </Badge>
            </div>
          </div>
        )}

        <div>
          <p className="text-[10px] uppercase text-muted-foreground mb-2">Recent Trades</p>
          <ScrollArea className="h-[150px]">
            <div className="space-y-1">
              {(data?.trades ?? []).slice(0, 15).map((trade, i) => (
                <div 
                  key={i} 
                  className={cn(
                    "flex items-center justify-between p-1.5 rounded text-[11px]",
                    trade.side === "buy" ? "bg-green-500/5" : "bg-red-500/5"
                  )}
                >
                  <div className="flex items-center gap-2">
                    {trade.side === "buy" ? (
                      <ArrowUp className="h-3 w-3 text-green-500" />
                    ) : (
                      <ArrowDown className="h-3 w-3 text-red-500" />
                    )}
                    <span className="font-mono">{formatPrice(trade.price)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={cn(
                      "font-mono",
                      trade.side === "buy" ? "text-green-500" : "text-red-500"
                    )}>
                      {formatValue(trade.value)}
                    </span>
                    <span className="text-muted-foreground text-[10px]">
                      {formatDistanceToNow(trade.time, { addSuffix: true })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>

        <div className="pt-2 border-t">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-muted-foreground">Avg Trade Size</span>
            <span className="font-mono text-sm">{formatValue(data?.avgTradeSize ?? 0)}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
