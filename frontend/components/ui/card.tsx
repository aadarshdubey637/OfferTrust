import { Eyebrow } from "@/components/ui/eyebrow";
import { cn } from "@/lib/utils";

/** One surface recipe everywhere: frosted glass panel (translucent white, blur, white hairline, soft shadow), 20px radius. */
export function Card({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("glass rounded-card", className)} {...p} />;
}

/** Card title row: optional amber eyebrow, serif title, optional description and a right-aligned action. */
export function CardHeader({
  title,
  eyebrow,
  description,
  action,
  className,
}: {
  title: React.ReactNode;
  eyebrow?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-4 px-6 pb-4 pt-6", className)}>
      <div className="min-w-0">
        {eyebrow && <Eyebrow className="mb-1">{eyebrow}</Eyebrow>}
        <h2 className="font-display text-xl leading-tight text-ink">{title}</h2>
        {description && <p className="mt-1 text-sm text-slate">{description}</p>}
      </div>
      {action && <div className="shrink-0 pt-0.5">{action}</div>}
    </div>
  );
}
export function CardBody({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-6 not-first:pt-2", className)} {...p} />;
}
