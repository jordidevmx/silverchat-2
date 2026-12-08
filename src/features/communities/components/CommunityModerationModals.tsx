import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRightLeft,
  Ban,
  History,
  Megaphone,
  Shield,
  UserMinus,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useId, useState } from "react";
import { useI18n } from "@/app/providers/i18n-provider";
import { Button } from "@/components/ui/button";
import { Modal } from "@/features/auth/components";
import { useMessageText } from "@/features/messages/i18n";
import { parseCustomSilenceMinutes } from "@/features/novedades/lib/channelInvitations";
import {
  canExpelTarget,
  canManageCommunityAdmins,
  canManageCommunityModerators,
  canSilenceTarget,
  canTransferCommunityOwnership,
  canUnbanCommunityMember,
  getRoleLabel,
  isSilenced,
  resolveCommunityRole,
} from "@/features/roles/lib/permissions";
import type { CommunityRole } from "@/features/roles/types";
import { Avatar, QueryState } from "@/features/settings/components/shared";
import { localize } from "@/i18n";
import { useAuth } from "@/lib/auth-provider";
import { supabase } from "@/lib/supabase";
import { useCommunityMembers } from "../hooks/useCommunityMembers";
import { refreshCommunities } from "../lib/cache";
import { communityApi } from "../lib/communityApi";
import type { Community } from "../types";

const SILENCE_PRESETS = [
  { id: "10m", label: "10 minutes", es: "10 minutos", ms: 10 * 60_000 },
  { id: "1h", label: "1 hour", es: "1 hora", ms: 60 * 60_000 },
  { id: "24h", label: "24 hours", es: "24 horas", ms: 24 * 60 * 60_000 },
  { id: "7d", label: "7 days", es: "7 días", ms: 7 * 24 * 60 * 60_000 },
  { id: "custom", label: "Custom duration", es: "Duración personalizada", ms: 0 },
] as const;

const AUDIT_ACTION_LABELS: Record<string, { en: string; es: string }> = {
  ownership_succession: { en: "Ownership succession", es: "Sucesión de propiedad" },
  ownership_transferred: { en: "Ownership transferred", es: "Propiedad transferida" },
  chat_write_policy_updated: {
    en: "Chat write policy updated",
    es: "Política de escritura del chat actualizada",
  },
  announcement_writer_granted: {
    en: "Announcement writer granted",
    es: "Permiso de avisos concedido",
  },
  announcement_writer_revoked: {
    en: "Announcement writer revoked",
    es: "Permiso de avisos revocado",
  },
  admin_appointed: { en: "Admin appointed", es: "Administrador nombrado" },
  admin_removed: { en: "Admin removed", es: "Administrador eliminado" },
  moderator_appointed: { en: "Moderator appointed", es: "Moderador nombrado" },
  moderator_removed: { en: "Moderator removed", es: "Moderador eliminado" },
  member_silenced: { en: "Member silenced", es: "Miembro silenciado" },
  member_unsilenced: { en: "Member unsilenced", es: "Silencio levantado" },
  member_expelled: { en: "Member expelled", es: "Miembro expulsado" },
  member_unbanned: { en: "Member unbanned", es: "Bloqueo retirado" },
  message_deleted_by_staff: {
    en: "Message deleted by staff",
    es: "Mensaje eliminado por el equipo",
  },
};

function auditActionLabel(action: string, say: (en: string, es: string) => string): string {
  const copy = AUDIT_ACTION_LABELS[action];
  if (copy) return say(copy.en, copy.es);
  const humanized = action.replaceAll("_", " ");
  return humanized.charAt(0).toUpperCase() + humanized.slice(1);
}

export function CommunityMembersModerationModal({
  community,
  onClose,
}: {
  community: Community;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const { say, language } = useMessageText();
  const { t } = useI18n();
  const cache = useQueryClient();
  const membersQuery = useCommunityMembers(community.id);
  const api = communityApi(supabase);
  const durationId = useId();
  const customDurationId = useId();
  const [error, setError] = useState("");
  const [silenceTarget, setSilenceTarget] = useState<{ id: string; name: string } | null>(null);
  const [durationPreset, setDurationPreset] = useState<string>(SILENCE_PRESETS[0].id);
  const [customMinutes, setCustomMinutes] = useState("30");
  const [reason, setReason] = useState("");
  const resolvedSilenceMs =
    durationPreset === "custom"
      ? parseCustomSilenceMinutes(customMinutes)
      : (SILENCE_PRESETS.find((d) => d.id === durationPreset)?.ms ?? null);
  const [expelTarget, setExpelTarget] = useState<{ id: string; name: string } | null>(null);
  const [expelReason, setExpelReason] = useState("");
  const [deleteMessages, setDeleteMessages] = useState(false);

  const actorRole: CommunityRole = resolveCommunityRole(
    community.role,
    user?.id,
    community.owner_id,
  );
  const manageAdmins = canManageCommunityAdmins(actorRole);
  const manageMods = canManageCommunityModerators(actorRole);

  const writersQuery = useQuery({
    queryKey: ["community-announcement-writers", user?.id, community.id],
    enabled: Boolean(user && manageMods),
    queryFn: async () => {
      const r = await supabase
        .from("community_announcement_writers")
        .select("user_id")
        .eq("community_id", community.id);
      if (r.error) throw r.error;
      return new Set((r.data ?? []).map((row) => row.user_id));
    },
  });

  const invalidateAll = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["community-members", user?.id, community.id] }),
      cache.invalidateQueries({
        queryKey: ["community-announcement-writers", user?.id, community.id],
      }),
      cache.invalidateQueries({ queryKey: ["community-audit-logs", user?.id, community.id] }),
      cache.invalidateQueries({ queryKey: ["community-bans", user?.id, community.id] }),
      refreshCommunities(cache, user?.id ?? ""),
    ]);
  };

  const runAction = useMutation({
    mutationFn: async (fn: () => Promise<unknown>) => fn(),
    onSuccess: async () => {
      setError("");
      setSilenceTarget(null);
      setExpelTarget(null);
      setReason("");
      setExpelReason("");
      setDeleteMessages(false);
      await invalidateAll();
    },
    onError: (err) =>
      setError(err instanceof Error ? err.message : say("Action failed", "La acción falló")),
  });

  const members = membersQuery.data ?? [];
  const writers = writersQuery.data ?? new Set<string>();

  return (
    <Modal title={say("Community members", "Miembros de la comunidad")} onClose={onClose}>
      <div className="flex max-h-[75dvh] flex-col gap-3 overflow-y-auto">
        <QueryState
          loading={membersQuery.isPending}
          error={membersQuery.error}
          retry={() => void membersQuery.refetch()}
        />
        <ul className="flex flex-col gap-2">
          {members.map((m) => {
            const targetRole = resolveCommunityRole(m.role, m.user_id, community.owner_id);
            const silenced = isSilenced(m.silenced_until);
            const name = m.profile?.display_name ?? say("Member", "Miembro");
            const isSelf = m.user_id === user?.id;
            return (
              <li
                key={m.user_id}
                className="flex flex-col gap-2 rounded-lg border border-border/60 p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Avatar profile={m.profile ?? { id: m.user_id }} size="small" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        @{m.profile?.username ?? "—"} · {getRoleLabel(targetRole, say)}
                        {silenced ? ` · ${say("Silenced", "Silenciado")}` : ""}
                        {targetRole === "moderator" && writers.has(m.user_id)
                          ? ` · ${say("Announcements", "Avisos")}`
                          : ""}
                      </p>
                    </div>
                  </div>
                </div>
                {!isSelf && (
                  <div className="flex flex-wrap gap-1.5">
                    {manageAdmins && targetRole === "member" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={runAction.isPending}
                        onClick={() =>
                          runAction.mutate(() => api.member(community.id, m.user_id, "promote"))
                        }
                      >
                        {say("Promote admin", "Promover a administrador")}
                      </Button>
                    )}
                    {manageAdmins && actorRole === "owner" && targetRole === "admin" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={runAction.isPending}
                        onClick={() =>
                          runAction.mutate(() => api.member(community.id, m.user_id, "demote"))
                        }
                      >
                        {say("Demote admin", "Quitar administrador")}
                      </Button>
                    )}
                    {manageMods && targetRole === "member" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={runAction.isPending}
                        onClick={() =>
                          runAction.mutate(() => api.appointModerator(community.id, m.user_id))
                        }
                      >
                        <Shield size={14} />
                        {say("Make moderator", "Hacer moderador")}
                      </Button>
                    )}
                    {manageMods && targetRole === "moderator" && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={runAction.isPending}
                          onClick={() =>
                            runAction.mutate(() =>
                              api.setAnnouncementWriter(
                                community.id,
                                m.user_id,
                                !writers.has(m.user_id),
                              ),
                            )
                          }
                        >
                          <Megaphone size={14} />
                          {writers.has(m.user_id)
                            ? say("Revoke announcements", "Revocar avisos")
                            : say("Allow announcements", "Permitir avisos")}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={runAction.isPending}
                          onClick={() =>
                            runAction.mutate(() => api.removeModerator(community.id, m.user_id))
                          }
                        >
                          {say("Remove moderator", "Quitar moderador")}
                        </Button>
                      </>
                    )}
                    {canSilenceTarget(actorRole, targetRole) &&
                      (silenced ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={runAction.isPending}
                          onClick={() =>
                            runAction.mutate(() => api.unsilenceMember(community.id, m.user_id))
                          }
                        >
                          <Volume2 size={14} />
                          {say("Lift silence", "Levantar silencio")}
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={runAction.isPending}
                          onClick={() => setSilenceTarget({ id: m.user_id, name })}
                        >
                          <VolumeX size={14} />
                          {say("Silence", "Silenciar")}
                        </Button>
                      ))}
                    {canExpelTarget(actorRole, targetRole) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={runAction.isPending}
                        onClick={() => {
                          setDeleteMessages(false);
                          setExpelReason("");
                          setExpelTarget({ id: m.user_id, name });
                        }}
                      >
                        <UserMinus size={14} />
                        {say("Expel", "Expulsar")}
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {silenceTarget && (
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-3">
            <h3 className="text-sm font-semibold">
              {localize(language, "Silence {name}", "Silenciar a {name}", {
                name: silenceTarget.name,
              })}
            </h3>
            <label htmlFor={durationId} className="text-xs font-medium">
              {say("Duration", "Duración")}
            </label>
            <select
              id={durationId}
              className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
              value={durationPreset}
              onChange={(e) => setDurationPreset(e.target.value)}
            >
              {SILENCE_PRESETS.map((d) => (
                <option key={d.id} value={d.id}>
                  {say(d.label, d.es)}
                </option>
              ))}
            </select>
            {durationPreset === "custom" && (
              <>
                <label htmlFor={customDurationId} className="text-xs font-medium">
                  {say("Custom duration (minutes)", "Duración personalizada (minutos)")}
                </label>
                <input
                  id={customDurationId}
                  type="number"
                  min={1}
                  max={43200}
                  step={1}
                  className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                />
              </>
            )}
            <label className="text-xs font-medium">
              {say("Reason (optional)", "Motivo (opcional)")}
              <input
                className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                disabled={runAction.isPending || resolvedSilenceMs === null}
                onClick={() => {
                  if (resolvedSilenceMs === null) return;
                  runAction.mutate(() =>
                    api.silenceMember(
                      community.id,
                      silenceTarget.id,
                      new Date(Date.now() + resolvedSilenceMs).toISOString(),
                      reason.trim() || undefined,
                    ),
                  );
                }}
              >
                {say("Confirm silence", "Confirmar silencio")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={runAction.isPending}
                onClick={() => setSilenceTarget(null)}
              >
                {say("Cancel", "Cancelar")}
              </Button>
            </div>
          </div>
        )}

        {expelTarget && (
          <div className="flex flex-col gap-2 rounded-lg border border-destructive/50 bg-destructive/5 p-3">
            <h3 className="text-sm font-semibold">
              {localize(language, "Expel & block {name}?", "¿Expulsar y bloquear a {name}?", {
                name: expelTarget.name,
              })}
            </h3>
            <p className="text-xs text-muted-foreground">
              {say(
                "The member is removed from all community chats and blocked from rejoining until unbanned.",
                "El miembro se elimina de todos los chats de la comunidad y no puede volver a unirse hasta que se le quite el bloqueo.",
              )}
            </p>
            <label className="text-xs font-medium">
              {say("Reason (optional)", "Motivo (opcional)")}
              <input
                className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
                maxLength={500}
                value={expelReason}
                onChange={(e) => setExpelReason(e.target.value)}
              />
            </label>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={deleteMessages}
                onChange={(e) => setDeleteMessages(e.target.checked)}
              />
              {say(
                "Also delete member's recent messages across community chats",
                "Eliminar también los mensajes recientes del miembro en los chats de la comunidad",
              )}
            </label>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={runAction.isPending}
                onClick={() =>
                  runAction.mutate(() =>
                    api.expelMember(
                      community.id,
                      expelTarget.id,
                      expelReason.trim() || undefined,
                      deleteMessages,
                    ),
                  )
                }
              >
                {say("Confirm expulsion", "Confirmar expulsión")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={runAction.isPending}
                onClick={() => setExpelTarget(null)}
              >
                {say("Cancel", "Cancelar")}
              </Button>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {t(error)}
          </p>
        )}
        <div className="modal-actions">
          <Button type="button" variant="outline" onClick={onClose}>
            {say("Close", "Cerrar")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function CommunityBansModal({
  community,
  onClose,
}: {
  community: Community;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const { say } = useMessageText();
  const cache = useQueryClient();
  const api = communityApi(supabase);
  const actorRole = resolveCommunityRole(community.role, user?.id, community.owner_id);
  const canUnban = canUnbanCommunityMember(actorRole);

  const bansQuery = useQuery({
    queryKey: ["community-bans", user?.id, community.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const r = await supabase
        .from("community_bans")
        .select("*")
        .eq("community_id", community.id)
        .order("banned_at", { ascending: false });
      if (r.error) throw r.error;
      const rows = r.data ?? [];
      if (!rows.length) return [];
      const profiles = await supabase
        .rpc("read_profiles_visible", { p_ids: rows.map((b) => b.user_id) })
        .select("id, display_name, username, avatar_url")
        .in(
          "id",
          rows.map((b) => b.user_id),
        );
      const byId = new Map((profiles.data ?? []).map((p) => [p.id, p]));
      return rows.map((b) => ({ ...b, profile: byId.get(b.user_id) }));
    },
  });

  const unbanMutation = useMutation({
    mutationFn: (targetId: string) => api.unbanMember(community.id, targetId),
    onSuccess: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["community-bans", user?.id, community.id] }),
        cache.invalidateQueries({ queryKey: ["community-audit-logs", user?.id, community.id] }),
      ]);
    },
  });

  return (
    <Modal
      title={say("Blocked community users", "Usuarios bloqueados de la comunidad")}
      onClose={onClose}
    >
      <div className="flex max-h-[70dvh] flex-col gap-3 overflow-y-auto">
        <QueryState
          loading={bansQuery.isPending}
          error={bansQuery.error}
          retry={() => void bansQuery.refetch()}
        />
        {!canUnban && (
          <p className="text-xs text-muted-foreground">
            {say(
              "Moderators have read-only access. Only owners or admins can permit re-entry.",
              "Los moderadores solo pueden consultar. Solo los propietarios o administradores pueden permitir la reincorporación.",
            )}
          </p>
        )}
        {bansQuery.isSuccess && bansQuery.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {say("No blocked users.", "No hay usuarios bloqueados.")}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {(bansQuery.data ?? []).map((ban) => (
              <li
                key={ban.user_id}
                className="flex items-center justify-between gap-2 rounded-lg border border-border/60 p-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {ban.profile?.display_name ?? ban.user_id.slice(0, 8)}
                  </p>
                  {ban.reason && (
                    <p className="truncate text-xs text-muted-foreground">
                      {say("Reason", "Motivo")}: {ban.reason}
                    </p>
                  )}
                </div>
                {canUnban && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={unbanMutation.isPending}
                    onClick={() => unbanMutation.mutate(ban.user_id)}
                  >
                    <Ban size={14} />
                    {say("Permit re-entry", "Permitir reincorporación")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="modal-actions">
          <Button type="button" variant="outline" onClick={onClose}>
            {say("Close", "Cerrar")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function CommunityAuditLogModal({
  community,
  onClose,
}: {
  community: Community;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const { say, language } = useMessageText();

  const logsQuery = useQuery({
    queryKey: ["community-audit-logs", user?.id, community.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const r = await supabase
        .from("community_audit_logs")
        .select("*")
        .eq("community_id", community.id)
        .order("created_at", { ascending: false })
        .limit(100);
      if (r.error) throw r.error;
      return r.data ?? [];
    },
  });

  return (
    <Modal title={say("Moderation audit log", "Registro de moderación")} onClose={onClose}>
      <div className="flex max-h-[70dvh] flex-col gap-3 overflow-y-auto">
        <QueryState
          loading={logsQuery.isPending}
          error={logsQuery.error}
          retry={() => void logsQuery.refetch()}
        />
        {logsQuery.isSuccess && logsQuery.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {say("No moderation events recorded yet.", "Todavía no hay eventos de moderación.")}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {(logsQuery.data ?? []).map((entry) => (
              <li
                key={entry.id}
                className="flex flex-col gap-0.5 rounded-lg border border-border/60 p-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2 font-medium">
                  <span className="flex items-center gap-1.5">
                    <History size={13} />
                    {auditActionLabel(entry.action_type, say)}
                  </span>
                  <span className="text-muted-foreground">
                    {new Date(entry.created_at).toLocaleString(language)}
                  </span>
                </div>
                {entry.reason && (
                  <p className="text-muted-foreground">
                    {say("Reason", "Motivo")}: {entry.reason}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="modal-actions">
          <Button type="button" variant="outline" onClick={onClose}>
            {say("Close", "Cerrar")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function TransferCommunityOwnershipModal({
  community,
  onClose,
}: {
  community: Community;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const { say } = useMessageText();
  const { t } = useI18n();
  const cache = useQueryClient();
  const membersQuery = useCommunityMembers(community.id);
  const api = communityApi(supabase);
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState("");

  const actorRole = resolveCommunityRole(community.role, user?.id, community.owner_id);
  const candidates = (membersQuery.data ?? []).filter((m) =>
    canTransferCommunityOwnership(actorRole, user?.id, m.user_id),
  );

  const transferMutation = useMutation({
    mutationFn: () => api.transferOwnership(community.id, selectedId),
    onSuccess: async () => {
      await Promise.all([
        refreshCommunities(cache, user?.id ?? ""),
        cache.invalidateQueries({ queryKey: ["community-members", user?.id, community.id] }),
        cache.invalidateQueries({ queryKey: ["community-audit-logs", user?.id, community.id] }),
      ]);
      onClose();
    },
    onError: (err) =>
      setError(
        err instanceof Error ? err.message : say("Transfer failed", "La transferencia falló"),
      ),
  });

  return (
    <Modal
      title={say("Transfer community ownership", "Transferir propiedad de la comunidad")}
      onClose={onClose}
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          {say(
            "Select any current member to become the new owner. Your role will become Admin.",
            "Selecciona a cualquier miembro actual para que sea el nuevo propietario. Tu rol pasará a ser Administrador.",
          )}
        </p>
        <QueryState
          loading={membersQuery.isPending}
          error={membersQuery.error}
          retry={() => void membersQuery.refetch()}
        />
        <select
          className="rounded-md border border-border bg-background px-2.5 py-2 text-sm"
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
        >
          <option value="">{say("Choose a member…", "Elige un miembro…")}</option>
          {candidates.map((m) => (
            <option key={m.user_id} value={m.user_id}>
              {m.profile?.display_name ?? m.user_id} (@{m.profile?.username ?? "—"}) ·{" "}
              {getRoleLabel(resolveCommunityRole(m.role, m.user_id, community.owner_id), say)}
            </option>
          ))}
        </select>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {t(error)}
          </p>
        )}
        <div className="modal-actions">
          <Button type="button" variant="outline" onClick={onClose}>
            {say("Cancel", "Cancelar")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={!selectedId || transferMutation.isPending}
            onClick={() => transferMutation.mutate()}
          >
            <ArrowRightLeft size={14} />
            {say("Confirm transfer", "Confirmar transferencia")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
