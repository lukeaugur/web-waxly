"use client";

import { RouteErrorBoundary } from "@/components/RouteErrorBoundary";

export default function NotificationsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteErrorBoundary title="Alerts" error={error} reset={reset} />;
}
