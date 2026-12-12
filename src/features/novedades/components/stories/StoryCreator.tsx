import { Camera, ImagePlus, Images, Send, Type, X } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CameraCaptureDialog } from "@/components/ui/camera-capture";
import { StoryOverlay } from "@/components/ui/story-overlay";
import { extractDataTransferMedia, formatClipboardFeedback } from "@/lib/clipboard-images";
import { useClipboardImageTarget } from "@/lib/clipboard-paste";
import { useStoryCreator } from "../../hooks/stories/useStoryCreator";
import { StoryTextEditor } from "./StoryTextEditor";
export function StoryCreator({
  onClose,
  initialMode = "camera",
  initialText,
}: {
  onClose: () => void;
  initialMode?: "camera" | "gallery" | "text";
  initialText?: string;
}) {
  const {
    say,
    language,
    mine,
    mode,
    setMode,
    file,
    url,
    caption,
    setCaption,
    error,
    busy,
    setBusy,
    progress,
    locked,
    ready,
    select,
    clear,
    publish,
    cancelPending,
  } = useStoryCreator(onClose, initialMode);
  const mediaPaneRef = useRef<HTMLDivElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [camera, setCamera] = useState(false);
  const [pasteHint, setPasteHint] = useState("");
  const [dragActive, setDragActive] = useState(false);

  const openFilePicker = useCallback((capture?: "environment") => {
    const input = galleryRef.current;
    if (!input) return;
    if (capture) input.setAttribute("capture", capture);
    else input.removeAttribute("capture");
    input.click();
  }, []);

  const handleImages = useCallback(
    (files: File[]) => {
      setPasteHint("");
      if (files[0]) void select(files[0]);
    },
    [select],
  );

  const handleFeedback = useCallback((message: string) => {
    setPasteHint(message);
  }, []);

  useClipboardImageTarget({
    ref: mediaPaneRef,
    kind: "single-image",
    disabled: mode === "text" || busy || locked,
    maxFileBytes: 50 * 1024 * 1024,
    onImages: handleImages,
    onFeedback: handleFeedback,
  });

  return (
    <StoryOverlay
      title={say("Create story", "Crear historia")}
      className="story-creator"
      onClose={onClose}
      canClose={!busy}
      onDismiss={cancelPending}
    >
      {(close) => (
        <>
          <div className="story-creator-layout" data-mode={mode}>
            <fieldset
              className="story-mode-switch"
              aria-label={say("Story type", "Tipo de historia")}
            >
              {(["media", "text"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  disabled={busy || locked}
                  aria-pressed={mode === value}
                  onClick={() => {
                    setPasteHint("");
                    setMode(value);
                  }}
                >
                  {value === "media" ? (
                    <Images size={17} aria-hidden="true" />
                  ) : (
                    <Type size={17} aria-hidden="true" />
                  )}
                  {value === "media" ? say("Media", "Multimedia") : say("Text", "Texto")}
                </button>
              ))}
            </fieldset>
            {mode === "text" ? (
              <StoryTextEditor
                initialText={initialText}
                onClose={close}
                onSaved={onClose}
                onBusyChange={setBusy}
              />
            ) : (
              <section
                ref={mediaPaneRef}
                className="story-media-pane"
                aria-label={say("Story media", "Archivo de historia")}
                onDragOver={(e) => {
                  if (busy || locked) return;
                  if (e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes("Files")) {
                    e.preventDefault();
                    if (!dragActive) setDragActive(true);
                  }
                }}
                onDragLeave={(e) => {
                  if (dragActive && !e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setDragActive(false);
                  }
                }}
                onDrop={(e) => {
                  setDragActive(false);
                  if (busy || locked || !e.dataTransfer?.files?.length) return;
                  e.preventDefault();
                  const extraction = extractDataTransferMedia(e.dataTransfer, {
                    maxCount: 1,
                    existingCount: 0,
                    maxFileBytes: 50 * 1024 * 1024,
                    strictImagesOnly: true,
                  });
                  if (extraction.images[0]) handleImages(extraction.images);
                  const msg = formatClipboardFeedback(extraction, language, {
                    maxCount: 1,
                    maxFileBytes: 50 * 1024 * 1024,
                    singleImageMode: true,
                  });
                  if (msg) setPasteHint(msg);
                }}
              >
                <div className="story-dropzone-wrap" data-drag-active={dragActive || undefined}>
                  {file ? (
                    <div className="story-dropzone story-dropzone-preview">
                      {file.type.startsWith("video/") ? (
                        <video src={url} controls playsInline>
                          <track kind="captions" />
                        </video>
                      ) : (
                        <img src={url} alt={say("Story preview", "Vista previa de historia")} />
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="story-dropzone"
                      disabled={busy || locked}
                      aria-label={say("Choose from gallery", "Elegir de la galería")}
                      onClick={() => {
                        setPasteHint("");
                        openFilePicker();
                      }}
                    >
                      <span className="story-dropzone-empty">
                        <ImagePlus size={36} aria-hidden="true" />
                        <strong className="story-dropzone-title">
                          {say("Choose from gallery", "Elegir de la galería")}
                        </strong>
                        <span>
                          {say(
                            "or paste and drag an image or video",
                            "o pega y arrastra una imagen o video",
                          )}
                        </span>
                      </span>
                    </button>
                  )}
                  {file && !busy && !locked && (
                    <button
                      type="button"
                      className="story-clear-media"
                      aria-label={say("Remove selected media", "Quitar archivo seleccionado")}
                      onClick={() => {
                        setPasteHint("");
                        clear();
                      }}
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  )}
                </div>
                <div className="story-media-controls">
                  <div className="story-media-actions">
                    <Button
                      type="button"
                      variant="neon-outline"
                      className="story-camera-button"
                      disabled={busy || locked}
                      onClick={() => {
                        setPasteHint("");
                        setCamera(true);
                      }}
                    >
                      <Camera size={17} aria-hidden="true" />
                      {say("Open camera", "Abrir cámara")}
                    </Button>
                    {file && (
                      <Button
                        type="button"
                        variant="outline"
                        className="story-gallery-button"
                        disabled={busy || locked}
                        onClick={() => {
                          setPasteHint("");
                          openFilePicker();
                        }}
                      >
                        <Images size={17} aria-hidden="true" />
                        {say("Change from gallery", "Cambiar desde la galería")}
                      </Button>
                    )}
                  </div>
                  <label className="field story-caption">
                    {say("Caption", "Descripción")}
                    <textarea
                      value={caption}
                      maxLength={500}
                      disabled={busy || locked}
                      onChange={(e) => setCaption(e.target.value)}
                    />
                  </label>
                  <input
                    ref={galleryRef}
                    type="file"
                    accept="image/*,video/*"
                    hidden
                    disabled={busy || locked}
                    onChange={(e) => {
                      setPasteHint("");
                      void select(e.target.files?.[0]);
                      e.currentTarget.value = "";
                    }}
                  />
                  {(error || pasteHint) && <p role="alert">{error || pasteHint}</p>}
                  {busy && (
                    <progress
                      aria-label={say("Upload progress", "Progreso de carga")}
                      max={100}
                      value={progress}
                    />
                  )}
                  <div className="story-creator-footer">
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-xl"
                      disabled={busy}
                      onClick={close}
                    >
                      <X size={16} aria-hidden="true" />
                      {say("Cancel", "Cancelar")}
                    </Button>
                    <Button
                      type="button"
                      className="rounded-xl"
                      disabled={busy || !ready || mine.data.length >= 10}
                      onClick={publish}
                    >
                      <Send size={16} aria-hidden="true" />
                      {say("Send story", "Enviar historia")}
                    </Button>
                  </div>
                  {mine.data.length >= 10 && (
                    <p role="alert">
                      {say(
                        "You can have up to 10 active stories",
                        "Puedes tener hasta 10 historias activas",
                      )}
                    </p>
                  )}
                </div>
              </section>
            )}
          </div>
          {camera && (
            <CameraCaptureDialog
              facing="environment"
              onCapture={(file) => {
                setCamera(false);
                setPasteHint("");
                void select(file);
              }}
              onClose={() => setCamera(false)}
              onFallback={() => {
                setCamera(false);
                openFilePicker("environment");
              }}
            />
          )}
        </>
      )}
    </StoryOverlay>
  );
}
