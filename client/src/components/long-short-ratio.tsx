import { useQuery } from "@tanstack/react-query";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Users, TrendingUp, TrendingDown } from "lucide-react";

interface LongShortData {
  longRatio: number;
  shortRatio: number;
  longShortRatio: number;
  topTraderLongRatio: number;
  topTraderShortRatio: number;
}

interface LongShortRatioProps {
  coinId: string;
  className?: string;
}

export function LongShortRatio({ coinId, className }: LongShortRatioProps) {
  const { data, isLoading } = useQuery<LongShortData>({
    queryKey: ["/api/coins", coinId, "long-short"],
    refetchInterval: 10000,
  });

  if (isLoading) {
    return (
      <Card className={className}>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Users className="h-4 w-4" />
            Long/Short Ratio
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-20 w-full" />
        </CardContent>
      </Card>
    );
  }

  const longRatio = data?.longRatio ?? 50;
  const shortRatio = data?.shortRatio ?? 50;
  const lsRatio = data?.longShortRatio ?? 1;
  const isLongDominant = longRatio > shortRatio;

  return (
    <Card className={className}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Users className="h-4 w-4" />
            Long/Short Ratio
          </CardTitle>
          <Badge variant={isLongDominant ? "default" : "destructive"} className={cn(
            "text-[10px]",
            isLongDominant ? "bg-green-500/20 text-green-500" : "bg-red-500/20 text-red-500"
          )}>
            {lsRatio.toFixed(2)}x {isLongDominant ? "Long" : "Short"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground">Position Distribution</span>
            <span className="text-xs font-mono">{longRatio.toFixed(1)}% / {shortRatio.toFixed(1)}%</span>
          </div>
          <div className="h-4 rounded-full overflow-hidden bg-muted flex">
            <div 
              className="bg-green-500 transition-all duration-300 flex items-center justify-center"
              style={{ width: `${longRatio}%` }}
            >
              {longRatio > 20 && <span className="text-[9px] font-mono text-white">LONG</span>}
            </div>
            <div 
              className="bg-red-500 transition-all duration-300 flex items-center justify-center"
              style={{ width: `${shortRatio}%` }}
            >
              {shortRatio > 20 && <span className="text-[9px] font-mono text-white">SHORT</span>}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 pt-2">
          <div className="text-center p-2 rounded bg-green-500/10">
            <TrendingUp className="h-4 w-4 mx-auto mb-1 text-green-500" />
            <p className="text-[10px] text-muted-foreground">Long Positions</p>
            <p className="font-mono text-lg font-medium text-green-500">{longRatio.toFixed(1)}%</p>
          </div>
          <div className="text-center p-2 rounded bg-red-500/10">
            <TrendingDown className="h-4 w-4 mx-auto mb-1 text-red-500" />
            <p className="text-[10px] text-muted-foreground">Short Positions</p>
            <p className="font-mono text-lg font-medium text-red-500">{shortRatio.toFixed(1)}%</p>
          </div>
        </div>

        <div className="pt-2 border-t">
          <p className="text-[10px] text-muted-foreground mb-1">Market Sentiment</p>
          <p className={cn(
            "font-mono text-sm font-medium",
            lsRatio > 1.5 ? "text-green-500" : lsRatio < 0.67 ? "text-red-500" : "text-yellow-500"
          )}>
            {lsRatio > 2 ? "Extremely Bullish" : 
             lsRatio > 1.5 ? "Bullish" : 
             lsRatio > 1.1 ? "Slightly Bullish" :
             lsRatio > 0.9 ? "Neutral" :
             lsRatio > 0.67 ? "Slightly Bearish" :
             lsRatio > 0.5 ? "Bearish" : "Extremely Bearish"}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
