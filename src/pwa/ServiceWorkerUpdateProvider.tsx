import { createContext, type PropsWithChildren, useContext } from "react";
import { useServiceWorkerUpdate } from "./useServiceWorkerUpdate";

type ServiceWorkerUpdateStatus = ReturnType<typeof useServiceWorkerUpdate>;

const ServiceWorkerUpdateContext = createContext<ServiceWorkerUpdateStatus | null>(null);

/**
 * Owns service worker registration at app root. The banner UI is mounted only
 * for authenticated routes, while registration still runs on login and landing
 * pages so an update is already waiting when the user signs in.
 */
export function ServiceWorkerUpdateProvider({ children }: PropsWithChildren) {
  const status = useServiceWorkerUpdate();
  return (
    <ServiceWorkerUpdateContext.Provider value={status}>
      {children}
    </ServiceWorkerUpdateContext.Provider>
  );
}

export function useServiceWorkerUpdateStatus(): ServiceWorkerUpdateStatus {
  const status = useContext(ServiceWorkerUpdateContext);
  if (!status) throw new Error("ServiceWorkerUpdateProvider missing");
  return status;
}
