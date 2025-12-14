import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { ThemeProvider } from "@/components/theme-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { ConnectionStatus } from "@/components/connection-status";
import { useQuery } from "@tanstack/react-query";
import { useState, useEffect } from "react";

import Dashboard from "@/pages/dashboard";
import AlertsPage from "@/pages/alerts";
import CoinsPage from "@/pages/coins";
import CoinDetailPage from "@/pages/coin-detail";
import SuspiciousCoinsPage from "@/pages/suspicious-coins";
import HistoryPage from "@/pages/history";
import SettingsPage from "@/pages/settings";
import NotFound from "@/pages/not-found";
import LoginPage from "@/pages/login";

import { isAuthenticated, setAuthenticated, verifyAccessKey } from "@/lib/auth";

import type { AlertWithCoin, DashboardStats } from "@shared/schema";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Dashboard} />
      <Route path="/alerts" component={AlertsPage} />
      <Route path="/suspicious" component={SuspiciousCoinsPage} />
      <Route path="/coins" component={CoinsPage} />
      <Route path="/coins/:id" component={CoinDetailPage} />
      <Route path="/history" component={HistoryPage} />
      <Route path="/settings" component={SettingsPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function AppContent() {
  const [isConnected, setIsConnected] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | undefined>();

  const { data: stats } = useQuery<DashboardStats>({
    queryKey: ["/api/stats"],
    refetchInterval: 5000,
  });

  const { data: alerts } = useQuery<AlertWithCoin[]>({
    queryKey: ["/api/alerts"],
    refetchInterval: 5000,
  });

  useEffect(() => {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    let ws: WebSocket | null = null;
    let reconnectTimer: NodeJS.Timeout;

    const connect = () => {
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        setIsConnected(true);
        setLastUpdate(new Date());
      };

      ws.onmessage = (event) => {
        setLastUpdate(new Date());
        try {
          const data = JSON.parse(event.data);
          const type = data.type;
          
          if (type === "coin_updated" || type === "coin_added") {
            queryClient.invalidateQueries({ queryKey: ["/api/coins"] });
            queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
          }
          
          if (type === "new_alert" || type === "alert_dismissed" || type === "alert_read" || 
              type === "alerts_all_read" || type === "alerts_all_dismissed") {
            queryClient.invalidateQueries({ queryKey: ["/api/alerts"] });
            queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
          }
          
          if (type === "settings_updated") {
            queryClient.invalidateQueries({ queryKey: ["/api/settings"] });
          }
        } catch (e) {
          console.error("WebSocket message parse error:", e);
        }
      };

      ws.onclose = () => {
        setIsConnected(false);
        reconnectTimer = setTimeout(connect, 3000);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  const activeAlertCount = alerts?.filter(a => !a.isDismissed).length ?? 0;

  const style = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3rem",
  };

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex h-screen w-full">
        <AppSidebar 
          alertCount={activeAlertCount} 
          isConnected={isConnected}
          lastUpdate={lastUpdate}
        />
        <div className="flex flex-col flex-1 min-w-0">
          <header className="flex items-center justify-between gap-2 p-3 border-b shrink-0">
            <div className="flex items-center gap-3">
              <SidebarTrigger data-testid="button-sidebar-toggle" />
              <div className="hidden sm:block">
                <ConnectionStatus isConnected={isConnected} lastUpdate={lastUpdate} />
              </div>
            </div>
            <ThemeToggle />
          </header>
          <main className="flex-1 overflow-auto">
            <Router />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

type AuthState = "checking" | "authenticated" | "unauthenticated";

function AuthenticatedApp() {
  const [authState, setAuthState] = useState<AuthState>("checking");

  useEffect(() => {
    const checkAuth = () => {
      if (isAuthenticated()) {
        setAuthState("authenticated");
      } else {
        setAuthState("unauthenticated");
      }
    };
    checkAuth();
  }, []);

  const handleLogin = async (key: string): Promise<boolean> => {
    const valid = await verifyAccessKey(key);
    if (valid) {
      setAuthenticated(true);
      setAuthState("authenticated");
    }
    return valid;
  };

  if (authState === "checking") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (authState === "unauthenticated") {
    return <LoginPage onLogin={handleLogin} />;
  }

  return <AppContent />;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="dark">
        <TooltipProvider>
          <AuthenticatedApp />
          <Toaster />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
