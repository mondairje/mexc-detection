import { Card } from "@/components/ui/card";
import { ArrowUp, ArrowDown, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: string | number;
  change?: number;
  changeLabel?: string;
  icon?: React.ReactNode;
  className?: string;
}

export function StatCard({ label, value, change, changeLabel, icon, className }: StatCardProps) {
  const getTrendIcon = () => {
    if (change === undefined || change === 0) return <Minus className="h-3 w-3" />;
    if (change > 0) return <ArrowUp className="h-3 w-3" />;
    return <ArrowDown className="h-3 w-3" />;
  };

  const getTrendColor = () => {
    if (change === undefined || change === 0) return "text-muted-foreground";
    if (change > 0) return "text-green-500 dark:text-green-400";
    return "text-red-500 dark:text-red-400";
  };

  return (
    <Card className={cn("p-4", className)} data-testid={`card-stat-${label.toLowerCase().replace(/\s+/g, "-")}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-1" data-testid="text-stat-label">
            {label}
          </p>
          <p className="text-3xl font-mono font-medium truncate" data-testid="text-stat-value">
            {value}
          </p>
          {change !== undefined && (
            <div className={cn("flex items-center gap-1 mt-1", getTrendColor())}>
              {getTrendIcon()}
              <span className="text-xs font-mono" data-testid="text-stat-change">
                {change > 0 ? "+" : ""}{change.toFixed(1)}%
                {changeLabel && <span className="text-muted-foreground ml-1">{changeLabel}</span>}
              </span>
            </div>
          )}
        </div>
        {icon && (
          <div className="flex-shrink-0 text-muted-foreground">
            {icon}
          </div>
        )}
      </div>
    </Card>
  );
}
