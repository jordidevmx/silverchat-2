import { Pipette, Send, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useMessageText } from "@/features/messages/i18n";
import { useCreateStory } from "../../hooks/stories/useCreateStory";
import { normalizeStoryHex, storyTextColor } from "../../lib/storyColorMath";
import { STORY_COLORS, STORY_FALLBACK_COLOR } from "../../lib/storyColors";
import { StoryColorPickerDialog } from "./StoryColorPickerDialog";
export function StoryTextEditor({
  hidden = false,
  onClose,
  onSaved,
  onBusyChange,
  initialText = "",
}: {
  hidden?: boolean;
  onClose: () => void;
  onSaved: () => void;
  onBusyChange: (busy: boolean) => void;
  initialText?: string;
}) {
  const { say } = useMessageText();
  const [color, setColor] = useState(STORY_COLORS[0] ?? STORY_FALLBACK_COLOR);
  const [text, setText] = useState(() => initialText.slice(0, 200));
  const [pickerOpen, setPickerOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const create = useCreateStory();
  const [attempted, setAttempted] = useState(false);
  useEffect(() => {
    onBusyChange(create.isPending);
    return () => onBusyChange(false);
  }, [create.isPending, onBusyChange]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the controlled value changes scrollHeight without being read directly.
  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || hidden) return;
    if (typeof CSS !== "undefined" && CSS.supports("field-sizing", "content")) return;
    textarea.style.height = "auto";
    textarea.style.height = `${textarea.scrollHeight}px`;
  }, [hidden, text]);
  const custom = normalizeStoryHex(color) !== null;
  return (
    <div className="story-text-editor" hidden={hidden}>
      <div
        className="story-text-canvas"
        style={{ background: color, color: storyTextColor(color) }}
      >
        <div className="story-text-center">
          <textarea
            ref={textareaRef}
            data-clipboard-reason="story-text"
            autoComplete="off"
            disabled={attempted}
            aria-label={say("Story text", "Texto de historia")}
            value={text}
            maxLength={200}
            onChange={(e) => setText(e.target.value)}
          />
          {!text && (
            <span className="story-text-placeholder" aria-hidden="true">
              {say("What’s on your mind?", "¿Qué estás pensando?")}
            </span>
          )}
        </div>
        <small>{text.length}/200</small>
      </div>
      <div className="story-text-controls">
        <div className="story-text-toolbar">
          <span className="story-text-toolbar-label">{say("Background", "Fondo")}</span>
          <fieldset className="story-colors" aria-label={say("Background", "Fondo")}>
            {STORY_COLORS.map((c, i) => (
              <button
                key={c}
                disabled={attempted}
                type="button"
                aria-label={say("Background {number}", "Fondo {number}", { number: i + 1 })}
                aria-pressed={color === c}
                style={{ background: c }}
                onClick={() => setColor(c)}
              />
            ))}
          </fieldset>
          <button
            type="button"
            className="story-custom-color"
            data-selected={custom || undefined}
            aria-expanded={pickerOpen}
            aria-haspopup="dialog"
            disabled={attempted}
            onClick={() => setPickerOpen(true)}
          >
            <span className="story-custom-color-swatch" aria-hidden="true">
              <Pipette size={15} />
            </span>
            <span>{say("Custom color", "Color personalizado")}</span>
            {custom && <small>{color}</small>}
          </button>
        </div>
        {create.isError && <p role="alert">{create.error.message}</p>}
        <div className="story-creator-footer">
          <Button
            type="button"
            variant="outline"
            className="rounded-xl"
            disabled={create.isPending}
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
            {say("Discard", "Descartar")}
          </Button>
          <Button
            type="button"
            className="rounded-xl"
            disabled={create.isPending || !text.trim()}
            onClick={() => {
              setAttempted(true);
              create.mutate(
                { p_media_type: "text", p_text_content: text, p_background_color: color },
                { onSuccess: onSaved },
              );
            }}
          >
            <Send size={16} aria-hidden="true" />
            {say("Send story", "Enviar historia")}
          </Button>
        </div>
      </div>
      {pickerOpen && (
        <StoryColorPickerDialog
          color={custom ? color : STORY_FALLBACK_COLOR}
          text={text}
          onApply={(next) => {
            setColor(next);
            setPickerOpen(false);
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}
