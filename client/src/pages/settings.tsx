import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form";
import { 
  Settings,
  Bell,
  Activity,
  Save,
  RotateCcw
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { Settings as SettingsType } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";

const settingsSchema = z.object({
  zScoreThreshold: z.number().min(1).max(10),
  oiSurgePercentThreshold: z.number().min(1).max(100),
  bidAskRatioThreshold: z.number().min(1).max(10),
  minSuspicionScoreAlert: z.number().min(1).max(10),
  futuresOnlyMode: z.boolean(),
  alertOnVolumeSurge: z.boolean(),
  alertOnOISurge: z.boolean(),
  alertOnFuturesListing: z.boolean(),
  alertOnHighRisk: z.boolean(),
  monitoringEnabled: z.boolean(),
  refreshInterval: z.number().min(1000).max(60000),
});

type SettingsFormValues = z.infer<typeof settingsSchema>;

export default function SettingsPage() {
  const { toast } = useToast();

  const { data: settings, isLoading } = useQuery<SettingsType>({
    queryKey: ["/api/settings"],
  });

  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      zScoreThreshold: 3,
      oiSurgePercentThreshold: 10,
      bidAskRatioThreshold: 2,
      minSuspicionScoreAlert: 6,
      futuresOnlyMode: true,
      alertOnVolumeSurge: true,
      alertOnOISurge: true,
      alertOnFuturesListing: true,
      alertOnHighRisk: true,
      monitoringEnabled: true,
      refreshInterval: 5000,
    },
    values: settings ? {
      zScoreThreshold: settings.zScoreThreshold ?? 3,
      oiSurgePercentThreshold: settings.oiSurgePercentThreshold ?? 10,
      bidAskRatioThreshold: settings.bidAskRatioThreshold ?? 2,
      minSuspicionScoreAlert: settings.minSuspicionScoreAlert ?? 6,
      futuresOnlyMode: settings.futuresOnlyMode ?? true,
      alertOnVolumeSurge: settings.alertOnVolumeSurge ?? true,
      alertOnOISurge: settings.alertOnOISurge ?? true,
      alertOnFuturesListing: settings.alertOnFuturesListing ?? true,
      alertOnHighRisk: settings.alertOnHighRisk ?? true,
      monitoringEnabled: settings.monitoringEnabled ?? true,
      refreshInterval: settings.refreshInterval ?? 5000,
    } : undefined,
  });

  const mutation = useMutation({
    mutationFn: async (data: SettingsFormValues) => {
      await apiRequest("PUT", "/api/settings", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/settings"] });
      toast({
        title: "Settings saved",
        description: "Your monitoring settings have been updated.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to save settings. Please try again.",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: SettingsFormValues) => {
    mutation.mutate(data);
  };

  const handleReset = () => {
    form.reset({
      zScoreThreshold: 3,
      oiSurgePercentThreshold: 10,
      bidAskRatioThreshold: 2,
      minSuspicionScoreAlert: 6,
      futuresOnlyMode: true,
      alertOnVolumeSurge: true,
      alertOnOISurge: true,
      alertOnFuturesListing: true,
      alertOnHighRisk: true,
      monitoringEnabled: true,
      refreshInterval: 5000,
    });
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <div>
          <Skeleton className="h-8 w-32 mb-2" />
          <Skeleton className="h-4 w-64" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-[400px]" />
          <Skeleton className="h-[400px]" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold" data-testid="text-page-title">Settings</h1>
          <p className="text-sm text-muted-foreground">
            Configure detection thresholds and alert preferences
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleReset}
            data-testid="button-reset"
          >
            <RotateCcw className="h-4 w-4 mr-2" />
            Reset Defaults
          </Button>
          <Button
            size="sm"
            onClick={form.handleSubmit(onSubmit)}
            disabled={mutation.isPending}
            data-testid="button-save"
          >
            <Save className="h-4 w-4 mr-2" />
            {mutation.isPending ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-medium flex items-center gap-2">
                  <Activity className="h-5 w-5" />
                  Detection Thresholds
                </CardTitle>
                <CardDescription>
                  Configure the sensitivity of suspicious activity detection
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <FormField
                  control={form.control}
                  name="zScoreThreshold"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <FormLabel>Volume Z-Score Threshold</FormLabel>
                          <FormDescription>
                            Add +2 points when Z-Score exceeds this value (default: 3)
                          </FormDescription>
                        </div>
                        <FormControl>
                          <Input
                            type="number"
                            step="0.5"
                            min="1"
                            max="10"
                            className="w-20 font-mono"
                            {...field}
                            onChange={(e) => field.onChange(parseFloat(e.target.value))}
                            data-testid="input-zscore-threshold"
                          />
                        </FormControl>
                      </div>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="oiSurgePercentThreshold"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <FormLabel>OI Surge Percent Threshold</FormLabel>
                          <FormDescription>
                            Add +4 points when OI change exceeds this % with price up
                          </FormDescription>
                        </div>
                        <FormControl>
                          <div className="flex items-center gap-2">
                            <Input
                              type="number"
                              step="1"
                              min="1"
                              max="100"
                              className="w-20 font-mono"
                              {...field}
                              onChange={(e) => field.onChange(parseFloat(e.target.value))}
                              data-testid="input-oi-surge-threshold"
                            />
                            <span className="text-sm text-muted-foreground">%</span>
                          </div>
                        </FormControl>
                      </div>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="bidAskRatioThreshold"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <FormLabel>Bid/Ask Ratio Threshold</FormLabel>
                          <FormDescription>
                            Add +3 points when bid/ask ratio exceeds this value
                          </FormDescription>
                        </div>
                        <FormControl>
                          <div className="flex items-center gap-2">
                            <Input
                              type="number"
                              step="0.1"
                              min="1"
                              max="10"
                              className="w-20 font-mono"
                              {...field}
                              onChange={(e) => field.onChange(parseFloat(e.target.value))}
                              data-testid="input-bidask-threshold"
                            />
                            <span className="text-sm text-muted-foreground">x</span>
                          </div>
                        </FormControl>
                      </div>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="minSuspicionScoreAlert"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <FormLabel>Alert Threshold Score</FormLabel>
                          <FormDescription>
                            Generate alerts when score reaches this level (0-10)
                          </FormDescription>
                        </div>
                        <FormControl>
                          <div className="flex items-center gap-2">
                            <Input
                              type="number"
                              step="1"
                              min="1"
                              max="10"
                              className="w-20 font-mono"
                              {...field}
                              onChange={(e) => field.onChange(parseFloat(e.target.value))}
                              data-testid="input-suspicion-threshold"
                            />
                            <span className="text-sm text-muted-foreground">/10</span>
                          </div>
                        </FormControl>
                      </div>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="futuresOnlyMode"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <FormLabel>Futures Only Mode</FormLabel>
                          <FormDescription>
                            Only process coins with active futures contracts
                          </FormDescription>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            data-testid="switch-futures-only"
                          />
                        </FormControl>
                      </div>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="refreshInterval"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <FormLabel>Refresh Interval</FormLabel>
                          <FormDescription>
                            How often to fetch new data (milliseconds)
                          </FormDescription>
                        </div>
                        <FormControl>
                          <div className="flex items-center gap-2">
                            <Input
                              type="number"
                              step="1000"
                              min="1000"
                              max="60000"
                              className="w-24 font-mono"
                              {...field}
                              onChange={(e) => field.onChange(parseInt(e.target.value))}
                              data-testid="input-refresh-interval"
                            />
                            <span className="text-sm text-muted-foreground">ms</span>
                          </div>
                        </FormControl>
                      </div>
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-medium flex items-center gap-2">
                  <Bell className="h-5 w-5" />
                  Alert Preferences
                </CardTitle>
                <CardDescription>
                  Choose which types of alerts you want to receive
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <FormField
                  control={form.control}
                  name="monitoringEnabled"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <FormLabel>Enable Monitoring</FormLabel>
                          <FormDescription>
                            Master switch for all monitoring features
                          </FormDescription>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            data-testid="switch-monitoring-enabled"
                          />
                        </FormControl>
                      </div>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="alertOnVolumeSurge"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <FormLabel>Volume Surge Alerts</FormLabel>
                          <FormDescription>
                            Alert on sudden volume increases
                          </FormDescription>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            data-testid="switch-volume-alerts"
                          />
                        </FormControl>
                      </div>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="alertOnOISurge"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <FormLabel>Open Interest Surge Alerts</FormLabel>
                          <FormDescription>
                            Alert on sudden OI increases
                          </FormDescription>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            data-testid="switch-oi-alerts"
                          />
                        </FormControl>
                      </div>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="alertOnFuturesListing"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <FormLabel>Futures Listing Alerts</FormLabel>
                          <FormDescription>
                            Alert when futures are listed for monitored coins
                          </FormDescription>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            data-testid="switch-futures-alerts"
                          />
                        </FormControl>
                      </div>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="alertOnHighRisk"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <FormLabel>High Risk Alerts</FormLabel>
                          <FormDescription>
                            Alert when risk score exceeds threshold
                          </FormDescription>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            data-testid="switch-high-risk-alerts"
                          />
                        </FormControl>
                      </div>
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>
          </div>
        </form>
      </Form>
    </div>
  );
}
