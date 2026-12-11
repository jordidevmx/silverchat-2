import { useCallback, useEffect, useRef, useState } from "react";
import {
  type CameraErrorKind,
  type CameraFacing,
  cameraConstraints,
  classifyCameraError,
  isCameraSupported,
  resolveFacing,
} from "@/lib/camera-capture";

export type CameraStatus = "requesting" | "ready" | "unsupported" | "error";

export function useCameraStream({ open, facing }: { open: boolean; facing: CameraFacing }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const generationRef = useRef(0);
  const activeDeviceRef = useRef<string | undefined>(undefined);
  const [status, setStatus] = useState<CameraStatus>("requesting");
  const [errorKind, setErrorKind] = useState<CameraErrorKind>("unknown");
  const [activeFacing, setActiveFacing] = useState<CameraFacing>(facing);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState<string | undefined>();
  const [attempt, setAttempt] = useState(0);

  const stopCamera = useCallback(() => {
    generationRef.current += 1;
    const stream = streamRef.current;
    streamRef.current = null;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
    }
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt is a restart trigger, not a value the effect reads.
  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    if (!isCameraSupported()) {
      const secure = typeof window === "undefined" || window.isSecureContext !== false;
      setStatus("unsupported");
      setErrorKind(secure ? "unsupported" : "insecure");
      return;
    }

    let cancelled = false;
    const generation = generationRef.current;
    const isCurrent = () => !cancelled && generation === generationRef.current;
    setStatus("requesting");
    setErrorKind("unknown");
    setActiveFacing(facing);

    const start = async () => {
      let stream: MediaStream;
      try {
        try {
          stream = await navigator.mediaDevices.getUserMedia(cameraConstraints(facing, deviceId));
        } catch (error) {
          if (deviceId || classifyCameraError(error) !== "unknown") throw error;
          stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
        }
      } catch (error) {
        if (!isCurrent()) return;
        setErrorKind(classifyCameraError(error));
        setStatus("error");
        return;
      }

      if (!isCurrent()) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        try {
          await video.play();
        } catch {
          if (!isCurrent()) return;
          stopCamera();
          setErrorKind("unknown");
          setStatus("error");
          return;
        }
      }
      if (!isCurrent()) {
        for (const track of stream.getTracks()) track.stop();
        if (videoRef.current?.srcObject === stream) videoRef.current.srcObject = null;
        return;
      }

      const settings = stream.getVideoTracks()[0]?.getSettings();
      activeDeviceRef.current = settings?.deviceId;
      setActiveFacing(resolveFacing(facing, settings?.facingMode));

      for (const track of stream.getVideoTracks()) {
        track.addEventListener("ended", () => {
          if (!isCurrent()) return;
          stopCamera();
          setErrorKind("unknown");
          setStatus("error");
        });
      }

      try {
        const found = (await navigator.mediaDevices.enumerateDevices()).filter(
          (device) => device.kind === "videoinput",
        );
        if (isCurrent()) setDevices(found);
      } catch {
        // Device labels are optional; capture still works with the active stream.
      }

      if (isCurrent()) setStatus("ready");
    };

    void start();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, facing, deviceId, attempt, stopCamera]);

  useEffect(() => {
    if (!open) return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        stopCamera();
        setStatus("requesting");
      } else {
        setAttempt((value) => value + 1);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [open, stopCamera]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const switchCamera = useCallback(() => {
    if (devices.length < 2) return;
    const current = devices.findIndex((device) => device.deviceId === activeDeviceRef.current);
    const next = devices[(current + 1) % devices.length];
    if (next) setDeviceId(next.deviceId);
  }, [devices]);

  const retry = useCallback(() => {
    setDeviceId(undefined);
    setAttempt((value) => value + 1);
  }, []);

  return {
    videoRef,
    status,
    errorKind,
    activeFacing,
    canSwitch: status === "ready" && devices.length > 1,
    switchCamera,
    retry,
    stopCamera,
  };
}
