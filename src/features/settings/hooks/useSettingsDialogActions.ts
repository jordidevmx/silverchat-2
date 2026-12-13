import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { revokeDevice, signOutOtherDevices } from "@/lib/auth";
import { useAuth } from "@/lib/auth-provider";
import { usePreferences } from "../preferences-provider";
import { useAction } from "./useAction";

/** Keep completion/navigation independent from decorative dialog dismissal. */
export function usePreferenceConfirmation(onClose: () => void) {
  const { save } = usePreferences();
  const action = useAction();
  return {
    ...action,
    confirm: (patch: Parameters<typeof save>[0]) =>
      action.run(async () => {
        await save(patch);
        onClose();
      }),
  };
}
export function useLogoutConfirmation() {
  const auth = useAuth();
  const router = useRouter();
  const action = useAction();
  return {
    ...action,
    confirm: (all: boolean) =>
      action.run(async () => {
        await auth.signOut(all);
        await router.navigate({ href: "/auth/login" });
      }),
  };
}
export function useOtherDevicesConfirmation(onClose: () => void) {
  const action = useAction();
  const queryClient = useQueryClient();
  return {
    ...action,
    confirm: () =>
      action.run(async () => {
        await signOutOtherDevices();
        queryClient.invalidateQueries({ queryKey: ["devices"] });
        queryClient.invalidateQueries({ queryKey: ["security-summary"] });
        onClose();
      }, "Other devices signed out"),
  };
}
export function useDeviceRevoke(deviceId: string, onClose: () => void) {
  const action = useAction();
  const queryClient = useQueryClient();
  return {
    ...action,
    confirm: () =>
      action.run(async () => {
        await revokeDevice(deviceId);
        queryClient.invalidateQueries({ queryKey: ["devices"] });
        queryClient.invalidateQueries({ queryKey: ["security-summary"] });
        onClose();
      }, "Device signed out"),
  };
}
