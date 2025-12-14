import { useMemo } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TrendingUp, TrendingDown, Activity, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

interface OIDataPoint {
  time: string;
  timestamp: number;
  oi: number;
  change: number;
}

interface OIChartDetailedProps {
  data: number[];
  currentOI: number;
  oiChange: number;
  fundingRate: number;
  symbol: string;
  isLive?: boolean;
  lastUpdate?: Date;
  className?: string;
}

export function OIChartDetailed({ 
  data, 
  currentOI, 
  oiChange, 
  fundingRate,
  symbol,
  isLive = false,
  lastUpdate,
  className 
}: OIChartDetailedProps) {

  const chartData = useMemo(() => {
    const now = Date.now();
    const updateIntervalSeconds = 10;
    
    return data.map((value, index) => {
      const secondsAgo = (data.length - 1 - index) * updateIntervalSeconds;
      const timestamp = now - secondsAgo * 1000;
      const prevValue = index > 0 ? data[index - 1] : value;
      const change = prevValue > 0 ? ((value - prevValue) / prevValue) * 100 : 0;
      
      let timeLabel: string;
      if (secondsAgo === 0) {
        timeLabel = "Now";
      } else if (secondsAgo < 60) {
        timeLabel = `${secondsAgo}s`;
      } else {
        const minutes = Math.floor(secondsAgo / 60);
        timeLabel = `${minutes}m`;
      }
      
      return {
        time: timeLabel,
        timestamp,
        oi: value,
        change
      };
    });
  }, [data]);

  const formatOI = (value: number) => {
    if (value >= 1000000) return `${(value / 1000000).toFixed(2)}M`;
    if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
    return value.toFixed(0);
  };

  const formatOIFull = (value: number) => {
    return new Intl.NumberFormat('en-US').format(Math.round(value));
  };

  const stats = useMemo(() => {
    const values = chartData.map(d => d.oi).filter(v => v > 0);
    if (values.length === 0) return { min: 0, max: 0, avg: 0, range: 0 };
    
    const min = Math.min(...values);
    const max = Math.max(...values);
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    const range = max - min;
    
    return { min, max, avg, range };
  }, [chartData]);

  const trend = useMemo(() => {
    if (chartData.length < 2) return "stable";
    const recent = chartData.slice(-5);
    const older = chartData.slice(0, 5);
    
    const recentAvg = recent.reduce((a, b) => a + b.oi, 0) / recent.length;
    const olderAvg = older.reduce((a, b) => a + b.oi, 0) / older.length;
    
    const changePct = olderAvg > 0 ? ((recentAvg - olderAvg) / olderAvg) * 100 : 0;
    
    if (changePct > 5) return "rising";
    if (changePct < -5) return "falling";
    return "stable";
  }, [chartData]);

  return (
    <Card className={className}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <CardTitle className="text-sm font-medium">Open Interest</CardTitle>
            {isLive && (
              <Badge variant="outline" className="text-[10px] bg-green-500/10 text-green-500 border-green-500/20">
                <Zap className="h-2 w-2 mr-1" />
                LIVE
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className={cn(
              "text-[10px]",
              trend === "rising" ? "bg-green-500/10 text-green-500 border-green-500/20" :
              trend === "falling" ? "bg-red-500/10 text-red-500 border-red-500/20" :
              "bg-muted"
            )}>
              {trend === "rising" ? <TrendingUp className="h-2 w-2 mr-1" /> :
               trend === "falling" ? <TrendingDown className="h-2 w-2 mr-1" /> :
               <Activity className="h-2 w-2 mr-1" />}
              {trend.toUpperCase()}
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-muted/50 rounded-md p-3">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Current OI</p>
            <p className="font-mono text-lg font-semibold" data-testid="text-current-oi">
              {formatOI(currentOI)}
            </p>
            <div className={cn(
              "flex items-center gap-1 text-xs font-mono",
              oiChange >= 0 ? "text-green-500" : "text-red-500"
            )}>
              {oiChange >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
              {oiChange >= 0 ? "+" : ""}{oiChange.toFixed(2)}%
            </div>
          </div>
          
          <div className="bg-muted/50 rounded-md p-3">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Funding Rate</p>
            <p className={cn(
              "font-mono text-lg font-semibold",
              fundingRate > 0 ? "text-green-500" : fundingRate < 0 ? "text-red-500" : ""
            )}>
              {(fundingRate * 100).toFixed(4)}%
            </p>
            <p className="text-[10px] text-muted-foreground">8h interval</p>
          </div>
          
          <div className="bg-muted/50 rounded-md p-3">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Period High</p>
            <p className="font-mono text-lg font-semibold text-green-500">
              {formatOI(stats.max)}
            </p>
            <p className="text-[10px] text-muted-foreground font-mono">
              {formatOIFull(stats.max)}
            </p>
          </div>
          
          <div className="bg-muted/50 rounded-md p-3">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Period Low</p>
            <p className="font-mono text-lg font-semibold text-red-500">
              {formatOI(stats.min)}
            </p>
            <p className="text-[10px] text-muted-foreground font-mono">
              {formatOIFull(stats.min)}
            </p>
          </div>
        </div>

        <div className="h-[250px]" data-testid="chart-oi-detailed">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}>
              <defs>
                <linearGradient id="oiGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--chart-4))" stopOpacity={0.4}/>
                  <stop offset="95%" stopColor="hsl(var(--chart-4))" stopOpacity={0.05}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
              <XAxis 
                dataKey="time" 
                tick={{ fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                className="text-muted-foreground"
                interval="preserveStartEnd"
              />
              <YAxis 
                tickFormatter={formatOI}
                tick={{ fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                width={55}
                className="text-muted-foreground"
                domain={['dataMin - 1000', 'dataMax + 1000']}
              />
              <Tooltip 
                content={({ active, payload, label }) => {
                  if (!active || !payload || !payload.length) return null;
                  const tooltipData = payload[0].payload as OIDataPoint;
                  return (
                    <div className="bg-popover border border-border rounded-md p-3 shadow-lg">
                      <p className="text-xs text-muted-foreground mb-1">{label}</p>
                      <p className="font-mono text-sm font-semibold">
                        OI: {formatOIFull(tooltipData.oi)}
                      </p>
                      <p className={cn(
                        "text-xs font-mono",
                        tooltipData.change >= 0 ? "text-green-500" : "text-red-500"
                      )}>
                        Change: {tooltipData.change >= 0 ? "+" : ""}{tooltipData.change.toFixed(2)}%
                      </p>
                    </div>
                  );
                }}
              />
              {stats.avg > 0 && (
                <ReferenceLine 
                  y={stats.avg} 
                  stroke="hsl(var(--muted-foreground))" 
                  strokeDasharray="5 5" 
                  strokeOpacity={0.5}
                />
              )}
              <Area
                type="monotone"
                dataKey="oi"
                stroke="hsl(var(--chart-4))"
                strokeWidth={2}
                fill="url(#oiGradient)"
                animationDuration={300}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="flex items-center justify-between text-[10px] text-muted-foreground border-t pt-2">
          <div className="flex items-center gap-4">
            <span>Avg: <span className="font-mono">{formatOI(stats.avg)}</span></span>
            <span>Range: <span className="font-mono">{formatOI(stats.range)}</span></span>
          </div>
          {lastUpdate && (
            <div className="flex items-center gap-1">
              <Activity className="h-3 w-3" />
              <span>Updated {lastUpdate.toLocaleTimeString()}</span>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
