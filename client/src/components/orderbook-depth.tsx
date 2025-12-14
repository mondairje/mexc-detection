import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { TrendingUp, TrendingDown, Activity, BarChart2 } from "lucide-react";

interface OrderbookData {
  bids: { price: number; quantity: number; total: number }[];
  asks: { price: number; quantity: number; total: number }[];
  spread: number;
  spreadPercent: number;
  bidTotal: number;
  askTotal: number;
  imbalance: number;
  largestBid: { price: number; quantity: number } | null;
  largestAsk: { price: number; quantity: number } | null;
}

interface OrderbookDepthProps {
  coinId: string;
  takerBuyRatio?: number;
  orderbookImbalance?: number;
  className?: string;
}

export function OrderbookDepth({ coinId, takerBuyRatio = 0.5, orderbookImbalance = 0, className }: OrderbookDepthProps) {
  const { data: orderbook, isLoading } = useQuery<OrderbookData>({
    queryKey: ["/api/coins", coinId, "orderbook"],
    refetchInterval: 5000,
  });

  const formatPrice = (price: number) => {
    if (price >= 1) return price.toFixed(4);
    if (price >= 0.01) return price.toFixed(6);
    return price.toFixed(8);
  };

  const formatQuantity = (qty: number) => {
    if (qty >= 1000000) return `${(qty / 1000000).toFixed(2)}M`;
    if (qty >= 1000) return `${(qty / 1000).toFixed(2)}K`;
    return qty.toFixed(2);
  };

  const maxTotal = useMemo(() => {
    if (!orderbook) return 1;
    const maxBid = orderbook.bids[orderbook.bids.length - 1]?.total || 0;
    const maxAsk = orderbook.asks[orderbook.asks.length - 1]?.total || 0;
    return Math.max(maxBid, maxAsk, 1);
  }, [orderbook]);

  const buyPercentage = Math.round(takerBuyRatio * 100);
  const sellPercentage = 100 - buyPercentage;
  
  const realImbalance = orderbook?.imbalance ?? orderbookImbalance;
  const imbalancePercentage = Math.round(Math.abs(realImbalance) * 100);
  const isBuyDominant = realImbalance > 0;

  if (isLoading) {
    return (
      <Card className={className}>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <BarChart2 className="h-4 w-4" />
            Orderbook Analysis
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={className}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <BarChart2 className="h-4 w-4" />
            Orderbook Analysis
          </CardTitle>
          {orderbook && (
            <Badge variant={isBuyDominant ? "default" : "destructive"} className={cn(
              "text-[10px]",
              isBuyDominant ? "bg-green-500/20 text-green-500" : "bg-red-500/20 text-red-500"
            )}>
              {isBuyDominant ? "Buy Pressure" : "Sell Pressure"} {imbalancePercentage}%
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {orderbook && orderbook.bids.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground uppercase">
              <span>Bid/Ask Depth</span>
              <span>Spread: {formatPrice(orderbook.spread)} ({orderbook.spreadPercent.toFixed(3)}%)</span>
            </div>
            
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <p className="text-[10px] text-muted-foreground text-center mb-1">BIDS (Buy Orders)</p>
                {orderbook.bids.slice(0, 8).map((bid, i) => (
                  <div key={i} className="relative flex items-center justify-between text-[10px] h-5 px-1">
                    <div 
                      className="absolute inset-0 bg-green-500/20 rounded-sm"
                      style={{ width: `${(bid.total / maxTotal) * 100}%` }}
                    />
                    <span className="relative font-mono text-green-500">{formatPrice(bid.price)}</span>
                    <span className="relative font-mono text-muted-foreground">{formatQuantity(bid.quantity)}</span>
                  </div>
                ))}
              </div>
              
              <div className="space-y-1">
                <p className="text-[10px] text-muted-foreground text-center mb-1">ASKS (Sell Orders)</p>
                {orderbook.asks.slice(0, 8).map((ask, i) => (
                  <div key={i} className="relative flex items-center justify-between text-[10px] h-5 px-1">
                    <div 
                      className="absolute inset-0 bg-red-500/20 rounded-sm right-0"
                      style={{ width: `${(ask.total / maxTotal) * 100}%`, marginLeft: 'auto' }}
                    />
                    <span className="relative font-mono text-red-500">{formatPrice(ask.price)}</span>
                    <span className="relative font-mono text-muted-foreground">{formatQuantity(ask.quantity)}</span>
                  </div>
                ))}
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-4 pt-2 border-t text-center">
              <div>
                <p className="text-[10px] text-muted-foreground">Total Bids</p>
                <p className="font-mono text-sm text-green-500">{formatQuantity(orderbook.bidTotal)}</p>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground">Total Asks</p>
                <p className="font-mono text-sm text-red-500">{formatQuantity(orderbook.askTotal)}</p>
              </div>
            </div>
          </div>
        )}

        <div className="pt-2 border-t">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground">Taker Buy/Sell Ratio</span>
            <span className="text-xs font-mono">{buyPercentage}% / {sellPercentage}%</span>
          </div>
          <div className="h-3 rounded-full overflow-hidden bg-muted flex" data-testid="bar-taker-ratio">
            <div 
              className="bg-green-500 dark:bg-green-400 transition-all duration-300"
              style={{ width: `${buyPercentage}%` }}
            />
            <div 
              className="bg-red-500 dark:bg-red-400 transition-all duration-300"
              style={{ width: `${sellPercentage}%` }}
            />
          </div>
          <div className="flex items-center justify-between mt-1 text-[10px]">
            <span className="text-green-500 dark:text-green-400">Buy</span>
            <span className="text-red-500 dark:text-red-400">Sell</span>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground">Orderbook Imbalance</span>
            <span className={cn(
              "text-xs font-mono",
              isBuyDominant ? "text-green-500" : "text-red-500"
            )}>
              {isBuyDominant ? "+" : "-"}{imbalancePercentage}%
            </span>
          </div>
          <div className="h-3 rounded-full overflow-hidden bg-muted relative" data-testid="bar-orderbook-imbalance">
            <div 
              className={cn(
                "absolute top-0 bottom-0 transition-all duration-300",
                isBuyDominant ? "left-1/2 bg-green-500 dark:bg-green-400" : "right-1/2 bg-red-500 dark:bg-red-400"
              )}
              style={{ width: `${imbalancePercentage / 2}%` }}
            />
            <div className="absolute left-1/2 top-0 bottom-0 w-px bg-foreground/20" />
          </div>
          <div className="flex items-center justify-between mt-1 text-[10px]">
            <span className="text-red-500 dark:text-red-400">Sell Pressure</span>
            <span className="text-muted-foreground">Balanced</span>
            <span className="text-green-500 dark:text-green-400">Buy Pressure</span>
          </div>
        </div>

        <div className="pt-2 border-t">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">
                Dominant Side
              </p>
              <p className={cn(
                "font-mono text-sm font-medium",
                buyPercentage > 60 ? "text-green-500" : buyPercentage < 40 ? "text-red-500" : "text-muted-foreground"
              )} data-testid="text-dominant-side">
                {buyPercentage > 60 ? "Buyers" : buyPercentage < 40 ? "Sellers" : "Neutral"}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">
                Pressure Level
              </p>
              <p className={cn(
                "font-mono text-sm font-medium",
                imbalancePercentage > 50 ? "text-orange-500" : "text-muted-foreground"
              )} data-testid="text-pressure-level">
                {imbalancePercentage > 70 ? "Extreme" : imbalancePercentage > 50 ? "High" : imbalancePercentage > 30 ? "Moderate" : "Low"}
              </p>
            </div>
          </div>
        </div>

        {orderbook?.largestBid && orderbook?.largestAsk && (
          <div className="pt-2 border-t">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2">Wall Detection</p>
            <div className="grid grid-cols-2 gap-4">
              <div className="p-2 rounded bg-green-500/10 border border-green-500/20">
                <p className="text-[10px] text-green-500">Largest Bid Wall</p>
                <p className="font-mono text-xs">{formatQuantity(orderbook.largestBid.quantity)}</p>
                <p className="font-mono text-[10px] text-muted-foreground">@ {formatPrice(orderbook.largestBid.price)}</p>
              </div>
              <div className="p-2 rounded bg-red-500/10 border border-red-500/20">
                <p className="text-[10px] text-red-500">Largest Ask Wall</p>
                <p className="font-mono text-xs">{formatQuantity(orderbook.largestAsk.quantity)}</p>
                <p className="font-mono text-[10px] text-muted-foreground">@ {formatPrice(orderbook.largestAsk.price)}</p>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
