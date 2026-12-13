import { Laptop } from "lucide-react";
import { useState } from "react";
import { useI18n } from "@/app/providers/i18n-provider";
import { Button } from "@/components/ui/button";
import { SettingsDialog } from "@/components/ui/settings-surfaces";
import { SettingsPage } from "@/features/settings/components/presentation";
import { QueryState } from "@/features/settings/components/shared";
import { useDeviceList } from "@/features/settings/hooks";
import {
  useDeviceRevoke,
  useOtherDevicesConfirmation,
} from "@/features/settings/hooks/useSettingsDialogActions";
import { getOrCreateDeviceFingerprint } from "@/lib/devices";
import type { Database } from "@/types/database";

type DeviceRecord = Database["public"]["Tables"]["devices"]["Row"];

function relativeTime(value: string, language: string) {
  const minutes = Math.round((new Date(value).getTime() - Date.now()) / 60_000);
  const unit = Math.abs(minutes) < 60 ? "minute" : Math.abs(minutes) < 1440 ? "hour" : "day";
  return new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(
    Math.round(minutes / (unit === "minute" ? 1 : unit === "hour" ? 60 : 1440)),
    unit,
  );
}
function DeviceRow({
  device,
  current,
  language,
}: {
  device: DeviceRecord;
  current: boolean;
  language: string;
}) {
  const { t } = useI18n();
  const [confirm, setConfirm] = useState(false);
  const action = useDeviceRevoke(device.id, () => setConfirm(false));
  const name = t(device.device_name);
  return (
    <div className="device-row">
      <Laptop size={24} />
      <div>
        <strong>{name}</strong>
        <small>
          {t("Last active")} {relativeTime(device.last_active_at, language)}
        </small>
      </div>
      <div className="device-row-actions">
        {current ? (
          <span className="settings-badge">{t("This device")}</span>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            type="button"
            aria-label={t("Sign out {device}", { device: name })}
            onClick={() => setConfirm(true)}
          >
            {t("Sign out")}
          </Button>
        )}
      </div>
      {action.feedback}
      {confirm && (
        <SettingsDialog
          title={t("Sign out {device}?", { device: name })}
          onClose={() => setConfirm(false)}
          canClose={!action.busy}
        >
          {(close) => (
            <>
              <p>{t("That device will need to sign in again.")}</p>
              {action.feedback}
              <div className="modal-actions">
                <Button variant="outline" type="button" disabled={action.busy} onClick={close}>
                  {t("Cancel")}
                </Button>
                <Button
                  variant="destructive"
                  type="button"
                  disabled={action.busy}
                  onClick={() => void action.confirm()}
                >
                  {t("Confirm")}
                </Button>
              </div>
            </>
          )}
        </SettingsDialog>
      )}
    </div>
  );
}
export function DevicesPage() {
  const devices = useDeviceList();
  const [confirm, setConfirm] = useState(false);
  const action = useOtherDevicesConfirmation(() => setConfirm(false));
  const { t, language } = useI18n();
  const fingerprint = getOrCreateDeviceFingerprint();
  return (
    <SettingsPage title="Devices">
      <Button variant="outline" type="button" onClick={() => setConfirm(true)}>
        {t("Sign out all other devices")}
      </Button>
      <QueryState
        loading={devices.isLoading}
        error={devices.error}
        retry={() => void devices.refetch()}
      />
      <div className="settings-card">
        {devices.data?.map((device) => (
          <DeviceRow
            key={device.id}
            device={device}
            current={Boolean(fingerprint && device.device_fingerprint === fingerprint)}
            language={language}
          />
        ))}
      </div>
      {devices.data?.length === 0 && <p>{t("No devices recorded yet.")}</p>}
      {action.feedback}
      {confirm && (
        <SettingsDialog
          title={t("Sign out all other devices")}
          onClose={() => setConfirm(false)}
          canClose={!action.busy}
        >
          {(close) => (
            <>
              <p>{t("Your current session will stay signed in.")}</p>
              {action.feedback}
              <div className="modal-actions">
                <Button variant="outline" type="button" disabled={action.busy} onClick={close}>
                  {t("Cancel")}
                </Button>
                <Button
                  variant="destructive"
                  type="button"
                  disabled={action.busy}
                  onClick={() => void action.confirm()}
                >
                  {t("Confirm")}
                </Button>
              </div>
            </>
          )}
        </SettingsDialog>
      )}
    </SettingsPage>
  );
}
