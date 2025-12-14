import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  AlertTriangle, 
  TrendingUp, 
  Activity, 
  BarChart3, 
  X, 
  Clock,
  ChevronDown,
  ChevronUp,
  ExternalLink
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { AlertWithCoin } from "@shared/schema";
import { alertTypes, alertPriorities } from "@shared/schema";
import { formatDistanceToNow } from "date-fns";
import { useState } from "react";
import { useLocation } from "wouter";

interface AlertItemProps {
  alert: AlertWithCoin;
  onDismiss?: (alertId: string) => void;
  onMarkRead?: (alertId: string) => void;
}

export function AlertItem({ alert, onDismiss, onMarkRead }: AlertItemProps) {
  const [, setLocation] = useLocation();
  const [isExpanded, setIsExpanded] = useState(false);

  const getAlertIcon = () => {
    switch (alert.type) {
      case alertTypes.VOLUME_SURGE:
        return <TrendingUp className="h-4 w-4" />;
      case alertTypes.OI_SURGE:
        return <Activity className="h-4 w-4" />;
      case alertTypes.FUTURES_LISTING:
        return <BarChart3 className="h-4 w-4" />;
      case alertTypes.HIGH_RISK:
        return <AlertTriangle className="h-4 w-4" />;
      case alertTypes.ORDERBOOK_IMBALANCE:
        return <BarChart3 className="h-4 w-4" />;
      default:
        return <AlertTriangle className="h-4 w-4" />;
    }
  };

  const getPriorityStyles = () => {
    switch (alert.priority) {
      case alertPriorities.CRITICAL:
        return {
          badge: "destructive" as const,
          border: "border-l-4 border-l-red-500",
          bg: "bg-red-500/5 dark:bg-red-500/10",
        };
      case alertPriorities.HIGH:
        return {
          badge: "destructive" as const,
          border: "border-l-4 border-l-orange-500",
          bg: "bg-orange-500/5 dark:bg-orange-500/10",
        };
      case alertPriorities.MEDIUM:
        return {
          badge: "secondary" as const,
          border: "border-l-4 border-l-yellow-500",
          bg: "bg-yellow-500/5 dark:bg-yellow-500/10",
        };
      default:
        return {
          badge: "outline" as const,
          border: "",
          bg: "",
        };
    }
  };

  const styles = getPriorityStyles();

  return (
    <div
      className={cn(
        "rounded-md p-3 transition-all cursor-pointer hover-elevate",
        styles.border,
        styles.bg,
        !alert.isRead && "ring-1 ring-ring/20"
      )}
      onClick={() => {
        if (!alert.isRead) onMarkRead?.(alert.id);
        if (alert.coinId) {
          setLocation(`/coins/${alert.coinId}`);
        }
      }}
      data-testid={`alert-item-${alert.id}`}
    >
      <div className="flex items-start gap-3">
        <div className={cn(
          "mt-0.5 shrink-0",
          alert.priority === alertPriorities.CRITICAL && "text-red-500 animate-pulse",
          alert.priority === alertPriorities.HIGH && "text-orange-500",
          alert.priority === alertPriorities.MEDIUM && "text-yellow-500",
          alert.priority === alertPriorities.LOW && "text-muted-foreground"
        )}>
          {getAlertIcon()}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <Badge variant={styles.badge} className="text-[10px] uppercase">
              {alert.priority}
            </Badge>
            <span className="font-mono font-medium text-sm" data-testid="text-alert-symbol">
              {alert.coin?.symbol ?? "Unknown"}
            </span>
            <div className="flex items-center gap-1 text-[10px] text-muted-foreground ml-auto">
              <Clock className="h-2.5 w-2.5" />
              <span data-testid="text-alert-time">
                {alert.createdAt 
                  ? formatDistanceToNow(new Date(alert.createdAt), { addSuffix: true })
                  : "Just now"
                }
              </span>
            </div>
          </div>

          <p className="text-sm font-medium mb-0.5" data-testid="text-alert-title">
            {alert.title}
          </p>
          <p className="text-xs text-muted-foreground" data-testid="text-alert-message">
            {alert.message}
          </p>

          {alert.metrics && Object.keys(alert.metrics).length > 0 && (
            <>
              <Button
                variant="ghost"
                size="sm"
                className="mt-2 h-6 px-2 text-xs"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsExpanded(!isExpanded);
                }}
                data-testid="button-expand-metrics"
              >
                {isExpanded ? (
                  <>
                    <ChevronUp className="h-3 w-3 mr-1" />
                    Hide Details
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3 w-3 mr-1" />
                    Show Details
                  </>
                )}
              </Button>

              {isExpanded && (
                <div className="mt-2 grid grid-cols-2 gap-2 p-2 rounded bg-muted/50">
                  {Object.entries(alert.metrics).map(([key, value]) => (
                    <div key={key}>
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        {key.replace(/_/g, " ")}
                      </p>
                      <p className="font-mono text-xs" data-testid={`text-metric-${key}`}>
                        {typeof value === "number" ? value.toFixed(2) : value}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <Button
          size="icon"
          variant="ghost"
          className="h-6 w-6 shrink-0"
          onClick={(e) => {
            e.stopPropagation();
            onDismiss?.(alert.id);
          }}
          data-testid="button-dismiss-alert"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
