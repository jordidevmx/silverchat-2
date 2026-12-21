import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadDraftMedia, readMemoryDraftMedia, saveDraftMedia } from "@/features/chats/draftMedia";
import { createDraftWriter, readDrafts } from "@/features/chats/drafts";
import { useAuth } from "@/lib/auth-provider";
import {
  type DataTransferLike,
  extractDataTransferMedia,
  formatClipboardFeedback,
  MAX_CLIPBOARD_IMAGES_DEFAULT,
} from "@/lib/clipboard-images";
import {
  describeMetadataError,
  isAbortError,
  preflightUploadBatch,
} from "@/lib/metadata-sanitizer";
import { clampText } from "@/lib/text-length";
import type { ComposerAttachmentItem } from "../components/ComposerAttachmentTray";
import { useMessageText } from "../i18n";
import {
  cleanupUploads,
  formatGifError,
  type PreparedUpload,
  prepareAndUpload,
  prepareUploadFile,
} from "../lib/upload";
import type { ChatDetails, Member, SendInput } from "../types";
import { mentionIds, useMentions } from "./useMentions";
import { useVoiceRecorder } from "./useVoiceRecorder";

interface AttachmentDraftState {
  hydrated: boolean;
  items: ComposerAttachmentItem[];
}

type PendingUploadAction = { kind: "ids"; ids: string[] } | { kind: "send" };

export function useComposerController({
  chat,
  onSend,
  replyToId,
}: {
  chat: ChatDetails;
  onSend: (input: SendInput) => Promise<void>;
  replyToId: string | null;
}) {
  const { user } = useAuth();
  const ownerId = user?.id ?? "";
  const { say, language } = useMessageText();
  const recorder = useVoiceRecorder();
  const [recordMode, setRecordMode] = useState(false);
  const initialDraft = useMemo(() => {
    try {
      return readDrafts(localStorage, ownerId).get(chat.id);
    } catch {
      return undefined;
    }
  }, [chat.id, ownerId]);
  const initialMediaIdsRef = useRef(initialDraft?.mediaUrls ?? []);
  const prevMediaSignatureRef = useRef((initialDraft?.mediaUrls ?? []).join(","));

  const [text, setTextState] = useState(() => clampText(initialDraft?.text ?? ""));
  const setText = useCallback((value: string) => {
    setTextState(clampText(value));
  }, []);
  const [caret, setCaret] = useState(text.length);
  const [emoji, setEmoji] = useState(false);
  const [attach, setAttach] = useState(false);
  const [file, setFile] = useState<File>();
  const [extraFiles, setExtraFiles] = useState<File[]>([]);
  const [contacts, setContacts] = useState(false);
  const [error, setError] = useState("");
  const [attachmentState, setAttachmentState] = useState<AttachmentDraftState>(() => {
    const ids = initialDraft?.mediaUrls;
    if (!ids?.length) return { hydrated: true, items: [] };
    const cached = readMemoryDraftMedia(ownerId, chat.id, ids);
    if (!cached) return { hydrated: false, items: [] };
    return {
      hydrated: true,
      items: cached.map(({ id, file: cachedFile }) => ({
        id,
        file: cachedFile,
        status: "queued",
        progress: 0,
      })),
    };
  });
  const [sendingAttachments, setSendingAttachments] = useState(false);
  const [attachmentAnnouncement, setAttachmentAnnouncement] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const emojiBox = useRef<HTMLDivElement>(null);
  const selection = useRef({ start: text.length, end: text.length });
  const attachmentsRef = useRef<ComposerAttachmentItem[]>(attachmentState.items);
  attachmentsRef.current = attachmentState.items;
  const controllersRef = useRef(new Map<string, AbortController>());
  const uploadingAttachmentsRef = useRef(false);
  const pendingUploadActionsRef = useRef<PendingUploadAction[]>([]);
  const latestReply = useRef(replyToId);
  latestReply.current = replyToId;
  const latest = useRef(text);
  latest.current = text;
  const writer = useMemo(() => createDraftWriter(chat.id, ownerId), [chat.id, ownerId]);
  const mentionsEnabled = chat.type === "group" || chat.type === "community_chat";
  const mentions = useMentions(text, caret, chat.members, mentionsEnabled);

  const setAttachmentsSynced = useCallback(
    (
      updater: (prev: ComposerAttachmentItem[]) => ComposerAttachmentItem[],
      options?: { persist?: boolean },
    ) => {
      const next = updater(attachmentsRef.current);
      attachmentsRef.current = next;
      setAttachmentState({ hydrated: true, items: next });
      if (options?.persist !== false) {
        void saveDraftMedia(
          ownerId,
          chat.id,
          next.map((item) => ({ id: item.id, file: item.file })),
        );
      }
    },
    [chat.id, ownerId],
  );

  const updateAttachment = useCallback(
    (id: string, patch: Partial<ComposerAttachmentItem>) => {
      setAttachmentsSynced(
        (prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
        { persist: false },
      );
    },
    [setAttachmentsSynced],
  );

  useEffect(() => {
    const ids = initialMediaIdsRef.current;
    if (!ids.length) return;
    if (readMemoryDraftMedia(ownerId, chat.id, ids)) return;

    let active = true;
    void loadDraftMedia(ownerId, chat.id, ids).then((loaded) => {
      if (!active) return;
      const existingIds = new Set(attachmentsRef.current.map((item) => item.id));
      const restored: ComposerAttachmentItem[] = loaded
        .filter((entry) => !existingIds.has(entry.id))
        .map(({ id, file: loadedFile }) => ({
          id,
          file: loadedFile,
          status: "queued",
          progress: 0,
        }));
      const merged = [...restored, ...attachmentsRef.current].slice(
        0,
        MAX_CLIPBOARD_IMAGES_DEFAULT,
      );
      attachmentsRef.current = merged;
      setAttachmentState({ hydrated: true, items: merged });
      if (merged.length !== restored.length) {
        void saveDraftMedia(
          ownerId,
          chat.id,
          merged.map((item) => ({ id: item.id, file: item.file })),
        );
      }
    });
    return () => {
      active = false;
    };
  }, [chat.id, ownerId]);

  useEffect(() => {
    const mediaIds = attachmentState.hydrated
      ? attachmentState.items.map((item) => item.id)
      : initialMediaIdsRef.current;
    const mediaSignature = mediaIds.join(",");
    const mediaChanged = mediaSignature !== prevMediaSignatureRef.current;
    prevMediaSignatureRef.current = mediaSignature;

    writer.write(
      text.trim() || replyToId || mediaIds.length > 0
        ? {
            text: text.trim() ? text : "",
            mediaUrls: mediaIds,
            replyToId,
            updatedAt: new Date().toISOString(),
          }
        : null,
    );
    if (mediaChanged) {
      writer.flush();
    }
    const el = textarea.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${Math.min(120, el.scrollHeight)}px`;
    }
  }, [text, writer, replyToId, attachmentState]);
  useEffect(() => {
    const flush = () => writer.flush();
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      writer.flush();
    };
  }, [writer]);
  useEffect(
    () => () => {
      for (const controller of controllersRef.current.values()) {
        controller.abort();
      }
      controllersRef.current.clear();
    },
    [],
  );
  useEffect(() => {
    if (!emoji) return;
    const click = (e: PointerEvent) => {
      if (!emojiBox.current?.contains(e.target as Node)) setEmoji(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEmoji(false);
    };
    document.addEventListener("pointerdown", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", click);
      document.removeEventListener("keydown", key);
    };
  }, [emoji]);

  const addAttachmentImages = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      const available = Math.max(0, MAX_CLIPBOARD_IMAGES_DEFAULT - attachmentsRef.current.length);
      const accepted = files.slice(0, available);
      if (accepted.length === 0) return;
      const added: ComposerAttachmentItem[] = accepted.map((nextFile) => ({
        id: crypto.randomUUID(),
        file: nextFile,
        status: "queued",
        progress: 0,
      }));
      setAttachmentsSynced((prev) => [...prev, ...added]);
      setError("");
      const total = attachmentsRef.current.length;
      setAttachmentAnnouncement(
        accepted.length === 1
          ? say("Added 1 image. {total} total.", "Se añadió 1 imagen. {total} en total.", {
              total,
            })
          : say(
              "Added {added} images. {total} total.",
              "Se añadieron {added} imágenes. {total} en total.",
              { added: accepted.length, total },
            ),
      );
    },
    [say, setAttachmentsSynced],
  );

  const addFromDataTransfer = useCallback(
    (dataTransfer: DataTransferLike | null | undefined) => {
      const extraction = extractDataTransferMedia(dataTransfer, {
        maxCount: MAX_CLIPBOARD_IMAGES_DEFAULT,
        existingCount: attachmentsRef.current.length,
        strictImagesOnly: true,
      });
      if (!extraction.hadMediaPayload) return false;
      if (extraction.images.length > 0) {
        addAttachmentImages(extraction.images);
      }
      const feedback = formatClipboardFeedback(extraction, language, {
        maxCount: MAX_CLIPBOARD_IMAGES_DEFAULT,
      });
      if (feedback) setError(feedback);
      return true;
    },
    [addAttachmentImages, language],
  );

  const removeAttachment = useCallback(
    (id: string) => {
      controllersRef.current.get(id)?.abort();
      controllersRef.current.delete(id);
      setAttachmentsSynced((prev) => prev.filter((item) => item.id !== id));
      setAttachmentAnnouncement(say("Removed image.", "Imagen quitada."));
    },
    [say, setAttachmentsSynced],
  );

  const clearAttachments = useCallback(() => {
    for (const item of attachmentsRef.current) {
      controllersRef.current.get(item.id)?.abort();
      controllersRef.current.delete(item.id);
    }
    setAttachmentsSynced(() => []);
    setError("");
    setAttachmentAnnouncement(
      say("Cleared all pending images.", "Se quitaron todas las imágenes."),
    );
  }, [say, setAttachmentsSynced]);

  const position = (next: string, at: number) => {
    setText(next);
    setCaret(at);
    selection.current = { start: at, end: at };
    requestAnimationFrame(() => {
      textarea.current?.focus();
      textarea.current?.setSelectionRange(at, at);
    });
  };
  const choose = (member: Member) => {
    const next = mentions.choose(member);
    position(next.text, next.caret);
  };

  const runUploadBatch = useCallback(
    async (targetIds: string[]) => {
      if (targetIds.length === 0) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        const offlineMsg = say(
          "You’re offline. Your images are kept — retry when connected.",
          "Estás sin conexión. Tus imágenes se conservan; reintenta al conectar.",
        );
        for (const id of targetIds) {
          updateAttachment(id, { status: "failed", progress: 0, error: offlineMsg });
        }
        setError(offlineMsg);
        return;
      }

      const batch = targetIds
        .map((id) => attachmentsRef.current.find((item) => item.id === id))
        .filter((item): item is ComposerAttachmentItem => Boolean(item));
      const preflight = await preflightUploadBatch(batch.map((item) => item.file));
      if (!preflight.ok) {
        const unsupported = new Set(preflight.unsupported.map((entry) => entry.file));
        const message = say(
          "Metadata can't be removed from one or more files. Remove them or convert them to a supported format.",
          "No se pueden eliminar los metadatos de uno o más archivos. Quítalos o conviértelos a un formato compatible.",
        );
        for (const item of batch) {
          if (unsupported.has(item.file)) {
            updateAttachment(item.id, { status: "failed", progress: 0, error: message });
          }
        }
        setError(message);
        return;
      }

      const preparedById = new Map<string, PreparedUpload>();
      try {
        for (const item of batch) {
          updateAttachment(item.id, {
            status: "uploading",
            progress: 0,
            stage: "sanitizing",
            error: undefined,
          });
          preparedById.set(
            item.id,
            await prepareUploadFile(item.file, new AbortController().signal, {
              onStage: (stage) => updateAttachment(item.id, { stage }),
            }),
          );
        }
      } catch (error) {
        const message =
          describeMetadataError(error, say) ??
          say("Upload failed. Please try again.", "La carga falló. Inténtalo de nuevo.");
        for (const item of batch) {
          updateAttachment(item.id, {
            status: "failed",
            progress: 0,
            stage: undefined,
            error: message,
          });
        }
        setError(message);
        return;
      }

      setError("");

      const captionSourceText = latest.current;
      let captionPending = captionSourceText.trim();
      let mentionsPending = mentionsEnabled ? mentionIds(captionSourceText, chat.members) : null;

      try {
        for (const id of targetIds) {
          const current = attachmentsRef.current.find((item) => item.id === id);
          if (!current) continue;
          const controller = new AbortController();
          controllersRef.current.set(id, controller);
          updateAttachment(id, { status: "uploading", progress: 0, error: undefined });

          try {
            const result = await prepareAndUpload(
              current.file,
              chat.id,
              ownerId,
              controller.signal,
              (progress) => updateAttachment(id, { progress }),
              {
                bucket: chat.channelMode ? "channel-media" : "chat-media",
                onStage: (stage) => updateAttachment(id, { stage }),
                prepared: preparedById.get(id),
              },
            );

            if (!attachmentsRef.current.some((item) => item.id === id)) {
              await cleanupUploads([
                result.upload,
                ...(result.thumbnail ? [result.thumbnail] : []),
              ]);
              continue;
            }

            const itemContent = captionPending || null;
            const itemMentions = captionPending ? mentionsPending : null;
            try {
              await onSend({
                type: result.type,
                content: itemContent,
                mentions: itemMentions,
                file_upload_id: result.upload.id,
                media_thumbnail_upload_id: result.thumbnail?.id,
                upload: result.upload,
                thumbnail: result.thumbnail,
              });
            } catch {
              /* The failed optimistic message in the outbox owns this upload and retry UUID. */
            }

            if (captionPending) {
              captionPending = "";
              mentionsPending = null;
              if (latest.current === captionSourceText) {
                const remainingIds = attachmentsRef.current
                  .filter((item) => item.id !== id)
                  .map((item) => item.id);
                setText("");
                latest.current = "";
                setCaret(0);
                writer.write(
                  remainingIds.length > 0 ||
                    (latestReply.current && latestReply.current !== replyToId)
                    ? {
                        text: "",
                        mediaUrls: remainingIds,
                        replyToId:
                          latestReply.current && latestReply.current !== replyToId
                            ? latestReply.current
                            : null,
                        updatedAt: new Date().toISOString(),
                      }
                    : null,
                );
                writer.flush();
              }
            }

            setAttachmentsSynced((prev) => prev.filter((item) => item.id !== id));
          } catch (uploadError) {
            if (isAbortError(uploadError)) {
              if (attachmentsRef.current.some((item) => item.id === id)) {
                updateAttachment(id, {
                  status: "queued",
                  progress: 0,
                  stage: undefined,
                  error: undefined,
                });
              }
            } else {
              const offline = typeof navigator !== "undefined" && navigator.onLine === false;
              const message = offline
                ? say(
                    "Connection lost. Retry when online.",
                    "Se perdió la conexión. Reintenta al conectar.",
                  )
                : (describeMetadataError(uploadError, say) ??
                  formatGifError(uploadError, say) ??
                  (uploadError instanceof Error && uploadError.message
                    ? uploadError.message
                    : say(
                        "Upload failed. Please try again.",
                        "La carga falló. Inténtalo de nuevo.",
                      )));
              updateAttachment(id, {
                status: "failed",
                progress: 0,
                stage: undefined,
                error: message,
              });
              setError(message);
              break;
            }
          } finally {
            controllersRef.current.delete(id);
          }
        }
      } finally {
        const batchIds = new Set(batch.map((item) => item.id));
        for (const item of [...attachmentsRef.current]) {
          if (batchIds.has(item.id) && item.status === "uploading") {
            updateAttachment(item.id, {
              status: "queued",
              progress: 0,
              stage: undefined,
              error: undefined,
            });
          }
        }
      }
    },
    [
      chat.channelMode,
      chat.id,
      chat.members,
      mentionsEnabled,
      onSend,
      ownerId,
      replyToId,
      say,
      setAttachmentsSynced,
      updateAttachment,
      writer,
      setText,
    ],
  );

  const uploadAndSendIds = useCallback(
    async (targetIds: string[]) => {
      if (targetIds.length === 0) return;
      if (uploadingAttachmentsRef.current) {
        const pending = pendingUploadActionsRef.current;
        const queuedIds = new Set(
          pending.flatMap((action) => (action.kind === "ids" ? action.ids : [])),
        );
        const ids = [...new Set(targetIds)].filter((id) => !queuedIds.has(id));
        if (ids.length > 0) pending.push({ kind: "ids", ids });
        return;
      }

      uploadingAttachmentsRef.current = true;
      setSendingAttachments(true);
      try {
        let nextIds: string[] | null = [...new Set(targetIds)];
        while (nextIds) {
          if (nextIds.length > 0) await runUploadBatch(nextIds);
          const next = pendingUploadActionsRef.current.shift();
          if (!next) break;
          if (next.kind === "ids") {
            nextIds = next.ids;
          } else {
            nextIds = attachmentsRef.current
              .filter((item) => item.status !== "uploading")
              .map((item) => item.id);
          }
        }
      } finally {
        uploadingAttachmentsRef.current = false;
        setSendingAttachments(false);
      }
    },
    [runUploadBatch],
  );

  const retryAttachment = useCallback(
    (id: string) => {
      void uploadAndSendIds([id]);
    },
    [uploadAndSendIds],
  );

  const send = async () => {
    if (attachmentsRef.current.length > 0) {
      if (uploadingAttachmentsRef.current) {
        const pending = pendingUploadActionsRef.current;
        if (!pending.some((action) => action.kind === "send")) {
          pending.push({ kind: "send" });
        }
        return;
      }
      const targetIds = attachmentsRef.current
        .filter((item) => item.status !== "uploading")
        .map((item) => item.id);
      if (targetIds.length > 0) {
        await uploadAndSendIds(targetIds);
      }
      return;
    }

    const content = latest.current;
    if (!content.trim()) return;
    setText("");
    latest.current = "";
    setCaret(0);
    writer.write(null);
    writer.flush();
    setError("");
    try {
      await onSend({
        type: "text",
        content: content.trim(),
        mentions: mentionsEnabled ? mentionIds(content, chat.members) : null,
      });
    } catch {
      setError(
        say(
          "Message failed to send. Tap its warning to retry.",
          "No se pudo enviar. Toca la advertencia del mensaje para reintentar.",
        ),
      );
    }
  };
  return {
    say,
    recorder,
    recordMode,
    setRecordMode,
    text,
    setText,
    setCaret,
    emoji,
    setEmoji,
    attach,
    setAttach,
    file,
    setFile,
    extraFiles,
    setExtraFiles,
    contacts,
    setContacts,
    error,
    setError,
    attachments: attachmentState.items,
    sendingAttachments,
    attachmentAnnouncement,
    dragActive,
    setDragActive,
    textarea,
    trayRef,
    emojiBox,
    selection,
    mentions,
    position,
    choose,
    send,
    addAttachmentImages,
    addFromDataTransfer,
    removeAttachment,
    retryAttachment,
    clearAttachments,
  };
}
