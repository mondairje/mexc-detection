import { useQuery } from "@tanstack/react-query";
import { AlertItem } from "@/components/alert-item";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { 
  History,
  Search,
  Download,
  Calendar
} from "lucide-react";
import { useState, useMemo } from "react";
import type { AlertWithCoin } from "@shared/schema";
import { format } from "date-fns";

export default function HistoryPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<string>("all");

  const { data: alerts, isLoading } = useQuery<AlertWithCoin[]>({
    queryKey: ["/api/alerts/history"],
  });

  const allAlerts = alerts ?? [];

  const filteredAlerts = useMemo(() => {
    let result = allAlerts;

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        alert => 
          alert.coin?.symbol.toLowerCase().includes(query) ||
          alert.title.toLowerCase().includes(query) ||
          alert.message.toLowerCase().includes(query)
      );
    }

    if (filterType !== "all") {
      result = result.filter(alert => alert.type === filterType);
    }

    return result;
  }, [allAlerts, searchQuery, filterType]);

  const groupedAlerts = useMemo(() => {
    const groups: Record<string, AlertWithCoin[]> = {};
    
    filteredAlerts.forEach(alert => {
      const date = alert.createdAt 
        ? format(new Date(alert.createdAt), "yyyy-MM-dd")
        : "unknown";
      
      if (!groups[date]) {
        groups[date] = [];
      }
      groups[date].push(alert);
    });

    return Object.entries(groups).sort(([a], [b]) => b.localeCompare(a));
  }, [filteredAlerts]);

  const handleExport = () => {
    const data = filteredAlerts.map(alert => ({
      date: alert.createdAt,
      symbol: alert.coin?.symbol,
      type: alert.type,
      priority: alert.priority,
      title: alert.title,
      message: alert.message,
      metrics: alert.metrics,
    }));

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mexc-alerts-${format(new Date(), "yyyy-MM-dd")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold" data-testid="text-page-title">Alert History</h1>
          <p className="text-sm text-muted-foreground">
            {filteredAlerts.length} total alerts in history
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleExport}
          disabled={filteredAlerts.length === 0}
          data-testid="button-export"
        >
          <Download className="h-4 w-4 mr-2" />
          Export JSON
        </Button>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search alerts..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
                data-testid="input-search-alerts"
              />
            </div>
            <Select value={filterType} onValueChange={setFilterType}>
              <SelectTrigger className="w-[160px]" data-testid="select-filter-type">
                <SelectValue placeholder="Alert Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="volume_surge">Volume Surge</SelectItem>
                <SelectItem value="oi_surge">OI Surge</SelectItem>
                <SelectItem value="futures_listing">Futures Listing</SelectItem>
                <SelectItem value="high_risk">High Risk</SelectItem>
                <SelectItem value="orderbook_imbalance">Orderbook Imbalance</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <Card>
          <CardContent className="p-4 space-y-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="p-3 rounded-md bg-muted/50">
                <Skeleton className="h-4 w-32 mb-2" />
                <Skeleton className="h-3 w-full" />
              </div>
            ))}
          </CardContent>
        </Card>
      ) : filteredAlerts.length === 0 ? (
        <Card>
          <CardContent className="text-center py-16">
            <History className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">
              {searchQuery || filterType !== "all" 
                ? "No alerts match your filters"
                : "No alert history yet"
              }
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              {searchQuery || filterType !== "all"
                ? "Try adjusting your search or filters"
                : "Historical alerts will appear here"
              }
            </p>
          </CardContent>
        </Card>
      ) : (
        <ScrollArea className="h-[calc(100vh-280px)]">
          <div className="space-y-6 pr-4">
            {groupedAlerts.map(([date, alerts]) => (
              <div key={date}>
                <div className="flex items-center gap-2 mb-3 sticky top-0 bg-background py-2 z-10">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <h2 className="text-sm font-medium text-muted-foreground">
                    {date === "unknown" 
                      ? "Unknown Date"
                      : format(new Date(date), "MMMM d, yyyy")
                    }
                  </h2>
                  <span className="text-xs text-muted-foreground">
                    ({alerts.length} alerts)
                  </span>
                </div>
                <div className="space-y-2">
                  {alerts.map((alert) => (
                    <AlertItem
                      key={alert.id}
                      alert={alert}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}
