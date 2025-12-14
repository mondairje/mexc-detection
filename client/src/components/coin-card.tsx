import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MiniChart } from "@/components/mini-chart";
import { Eye, EyeOff, TrendingUp, TrendingDown, Clock, Zap, AlertCircle, ArrowUpCircle, ArrowDownCircle, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CoinWithMetrics } from "@shared/schema";
import { formatDistanceToNow } from "date-fns";

interface ManipulationPhase {
  phase: "accumulation" | "pump" | "distribution" | "dump" | "normal";
  confidence: number;
  signals: string[];
}

interface CoinCardProps {
  coin: CoinWithMetrics;
  onToggleMonitor?: (coinId: string) => void;
  onClick?: (coinId: string) => void;
  onDelete?: () => void;
}

export function CoinCard({ coin, onToggleMonitor, onClick, onDelete }: CoinCardProps) {
  const metrics = coin.latestMetrics;
  const suspicionScore = metrics?.suspicionScore ?? 0;
  const volumeZScore = metrics?.volumeZScore ?? 0;
  const volumeChange = metrics?.spotVolumeChange ?? 0;
  const oiChange = metrics?.futuresOIChange ?? 0;
  const scoreBreakdown = metrics?.scoreBreakdown;
  
  const getStatusBadge = () => {
    if (coin.status === "alert") {
      return <Badge variant="destructive" className="text-[10px]">ALERT</Badge>;
    }
    if (coin.status === "watching") {
      return <Badge variant="secondary" className="text-[10px]">WATCHING</Badge>;
    }
    return <Badge variant="outline" className="text-[10px]">NORMAL</Badge>;
  };

  const formatVolume = (vol: number) => {
    if (vol >= 1000000) return `$${(vol / 1000000).toFixed(1)}M`;
    if (vol >= 1000) return `$${(vol / 1000).toFixed(1)}K`;
    return `$${vol.toFixed(0)}`;
  };

  const formatOI = (oi: number) => {
    if (oi >= 1000000) return `${(oi / 1000000).toFixed(1)}M`;
    if (oi >= 1000) return `${(oi / 1000).toFixed(1)}K`;
    return oi.toFixed(0);
  };

  const formatPercent = (pct: number) => {
    if (!isFinite(pct) || isNaN(pct)) return "0.0";
    if (Math.abs(pct) > 999) return pct > 0 ? ">999" : "<-999";
    return pct.toFixed(1);
  };

  const getSuspicionColor = (score: number) => {
    if (score >= 8) return "text-red-500";
    if (score >= 6) return "text-orange-500";
    if (score >= 4) return "text-yellow-500";
    return "text-muted-foreground";
  };

  const getPhaseInfo = (phase?: ManipulationPhase) => {
    if (!phase || phase.phase === "normal") return null;
    
    const phaseConfig = {
      accumulation: { label: "ACCUMULATING", color: "bg-blue-500/20 text-blue-500 border-blue-500/30", icon: Zap },
      pump: { label: "PUMPING", color: "bg-green-500/20 text-green-500 border-green-500/30", icon: ArrowUpCircle },
      distribution: { label: "DISTRIBUTING", color: "bg-yellow-500/20 text-yellow-500 border-yellow-500/30", icon: AlertCircle },
      dump: { label: "DUMPING", color: "bg-red-500/20 text-red-500 border-red-500/30", icon: ArrowDownCircle },
    };
    
    return phaseConfig[phase.phase as keyof typeof phaseConfig];
  };

  const getActionBadge = (signal?: string) => {
    if (!signal || signal === "HOLD") return null;
    
    const config = {
      BUY: { color: "bg-green-500 text-white" },
      SELL: { color: "bg-red-500 text-white" },
      WATCH: { color: "bg-yellow-500 text-black" },
    };
    
    return config[signal as keyof typeof config];
  };

  const manipulationPhase = metrics?.manipulationPhase as ManipulationPhase | undefined;
  const actionSignal = metrics?.actionSignal as string | undefined;
  
  const phaseInfo = getPhaseInfo(manipulationPhase);
  const actionBadge = getActionBadge(actionSignal);

  return (
    <Card
      className={cn(
        "p-4 cursor-pointer transition-all",
        suspicionScore >= 6 && "border-destructive/50",
        "hover-elevate"
      )}
      onClick={() => onClick?.(coin.id)}
      data-testid={`card-coin-${coin.symbol}`}
    >
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono font-medium text-base truncate" data-testid="text-coin-symbol">
            {coin.symbol}
          </span>
          {coin.hasFutures && (
            <Badge variant="outline" className="text-[10px] px-1.5 shrink-0">F</Badge>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {actionBadge && (
            <Badge className={cn("text-[10px] font-bold px-2", actionBadge.color)} data-testid="badge-action-signal">
              {actionSignal}
            </Badge>
          )}
          {getStatusBadge()}
          <Button
            size="icon"
            variant="ghost"
            className="h-6 w-6"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMonitor?.(coin.id);
            }}
            data-testid="button-toggle-monitor"
          >
            {coin.isMonitored ? (
              <Eye className="h-3.5 w-3.5" />
            ) : (
              <EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
            )}
          </Button>
          {onDelete && (
            <Button
              size="icon"
              variant="ghost"
              className="h-6 w-6 text-destructive"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              data-testid="button-delete-coin"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {phaseInfo && (
        <div className={cn("flex items-center gap-2 px-2 py-1.5 rounded-md mb-3 border", phaseInfo.color)} data-testid="phase-indicator">
          <phaseInfo.icon className="h-4 w-4" />
          <span className="text-xs font-semibold">{phaseInfo.label}</span>
          {manipulationPhase && (
            <span className="text-[10px] opacity-75">({manipulationPhase.confidence}% conf)</span>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-x-4 gap-y-3 mb-3">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">Volume (24h)</p>
          <p className="font-mono text-sm font-medium truncate" data-testid="text-spot-volume">
            {formatVolume(metrics?.spotVolume24h ?? 0)}
          </p>
          <p className={cn(
            "text-[10px] font-mono",
            volumeChange >= 0 ? "text-green-500" : "text-red-500"
          )}>
            {volumeChange >= 0 ? "+" : ""}{formatPercent(volumeChange)}%
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">Suspicion</p>
          <p className={cn("font-mono text-sm font-medium", getSuspicionColor(suspicionScore))} data-testid="text-suspicion-score">
            {suspicionScore.toFixed(0)}/10
          </p>
          <p className="text-[10px] font-mono text-muted-foreground" data-testid="text-z-score">
            Z-Score: {formatPercent(volumeZScore)}
          </p>
        </div>

        {coin.hasFutures && (
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">Futures OI</p>
            <p className="font-mono text-sm font-medium truncate" data-testid="text-futures-oi">
              {formatOI(metrics?.futuresOI ?? 0)}
            </p>
            <p className={cn(
              "text-[10px] font-mono",
              oiChange >= 0 ? "text-green-500" : "text-red-500"
            )}>
              {oiChange >= 0 ? "+" : ""}{formatPercent(oiChange)}%
            </p>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <MiniChart
          data={metrics?.volumeHistory ?? []}
          width={80}
          height={20}
          color={volumeChange >= 0 ? "green" : "red"}
        />
        <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
          <Clock className="h-2.5 w-2.5" />
          <span data-testid="text-listed-time">
            {coin.spotListedAt 
              ? `Listed ${formatDistanceToNow(new Date(coin.spotListedAt), { addSuffix: true })}`
              : "Unknown listing"
            }
          </span>
        </div>
      </div>
    </Card>
  );
}
