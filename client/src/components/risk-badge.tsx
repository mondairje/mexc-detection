import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface RiskBadgeProps {
  score: number;
  showLabel?: boolean;
  size?: "sm" | "default";
  className?: string;
}

export function RiskBadge({ score, showLabel = true, size = "default", className }: RiskBadgeProps) {
  const getRiskLevel = (score: number) => {
    if (score >= 80) return { label: "CRITICAL", variant: "destructive" as const };
    if (score >= 60) return { label: "HIGH", variant: "destructive" as const };
    if (score >= 40) return { label: "MEDIUM", variant: "secondary" as const };
    return { label: "LOW", variant: "outline" as const };
  };

  const { label, variant } = getRiskLevel(score);

  return (
    <Badge
      variant={variant}
      className={cn(
        "font-mono uppercase tracking-wider",
        size === "sm" && "text-[10px] px-1.5 py-0",
        score >= 80 && "animate-pulse",
        className
      )}
      data-testid={`badge-risk-${score}`}
    >
      {showLabel ? label : score}
    </Badge>
  );
}

export function getRiskColor(score: number): string {
  if (score >= 80) return "text-red-500 dark:text-red-400";
  if (score >= 60) return "text-orange-500 dark:text-orange-400";
  if (score >= 40) return "text-yellow-500 dark:text-yellow-400";
  return "text-green-500 dark:text-green-400";
}
