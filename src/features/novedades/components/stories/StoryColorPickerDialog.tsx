import { Check, Pipette, X } from "lucide-react";
import { type CSSProperties, useId, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useMessageText } from "@/features/messages/i18n";
import {
  hexToHsl,
  hslToHex,
  normalizeStoryHex,
  type StoryHsl,
  storyTextColor,
} from "../../lib/storyColorMath";
import { STORY_FALLBACK_COLOR } from "../../lib/storyColors";

export function StoryColorPickerDialog({
  color,
  text,
  onApply,
  onClose,
}: {
  color: string;
  text: string;
  onApply: (color: string) => void;
  onClose: () => void;
}) {
  const { say } = useMessageText();
  const titleId = useId();
  const hexId = useId();
  const errorId = useId();
  const initialHex = normalizeStoryHex(color) ?? STORY_FALLBACK_COLOR;
  const [hsl, setHsl] = useState<StoryHsl>(() => hexToHsl(initialHex) ?? { h: 270, s: 76, l: 70 });
  const [hex, setHex] = useState(initialHex);
  const [invalid, setInvalid] = useState(false);

  const previewHex = normalizeStoryHex(hex) ?? hslToHex(hsl.h, hsl.s, hsl.l);
  const previewText =
    text.trim() || say("Your story text will appear here", "Tu texto de historia aparecerá aquí");

  const changeHsl = (next: Partial<StoryHsl>) => {
    const value = { ...hsl, ...next };
    setHsl(value);
    setHex(hslToHex(value.h, value.s, value.l));
    setInvalid(false);
  };

  const changeHex = (value: string) => {
    setHex(value);
    setInvalid(false);
    const normalized = normalizeStoryHex(value);
    if (!normalized) return;
    const next = hexToHsl(normalized);
    if (!next) return;
    setHsl(next);
  };

  const validateHex = () => {
    if (hex.trim() && !normalizeStoryHex(hex)) setInvalid(true);
  };

  const apply = () => {
    const normalized = normalizeStoryHex(hex);
    if (!normalized) {
      setInvalid(true);
      return;
    }
    onApply(normalized);
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <Modal
      title={say("Custom color", "Color personalizado")}
      labelledBy={titleId}
      className="story-color-picker-modal"
      onClose={onClose}
      lightDismiss
    >
      <div className="story-color-picker">
        <header className="story-color-picker-head">
          <h1 id={titleId}>
            <Pipette size={20} aria-hidden="true" />
            {say("Custom color", "Color personalizado")}
          </h1>
          <button
            type="button"
            className="story-color-picker-close"
            aria-label={say("Close", "Cerrar")}
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div
          className="story-color-picker-preview"
          style={{ background: previewHex, color: storyTextColor(previewHex) }}
        >
          <p>{previewText}</p>
        </div>

        <div className="story-color-picker-controls">
          <label className="story-color-slider" data-channel="hue" htmlFor={`${hexId}-hue`}>
            <span>
              {say("Hue", "Tono")}
              <output htmlFor={`${hexId}-hue`}>{hsl.h}°</output>
            </span>
            <input
              id={`${hexId}-hue`}
              type="range"
              min={0}
              max={360}
              step={1}
              value={hsl.h}
              aria-label={say("Hue", "Tono")}
              onChange={(event) => changeHsl({ h: Number(event.target.value) })}
              style={{ "--story-hue-color": `hsl(${hsl.h} 100% 50%)` } as CSSProperties}
            />
          </label>
          <label
            className="story-color-slider"
            data-channel="saturation"
            htmlFor={`${hexId}-saturation`}
          >
            <span>
              {say("Saturation", "Saturación")}
              <output htmlFor={`${hexId}-saturation`}>{hsl.s}%</output>
            </span>
            <input
              id={`${hexId}-saturation`}
              type="range"
              min={0}
              max={100}
              step={1}
              value={hsl.s}
              aria-label={say("Saturation", "Saturación")}
              onChange={(event) => changeHsl({ s: Number(event.target.value) })}
              style={{ "--story-hue-color": `hsl(${hsl.h} 100% 50%)` } as CSSProperties}
            />
          </label>
          <label
            className="story-color-slider"
            data-channel="lightness"
            htmlFor={`${hexId}-lightness`}
          >
            <span>
              {say("Lightness", "Luminosidad")}
              <output htmlFor={`${hexId}-lightness`}>{hsl.l}%</output>
            </span>
            <input
              id={`${hexId}-lightness`}
              type="range"
              min={0}
              max={100}
              step={1}
              value={hsl.l}
              aria-label={say("Lightness", "Luminosidad")}
              onChange={(event) => changeHsl({ l: Number(event.target.value) })}
              style={{ "--story-hue-color": `hsl(${hsl.h} 100% 50%)` } as CSSProperties}
            />
          </label>
        </div>

        <div className="story-color-hex">
          <label htmlFor={hexId}>{say("Hex color", "Color hexadecimal")}</label>
          <input
            id={hexId}
            type="text"
            inputMode="text"
            autoComplete="off"
            spellCheck={false}
            value={hex}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? errorId : undefined}
            onChange={(event) => changeHex(event.target.value)}
            onBlur={validateHex}
          />
          <span
            className="story-color-hex-swatch"
            style={{ background: previewHex }}
            aria-hidden="true"
          />
        </div>
        {invalid && (
          <p id={errorId} role="alert" className="story-color-error">
            {say("Enter a valid hex color", "Escribe un color hexadecimal válido")}
          </p>
        )}

        <div className="modal-actions story-color-picker-actions">
          <Button type="button" variant="outline" onClick={onClose}>
            <X size={16} aria-hidden="true" />
            {say("Cancel", "Cancelar")}
          </Button>
          <Button type="button" onClick={apply}>
            <Check size={16} aria-hidden="true" />
            {say("Apply color", "Aplicar color")}
          </Button>
        </div>
      </div>
    </Modal>,
    document.body,
  );
}
