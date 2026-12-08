import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useMessageText } from "@/features/messages/i18n";
import { useCreateStory } from "../../hooks/stories/useCreateStory";
import { STORY_COLORS } from "../../lib/storyColors";
export function StoryTextEditor({
  onClose,
  onSaved,
  onBusyChange,
  initialText = "",
}: {
  onClose: () => void;
  onSaved: () => void;
  onBusyChange: (busy: boolean) => void;
  initialText?: string;
}) {
  const { say } = useMessageText();
  const [color, setColor] = useState(STORY_COLORS[0]);
  const [text, setText] = useState(() => initialText.slice(0, 200));
  const create = useCreateStory();
  const [attempted, setAttempted] = useState(false);
  useEffect(() => {
    onBusyChange(create.isPending);
    return () => onBusyChange(false);
  }, [create.isPending, onBusyChange]);
  return (
    <div className="story-text-editor" style={{ background: color }}>
      <textarea
        data-clipboard-reason="story-text"
        autoComplete="off"
        disabled={attempted}
        aria-label={say("Story text", "Texto de historia")}
        value={text}
        maxLength={200}
        onChange={(e) => setText(e.target.value)}
        placeholder={say("What’s on your mind?", "¿Qué estás pensando?")}
      />
      <small>{text.length}/200</small>
      <div className="story-colors">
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
        <input
          type="color"
          disabled={attempted}
          aria-label={say("Custom background", "Fondo personalizado")}
          onChange={(e) => setColor(e.target.value)}
        />
      </div>
      {create.isError && <p role="alert">{create.error.message}</p>}
      <div className="modal-actions">
        <Button
          type="button"
          variant="outline"
          className="rounded-xl"
          disabled={create.isPending}
          onClick={onClose}
        >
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
          {say("Send story", "Enviar historia")}
        </Button>
      </div>
    </div>
  );
}
