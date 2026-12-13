import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useI18n } from "@/app/providers/i18n-provider";
import { AuthError, revokeDevice, signOutOtherDevices } from "@/lib/auth";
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
export function useDeviceRevoke(deviceId: string, onClose: () => void, onSignedOut?: () => void) {
  const action = useAction();
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const message = (code: string) => {
    if (code === "current_device") return t("This device can’t sign itself out.");
    if (code === "device_not_found") return t("That device is no longer signed in.");
    if (code === "mfa_required") return t("Verify two-factor authentication first.");
    if (code === "revoke_unavailable") return t("We couldn’t sign that device out. Try again.");
    return "";
  };
  return {
    ...action,
    confirm: () =>
      action.run(async () => {
        try {
          await revokeDevice(deviceId);
        } catch (error) {
          const localized = error instanceof AuthError ? message(error.code) : "";
          throw localized ? new Error(localized) : error;
        }
        queryClient.invalidateQueries({ queryKey: ["devices"] });
        queryClient.invalidateQueries({ queryKey: ["security-summary"] });
        onClose();
        onSignedOut?.();
      }),
  };
}
