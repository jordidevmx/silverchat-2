import { Camera, ImagePlus, RefreshCw, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "@/app/providers/i18n-provider";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useCameraStream } from "@/hooks/useCameraStream";
import {
  CAMERA_JPEG_QUALITY,
  type CameraErrorKind,
  type CameraFacing,
  cameraFileName,
  fitWithin,
} from "@/lib/camera-capture";
import "@/styles/camera-capture.css";

export function CameraCaptureDialog({
  facing = "environment",
  title,
  onCapture,
  onClose,
  onFallback,
}: {
  facing?: CameraFacing;
  title?: string;
  onCapture: (file: File) => void;
  onClose: () => void;
  onFallback?: () => void;
}) {
  const { t } = useI18n();
  const titleId = useId();
  const [capturing, setCapturing] = useState(false);
  const activeRef = useRef(true);
  const { videoRef, status, errorKind, activeFacing, canSwitch, switchCamera, retry, stopCamera } =
    useCameraStream({ open: true, facing });
  const heading = title ?? t("Take photo");

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
    };
  }, []);

  const close = useCallback(() => {
    activeRef.current = false;
    stopCamera();
    onClose();
  }, [onClose, stopCamera]);

  const openFallback = () => {
    if (!onFallback) return;
    activeRef.current = false;
    stopCamera();
    onFallback();
  };

  const capture = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) return;
    const frame = fitWithin(video.videoWidth, video.videoHeight);
    if (!frame.width || !frame.height) return;

    const canvas = document.createElement("canvas");
    canvas.width = frame.width;
    canvas.height = frame.height;
    const context = canvas.getContext("2d");
    if (!context) return;

    context.drawImage(video, 0, 0, frame.width, frame.height);
    setCapturing(true);
    const capturedAt = Date.now();
    canvas.toBlob(
      (blob) => {
        if (!activeRef.current) return;
        setCapturing(false);
        if (!blob) return;
        stopCamera();
        onCapture(
          new File([blob], cameraFileName(capturedAt), {
            type: "image/jpeg",
            lastModified: capturedAt,
          }),
        );
      },
      "image/jpeg",
      CAMERA_JPEG_QUALITY,
    );
  }, [onCapture, stopCamera, videoRef]);

  const errorMessage: Record<CameraErrorKind, string> = {
    denied: t("Camera access denied. Allow it in your browser settings or choose a file instead."),
    "not-found": t("No camera was found on this device."),
    "in-use": t("The camera is being used by another app."),
    insecure: t("Camera access requires a secure connection (HTTPS)."),
    unsupported: t("This browser cannot open the camera."),
    unknown: t("The camera stopped unexpectedly."),
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <Modal
      title={heading}
      labelledBy={titleId}
      className="camera-capture-modal"
      onClose={close}
      lightDismiss
    >
      <div className="camera-capture">
        <header className="camera-capture-head">
          <h1 id={titleId}>{heading}</h1>
          <button
            type="button"
            className="camera-capture-close"
            aria-label={t("Close")}
            onClick={close}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="camera-capture-stage" data-status={status}>
          {status === "error" || status === "unsupported" ? (
            <div className="camera-capture-message" role="alert">
              <Camera size={30} aria-hidden="true" />
              <p>{errorMessage[errorKind]}</p>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                className="camera-capture-video"
                data-mirrored={activeFacing === "user" || undefined}
                autoPlay
                playsInline
                muted
                aria-label={t("Camera preview")}
              />
              {status === "requesting" && (
                <p className="camera-capture-status" role="status">
                  <span className="camera-capture-spinner" aria-hidden="true" />
                  {t("Requesting camera access…")}
                </p>
              )}
            </>
          )}
        </div>

        <div className="camera-capture-actions">
          {status === "ready" && (
            <div className="camera-capture-main">
              <button
                type="button"
                className="camera-capture-shutter"
                aria-label={t("Capture photo")}
                disabled={capturing}
                onClick={capture}
              >
                <Camera size={22} aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="camera-capture-links">
            {status === "ready" && canSwitch && (
              <Button variant="ghost" size="sm" type="button" onClick={switchCamera}>
                <RefreshCw size={15} aria-hidden="true" />
                {t("Switch camera")}
              </Button>
            )}
            {status === "error" && (
              <Button variant="outline" size="sm" type="button" onClick={retry}>
                <RefreshCw size={15} aria-hidden="true" />
                {t("Try again")}
              </Button>
            )}
            {onFallback && (
              <Button variant="ghost" size="sm" type="button" onClick={openFallback}>
                <ImagePlus size={15} aria-hidden="true" />
                {t("Choose a file instead")}
              </Button>
            )}
            <Button variant="ghost" size="sm" type="button" onClick={close}>
              {t("Cancel")}
            </Button>
          </div>
        </div>
      </div>
    </Modal>,
    document.body,
  );
}
