import { AlertCircle, Image as ImageIcon, Plus, RotateCw, Video, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { FileIconTile } from "@/components/ui/file-icon-tile";
import { Modal } from "@/features/auth/components";
import { useAuth } from "@/lib/auth-provider";
import { MAX_CLIPBOARD_IMAGES_DEFAULT } from "@/lib/clipboard-images";
import { useClipboardImageTarget } from "@/lib/clipboard-paste";
import { resolveFileType } from "@/lib/file-type";
import { classifyUploadMediaType } from "@/lib/gif-core";
import {
  describeMetadataError,
  isAbortError,
  preflightUploadBatch,
} from "@/lib/metadata-sanitizer";
import { useMessageText } from "../i18n";
import { captionMaxLengthFor, clampCaption } from "../lib/captionLimits";
import {
  cleanupUploads,
  formatGifError,
  type PreparedUpload,
  prepareAndUpload,
  prepareUploadFile,
} from "../lib/upload";
import type { SendInput } from "../types";
import { formatBytes } from "../utils/formatMessageTime";

interface ReviewItem {
  id: string;
  file: File;
  url?: string;
  status: "queued" | "uploading" | "failed";
  progress: number;
  stage?: "sanitizing" | "uploading";
}

type ReviewBaseProps = {
  /** Files to review. The dialog owns its copy and lets people add or remove entries. */
  files: File[];
  maxCount?: number;
  onClose: () => void;
};

type ReviewSendProps = ReviewBaseProps & {
  mode?: "send";
  chatId: string;
  channelMode?: boolean;
  onSend: (input: SendInput) => Promise<void>;
};

type ReviewPreviewProps = ReviewBaseProps & {
  mode: "preview";
  initialIndex?: number;
  onRemoveFile: (file: File) => void;
};

export type AttachmentReviewDialogProps = ReviewSendProps | ReviewPreviewProps;

function createReviewItem(file: File): ReviewItem {
  const kind = classifyUploadMediaType(file);
  return {
    id: crypto.randomUUID(),
    file,
    url: kind === "image" || kind === "video" ? URL.createObjectURL(file) : undefined,
    status: "queued",
    progress: 0,
  };
}

function revokeItem(item: ReviewItem) {
  if (item.url) URL.revokeObjectURL(item.url);
}

/**
 * Reusable review surface for every in-chat composer: preview the selection,
 * caption it, follow per-file progress and send. The same dialog powers the
 * read-only preview opened from the pending-attachments tray.
 */
export function AttachmentReviewDialog(props: AttachmentReviewDialogProps) {
  const { say, language } = useMessageText();
  const { user } = useAuth();
  const titleId = useId();
  const bodyRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const itemsRef = useRef<ReviewItem[]>([]);
  const mountedRef = useRef(false);
  const filesSignatureRef = useRef("");

  const preview = props.mode === "preview";
  const sendProps = props.mode === "preview" ? null : props;
  const maxCount = props.maxCount ?? MAX_CLIPBOARD_IMAGES_DEFAULT;
  const initialIndex = props.mode === "preview" ? (props.initialIndex ?? 0) : 0;

  const [items, setItems] = useState<ReviewItem[]>(() => {
    const initial = props.files.slice(0, maxCount).map(createReviewItem);
    itemsRef.current = initial;
    return initial;
  });
  const [activeId, setActiveId] = useState(
    () => itemsRef.current[initialIndex]?.id ?? itemsRef.current[0]?.id ?? "",
  );
  const [caption, setCaption] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [unsupported, setUnsupported] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);

  const syncItems = useCallback((updater: (prev: ReviewItem[]) => ReviewItem[]) => {
    const next = updater(itemsRef.current);
    itemsRef.current = next;
    setItems(next);
    return next;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      controllerRef.current?.abort();
      // Defer revocation so a StrictMode remount can reclaim the URLs created by
      // the state initializer before the simulated unmount cleans them up.
      setTimeout(() => {
        if (mountedRef.current) return;
        for (const item of itemsRef.current) revokeItem(item);
      }, 0);
    };
  }, []);

  useEffect(() => {
    if (preview) {
      setUnsupported([]);
      return;
    }
    const signature = items
      .map((item) => `${item.id}:${item.file.name}:${item.file.size}`)
      .join("|");
    if (signature === filesSignatureRef.current) return;
    filesSignatureRef.current = signature;
    let cancelled = false;
    void preflightUploadBatch(items.map((item) => item.file)).then((result) => {
      if (cancelled) return;
      setUnsupported(result.unsupported.map((entry) => entry.file));
      const message = say(
        "Metadata can't be removed from one or more files. Remove them or convert them to a supported format.",
        "No se pueden eliminar los metadatos de uno o más archivos. Quítalos o conviértelos a un formato compatible.",
      );
      if (!result.ok) setError(message);
      else setError((current) => (current === message ? "" : current));
    });
    return () => {
      cancelled = true;
    };
  }, [items, preview, say]);

  const appendFiles = useCallback(
    (files: File[]) => {
      if (preview || files.length === 0) return;
      const available = Math.max(0, maxCount - itemsRef.current.length);
      const accepted = files.slice(0, available);
      if (accepted.length === 0) return;
      const added = accepted.map(createReviewItem);
      syncItems((prev) => [...prev, ...added]);
      setActiveId(added[0]?.id ?? "");
      setError("");
    },
    [maxCount, preview, syncItems],
  );

  useClipboardImageTarget({
    ref: bodyRef,
    kind: "images",
    disabled: preview || sending,
    maxCount,
    existingCount: items.length,
    onImages: appendFiles,
  });

  const removeItem = (id: string) => {
    if (sending) return;
    const removed = itemsRef.current.find((item) => item.id === id);
    if (!removed) return;
    revokeItem(removed);
    const next = syncItems((prev) => prev.filter((item) => item.id !== id));
    if (preview) props.onRemoveFile(removed.file);
    if (next.length === 0) {
      props.onClose();
      return;
    }
    setActiveId((current) => (current === id ? (next[0]?.id ?? "") : current));
  };

  const close = () => {
    controllerRef.current?.abort();
    props.onClose();
  };

  const patchItem = useCallback(
    (id: string, patch: Partial<ReviewItem>) => {
      syncItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
    },
    [syncItems],
  );

  const send = async (targetIds?: string[]) => {
    if (!sendProps || sending) return;
    const ids = targetIds ?? itemsRef.current.map((item) => item.id);
    if (ids.length === 0) return;
    setSending(true);
    setError("");
    const preflight = await preflightUploadBatch(itemsRef.current.map((item) => item.file));
    if (!preflight.ok) {
      setUnsupported(preflight.unsupported.map((entry) => entry.file));
      setError(
        say(
          "Metadata can't be removed from one or more files. Remove them or convert them to a supported format.",
          "No se pueden eliminar los metadatos de uno o más archivos. Quítalos o conviértelos a un formato compatible.",
        ),
      );
      setSending(false);
      return;
    }

    const preparedById = new Map<string, PreparedUpload>();
    const prepareController = new AbortController();
    controllerRef.current = prepareController;
    setUploading(true);
    try {
      for (const id of ids) {
        const current = itemsRef.current.find((item) => item.id === id);
        if (!current) continue;
        patchItem(id, { status: "uploading", progress: 0, stage: "sanitizing" });
        preparedById.set(
          id,
          await prepareUploadFile(current.file, prepareController.signal, {
            onStage: (stage) => patchItem(id, { stage }),
          }),
        );
      }
    } catch (err) {
      setUploading(false);
      controllerRef.current = null;
      if (isAbortError(err)) {
        for (const id of ids) patchItem(id, { status: "queued", stage: undefined });
      } else {
        setError(
          describeMetadataError(err, say) ??
            say("Upload failed. Please try again.", "La carga falló. Inténtalo de nuevo."),
        );
        for (const id of ids) patchItem(id, { status: "failed", stage: undefined });
      }
      setSending(false);
      return;
    }
    controllerRef.current = null;
    setUploading(false);

    let captionPending = caption.trim();
    try {
      for (const id of ids) {
        const current = itemsRef.current.find((item) => item.id === id);
        if (!current) continue;
        const controller = new AbortController();
        controllerRef.current = controller;
        patchItem(id, { status: "uploading", progress: 0, stage: "uploading" });
        setUploading(true);
        try {
          const result = await prepareAndUpload(
            current.file,
            sendProps.chatId,
            user?.id ?? "",
            controller.signal,
            (percent) => patchItem(id, { progress: percent }),
            {
              bucket: sendProps.channelMode ? "channel-media" : "chat-media",
              onStage: (stage) => patchItem(id, { stage }),
              prepared: preparedById.get(id),
            },
          );
          if (controller.signal.aborted) {
            await cleanupUploads([result.upload, ...(result.thumbnail ? [result.thumbnail] : [])]);
            return;
          }
          setUploading(false);
          try {
            await sendProps.onSend({
              type: result.type,
              content: captionPending || null,
              file_upload_id: result.upload.id,
              media_thumbnail_upload_id: result.thumbnail?.id,
              upload: result.upload,
              thumbnail: result.thumbnail,
            });
          } catch {
            /* The failed optimistic message owns these uploads and its retry UUID. */
          }
          captionPending = "";
          setCaption("");
          revokeItem(current);
          const next = syncItems((prev) => prev.filter((item) => item.id !== id));
          setActiveId((active) => (active === id ? (next[0]?.id ?? "") : active));
        } catch (err) {
          setUploading(false);
          if (isAbortError(err)) {
            patchItem(id, { status: "queued", stage: undefined });
            return;
          }
          const message =
            describeMetadataError(err, say) ??
            formatGifError(err, say) ??
            say("Upload failed. Please try again.", "La carga falló. Inténtalo de nuevo.");
          patchItem(id, { status: "failed", stage: undefined });
          setError(message);
          return;
        } finally {
          controllerRef.current = null;
        }
      }
      if (itemsRef.current.length === 0) props.onClose();
    } finally {
      setUploading(false);
      setSending(false);
    }
  };

  const activeItem = items.find((item) => item.id === activeId) ?? items[0];
  const activeKind = activeItem ? classifyUploadMediaType(activeItem.file) : "file";
  const activeFileType = activeItem
    ? resolveFileType({ filename: activeItem.file.name, mimeType: activeItem.file.type })
    : null;

  const totalBytes = items.reduce((sum, item) => sum + item.file.size, 0);
  const countLabel =
    items.length === 1
      ? say("1 file", "1 archivo")
      : say(`${items.length} files`, `${items.length} archivos`);
  const uploadingItem = items.find((item) => item.status === "uploading");
  // The caption is sent with the first attachment in send order, so its type
  // determines the browser and server limit for this field.
  const maxCaption = captionMaxLengthFor(
    items[0] ? classifyUploadMediaType(items[0].file) : undefined,
  );

  useEffect(() => {
    setCaption((current) => clampCaption(current, maxCaption));
  }, [maxCaption]);

  const title = preview
    ? say("Preview attachment", "Vista previa del archivo")
    : items.length > 1
      ? say("Send attachments", "Enviar archivos")
      : say("Send attachment", "Enviar archivo");

  useEffect(() => {
    const element = bodyRef.current;
    if (!element || preview) return;
    const handleDragOver = (event: DragEvent) => {
      if (sending || !event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      setDragging(true);
    };
    const handleDragLeave = (event: DragEvent) => {
      if (!element.contains(event.relatedTarget as Node | null)) setDragging(false);
    };
    const handleDrop = (event: DragEvent) => {
      if (sending) return;
      event.preventDefault();
      setDragging(false);
      appendFiles(Array.from(event.dataTransfer?.files ?? []));
    };
    element.addEventListener("dragover", handleDragOver);
    element.addEventListener("dragleave", handleDragLeave);
    element.addEventListener("drop", handleDrop);
    return () => {
      element.removeEventListener("dragover", handleDragOver);
      element.removeEventListener("dragleave", handleDragLeave);
      element.removeEventListener("drop", handleDrop);
    };
  }, [appendFiles, preview, sending]);

  return (
    <Modal title={title} labelledBy={titleId} className="attachment-review" onClose={close}>
      <div className="attachment-review-shell">
        <span className="attachment-review-grabber" aria-hidden="true" />
        <header className="attachment-review-head">
          <span className="attachment-review-badge" aria-hidden="true">
            <ImageIcon size={18} strokeWidth={1.8} />
          </span>
          <div className="attachment-review-headings">
            <h2 id={titleId} className="attachment-review-title">
              {title}
            </h2>
            <p className="attachment-review-meta">
              <span>{countLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{formatBytes(totalBytes, language)}</span>
            </p>
          </div>
          <button
            type="button"
            className="attachment-review-close"
            aria-label={say("Close", "Cerrar")}
            onClick={close}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div ref={bodyRef} className="attachment-review-body">
          <section className="attachment-review-stage" aria-label={say("Preview", "Vista previa")}>
            {activeItem ? (
              <div key={activeItem.id} className="attachment-review-media">
                {activeKind === "image" ? (
                  <img src={activeItem.url} alt={activeItem.file.name} />
                ) : activeKind === "video" ? (
                  <video src={activeItem.url} controls playsInline preload="metadata">
                    <track kind="captions" />
                  </video>
                ) : (
                  <div className="attachment-review-file">
                    <FileIconTile family={activeFileType?.family ?? "unknown"} />
                    <strong>{activeItem.file.name}</strong>
                    <small>
                      {formatBytes(activeItem.file.size, language)} ·{" "}
                      {say(
                        activeFileType?.label[0] ?? "File",
                        activeFileType?.label[1] ?? "Archivo",
                      )}
                    </small>
                  </div>
                )}
              </div>
            ) : null}

            {items.length > 1 && activeItem ? (
              <span className="attachment-review-counter" aria-hidden="true">
                {items.findIndex((item) => item.id === activeItem.id) + 1} / {items.length}
              </span>
            ) : null}

            {dragging ? (
              <div className="attachment-review-drop" aria-hidden="true">
                <Plus size={22} />
                <span>{say("Drop files to add them", "Suelta los archivos para añadirlos")}</span>
              </div>
            ) : null}
          </section>

          <div className="attachment-review-panel">
            <ul
              className="attachment-review-list"
              aria-label={say("Selected files", "Archivos seleccionados")}
            >
              {items.map((item, index) => {
                const mediaKind = classifyUploadMediaType(item.file);
                const fileType = resolveFileType({
                  filename: item.file.name,
                  mimeType: item.file.type,
                });
                return (
                  <li
                    key={item.id}
                    className={`attachment-review-item${item.id === activeItem?.id ? " is-active" : ""}`}
                    data-status={item.status}
                  >
                    <button
                      type="button"
                      className="attachment-review-select"
                      aria-pressed={item.id === activeItem?.id}
                      aria-label={say(
                        `Preview ${item.file.name} (${index + 1} of ${items.length})`,
                        `Vista previa de ${item.file.name} (${index + 1} de ${items.length})`,
                      )}
                      onClick={() => setActiveId(item.id)}
                    >
                      <span className="attachment-review-thumb" aria-hidden="true">
                        {mediaKind === "image" ? (
                          <img src={item.url} alt="" />
                        ) : mediaKind === "video" ? (
                          <Video size={18} />
                        ) : (
                          <FileIconTile family={fileType.family} />
                        )}
                      </span>
                      <span className="attachment-review-item-text">
                        <span className="attachment-review-item-name" title={item.file.name}>
                          {item.file.name}
                        </span>
                        <span className="attachment-review-item-meta">
                          {formatBytes(item.file.size, language)} ·{" "}
                          {item.status === "uploading"
                            ? item.stage === "sanitizing"
                              ? say("Removing metadata…", "Eliminando metadatos…")
                              : `${Math.round(item.progress)}%`
                            : item.status === "failed"
                              ? say("Failed", "Error")
                              : say(fileType.label[0], fileType.label[1])}
                        </span>
                      </span>
                    </button>

                    {item.status === "failed" ? (
                      <button
                        type="button"
                        className="attachment-review-retry"
                        disabled={sending}
                        aria-label={say(`Retry ${item.file.name}`, `Reintentar ${item.file.name}`)}
                        onClick={() => void send([item.id])}
                      >
                        <RotateCw size={14} aria-hidden="true" />
                      </button>
                    ) : null}

                    <button
                      type="button"
                      className="attachment-review-remove"
                      disabled={sending}
                      aria-label={say(`Remove ${item.file.name}`, `Quitar ${item.file.name}`)}
                      onClick={() => removeItem(item.id)}
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>

            {!preview && items.length > 0 && unsupported.length === 0 ? (
              <p className="attachment-review-note" role="note">
                {say(
                  "Metadata is removed before sending.",
                  "Los metadatos se eliminan antes de enviar.",
                )}
              </p>
            ) : null}

            {!preview && items.length < maxCount ? (
              <button
                type="button"
                className="attachment-review-add"
                disabled={sending}
                aria-label={say("Add more files", "Añadir más archivos")}
                onClick={() => pickerRef.current?.click()}
              >
                <Plus size={18} aria-hidden="true" />
                <span>{say("Add more files", "Añadir más archivos")}</span>
              </button>
            ) : null}

            {!preview ? (
              <label className="attachment-review-caption">
                <span className="attachment-review-caption-head">
                  <span className="attachment-review-caption-label">
                    {say("Caption", "Descripción")}
                  </span>
                  <span className="attachment-review-caption-count" aria-hidden="true">
                    {caption.length} / {maxCaption}
                  </span>
                </span>
                <textarea
                  value={caption}
                  disabled={sending}
                  maxLength={maxCaption}
                  rows={3}
                  aria-label={say("Caption", "Descripción")}
                  placeholder={say("Add a caption…", "Añade una descripción…")}
                  onChange={(event) => setCaption(event.target.value)}
                />
              </label>
            ) : null}

            {error ? (
              <p className="attachment-review-error" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{error}</span>
              </p>
            ) : null}

            {uploadingItem ? (
              uploadingItem.stage === "sanitizing" ? (
                <p className="attachment-review-status" role="status">
                  {say("Removing metadata…", "Eliminando metadatos…")}
                </p>
              ) : (
                <div className="attachment-review-upload">
                  <span className="attachment-review-upload-head">
                    <span>{say("Uploading…", "Subiendo…")}</span>
                    <span>{Math.round(uploadingItem.progress)}%</span>
                  </span>
                  <progress
                    max={100}
                    value={uploadingItem.progress}
                    aria-label={say("Uploading {name}", "Subiendo {name}", {
                      name: uploadingItem.file.name,
                    })}
                  />
                </div>
              )
            ) : sending ? (
              <p className="attachment-review-status" role="status">
                {say("Sending…", "Enviando…")}
              </p>
            ) : null}

            <div className="attachment-review-actions">
              {preview ? (
                <>
                  <button
                    type="button"
                    className="attachment-review-danger"
                    onClick={() => activeItem && removeItem(activeItem.id)}
                  >
                    {say("Remove", "Quitar")}
                  </button>
                  <button type="button" className="attachment-review-primary" onClick={close}>
                    {say("Done", "Listo")}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="attachment-review-secondary"
                    disabled={sending && !uploading}
                    onClick={close}
                  >
                    {say("Cancel", "Cancelar")}
                  </button>
                  <button
                    type="button"
                    className="attachment-review-primary"
                    disabled={sending || items.length === 0 || unsupported.length > 0}
                    onClick={() => void send()}
                  >
                    {items.length > 1
                      ? say(`Send (${items.length})`, `Enviar (${items.length})`)
                      : say("Send", "Enviar")}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {!preview ? (
          <input
            ref={pickerRef}
            type="file"
            multiple
            hidden
            onChange={(event) => {
              appendFiles(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
          />
        ) : null}
      </div>
    </Modal>
  );
}
