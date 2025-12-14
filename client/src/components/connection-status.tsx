import { Wifi, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";

interface ConnectionStatusProps {
  isConnected: boolean;
  lastUpdate?: Date;
  className?: string;
}

export function ConnectionStatus({ isConnected, lastUpdate, className }: ConnectionStatusProps) {
  const getTimeAgo = (date: Date) => {
    const seconds = Math.floor((new Date().getTime() - date.getTime()) / 1000);
    if (seconds < 5) return "Just now";
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ago`;
  };

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div className="flex items-center gap-1.5">
        <div
          className={cn(
            "h-2 w-2 rounded-full",
            isConnected
              ? "bg-status-online animate-pulse"
              : "bg-status-offline"
          )}
          data-testid="status-connection-indicator"
        />
        {isConnected ? (
          <Wifi className="h-3.5 w-3.5 text-muted-foreground" />
        ) : (
          <WifiOff className="h-3.5 w-3.5 text-muted-foreground" />
        )}
      </div>
      <span className="text-xs text-muted-foreground font-mono" data-testid="text-last-update">
        {isConnected
          ? lastUpdate
            ? `Updated ${getTimeAgo(lastUpdate)}`
            : "Connected"
          : "Disconnected"}
      </span>
    </div>
  );
}
