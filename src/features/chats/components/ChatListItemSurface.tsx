import {
  AlertCircle,
  Archive,
  Check,
  CheckCheck,
  FileText,
  Image,
  LoaderCircle,
  MapPin,
  Mic,
  Pin,
  Star,
  Sticker,
  User,
  Video,
  VolumeX,
} from "lucide-react";
import {
  type MouseEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
} from "react";
import { Badge } from "@/components/ui/badge";
import { CallEventCard } from "@/features/calls/components/CallEventCard";
import { parseCallEvent } from "@/features/calls/lib/callEvent";
import type { OutboxEntry } from "@/features/messages/lib/outbox";
import { AvatarViewerOverlay } from "@/features/settings/components/avatar-viewer";
import { useAuth } from "@/lib/auth-provider";
import type { Language } from "@/lib/language";
import type { Chat, ChatAction, Draft } from "../types";
import { badgeText, computeChatDisplay, isMuted } from "../utils/computeChatDisplay";
import { formatChatTimestamp } from "../utils/formatChatTimestamp";
import { SwipeActionsSurface } from "./SwipeActions";

const mediaIcons = {
  image: Image,
  video: Video,
  audio: Mic,
  file: FileText,
  sticker: Sticker,
  location: MapPin,
  contact: User,
};

function useRowMenuGesture({
  selecting,
  onMenu,
}: {
  selecting: boolean;
  onMenu: (x: number, y: number) => void;
}) {
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined);
  const origin = useRef({ x: 0, y: 0 });
  const consumed = useRef(false);
  useEffect(() => () => clearTimeout(hold.current), []);
  return {
    consumed,
    handlers: {
      onPointerDown(e: ReactPointerEvent<HTMLButtonElement>) {
        consumed.current = false;
        if (selecting || e.button !== 0) return;
        origin.current = { x: e.clientX, y: e.clientY };
        clearTimeout(hold.current);
        hold.current = setTimeout(() => {
          consumed.current = true;
          onMenu(origin.current.x, origin.current.y);
        }, 500);
      },
      onPointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
        if (
          Math.abs(e.clientX - origin.current.x) > 8 ||
          Math.abs(e.clientY - origin.current.y) > 8
        )
          clearTimeout(hold.current);
      },
      onPointerUp() {
        clearTimeout(hold.current);
      },
      onPointerCancel() {
        clearTimeout(hold.current);
      },
      onPointerLeave() {
        clearTimeout(hold.current);
      },
      onContextMenu(e: MouseEvent<HTMLButtonElement>) {
        e.preventDefault();
        if (!selecting && !consumed.current) onMenu(e.clientX, e.clientY);
      },
      onKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>) {
        if (!selecting && (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10"))) {
          e.preventDefault();
          const r = e.currentTarget.getBoundingClientRect();
          onMenu(r.left + 80, r.top + 20);
        }
      },
    },
  };
}

export function ChatListItemSurface({
  avatar,
  t,
  language,
  chat,
  draft,
  outbox,
  active,
  selecting,
  selected,
  busy,
  onOpen,
  onSelect,
  onMenu,
  onAction,
}: {
  avatar: ReactNode;
  t: (value: string) => string;
  language: Language;
  chat: Chat;
  draft?: Draft;
  outbox?: Pick<OutboxEntry, "status" | "createdAt" | "input">[];
  active?: boolean;
  selecting: boolean;
  selected: boolean;
  busy: boolean;
  onOpen: () => void;
  onSelect: (shift: boolean) => void;
  onMenu: (x: number, y: number) => void;
  onAction: (action: ChatAction) => void;
}) {
  const { consumed, handlers } = useRowMenuGesture({ selecting, onMenu });
  const avatarRef = useRef<HTMLSpanElement>(null);
  const { user } = useAuth();
  const display = computeChatDisplay(chat, draft, language, outbox),
    muted = isMuted(chat),
    unreadTotal = chat.unreadCount + (chat.unreadReactionCount ?? 0);
  const callEvent =
    display.state === "message" && chat.lastMessageType === "system"
      ? parseCallEvent(chat.lastMessagePreview, user?.id ?? "")
      : null;
  const Media =
    chat.lastMessageType && chat.lastMessageType in mediaIcons
      ? mediaIcons[chat.lastMessageType as keyof typeof mediaIcons]
      : null;
  const seen = chat.lastSeenAt ? Date.parse(chat.lastSeenAt) : 0;
  const online = seen > 0 && Date.now() - seen < 300000 && seen <= Date.now() + 60000;
  const activate = (e: MouseEvent) => {
    if (consumed.current) {
      consumed.current = false;
      return;
    }
    if (selecting) onSelect(e.shiftKey);
    else onOpen();
  };
  return (
    <li
      className={`chat-list-item ${selected ? "is-selected" : ""} ${chat.isBlocked ? "is-blocked" : ""}`}
      data-chat-id={chat.id}
      data-unread={chat.manuallyUnread || (!muted && unreadTotal > 0) ? "true" : undefined}
    >
      <SwipeActionsSurface t={t} disabled={selecting || busy} onAction={onAction}>
        <div className="chat-row">
          <button
            type="button"
            className="chat-row-main"
            aria-current={active ? "page" : undefined}
            aria-pressed={selecting ? selected : undefined}
            aria-label={`${t(chat.displayName)}${display.state === "failed" ? `. ${t("Tap to retry")}` : ""}`}
            onClick={activate}
            {...handlers}
          >
            {selecting ? (
              <span className="chat-checkbox" aria-hidden="true">
                {selected && <Check size={20} />}
              </span>
            ) : (
              <span ref={avatarRef} className="chat-avatar">
                {avatar}
                {online && <span className="presence-dot" title={t("Online")} />}
              </span>
            )}
            <span className="chat-row-copy">
              <span className="chat-name">
                <strong>{t(chat.displayName)}</strong>
                {muted && <VolumeX size={14} aria-label={t("Muted")} />}
                {chat.pinnedAt && <Pin size={14} aria-label={t("Pin")} />}
                {chat.favoritedAt && <Star size={14} aria-label={t("Favorite")} />}
              </span>
              <span className={`chat-preview preview-${display.state}`}>
                {display.state === "failed" ? (
                  <AlertCircle size={16} aria-hidden="true" />
                ) : display.state === "pending" ? (
                  <LoaderCircle className="chat-spin" size={16} aria-hidden="true" />
                ) : display.state === "draft" ? (
                  <span className="draft-pill">{t("Draft")}</span>
                ) : display.state === "message" && Media ? (
                  <Media size={16} aria-hidden="true" />
                ) : null}
                {callEvent ? (
                  <CallEventCard
                    event={callEvent}
                    presentation="compact"
                    chatContext={chat.type}
                    locale={language}
                    className="chat-preview-call"
                  />
                ) : (
                  <span className="preview-text">
                    {display.prefix ? `${t(display.prefix)}: ` : ""}
                    {display.translateText ? t(display.text) : display.text}
                  </span>
                )}
                {display.status === "sent" ? (
                  <Check size={17} aria-label={t("sent")} />
                ) : display.status ? (
                  <CheckCheck
                    size={17}
                    className={display.status === "read" ? "receipt-read" : ""}
                    aria-label={t(display.status)}
                  />
                ) : null}
              </span>
            </span>
            <span className="chat-row-meta">
              <span className="chat-time">
                {chat.archivedAt && <Archive size={12} />}
                <time dateTime={chat.lastMessageAt ?? undefined}>
                  {formatChatTimestamp(chat.lastMessageAt, language)}
                </time>
              </span>
              {chat.manuallyUnread ? (
                <span role="img" className="unread-dot" aria-label={t("Unread")} />
              ) : !muted && unreadTotal > 0 ? (
                <Badge
                  variant="neon"
                  role="img"
                  className="chat-badge"
                  aria-label={`${unreadTotal} ${t("Unread")}`}
                >
                  {badgeText(unreadTotal)}
                </Badge>
              ) : null}
            </span>
          </button>
          {!selecting && chat.avatarUrl && (
            <AvatarViewerOverlay
              profile={{ id: chat.otherUserId ?? chat.id, avatar_url: chat.avatarUrl }}
              name={chat.displayName}
              sourceRef={avatarRef}
              consumedRef={consumed}
              interaction={handlers}
              className="chat-avatar-view-overlay"
            />
          )}
          {!selecting && (
            <div className="chat-hover-actions">
              {(
                [
                  [Pin, chat.pinnedAt ? "Unpin" : "Pin", "pin"],
                  [Archive, chat.archivedAt ? "Unarchive" : "Archive", "archive"],
                  [VolumeX, muted ? "Unmute" : "Mute", "mute"],
                ] as const
              ).map(([Icon, label, action]) => (
                <button
                  disabled={busy}
                  type="button"
                  key={action}
                  aria-label={t(label)}
                  title={t(label)}
                  onClick={() => onAction(action)}
                >
                  <Icon size={17} />
                </button>
              ))}
            </div>
          )}
        </div>
      </SwipeActionsSurface>
    </li>
  );
}
