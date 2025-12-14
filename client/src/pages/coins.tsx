import { useQuery, useMutation } from "@tanstack/react-query";
import { CoinCard } from "@/components/coin-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { 
  Coins, 
  Search,
  RefreshCw,
  Trash2,
  Plus
} from "lucide-react";
import { useState, useMemo } from "react";
import { useLocation } from "wouter";
import type { CoinWithMetrics } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

export default function CoinsPage() {
  const [, setLocation] = useLocation();
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"risk" | "volume" | "listed">("risk");
  const [filterStatus, setFilterStatus] = useState<"all" | "watching" | "alert">("all");
  const [ageFilter, setAgeFilter] = useState<"all" | "24h" | "7d" | "15d">("all");
  const [selectedCoins, setSelectedCoins] = useState<Set<string>>(new Set());
  const [newCoinSymbol, setNewCoinSymbol] = useState("");
  const { toast } = useToast();

  const queryUrl = ageFilter !== "all" 
    ? `/api/coins?limit=200&age=${ageFilter}` 
    : "/api/coins?limit=200";
    
  const { data: coins, isLoading } = useQuery<CoinWithMetrics[]>({
    queryKey: [queryUrl],
  });

  // Helper to invalidate all coin-related queries
  const invalidateCoins = () => {
    // Invalidate all queries that start with /api/coins
    queryClient.invalidateQueries({ 
      predicate: (query) => {
        const key = query.queryKey[0];
        return typeof key === "string" && key.startsWith("/api/coins");
      }
    });
  };

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/coins/${id}`);
    },
    onSuccess: () => {
      invalidateCoins();
      toast({ title: "Coin deleted" });
    },
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      await apiRequest("POST", "/api/coins/bulk-delete", { ids });
    },
    onSuccess: () => {
      setSelectedCoins(new Set());
      invalidateCoins();
      toast({ title: `${selectedCoins.size} coins deleted` });
    },
  });

  const addCoinMutation = useMutation({
    mutationFn: async (symbol: string) => {
      await apiRequest("POST", "/api/coins/add-manual", { symbol });
    },
    onSuccess: () => {
      setNewCoinSymbol("");
      invalidateCoins();
      toast({ title: "Coin added successfully" });
    },
    onError: (error: any) => {
      toast({ 
        title: "Failed to add coin", 
        description: error.message || "Coin may already exist",
        variant: "destructive" 
      });
    },
  });

  const filteredCoins = useMemo(() => {
    let result = coins ?? [];

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        coin => coin.symbol.toLowerCase().includes(query) || 
                coin.name.toLowerCase().includes(query)
      );
    }

    if (filterStatus !== "all") {
      result = result.filter(coin => coin.status === filterStatus);
    }

    result = [...result].sort((a, b) => {
      if (sortBy === "risk") {
        return (b.latestMetrics?.suspicionScore ?? 0) - (a.latestMetrics?.suspicionScore ?? 0);
      }
      if (sortBy === "volume") {
        return (b.latestMetrics?.spotVolume24h ?? 0) - (a.latestMetrics?.spotVolume24h ?? 0);
      }
      if (sortBy === "listed") {
        const aDate = a.spotListedAt ? new Date(a.spotListedAt).getTime() : 0;
        const bDate = b.spotListedAt ? new Date(b.spotListedAt).getTime() : 0;
        return bDate - aDate;
      }
      return 0;
    });

    return result;
  }, [coins, searchQuery, sortBy, filterStatus]);

  const handleToggleMonitor = async (coinId: string) => {
    await apiRequest("PATCH", `/api/coins/${coinId}/toggle-monitor`);
    invalidateCoins();
  };

  const handleCoinClick = (coinId: string) => {
    setLocation(`/coins/${coinId}`);
  };

  const handleSelectCoin = (coinId: string, checked: boolean) => {
    const newSelected = new Set(selectedCoins);
    if (checked) {
      newSelected.add(coinId);
    } else {
      newSelected.delete(coinId);
    }
    setSelectedCoins(newSelected);
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedCoins(new Set(filteredCoins.map(c => c.id)));
    } else {
      setSelectedCoins(new Set());
    }
  };

  const handleBulkDelete = () => {
    if (selectedCoins.size === 0) return;
    bulkDeleteMutation.mutate(Array.from(selectedCoins));
  };

  const handleAddCoin = () => {
    if (!newCoinSymbol.trim()) return;
    addCoinMutation.mutate(newCoinSymbol.trim());
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold" data-testid="text-page-title">Coin Monitor</h1>
          <p className="text-sm text-muted-foreground">
            {filteredCoins.length} coins being tracked
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {selectedCoins.size > 0 && (
            <Button
              variant="destructive"
              size="sm"
              onClick={handleBulkDelete}
              disabled={bulkDeleteMutation.isPending}
              data-testid="button-bulk-delete"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Delete {selectedCoins.size}
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/coins"] })}
            data-testid="button-refresh"
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search coins..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
                data-testid="input-search-coins"
              />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Select value={ageFilter} onValueChange={(v) => setAgeFilter(v as typeof ageFilter)}>
                <SelectTrigger className="w-[100px]" data-testid="select-age-filter">
                  <SelectValue placeholder="Age" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Time</SelectItem>
                  <SelectItem value="24h">24 Hours</SelectItem>
                  <SelectItem value="7d">7 Days</SelectItem>
                  <SelectItem value="15d">15 Days</SelectItem>
                </SelectContent>
              </Select>
              <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
                <SelectTrigger className="w-[120px]" data-testid="select-sort-by">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="risk">Risk Score</SelectItem>
                  <SelectItem value="volume">Volume</SelectItem>
                  <SelectItem value="listed">Listed Date</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filterStatus} onValueChange={(v) => setFilterStatus(v as typeof filterStatus)}>
                <SelectTrigger className="w-[100px]" data-testid="select-filter-status">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="watching">Watching</SelectItem>
                  <SelectItem value="alert">Alert</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          
          <div className="flex items-center gap-2 pt-2 border-t">
            <Input
              placeholder="Enter coin symbol (e.g., PEPE)"
              value={newCoinSymbol}
              onChange={(e) => setNewCoinSymbol(e.target.value.toUpperCase())}
              className="max-w-xs"
              data-testid="input-add-coin"
              onKeyDown={(e) => e.key === "Enter" && handleAddCoin()}
            />
            <Button
              size="sm"
              onClick={handleAddCoin}
              disabled={!newCoinSymbol.trim() || addCoinMutation.isPending}
              data-testid="button-add-coin"
            >
              <Plus className="h-4 w-4 mr-2" />
              Add Coin
            </Button>
          </div>
        </CardContent>
      </Card>

      {filteredCoins.length > 0 && (
        <div className="flex items-center gap-2">
          <Checkbox
            checked={selectedCoins.size === filteredCoins.length && filteredCoins.length > 0}
            onCheckedChange={handleSelectAll}
            data-testid="checkbox-select-all"
          />
          <span className="text-sm text-muted-foreground">Select all ({filteredCoins.length})</span>
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <Card key={i} className="p-4">
              <Skeleton className="h-5 w-20 mb-3" />
              <div className="grid grid-cols-3 gap-3">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            </Card>
          ))}
        </div>
      ) : filteredCoins.length === 0 ? (
        <Card>
          <CardContent className="text-center py-16">
            <Coins className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">
              {searchQuery ? "No coins match your search" : "No coins being monitored"}
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              {searchQuery 
                ? "Try a different search term"
                : "Add a coin manually or wait for new MEXC listings"
              }
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCoins.map((coin) => (
            <div key={coin.id} className="relative">
              <div className="absolute top-2 left-2 z-10">
                <Checkbox
                  checked={selectedCoins.has(coin.id)}
                  onCheckedChange={(checked) => handleSelectCoin(coin.id, !!checked)}
                  data-testid={`checkbox-coin-${coin.id}`}
                />
              </div>
              <CoinCard
                coin={coin}
                onToggleMonitor={handleToggleMonitor}
                onClick={handleCoinClick}
                onDelete={() => deleteMutation.mutate(coin.id)}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
