import { useQuery } from "@tanstack/react-query";
import { AlertItem } from "@/components/alert-item";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { 
  AlertTriangle, 
  Bell,
  BellOff,
  Filter,
  Trash2,
  XCircle
} from "lucide-react";
import { useState } from "react";
import type { AlertWithCoin } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";

export default function AlertsPage() {
  const [filter, setFilter] = useState<"all" | "unread" | "critical">("all");

  const { data: alerts, isLoading } = useQuery<AlertWithCoin[]>({
    queryKey: ["/api/alerts"],
  });

  const activeAlerts = alerts?.filter(a => !a.isDismissed) ?? [];
  
  const filteredAlerts = activeAlerts.filter(alert => {
    if (filter === "unread") return !alert.isRead;
    if (filter === "critical") return alert.priority === "critical" || alert.priority === "high";
    return true;
  });

  const handleDismissAlert = async (alertId: string) => {
    await apiRequest("PATCH", `/api/alerts/${alertId}/dismiss`);
    queryClient.invalidateQueries({ queryKey: ["/api/alerts"] });
    queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
  };

  const handleMarkRead = async (alertId: string) => {
    await apiRequest("PATCH", `/api/alerts/${alertId}/read`);
    queryClient.invalidateQueries({ queryKey: ["/api/alerts"] });
  };

  const handleMarkAllRead = async () => {
    await apiRequest("POST", "/api/alerts/mark-all-read");
    queryClient.invalidateQueries({ queryKey: ["/api/alerts"] });
  };

  const handleDismissAll = async () => {
    await apiRequest("POST", "/api/alerts/dismiss-all");
    queryClient.invalidateQueries({ queryKey: ["/api/alerts"] });
    queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
  };

  const handleClearAll = async () => {
    await apiRequest("DELETE", "/api/alerts/clear-all");
    queryClient.invalidateQueries({ queryKey: ["/api/alerts"] });
    queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
  };

  const unreadCount = activeAlerts.filter(a => !a.isRead).length;
  const criticalCount = activeAlerts.filter(a => a.priority === "critical" || a.priority === "high").length;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold" data-testid="text-page-title">Active Alerts</h1>
          <p className="text-sm text-muted-foreground">
            {activeAlerts.length} total alerts, {unreadCount} unread
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleMarkAllRead}
            disabled={unreadCount === 0}
            data-testid="button-mark-all-read"
          >
            <Bell className="h-4 w-4 mr-2" />
            Mark All Read
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDismissAll}
            disabled={activeAlerts.length === 0}
            data-testid="button-dismiss-all"
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Dismiss All
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={handleClearAll}
            disabled={!alerts || alerts.length === 0}
            data-testid="button-clear-all"
          >
            <XCircle className="h-4 w-4 mr-2" />
            Clear All
          </Button>
        </div>
      </div>

      <Tabs value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
        <TabsList>
          <TabsTrigger value="all" data-testid="tab-all-alerts">
            All ({activeAlerts.length})
          </TabsTrigger>
          <TabsTrigger value="unread" data-testid="tab-unread-alerts">
            Unread ({unreadCount})
          </TabsTrigger>
          <TabsTrigger value="critical" data-testid="tab-critical-alerts">
            Critical ({criticalCount})
          </TabsTrigger>
        </TabsList>

        <TabsContent value={filter} className="mt-4">
          <Card>
            <CardContent className="p-4">
              {isLoading ? (
                <div className="space-y-3">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="p-3 rounded-md bg-muted/50">
                      <Skeleton className="h-4 w-32 mb-2" />
                      <Skeleton className="h-3 w-full" />
                    </div>
                  ))}
                </div>
              ) : filteredAlerts.length === 0 ? (
                <div className="text-center py-16">
                  <BellOff className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">
                    {filter === "all" 
                      ? "No active alerts"
                      : filter === "unread"
                      ? "No unread alerts"
                      : "No critical alerts"
                    }
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Alerts will appear when suspicious activity is detected
                  </p>
                </div>
              ) : (
                <ScrollArea className="h-[600px] pr-4">
                  <div className="space-y-3">
                    {filteredAlerts.map((alert) => (
                      <AlertItem
                        key={alert.id}
                        alert={alert}
                        onDismiss={handleDismissAlert}
                        onMarkRead={handleMarkRead}
                      />
                    ))}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
