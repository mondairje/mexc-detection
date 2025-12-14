import { useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  ReferenceLine,
} from "recharts";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TrendingUp, TrendingDown, Activity, BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";

interface VolumeChartProps {
  data: number[];
  title?: string;
  className?: string;
}

export function VolumeChart({ data, title = "Volume (24h)", className }: VolumeChartProps) {
  const stats = useMemo(() => {
    if (data.length === 0) return null;
    const min = Math.min(...data);
    const max = Math.max(...data);
    const avg = data.reduce((a, b) => a + b, 0) / data.length;
    const latest = data[data.length - 1] ?? 0;
    const previous = data[data.length - 2] ?? latest;
    const delta = previous > 0 ? ((latest - previous) / previous) * 100 : 0;
    const trend = data.length >= 3 
      ? data.slice(-3).every((v, i, arr) => i === 0 || v >= arr[i-1]) ? "up" 
      : data.slice(-3).every((v, i, arr) => i === 0 || v <= arr[i-1]) ? "down" 
      : "neutral"
      : "neutral";
    return { min, max, avg, latest, delta, trend };
  }, [data]);

  const chartData = useMemo(() => {
    if (data.length === 0) return [];
    const avg = data.reduce((a, b) => a + b, 0) / data.length;
    return data.map((value, index) => {
      const prevValue = index > 0 ? data[index - 1] : value;
      const change = prevValue > 0 ? ((value - prevValue) / prevValue) * 100 : 0;
      return {
        time: `${index * 5}m`,
        volume: value,
        isAboveAvg: value > avg * 1.2,
        isBelowAvg: value < avg * 0.8,
        change,
        isUp: value >= prevValue,
      };
    });
  }, [data]);

  const formatVolume = (value: number) => {
    if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
    if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
    return value.toFixed(0);
  };

  const avgLine = stats?.avg ?? 0;

  return (
    <Card className={className}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <BarChart3 className="h-4 w-4" />
            {title}
          </CardTitle>
          {stats && (
            <div className="flex items-center gap-2">
              <Badge 
                variant={stats.delta >= 0 ? "default" : "destructive"}
                className={cn(
                  "text-[10px] font-mono",
                  stats.delta >= 0 ? "bg-green-500/20 text-green-500" : "bg-red-500/20 text-red-500"
                )}
              >
                {stats.delta >= 0 ? <TrendingUp className="h-3 w-3 mr-1" /> : <TrendingDown className="h-3 w-3 mr-1" />}
                {stats.delta >= 0 ? "+" : ""}{stats.delta.toFixed(1)}%
              </Badge>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {stats && (
          <div className="grid grid-cols-4 gap-2 mb-4 p-2 bg-muted/30 rounded-lg">
            <div className="text-center">
              <p className="text-[10px] uppercase text-muted-foreground">Current</p>
              <p className="font-mono text-sm font-medium">${formatVolume(stats.latest)}</p>
            </div>
            <div className="text-center">
              <p className="text-[10px] uppercase text-muted-foreground">Average</p>
              <p className="font-mono text-sm text-muted-foreground">${formatVolume(stats.avg)}</p>
            </div>
            <div className="text-center">
              <p className="text-[10px] uppercase text-muted-foreground">High</p>
              <p className="font-mono text-sm text-green-500">${formatVolume(stats.max)}</p>
            </div>
            <div className="text-center">
              <p className="text-[10px] uppercase text-muted-foreground">Low</p>
              <p className="font-mono text-sm text-red-500">${formatVolume(stats.min)}</p>
            </div>
          </div>
        )}
        
        <div className="h-[200px]" data-testid="chart-volume">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 5, right: 5, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
              <XAxis 
                dataKey="time" 
                tick={{ fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                className="text-muted-foreground"
              />
              <YAxis 
                tickFormatter={formatVolume}
                tick={{ fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                width={50}
                className="text-muted-foreground"
              />
              <Tooltip 
                formatter={(value: number, name: string, props: any) => {
                  const change = props.payload?.change ?? 0;
                  return [
                    <div key="vol" className="flex flex-col gap-1">
                      <span className="font-mono">${formatVolume(value)}</span>
                      <span className={cn(
                        "text-xs",
                        change >= 0 ? "text-green-500" : "text-red-500"
                      )}>
                        {change >= 0 ? "+" : ""}{change.toFixed(1)}% from prev
                      </span>
                    </div>,
                    "Volume"
                  ];
                }}
                contentStyle={{
                  backgroundColor: "hsl(var(--popover))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "var(--radius)",
                  fontSize: "12px",
                }}
                labelStyle={{ color: "hsl(var(--muted-foreground))" }}
              />
              <ReferenceLine 
                y={avgLine} 
                stroke="hsl(var(--muted-foreground))" 
                strokeDasharray="5 5"
                strokeOpacity={0.5}
              />
              <Bar
                dataKey="volume"
                radius={[2, 2, 0, 0]}
              >
                {chartData.map((entry, index) => (
                  <Cell 
                    key={`cell-${index}`}
                    fill={
                      entry.isAboveAvg 
                        ? "hsl(142, 76%, 36%)" 
                        : entry.isBelowAvg 
                          ? "hsl(0, 72%, 51%)" 
                          : entry.isUp 
                            ? "hsl(142, 76%, 46%)" 
                            : "hsl(0, 72%, 61%)"
                    }
                    opacity={entry.isAboveAvg || entry.isBelowAvg ? 1 : 0.7}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        
        <div className="flex items-center justify-between mt-2 text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded bg-green-600" /> Above avg (high activity)
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded bg-red-600" /> Below avg (low activity)
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded bg-muted-foreground" /> --- Avg line
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
