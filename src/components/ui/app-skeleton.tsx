import { useI18n } from "@/app/providers/i18n-provider";
import { Skeleton } from "./skeleton";

export function AppSkeleton({ text }: { text?: string }) {
  const { t } = useI18n();
  const label = text ?? t("Opening your space…");
  return (
    <main id="main" className="app-skeleton app-skeleton-v2" aria-busy="true" aria-label={label}>
      <p role="status">{label}</p>
      <div className="skeleton-grid" aria-hidden="true">
        <div>
          <Skeleton className="h-12 mb-8" />
          {[1, 2, 3, 4, 5].map((n) => (
            <Skeleton className="h-16 mb-4" key={n} />
          ))}
        </div>
        <Skeleton className="min-h-96" />
      </div>
    </main>
  );
}
