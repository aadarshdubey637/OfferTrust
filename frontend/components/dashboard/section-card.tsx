import { ErrorState, TableSkeleton } from "@/components/shared/page";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

/**
 * A dashboard panel that owns its loading, error and empty states so every
 * widget behaves the same way. `children` render only when data is ready.
 */
export function SectionCard({
  title,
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
  if (loading) body = <TableSkeleton rows={3} />;
  else if (error) body = <ErrorState error={error} onRetry={onRetry} compact />;
  else if (empty) body = <CardBody>{empty}</CardBody>;
  else body = padded ? <CardBody>{children}</CardBody> : children;
  return (
    <Card className={className}>
      <CardHeader title={title} description={description} action={action} />
      {body}
    </Card>
  );
}
