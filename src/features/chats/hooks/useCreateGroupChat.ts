import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useI18n } from "@/app/providers/i18n-provider";
import { saveGroupAvatar } from "@/features/chat-settings/lib/groupAvatar";
import { useChatUIStore } from "@/features/chat-settings/stores/uiStore";
import type { GroupPermissions } from "@/features/roles/types";
import { localize } from "@/i18n";
import { useAuth } from "@/lib/auth-provider";
import type { Language } from "@/lib/language";
import { supabase } from "@/lib/supabase";

export interface CreateGroupChatInput {
  name: string;
  memberIds: string[];
  avatarFile?: File | null;
  permissions?: Partial<GroupPermissions>;
}

export function validateGroupChatInput(
  name: string,
  memberIds: string[],
  currentUserId?: string,
  language: Language = "en",
):
  | { valid: true; trimmedName: string; uniqueMemberIds: string[] }
  | { valid: false; error: string } {
  const trimmedName = name.trim();

  if (trimmedName.length < 1) {
    return {
      valid: false,
      error: localize(language, "Group name is required", "El nombre del grupo es obligatorio"),
    };
  }

  if (trimmedName.length > 100) {
    return {
      valid: false,
      error: localize(
        language,
        "Group name must be between 1 and 100 characters",
        "El nombre del grupo debe tener entre 1 y 100 caracteres",
      ),
    };
  }

  const uniqueMemberIds = [
    ...new Set(memberIds.filter((id) => Boolean(id) && id !== currentUserId)),
  ];

  if (uniqueMemberIds.length < 1) {
    return {
      valid: false,
      error: localize(
        language,
        "Select at least 1 member to create a group",
        "Selecciona al menos 1 miembro para crear el grupo",
      ),
    };
  }

  if (uniqueMemberIds.length > 100) {
    return {
      valid: false,
      error: localize(
        language,
        "You can select up to 100 members",
        "Puedes seleccionar hasta 100 miembros",
      ),
    };
  }

  return {
    valid: true,
    trimmedName,
    uniqueMemberIds,
  };
}

export function formatGroupChatError(error: unknown, language: Language = "en"): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error !== null && "message" in error
        ? String((error as { message: unknown }).message)
        : String(error ?? "");

  if (/blocked/i.test(raw)) {
    return localize(
      language,
      "You can't add a blocked user to the group",
      "No puedes añadir a un usuario bloqueado al grupo",
    );
  }

  if (/group name/i.test(raw)) {
    return localize(language, "Group name is required", "El nombre del grupo es obligatorio");
  }

  if (/1 to 255|select at least|member/i.test(raw)) {
    return localize(
      language,
      "Select at least 1 member to create a group",
      "Selecciona al menos 1 miembro para crear el grupo",
    );
  }

  return (
    raw ||
    localize(
      language,
      "Could not create group. Please try again.",
      "No se pudo crear el grupo. Inténtalo de nuevo.",
    )
  );
}

export function useCreateGroupChat() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { user } = useAuth();
  const { language } = useI18n();
  const notify = useChatUIStore((s) => s.notify);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async (input: CreateGroupChatInput): Promise<string> => {
      const validation = validateGroupChatInput(input.name, input.memberIds, user?.id, language);
      if (!validation.valid) {
        throw new Error(validation.error);
      }

      const { data, error } = await supabase.rpc("create_group_chat", {
        p_name: validation.trimmedName,
        p_member_ids: validation.uniqueMemberIds,
        p_only_admins_can_add_members: input.permissions?.onlyAdminsCanAddMembers ?? false,
        p_only_admins_can_share_link: input.permissions?.onlyAdminsCanShareLink ?? false,
        p_only_admins_can_send: input.permissions?.onlyAdminsCanSend ?? false,
        p_only_admins_can_edit_info: input.permissions?.onlyAdminsCanEditInfo ?? false,
        p_require_admin_approval: input.permissions?.requireAdminApproval ?? false,
      });

      if (error) throw error;
      if (!data) throw new Error("No group chat ID returned");

      if (input.avatarFile && user?.id) {
        try {
          await saveGroupAvatar(
            data,
            user.id,
            input.avatarFile,
            null,
            async ({ avatar_url }) => {
              const r = await supabase.rpc("update_group_info", {
                p_chat_id: data,
                p_avatar_url: avatar_url,
              });
              if (r.error) throw r.error;
            },
            "group",
          );
        } catch {
          notify(
            localize(
              language,
              "Group created, but photo upload failed. You can set it in Group info.",
              "Grupo creado, pero no se pudo subir la foto. Puedes cambiarla en la información del grupo.",
            ),
          );
        }
      }
      return data;
    },
    onMutate: () => {
      setErrorMessage(null);
    },
    onSuccess: async (chatId) => {
      void queryClient.invalidateQueries({ queryKey: ["chats"] });
      await router.navigate({ href: `/chats/${chatId}` });
    },
    onError: (err) => {
      const message = formatGroupChatError(err, language);
      setErrorMessage(message);
      notify(message);
    },
  });

  return {
    ...mutation,
    errorMessage,
    clearError: () => setErrorMessage(null),
  };
}
