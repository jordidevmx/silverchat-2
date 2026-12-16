import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "@tanstack/react-router";
import { ArrowLeft, Users } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { useI18n } from "@/app/providers/i18n-provider";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { CardSurface } from "@/components/ui/settings-row";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/auth-provider";
import { cn } from "@/lib/utils";
import {
  fetchGroupInviteAvatarUrl,
  fetchGroupInvitePreview,
  joinGroupViaInvite,
} from "../lib/groupInvite";
import { classifyJoinGroupInviteError, type JoinGroupInviteFailure } from "../lib/parsers";

const ACTION_CLASS = "w-full duration-[var(--duration-fast)] sm:w-auto";
const GROUP_AVATAR_CLASS = "size-24 text-2xl text-neon";
const GROUP_AVATAR_FALLBACK = <Users className="size-10" aria-hidden="true" />;

function GroupInviteAvatar({
  hasAvatar,
  avatarUrl,
  loading,
}: {
  hasAvatar: boolean;
  avatarUrl?: string;
  loading: boolean;
}) {
  return (
    <div data-slot="group-invite-avatar" className="flex justify-center">
      {hasAvatar && loading ? (
        <Skeleton className="size-24 rounded-full" />
      ) : (
        <Avatar
          src={hasAvatar ? avatarUrl : undefined}
          initials=""
          size="xl"
          fallback={GROUP_AVATAR_FALLBACK}
          className={GROUP_AVATAR_CLASS}
        />
      )}
    </div>
  );
}

function GroupInviteDescription({ text }: { text: string }) {
  const { t } = useI18n();
  const id = useId();
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || expanded) return;
    const measure = () => setOverflowing(element.scrollHeight > element.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [expanded]);

  return (
    <div className="flex min-w-0 max-w-full flex-col items-center gap-1.5">
      <p
        id={id}
        ref={ref}
        data-slot="group-invite-description"
        className={cn(
          "min-w-0 max-w-full whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]",
          !expanded && "line-clamp-3 lg:line-clamp-2",
        )}
      >
        {text}
      </p>
      {overflowing && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((value) => !value)}
          className="rounded-sm text-sm font-semibold text-neon underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {expanded ? t("Show less") : t("Show more")}
        </button>
      )}
    </div>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  const { t } = useI18n();
  return (
    <Button type="button" variant="outline" onClick={onClick} className={ACTION_CLASS}>
      <ArrowLeft aria-hidden="true" />
      {t("Back to chats")}
    </Button>
  );
}

function LoadingState({ onBack }: { onBack: () => void }) {
  const { t } = useI18n();
  return (
    <>
      <div role="status" aria-live="polite" className="flex flex-col items-center gap-3">
        <Skeleton className="size-24 rounded-full" />
        <span className="sr-only">{t("Loading group invitation…")}</span>
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-6 w-56 max-w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-4/5" />
      </div>
      <div className="flex flex-col gap-3 border-t border-border/60 pt-4">
        <Skeleton className="mx-auto h-4 w-4/5" />
        <BackButton onClick={onBack} />
      </div>
    </>
  );
}

function InvalidState({ onBack }: { onBack: () => void }) {
  const { t } = useI18n();
  return (
    <>
      <div className="flex flex-col items-center gap-3">
        <span className="grid size-16 place-items-center rounded-full bg-muted text-muted-foreground">
          <Users className="size-7" aria-hidden="true" />
        </span>
        <h1 className="break-words text-xl font-semibold leading-tight">{t("Group invitation")}</h1>
        <p role="alert" className="break-words text-sm text-destructive">
          {t("This invite link is invalid or has been revoked.")}
        </p>
      </div>
      <div className="border-t border-border/60 pt-4">
        <BackButton onClick={onBack} />
      </div>
    </>
  );
}

function PreviewErrorState({ onRetry, onBack }: { onRetry: () => void; onBack: () => void }) {
  const { t } = useI18n();
  return (
    <>
      <div className="flex flex-col items-center gap-3">
        <span className="grid size-16 place-items-center rounded-full bg-muted text-muted-foreground">
          <Users className="size-7" aria-hidden="true" />
        </span>
        <h1 className="break-words text-xl font-semibold leading-tight">{t("Group invitation")}</h1>
        <p role="alert" className="break-words text-sm text-destructive">
          {t("Could not load the group invitation.")}
        </p>
      </div>
      <div className="flex flex-col gap-2 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <BackButton onClick={onBack} />
        <Button type="button" onClick={onRetry} className={ACTION_CLASS}>
          {t("Try again")}
        </Button>
      </div>
    </>
  );
}

export function GroupInvitePage() {
  const { token } = useParams({ strict: false }) as { token?: string };
  const router = useRouter();
  const { user } = useAuth();
  const cache = useQueryClient();
  const { t } = useI18n();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<JoinGroupInviteFailure | null>(null);
  const hasToken = Boolean(token);

  const previewQuery = useQuery({
    queryKey: ["group-invite-preview", token ?? ""],
    enabled: hasToken,
    queryFn: () => fetchGroupInvitePreview(token ?? ""),
    retry: false,
  });
  const preview = hasToken ? (previewQuery.data ?? null) : null;

  const avatarQuery = useQuery({
    queryKey: ["group-invite-avatar", token ?? ""],
    enabled: hasToken && preview?.hasAvatar === true,
    queryFn: () => fetchGroupInviteAvatarUrl(token ?? ""),
    retry: false,
  });

  const joinMutation = useMutation({
    mutationFn: () => joinGroupViaInvite(token ?? ""),
    onSuccess: (outcome) => {
      setJoinError(null);
      if (user?.id) {
        void cache.invalidateQueries({ queryKey: ["chats", user.id] });
      }
      if (outcome.type === "pending_approval") {
        setStatusMessage("Join request sent. An admin will review your request.");
        return;
      }
      if (outcome.type === "joined") {
        void router.navigate({ href: `/chats/${outcome.chatId}` });
        return;
      }
      setStatusMessage("Group invite processed.");
    },
    onError: (error) => {
      setJoinError(classifyJoinGroupInviteError(error));
    },
  });
  let joinErrorText: string | null = null;
  if (joinError?.kind === "invalid") {
    joinErrorText = t("This invite link is invalid or has been revoked.");
  } else if (joinError?.code === "full") {
    joinErrorText = t("This group is full.");
  } else if (joinError?.code === "blocked") {
    joinErrorText = t("You can't join this group because a member has blocked you.");
  } else if (joinError?.code === "unavailable") {
    joinErrorText = t("This group is no longer available.");
  } else if (joinError?.code === "mfa") {
    joinErrorText = t("Verify two-factor authentication first.");
  } else if (joinError) {
    joinErrorText = t("Could not join the group. Try again.");
  }
  const joinInvalidated = joinError?.kind === "invalid";

  const onBack = () => void router.navigate({ href: "/chats" });
  const loading = hasToken && previewQuery.isPending;
  const invalid = !hasToken || (!loading && !previewQuery.isError && preview === null);

  return (
    <main id="main" className="chats-page flex min-h-dvh items-center justify-center px-4 py-6">
      <CardSurface className="flex w-full min-w-0 max-w-md flex-col gap-4 p-6 text-center">
        {loading ? (
          <LoadingState onBack={onBack} />
        ) : invalid ? (
          <InvalidState onBack={onBack} />
        ) : previewQuery.isError ? (
          <PreviewErrorState onRetry={() => void previewQuery.refetch()} onBack={onBack} />
        ) : preview ? (
          <>
            <div className="flex min-w-0 flex-col items-center gap-3">
              <GroupInviteAvatar
                hasAvatar={preview.hasAvatar}
                avatarUrl={avatarQuery.data}
                loading={avatarQuery.isPending}
              />
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("Group invitation")}
              </p>
              <h1 className="max-w-full break-words text-xl font-semibold leading-tight">
                {preview.name}
              </h1>
              {preview.description && (
                <GroupInviteDescription key={preview.description} text={preview.description} />
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-3 border-t border-border/60 pt-4">
              <p className="text-balance text-sm leading-relaxed text-muted-foreground">
                {t("Join this SilverChat group using the invite link.")}
              </p>
              {statusMessage && (
                <p role="status" className="rounded-md bg-muted px-3 py-2 text-sm text-foreground">
                  {t(statusMessage)}
                </p>
              )}
              {joinErrorText && (
                <p role="alert" className="break-words text-sm text-destructive">
                  {joinErrorText}
                </p>
              )}
              <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
                <BackButton onClick={onBack} />
                {!statusMessage && !joinInvalidated && (
                  <Button
                    type="button"
                    disabled={joinMutation.isPending}
                    onClick={() => {
                      setJoinError(null);
                      joinMutation.mutate();
                    }}
                    className={ACTION_CLASS}
                  >
                    {joinMutation.isPending ? t("Joining…") : t("Join group")}
                  </Button>
                )}
              </div>
            </div>
          </>
        ) : null}
      </CardSurface>
    </main>
  );
}
