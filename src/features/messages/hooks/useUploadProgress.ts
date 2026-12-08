import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth-provider";
import { prepareAndUpload } from "../lib/upload";

export type UploadStage = "idle" | "sanitizing" | "uploading";

export function useUploadProgress(chatId: string, channelMode = false) {
  const { user } = useAuth();
  const controller = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [stage, setStage] = useState<UploadStage>("idle");
  useEffect(() => () => controller.current?.abort(), []);
  return {
    progress,
    uploading,
    stage,
    cancel: () => controller.current?.abort(),
    upload: async (file: File, options?: { durationSeconds?: number }) => {
      if (controller.current) throw new Error("An upload is already in progress");
      const next = new AbortController();
      controller.current = next;
      setProgress(0);
      setUploading(true);
      setStage("idle");
      try {
        return await prepareAndUpload(file, chatId, user?.id ?? "", next.signal, setProgress, {
          ...options,
          bucket: channelMode ? "channel-media" : "chat-media",
          onStage: setStage,
        });
      } finally {
        controller.current = null;
        setUploading(false);
        setStage("idle");
      }
    },
  };
}
