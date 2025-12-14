import { useMemo } from "react";
import { cn } from "@/lib/utils";

interface MiniChartProps {
  data: number[];
  width?: number;
  height?: number;
  color?: "green" | "red" | "blue" | "muted";
  className?: string;
}

export function MiniChart({ 
  data, 
  width = 80, 
  height = 24, 
  color = "blue",
  className 
}: MiniChartProps) {
  const points = useMemo(() => {
    if (!data || data.length === 0) return "";
    
    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    
    const xStep = width / (data.length - 1 || 1);
    
    return data
      .map((value, index) => {
        const x = index * xStep;
        const y = height - ((value - min) / range) * height;
        return `${x},${y}`;
      })
      .join(" ");
  }, [data, width, height]);

  const colorClass = useMemo(() => {
    switch (color) {
      case "green":
        return "stroke-green-500 dark:stroke-green-400";
      case "red":
        return "stroke-red-500 dark:stroke-red-400";
      case "blue":
        return "stroke-chart-1";
      case "muted":
        return "stroke-muted-foreground/50";
      default:
        return "stroke-chart-1";
    }
  }, [color]);

  if (!data || data.length < 2) {
    return (
      <div 
        className={cn("flex items-center justify-center text-xs text-muted-foreground", className)}
        style={{ width, height }}
      >
        No data
      </div>
    );
  }

  return (
    <svg
      width={width}
      height={height}
      className={cn("overflow-visible", className)}
      data-testid="chart-mini-sparkline"
    >
      <polyline
        points={points}
        fill="none"
        className={cn("stroke-[1.5]", colorClass)}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
