import { Copy, Download } from "lucide-react";
import { useI18n } from "@/app/providers/i18n-provider";
import { Button } from "./button";
/** Presentation only: code generation, hashing and acknowledgment stay in the security workflow. */
export function BackupCodesSurface({
  codes,
  onDownload,
  onCopy,
}: {
  codes: string[];
  onDownload: () => void;
  onCopy: () => void;
}) {
  const { t } = useI18n();
  return (
    <>
      <div className="backup-grid">
        {codes.map((code) => (
          <code key={code}>{code}</code>
        ))}
      </div>
      <div className="button-row">
        <Button variant="outline" onClick={onDownload}>
          <Download size={18} aria-hidden="true" />
          {t("Download .txt")}
        </Button>
        <Button variant="outline" onClick={onCopy}>
          <Copy size={18} aria-hidden="true" />
          {t("Copy all")}
        </Button>
      </div>
    </>
  );
}
