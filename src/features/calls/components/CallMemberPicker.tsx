import { Search, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { useI18n } from "@/app/providers/i18n-provider";
import { Avatar } from "@/components/ui/avatar";
import { Modal } from "@/components/ui/modal";
import type { Member } from "@/features/messages/types";
import { getInitials } from "@/lib/avatar";
import { useCallText } from "../i18n";
import { MAX_GROUP_SELECTION } from "../lib/groupCall";
import { formatParticipantCount } from "../lib/participantCount";

/** Ring-target picker for groups above the ring-all threshold. Reuses the
 * native dialog shell and the message member shape; no custom overlay. */
export function CallMemberPicker({
  open,
  chatName,
  members,
  selfId,
  busy,
  onClose,
  onStart,
}: {
  open: boolean;
  chatName: string;
  members: Member[];
  selfId: string;
  busy?: boolean;
  onClose: () => void;
  onStart: (memberIds: string[]) => void;
}) {
  const say = useCallText();
  const { language } = useI18n();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);

  const candidates = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return members
      .filter((member) => member.user_id !== selfId && member.profile)
      .filter((member) => {
        if (!normalized) return true;
        const profile = member.profile;
        return (
          (profile?.display_name ?? "").toLowerCase().includes(normalized) ||
          (profile?.username ?? "").toLowerCase().includes(normalized)
        );
      });
  }, [members, query, selfId]);

  const toggle = (id: string) => {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : current.length >= MAX_GROUP_SELECTION
          ? current
          : [...current, id],
    );
  };

  const canStart = selected.length >= 1 && selected.length <= MAX_GROUP_SELECTION && !busy;

  if (!open) return null;

  return (
    <Modal
      title={say("Choose who to call")}
      onClose={onClose}
      className="call-picker-modal"
      lightDismiss
    >
      <header className="call-picker-header">
        <span className="call-picker-kicker">
          <Users size={16} aria-hidden="true" />
          {chatName}
        </span>
        <h2 className="call-picker-title">{say("Choose who to call")}</h2>
        <p className="call-picker-hint">
          {formatParticipantCount(selected.length, language)} · {say("Up to 7")}
        </p>
      </header>

      <label className="call-picker-search">
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={say("Search members…")}
          aria-label={say("Search members…")}
        />
      </label>

      <ul className="call-picker-list">
        {candidates.map((member) => {
          const profile = member.profile;
          const id = member.user_id;
          const name =
            profile?.display_name?.trim() || profile?.username || say("Unavailable contact");
          const checked = selected.includes(id);
          return (
            <li key={id}>
              <label className="call-picker-row" data-selected={checked}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(id)}
                  className="call-picker-checkbox"
                />
                <Avatar
                  src={profile?.avatar_url ?? undefined}
                  initials={getInitials({
                    display_name: profile?.display_name ?? "",
                    username: profile?.username ?? "",
                  })}
                  size="sm"
                />
                <span className="call-picker-name">{name}</span>
              </label>
            </li>
          );
        })}
        {candidates.length === 0 && (
          <li className="call-picker-empty">{say("No members match your search.")}</li>
        )}
      </ul>

      <footer className="call-picker-footer">
        <button type="button" className="button secondary" onClick={onClose}>
          {say("Cancel")}
        </button>
        <button
          type="button"
          className="button primary"
          disabled={!canStart}
          onClick={() => onStart(selected)}
        >
          {say("Start call")}
        </button>
      </footer>
    </Modal>
  );
}
