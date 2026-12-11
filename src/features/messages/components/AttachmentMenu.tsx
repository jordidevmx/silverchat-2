import { Camera, FileText, Image, Paperclip, UserRound, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { CameraCaptureDialog } from "@/components/ui/camera-capture";
import { Modal } from "@/features/auth/components";
import { useMessageText } from "../i18n";

type PickerKind = "media" | "camera" | "file";

/**
 * Attachment picker shared by every in-chat composer. It mirrors the visual
 * language of the attachment review dialog: glass surface, neon icon tiles and
 * a bottom-sheet presentation on small screens.
 */
export function AttachmentMenu({
  onFile,
  onFiles,
  onContact,
  onClose,
}: {
  onFile: (file: File) => void;
  onFiles?: (files: File[]) => void;
  onContact: () => void;
  onClose: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const [camera, setCamera] = useState(false);
  const { say } = useMessageText();

  const choose = (kind: PickerKind) => {
    const element = input.current;
    if (!element) return;
    element.accept = kind === "file" ? "*/*" : "image/*,video/*";
    element.multiple = kind !== "camera" && Boolean(onFiles);
    if (kind === "camera") element.setAttribute("capture", "environment");
    else element.removeAttribute("capture");
    element.click();
  };

  const options = [
    {
      key: "media",
      Icon: Image,
      label: say("Photos & videos", "Fotos y videos"),
      hint: say("Images and clips from your device", "Imágenes y clips de tu dispositivo"),
      onSelect: () => choose("media"),
    },
    {
      key: "camera",
      Icon: Camera,
      label: say("Camera", "Cámara"),
      hint: say("Take a photo right now", "Toma una foto ahora mismo"),
      onSelect: () => setCamera(true),
    },
    {
      key: "file",
      Icon: FileText,
      label: say("File", "Archivo"),
      hint: say("Any kind of document", "Cualquier tipo de documento"),
      onSelect: () => choose("file"),
    },
    {
      key: "contact",
      Icon: UserRound,
      label: say("Contact", "Contacto"),
      hint: say("Share a profile from your chats", "Comparte un perfil de tus chats"),
      onSelect: onContact,
    },
  ];

  return (
    <>
      <Modal
        title={say("Attach", "Adjuntar")}
        labelledBy={titleId}
        className="attachment-menu"
        onClose={onClose}
      >
        <div className="attachment-menu-shell">
          <span className="attachment-menu-grabber" aria-hidden="true" />
          <header className="attachment-menu-head">
            <span className="attachment-menu-badge" aria-hidden="true">
              <Paperclip size={18} strokeWidth={1.8} />
            </span>
            <div className="attachment-menu-headings">
              <h2 id={titleId} className="attachment-menu-title">
                {say("Attach", "Adjuntar")}
              </h2>
              <p className="attachment-menu-meta">
                {say("Share something in this chat", "Comparte algo en este chat")}
              </p>
            </div>
          </header>

          <div className="attachment-menu-body">
            <div className="attachment-menu-grid">
              {options.map(({ key, Icon, label, hint, onSelect }) => (
                <button key={key} type="button" className="attachment-menu-card" onClick={onSelect}>
                  <span className="attachment-menu-icon" aria-hidden="true">
                    <Icon size={21} strokeWidth={1.7} />
                  </span>
                  <span className="attachment-menu-copy">
                    <span className="attachment-menu-label">{label}</span>
                    <span className="attachment-menu-hint">{hint}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="attachment-menu-close"
            aria-label={say("Close", "Cerrar")}
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>

          <input
            ref={input}
            type="file"
            hidden
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              if (files.length > 1 && onFiles) onFiles(files);
              else if (files[0]) onFile(files[0]);
              event.target.value = "";
            }}
          />
        </div>
      </Modal>

      {camera && (
        <CameraCaptureDialog
          facing="environment"
          onCapture={(file) => {
            onFile(file);
            onClose();
          }}
          onClose={() => setCamera(false)}
          onFallback={() => {
            setCamera(false);
            choose("camera");
          }}
        />
      )}
    </>
  );
}
