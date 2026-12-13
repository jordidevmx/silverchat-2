import { useCallback, useEffect, useRef, useState } from "react";
import { registerServiceWorker } from "./registerSW";

/**
 * Registers the service worker and tracks whether a waiting update can be
 * applied. Mount this once at app root so registration is not tied to auth.
 */
export function useServiceWorkerUpdate() {
  const [needUpdate, setNeedUpdate] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const applyRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    return registerServiceWorker((applyUpdate) => {
      applyRef.current = applyUpdate;
      setNeedUpdate(true);
    });
  }, []);

  const reloadToUpdate = useCallback(async () => {
    if (isUpdating) return;
    setIsUpdating(true);
    try {
      if (applyRef.current) {
        await applyRef.current();
      } else if (typeof window !== "undefined") {
        window.location.reload();
      }
    } catch {
      // Keep the action retryable when the worker cannot take over.
      setIsUpdating(false);
    }
  }, [isUpdating]);

  return { needUpdate, isUpdating, reloadToUpdate };
}
