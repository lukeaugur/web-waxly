"use client";

import { RouteErrorBoundary } from "@/components/RouteErrorBoundary";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteErrorBoundary error={error} reset={reset} title="Unable to load Binders & Vaults" />;
}
