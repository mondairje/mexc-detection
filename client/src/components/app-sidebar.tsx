import { Link, useLocation } from "wouter";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import { 
  LayoutDashboard, 
  Bell, 
  Coins, 
  History, 
  Settings,
  Activity,
  AlertTriangle
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ConnectionStatus } from "@/components/connection-status";

interface AppSidebarProps {
  alertCount?: number;
  isConnected?: boolean;
  lastUpdate?: Date;
}

const navItems = [
  {
    title: "Dashboard",
    url: "/",
    icon: LayoutDashboard,
  },
  {
    title: "Active Alerts",
    url: "/alerts",
    icon: Bell,
    showBadge: true,
  },
  {
    title: "Suspicious Coins",
    url: "/suspicious",
    icon: AlertTriangle,
  },
  {
    title: "Coin Monitor",
    url: "/coins",
    icon: Coins,
  },
  {
    title: "History",
    url: "/history",
    icon: History,
  },
];

const settingsItems = [
  {
    title: "Settings",
    url: "/settings",
    icon: Settings,
  },
];

export function AppSidebar({ alertCount = 0, isConnected = false, lastUpdate }: AppSidebarProps) {
  const [location] = useLocation();

  return (
    <Sidebar>
      <SidebarHeader className="border-b border-sidebar-border p-4">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-md bg-primary flex items-center justify-center">
            <Activity className="h-4 w-4 text-primary-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="font-semibold text-sm truncate">MEXC Monitor</h1>
            <p className="text-[10px] text-muted-foreground">Research Tool</p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton 
                    asChild 
                    isActive={location === item.url}
                    data-testid={`nav-${item.title.toLowerCase().replace(/\s+/g, "-")}`}
                  >
                    <Link href={item.url}>
                      <item.icon className="h-4 w-4" />
                      <span className="flex-1">{item.title}</span>
                      {item.showBadge && alertCount > 0 && (
                        <Badge 
                          variant="destructive" 
                          className="ml-auto text-[10px] h-5 min-w-5 flex items-center justify-center"
                        >
                          {alertCount > 99 ? "99+" : alertCount}
                        </Badge>
                      )}
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Configuration</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {settingsItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton 
                    asChild 
                    isActive={location === item.url}
                    data-testid={`nav-${item.title.toLowerCase().replace(/\s+/g, "-")}`}
                  >
                    <Link href={item.url}>
                      <item.icon className="h-4 w-4" />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-4">
        <ConnectionStatus isConnected={isConnected} lastUpdate={lastUpdate} />
      </SidebarFooter>
    </Sidebar>
  );
}
