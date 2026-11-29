import { ErrorState, TableSkeleton } from "@/components/shared/page";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

/**
 * A dashboard panel that owns its loading, error and empty states so every
 * widget behaves the same way. `children` render only when data is ready.
 * `eyebrow` adds the small amber label above the serif title; `skeleton` replaces the
 * default table skeleton so the loading state can reserve the real layout's height.
 */
export function SectionCard({
  title,
  eyebrow,
  skeleton,
  description,
  action,
  loading,
  error,
  onRetry,
  empty,
  padded = true,
  className,
  children,
}: {
  title: React.ReactNode;
  eyebrow?: React.ReactNode;
  skeleton?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  /** When provided, shown instead of children. */
  empty?: React.ReactNode;
  padded?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  let body: React.ReactNode;
  if (loading) body = skeleton ?? <TableSkeleton rows={3} />;
  else if (error) body = <ErrorState error={error} onRetry={onRetry} compact />;
  else if (empty) body = <CardBody>{empty}</CardBody>;
  else body = padded ? <CardBody>{children}</CardBody> : children;
  return (
    <Card className={className} aria-busy={loading || undefined}>
      <CardHeader eyebrow={eyebrow} title={title} description={description} action={action} />
      {body}
    </Card>
  );
}
