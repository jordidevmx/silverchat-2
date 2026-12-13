import { useRouter } from "@tanstack/react-router";
import { Ban, MoreVertical, Phone, Pin, Search, Users } from "lucide-react";
import { type MouseEvent, useRef, useState } from "react";
import { BackButton } from "@/components/ui/back-button";
import { ConversationHeaderSurface } from "@/components/ui/conversation-surface";
import { CallMemberPicker } from "@/features/calls/components/CallMemberPicker";
import { useVoiceCallStart } from "@/features/calls/hooks/useVoiceCallStart";
import { getCallEligibility } from "@/features/calls/lib/callEligibility";
import { GROUP_RING_ALL_LIMIT } from "@/features/calls/lib/groupCall";
import { useChatUIStore } from "@/features/chat-settings/stores/uiStore";
import { AvatarViewerOverlay } from "@/features/settings/components/avatar-viewer";
import { Avatar } from "@/features/settings/components/shared";
import { useAuth } from "@/lib/auth-provider";
import { useChatPresence } from "../hooks/useChatPresence";
import { useMessageText } from "../i18n";
import type { ChatDetails } from "../types";
export function ChatHeader({
  chat,
  isBlocked = false,
  isBlockedByOther = false,
  onSearch,
}: {
  chat: ChatDetails;
  isBlocked?: boolean;
  isBlockedByOther?: boolean;
  onSearch: () => void;
}) {
  const ui = useChatUIStore();
  const menuOpen = ui.chatId === chat.id && ui.modal?.kind === "menu";
  const router = useRouter();
  const { say, language } = useMessageText();
  const presence = useChatPresence(chat);
  const { start: startVoiceCall, isPending: callPending } = useVoiceCallStart();
  const { user } = useAuth();
  const [pickerOpen, setPickerOpen] = useState(false);
  const last = presence.data?.find((p) => p.id === chat.other?.id)?.last_seen_at;
  const elapsed = last ? Math.max(0, Date.now() - Date.parse(last)) : Infinity;
  const online = elapsed < 120000;
  const relative = Number.isFinite(elapsed)
    ? new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(
        -Math.floor(
          elapsed / (elapsed < 3600000 ? 60000 : elapsed < 86400000 ? 3600000 : 86400000),
        ),
        elapsed < 3600000 ? "minute" : elapsed < 86400000 ? "hour" : "day",
      )
    : "";
  const subtitle =
    chat.type === "self"
      ? say("Message yourself", "Envíate un mensaje")
      : chat.type === "community_chat"
        ? chat.communityName
        : chat.type === "group"
          ? `${chat.members.length} ${say("members", "miembros")}`
          : isBlockedByOther
            ? say("You can’t message this user", "No puedes enviarle mensajes")
            : isBlocked
              ? say("Messaging disabled", "Mensajes desactivados")
              : online
                ? say("Online", "En línea")
                : last
                  ? `${say("Last seen", "Última conexión")} ${relative}`
                  : say("Offline", "Desconectado");
  const name = chat.type === "self" ? say("You", "Tú") : chat.name;
  const avatarRef = useRef<HTMLSpanElement>(null);
  const menuWasOpenRef = useRef(false);
  const avatarPath = chat.type === "direct" ? (chat.other?.avatar_url ?? null) : chat.avatar;
  const openInfo = () => {
    if (chat.type === "direct") {
      if (chat.otherUserId) ui.open(chat.id, { kind: "contact", userId: chat.otherUserId });
      return;
    }
    if (chat.type === "self") return;
    void router.navigate({
      href:
        chat.type === "community_chat"
          ? `/communities/${chat.communityId}/info`
          : `/chats/${chat.id}/info`,
    });
  };
  const handleHeaderClick = (event: MouseEvent<HTMLElement>) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest('button, a, input, select, textarea, [role="button"]')) return;
    if (chat.type === "self") return;
    if (menuWasOpenRef.current || (ui.chatId === chat.id && ui.modal?.kind === "menu")) {
      menuWasOpenRef.current = false;
      return;
    }
    openInfo();
  };
  const callEligibility = getCallEligibility({
    ...chat,
    isBlocked: Boolean(isBlocked || isBlockedByOther || chat.isBlocked),
  });
  const showCallTrigger = (chat.type === "direct" || chat.type === "group") && !chat.channelMode;
  const needsCallPicker = chat.type === "group" && chat.members.length > GROUP_RING_ALL_LIMIT;
  const callLabel = callEligibility.eligible
    ? chat.type === "group"
      ? say("Start group call", "Iniciar llamada grupal")
      : say("Start voice call", "Iniciar llamada de voz")
    : callEligibility.reason === "blocked"
      ? say("Unblock this contact to call", "Desbloquea a este contacto para llamar")
      : say("Accept the chat request first", "Acepta la solicitud del chat primero");
  const identity = (
    <>
      {(chat.type === "group" || chat.type === "community_chat") && !chat.avatar ? (
        <span className="group-avatar-placeholder small">
          <Users size={22} />
        </span>
      ) : (
        <span ref={avatarRef} className="conversation-avatar-source">
          <Avatar
            profile={
              chat.type === "direct"
                ? (chat.other ?? {})
                : { id: chat.id, display_name: name, avatar_url: chat.avatar }
            }
            size="small"
          />
        </span>
      )}
      <span>
        <span className="chat-title-row">
          <strong className="chat-title">
            <span>{name}</span>
            {chat.own?.pinned_at && <Pin size={14} aria-label={say("Pinned", "Fijado")} />}
          </strong>
          {isBlocked && (
            <span className="blocked-status-pill" data-slot="blocked-header-badge">
              <Ban size={11} aria-hidden="true" />
              <span>
                {isBlockedByOther ? say("Blocked you", "Te bloqueó") : say("Blocked", "Bloqueado")}
              </span>
            </span>
          )}
        </span>
        <small>
          {online && chat.type === "direct" && !isBlocked && !isBlockedByOther && (
            <i className="presence-dot" />
          )}
          {subtitle}
        </small>
      </span>
    </>
  );
  return (
    <>
      <ConversationHeaderSurface
        className={isBlocked ? "is-blocked" : undefined}
        data-blocked={isBlocked ? "true" : undefined}
        data-clickable={chat.type !== "self" ? "true" : undefined}
        onPointerDownCapture={() => {
          menuWasOpenRef.current = ui.chatId === chat.id && ui.modal?.kind === "menu";
        }}
        onClick={handleHeaderClick}
      >
        {chat.type === "community_chat" && chat.communityId ? (
          <BackButton
            href={`/communities/${chat.communityId}`}
            label={say("Back to community", "Volver a la comunidad")}
            className="conversation-back [.chat-workspace_&]:lg:hidden"
          />
        ) : (
          <BackButton
            href="/chats"
            label={say("Back to chats", "Volver a chats")}
            className="conversation-back [.chat-workspace_&]:lg:hidden"
          />
        )}
        <div className="conversation-identity-shell">
          {chat.type === "self" ? (
            <div className="conversation-identity">{identity}</div>
          ) : (
            <button type="button" className="conversation-identity" onClick={openInfo}>
              {identity}
            </button>
          )}
          {avatarPath && (
            <AvatarViewerOverlay
              profile={{
                id: chat.type === "direct" ? chat.otherUserId : chat.id,
                avatar_url: avatarPath,
              }}
              name={name}
              sourceRef={avatarRef}
              className="conversation-avatar-view-overlay"
            />
          )}
        </div>
        <div className="conversation-actions">
          <button
            type="button"
            className="message-icon conversation-search-trigger"
            aria-label={say("Search messages", "Buscar mensajes")}
            onClick={onSearch}
          >
            <Search size={20} />
          </button>
          {showCallTrigger && (
            <button
              type="button"
              className="message-icon conversation-call-trigger"
              aria-label={callLabel}
              title={callLabel}
              disabled={!callEligibility.eligible || callPending}
              onClick={() => {
                if (!callEligibility.eligible) return;
                if (needsCallPicker) {
                  setPickerOpen(true);
                  return;
                }
                startVoiceCall(chat.id);
              }}
            >
              <Phone size={20} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="message-icon"
            aria-label={say("Chat options", "Opciones del chat")}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onPointerDown={menuOpen ? (event) => event.stopPropagation() : undefined}
            onClick={(e) => {
              if (menuOpen) {
                ui.close();
                return;
              }
              const rect = e.currentTarget.getBoundingClientRect();
              ui.open(chat.id, { kind: "menu", x: rect.right - 240, y: rect.bottom + 4 });
            }}
          >
            <MoreVertical size={20} />
          </button>
        </div>
      </ConversationHeaderSurface>
      <CallMemberPicker
        open={pickerOpen}
        chatName={chat.name}
        members={chat.members}
        selfId={user?.id ?? ""}
        busy={callPending}
        onClose={() => setPickerOpen(false)}
        onStart={(memberIds) => {
          setPickerOpen(false);
          startVoiceCall(chat.id, { memberIds });
        }}
      />
    </>
  );
}
