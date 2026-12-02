# Graph Report - src  (2026-12-01)

## Corpus Check
- 482 files · ~157,787 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 17 file(s) not represented in the graph (top: .css 14, (none) 3)

## Summary
- 2003 nodes · 8754 edges · 81 communities (78 shown, 3 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 25 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `4fd7f9b4`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- useAction
- _authenticated.chats.$chatId.tsx
- useConversationController.ts
- auth.ts
- callState.ts
- media.ts
- computeChatDisplay.ts
- lib/auth-provider.tsx
- gif-core.ts
- ChatSettingsLayer.tsx
- useAuth
- ref_react
- outboxSync.ts
- CallEventCard.tsx
- router.tsx
- message-cache.ts
- clipboard-paste.tsx
- hooks.ts
- chat-background-provider.tsx
- ref_tanstack_react_router
- SharedFilesTab.tsx
- MessageBubble.tsx
- cn
- GroupSettingsScreen
- useStoryNavigation.ts
- messageKey
- CallProvider.tsx
- useComposerController.ts
- swipeToReply.ts
- App.tsx
- ref_lucide_react
- ref_tanstack_react_router
- components.tsx
- shared.tsx
- button.tsx
- settings-surfaces.tsx
- callStore.ts
- Modal
- toast.tsx
- chatActions.ts
- Avatar
- ChatLayout.tsx
- FloatingCallWindow.tsx
- MessageList.tsx
- ChannelInfoScreen.tsx
- useChatsPage.ts
- qr.ts
- SettingsPage
- ChannelHeader.tsx
- useMessageText
- InstallPwaButton.tsx
- useLiveKitRoom.ts
- toast.ts
- MediaPreviewModal.tsx
- ChatListItemSurface.tsx
- CommunityModerationModals.tsx
- useStartCall.ts
- permissions.ts
- useI18n
- auth-surfaces.tsx
- QueryState
- useCreateCommunityChatDialog.ts
- useChats
- EmojiPanel.tsx
- Formatters
- sheet.tsx
- _authenticated.chats.new-group.tsx
- chat-background-store.ts
- EditMessageModal.tsx
- AvatarPickerModal.tsx
- utils.ts
- useVoiceRecorder.ts
- callFormatter.ts
- BackButton
- vite-env.d.ts
- SettingsDialog
- theme-provider.tsx
- ChatContextMenu.tsx
- settings.devices.tsx
- useNotificationPreview.ts
- hover-card.tsx

## God Nodes (most connected - your core abstractions)
1. `useAuth()` - 253 edges
2. `useMessageText()` - 185 edges
3. `Button` - 177 edges
4. `useI18n()` - 111 edges
5. `cn()` - 97 edges
6. `supabase` - 95 edges
7. `Avatar()` - 75 edges
8. `QueryState()` - 70 edges
9. `useChatUIStore` - 47 edges
10. `Message` - 40 edges

## Surprising Connections (you probably didn't know these)
- `DialogFooter()` --calls--> `cn()`  [EXTRACTED]
  components/ui/dialog.tsx → lib/utils.ts
- `DialogHeader()` --calls--> `cn()`  [EXTRACTED]
  components/ui/dialog.tsx → lib/utils.ts
- `HoverCardContent` --calls--> `cn()`  [EXTRACTED]
  components/ui/hover-card.tsx → lib/utils.ts
- `PopoverContent` --calls--> `cn()`  [EXTRACTED]
  components/ui/popover.tsx → lib/utils.ts
- `Separator` --calls--> `cn()`  [EXTRACTED]
  components/ui/separator.tsx → lib/utils.ts

## Import Cycles
- None detected.

## Communities (81 total, 3 thin omitted)

### Community 0 - "useAction"
Cohesion: 0.16
Nodes (19): BlockUserModal(), invalidateBlockState(), blockUser(), unblockUser(), useAction(), useBlockedContacts(), useBlockUser(), usePublicProfile() (+11 more)

### Community 1 - "_authenticated.chats.$chatId.tsx"
Cohesion: 0.08
Nodes (43): useChatBackground(), ChatBackgroundHost(), ChatDoodlePattern(), ConversationShell(), ChatGrowthCard(), ChatGrowthHost(), useChatGrowthController(), buildChannelGrowthModel() (+35 more)

### Community 2 - "useConversationController.ts"
Cohesion: 0.10
Nodes (50): fetchCalls(), useCalls(), allRows(), chunks(), fetchChats(), ReactionPayload, useMessageRequests(), useRequestMutation() (+42 more)

### Community 3 - "auth.ts"
Cohesion: 0.05
Nodes (68): IOSInstallInstructions(), readDismissed(), NotificationPermissionPrompt(), persistDismissed(), readDismissed(), AuthState, Profile, RefreshBody (+60 more)

### Community 4 - "callState.ts"
Cohesion: 0.19
Nodes (20): useCallLifecycle(), acceptIncomingCall(), CallActionOutcome, CallWriteResult, declineIncomingCall(), hangupActiveCall(), updateCall(), CallDirection (+12 more)

### Community 5 - "media.ts"
Cohesion: 0.11
Nodes (37): SharedMediaTileSurface(), StoryCardSurface(), SharedMediaTab(), Tile(), ImageMessage(), VideoMessage(), MediaLightbox(), MediaSigningContext (+29 more)

### Community 6 - "computeChatDisplay.ts"
Cohesion: 0.23
Nodes (14): MessageType, computeChatDisplay(), mediaPreviewRules, resolveMessagePreview(), resolveOutboxPreview(), aggregateReactionSummary(), buildChatReactionSummary(), createReactionNotificationStore() (+6 more)

### Community 7 - "lib/auth-provider.tsx"
Cohesion: 0.19
Nodes (11): useSubmitReport(), buildReportPayload(), validReport(), ChannelInvitationsBanner(), viewedThisSession, refreshNovedades(), Story, StoryGroup (+3 more)

### Community 8 - "gif-core.ts"
Cohesion: 0.09
Nodes (39): AnimatedGifInspection, assertGifGuardrails(), AVATAR_GIF_POLICY, BACKGROUND_GIF_POLICY, computeFittedDimensions(), EXT_TO_IMAGE_MIME, GENERIC_BINARY_MIMES, GIF87A (+31 more)

### Community 9 - "ChatSettingsLayer.tsx"
Cohesion: 0.27
Nodes (11): ChatSettingsDialog(), PublicProfileSurface(), ChatSettingsLayer(), ClearChatModal(), ContactProfileModal(), LeaveGroupModal(), MuteSubmenu(), useClearChatDialog() (+3 more)

### Community 10 - "useAuth"
Cohesion: 0.12
Nodes (35): CardSurface(), extractPermissions(), GroupInviteCard(), GroupJoinRequestsSection(), useAddMembers(), useAddMembersDialog(), useChatSettingsLayer(), useClearChat() (+27 more)

### Community 11 - "ref_react"
Cohesion: 0.15
Nodes (21): FloatingActionButton(), icons, ChatFilters(), ChatFiltersSurface(), ChatList(), ChatListItem(), ChatSearchBar(), ChatsEmptyState() (+13 more)

### Community 12 - "outboxSync.ts"
Cohesion: 0.11
Nodes (37): useOutboxSync(), clearChatOutbox(), clearUserOutbox(), enqueueOutboxEntry(), getOutboxMessages(), isValidEntry(), notifyOutboxChange(), OutboxEntry (+29 more)

### Community 13 - "CallEventCard.tsx"
Cohesion: 0.11
Nodes (34): Avatar(), sizes, CallEventCard(), CallEventChatContext, CallEventGlyph(), outcomeTone, useOutcomeLabel(), CallLogItem() (+26 more)

### Community 14 - "router.tsx"
Cohesion: 0.10
Nodes (23): authenticated, AuthenticatedDestination(), AuthErrorPage, CheckEmailPage, communityChildren, communityRoute, LoginPage, MfaVerifyPage (+15 more)

### Community 15 - "message-cache.ts"
Cohesion: 0.08
Nodes (34): cacheChatDetails(), cacheChats(), indexedDbBackend, MAX_CACHED_CHATS, MAX_CACHED_MESSAGES, OfflineStoreBackend, readCachedChatDetails(), readCachedChats() (+26 more)

### Community 16 - "clipboard-paste.tsx"
Cohesion: 0.09
Nodes (36): clearMemoryDraftMedia(), StoryCreator(), StoryTextEditor(), ClipboardReasonHint, ClipboardRejectionReason, DataTransferExtractionResult, DataTransferItemLike, DataTransferLike (+28 more)

### Community 17 - "hooks.ts"
Cohesion: 0.19
Nodes (14): Profile, Settings, SettingsPatch, useProfile(), schema, useProfileForm(), useProfileRefresh(), useStorageUsage() (+6 more)

### Community 18 - "chat-background-provider.tsx"
Cohesion: 0.12
Nodes (32): ChatBackgroundProvider(), ChatBackgroundValue, Context, readOwnerDim(), readOwnerSelection(), CHAT_BACKGROUNDS_BUCKET, deleteCustomBackgroundFile(), fetchCustomBackgroundBlob() (+24 more)

### Community 19 - "ref_tanstack_react_router"
Cohesion: 0.12
Nodes (33): ChannelInviteAdminModal(), useContactProfile(), useContactProfileActions(), directPairKey(), ChatModal, NoticeAction, useChatUIStore, CreateDirectChatInput (+25 more)

### Community 20 - "SharedFilesTab.tsx"
Cohesion: 0.17
Nodes (18): SharedFileRowSurface(), FileIconTile(), icons, FileRow(), useSharedFileDownload(), DownloadButton(), FileMessage(), useAttachmentDownload() (+10 more)

### Community 21 - "MessageBubble.tsx"
Cohesion: 0.13
Nodes (28): MessageSurface(), ReactionChip(), ReplySurface(), getCallEligibility(), Context, MessageActionsProvider(), useMessageActionUI(), MessageBubble() (+20 more)

### Community 22 - "cn"
Cohesion: 0.20
Nodes (15): CardContent, CardDescription, CardFooter, CardHeader, CardTitle, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem (+7 more)

### Community 23 - "GroupSettingsScreen"
Cohesion: 0.20
Nodes (12): GroupFields(), GroupSettingsScreen(), CommunityInfoScreen(), canEditCommunityChatDescription(), canEditCommunityChatName(), canEditCommunityDescription(), canEditCommunityName(), canEditGroupInfo() (+4 more)

### Community 24 - "useStoryNavigation.ts"
Cohesion: 0.07
Nodes (45): StoryProgressSurface(), StoryReplySurface(), SlidePlaybackReport, StoryProgressBar(), StoryReplyInput(), EMPTY_USER_IDS, StoryViewer(), ViewerStage() (+37 more)

### Community 25 - "messageKey"
Cohesion: 0.42
Nodes (9): useMarkAsRead(), Action, useMessageActions(), useReactions(), invalidateActions(), MessagePages, patchMessage(), senderProfile() (+1 more)

### Community 26 - "CallProvider.tsx"
Cohesion: 0.15
Nodes (27): ActiveCallBanner(), ActiveCallModal(), DraggablePiP(), CallAvatar(), initialsOf(), CallModalShell(), ActiveCallSession(), CallNotice() (+19 more)

### Community 27 - "useComposerController.ts"
Cohesion: 0.17
Nodes (22): cleanupExpiredDraftMedia(), deleteDraftMediaForChat(), DraftMediaEntry, DraftMediaFile, DraftMediaRecord, fromEntries(), loadDraftMedia(), makeKey() (+14 more)

### Community 28 - "swipeToReply.ts"
Cohesion: 0.12
Nodes (27): ActivePointerGesture, computeReleaseVelocity(), isInteractiveSwipeExclusion(), isMouseTargetOverSelectableText(), prefersReducedMotion(), SwipePhase, triggerArmHaptic(), useSwipeToReply() (+19 more)

### Community 29 - "App.tsx"
Cohesion: 0.07
Nodes (40): App(), queryClient, ConnectionBanner(), rootElement, router, getStorage(), SecurityBanners(), OfflineBanner() (+32 more)

### Community 30 - "ref_lucide_react"
Cohesion: 0.14
Nodes (21): ComposerDock(), quickReactionEmoji, VoiceWaveform(), AttachmentMenu(), Composer(), EmojiPanel, AttachmentInspectModal(), AttachmentThumbImage() (+13 more)

### Community 31 - "ref_tanstack_react_router"
Cohesion: 0.20
Nodes (13): useCheckEmail(), useEmailForm(), useMfaVerification(), useOnboardingWelcome(), nextDestination(), safeRedirect(), searchParams(), backupSchema (+5 more)

### Community 32 - "components.tsx"
Cohesion: 0.24
Nodes (19): AuthenticatedRouter(), RouteErrorState(), PickUsernamePage, Root(), root, InfrastructureNotice(), Button, CodeInput() (+11 more)

### Community 33 - "shared.tsx"
Cohesion: 0.21
Nodes (11): settings, BrandLockup(), SectionHeading(), settingsRowClassName, SettingsRowContent(), SettingsShellSurface(), SettingRow(), SettingsPage() (+3 more)

### Community 34 - "button.tsx"
Cohesion: 0.20
Nodes (11): ButtonProps, buttonVariants, ChannelsSection(), CreateChannelModal(), slugify(), validSlug(), MultiStepDialog(), MultiStepDialogProps (+3 more)

### Community 35 - "settings-surfaces.tsx"
Cohesion: 0.29
Nodes (7): useTheme(), AccentChoice(), BackgroundChoice(), SETTINGS_ACCENTS, ThemeChoice(), AppearancePage(), ERROR_KEYS

### Community 36 - "callStore.ts"
Cohesion: 0.10
Nodes (29): CallEventCardProps, callsKey(), CallsQueryRow, MembershipRow, ProfileRow, useIncomingCall(), busyRejectCall(), CallEligibilityInput (+21 more)

### Community 37 - "Modal"
Cohesion: 0.33
Nodes (6): Input, Modal(), ContactPicker(), DeleteMessageModal(), ForwardModal(), useDeleteMessageDialog()

### Community 38 - "toast.tsx"
Cohesion: 0.20
Nodes (16): I18nProvider(), resolveLanguage(), hasNativePopover(), measureToastViewportArea(), ToastCard(), ToastStatusIcon(), ToastViewport(), ViewportArea (+8 more)

### Community 39 - "chatActions.ts"
Cohesion: 0.25
Nodes (10): ChatMenuItem, ChatMenuSurface(), ChatOptionsMenu(), MenuProps, ChannelAction, ChannelActionContext, ChatAction, getAvailableChannelActions() (+2 more)

### Community 40 - "Avatar"
Cohesion: 0.24
Nodes (13): CommunityCardSurface(), CommunityChatRowContent(), CommunityCard(), CommunityChatListItem(), formatCommunityTimestamp(), filterSearchableMessages(), SearchableMessage, formatSystemMessageText() (+5 more)

### Community 41 - "ChatLayout.tsx"
Cohesion: 0.33
Nodes (7): ShellBackdrop(), ChatEmptyPane(), ChatLayout(), desktop, subscribeViewport(), viewport(), wide

### Community 42 - "FloatingCallWindow.tsx"
Cohesion: 0.17
Nodes (21): boundsForViewport(), FloatingCallWindow(), readSafeAreaInsets(), readViewport(), ZERO_INSETS, clampFloatingPosition(), FloatingBounds, FloatingBoundsInput (+13 more)

### Community 43 - "MessageList.tsx"
Cohesion: 0.15
Nodes (18): BubbleSurface(), SystemPill(), TimelineDate(), TimelineUnread(), isReactionUnread(), DateSeparator(), MessageList(), positions (+10 more)

### Community 44 - "ChannelInfoScreen.tsx"
Cohesion: 0.11
Nodes (32): ChannelFollowButton(), ChannelInfoSurface(), ChannelRowContent(), MotionOverlay(), ChannelInfoScreen(), EditFields(), ChannelInviteContactsPanel(), ChannelStaffModal() (+24 more)

### Community 45 - "useChatsPage.ts"
Cohesion: 0.17
Nodes (20): DeleteChatModal(), DeleteChatModalSurface(), draftEvent, readDrafts(), writeDraft(), useChatFilters(), useChatMutations(), chatKey() (+12 more)

### Community 46 - "qr.ts"
Cohesion: 0.18
Nodes (18): buildCodewords(), buildFunctionGrid(), encodeDataBits(), encodeQrMatrix(), formatBits(), GF_EXP, GF_LOG, gfMul() (+10 more)

### Community 47 - "SettingsPage"
Cohesion: 0.20
Nodes (17): SettingsPageSurface(), SettingsToggle(), DisableReadReceiptsModal(), LogoutConfirmModal(), ManageExclusionsModal(), SettingsPage(), Toggle(), useContacts() (+9 more)

### Community 48 - "ChannelHeader.tsx"
Cohesion: 0.16
Nodes (14): ConversationHeaderSurface(), Switch, ReportModal(), formatReportNotice(), useReportDialog(), ReportSubmissionResult, ReportReason, ReportTarget (+6 more)

### Community 49 - "useMessageText"
Cohesion: 0.17
Nodes (14): useGroupFields(), AudioMessage(), ContactMessage(), LocationMessage(), StickerMessage(), SystemMessage(), TextMessage(), MessageContent() (+6 more)

### Community 50 - "InstallPwaButton.tsx"
Cohesion: 0.16
Nodes (14): DialogContent, DialogDescription, DialogFooter(), DialogHeader(), DialogOverlay, DialogTitle, InstallPwaButton(), changes (+6 more)

### Community 51 - "useLiveKitRoom.ts"
Cohesion: 0.17
Nodes (7): useLiveKitRoom(), fetchLiveKitToken(), LiveKitJoinInfo, RoomConnectionDeps, RoomLike, startRoomConnection(), getAccessToken()

### Community 52 - "toast.ts"
Cohesion: 0.21
Nodes (13): NotifyOptions, createToastStore(), CreateToastStoreOptions, MAX_VISIBLE_TOASTS, toast, TOAST_DURATION_MS, TOAST_EXIT_MS, ToastAction (+5 more)

### Community 53 - "MediaPreviewModal.tsx"
Cohesion: 0.32
Nodes (11): MediaPreviewModal(), cleanupUploads(), prepareAndUpload(), safeFilename(), uploadToStorage(), videoThumbnail(), useCreateStory(), useStoryCreator() (+3 more)

### Community 54 - "ChatListItemSurface.tsx"
Cohesion: 0.24
Nodes (12): Badge, BadgeProps, badgeVariants, AppNavigation(), ChatListItemSurface(), mediaIcons, SwipeActions(), SwipeActionsSurface() (+4 more)

### Community 55 - "CommunityModerationModals.tsx"
Cohesion: 0.17
Nodes (20): SettingsRow(), AddMembersModal(), toggleMember(), CommunityAuditLogModal(), CommunityBansModal(), CommunityMembersModerationModal(), SILENCE_PRESETS, TransferCommunityOwnershipModal() (+12 more)

### Community 56 - "useStartCall.ts"
Cohesion: 0.19
Nodes (14): CallStartError, isBusyError(), resolveParticipant(), startCall(), StartCallInput, useStartCall(), isPermissionError(), requestCallPermissions() (+6 more)

### Community 57 - "permissions.ts"
Cohesion: 0.15
Nodes (18): MemberRowSurface(), GroupMembersList(), useMemberConfirmation(), canAddGroupMembers(), canDemoteGroupMember(), canManageGroupSettings(), canPromoteGroupAdmin(), canRemoveGroupMember() (+10 more)

### Community 58 - "useI18n"
Cohesion: 0.21
Nodes (12): I18nContext, spanish, useI18n(), BackupCodesSurface(), generateBackupCodes(), SecuritySuccessDialog(), SecuritySummaryCard(), StatusIcon() (+4 more)

### Community 59 - "auth-surfaces.tsx"
Cohesion: 0.27
Nodes (11): LandingPage, AuthCard(), AuthSurface(), AuthSurfaceCopy, LandingSurface(), LandingSurfaceCopy, lines(), PublicBrand() (+3 more)

### Community 60 - "QueryState"
Cohesion: 0.22
Nodes (13): ChatDetailsPanel(), PinnedSection(), label, nextTheme, SidebarActions(), themeIcon, CommunityChatSidebar(), usePinnedMessages() (+5 more)

### Community 61 - "useCreateCommunityChatDialog.ts"
Cohesion: 0.22
Nodes (7): modalStack, CommunitiesList(), CreateCommunityChatModal(), CreateCommunityModal(), CreationDialog(), useCreateCommunityChatDialog(), CommunitiesPage()

### Community 62 - "useChats"
Cohesion: 0.26
Nodes (9): cleanupDrafts(), useAppNavigation(), useChats(), useChatsRealtime(), navigationUnread(), isViewingChatPath(), useContactPicker(), useForwardDialog() (+1 more)

### Community 63 - "EmojiPanel.tsx"
Cohesion: 0.31
Nodes (6): QuickReactions(), EmojiPanel(), pickerComponents, EmojiPanel, ReactionsPicker(), resolveEmojiData()

### Community 65 - "sheet.tsx"
Cohesion: 0.24
Nodes (8): SheetContent, SheetContentProps, SheetDescription, SheetFooter(), SheetHeader(), SheetOverlay, SheetTitle, sheetVariants

### Community 66 - "_authenticated.chats.new-group.tsx"
Cohesion: 0.33
Nodes (8): AppSkeleton(), SearchField(), Skeleton(), ChatContactRow(), ChatListSkeleton(), MAX_GROUP_MEMBERS, NewGroupPage(), NewChatPage()

### Community 67 - "chat-background-store.ts"
Cohesion: 0.42
Nodes (8): BackgroundRecord, CachedBackgroundRecord, deleteCustomBackground(), loadCustomBackground(), loadCustomBackgroundRecord(), makeKey(), openBackgroundDb(), saveCustomBackground()

### Community 68 - "EditMessageModal.tsx"
Cohesion: 0.36
Nodes (5): Textarea, EditMessageModal(), useEditMessageDialog(), readPermission(), useNotificationPermission()

### Community 69 - "AvatarPickerModal.tsx"
Cohesion: 0.29
Nodes (11): PhotoEditorPanel(), PhotoEditorPanelProps, AvatarPickerModal(), useAvatarPicker(), cropAvatar(), deleteAvatarFile(), optimizeAvatar(), readImageDimensions() (+3 more)

### Community 70 - "utils.ts"
Cohesion: 0.15
Nodes (6): PopoverContent, Separator, CallControls(), CallControlState, CallRoundButton(), twMerge

### Community 71 - "useVoiceRecorder.ts"
Cohesion: 0.27
Nodes (8): Recording, useVoiceRecorder(), audioExtension(), audioMimeType(), computePeaks(), recordingLimitMs, AudioStore, useAudioStore

### Community 72 - "callFormatter.ts"
Cohesion: 0.25
Nodes (9): CallGroup, DayLabels, durationFormatter, formatCallTimestamp(), groupCallsByDay(), BYTE_UNITS, createFormatters(), DateInput (+1 more)

### Community 73 - "BackButton"
Cohesion: 0.38
Nodes (7): BackButton(), BackButtonProps, ChatSettingsScreenSurface(), ChatSettingsLoading(), SharedFilesTab(), SharedMediaView(), SharedMediaPage()

### Community 75 - "SettingsDialog"
Cohesion: 0.51
Nodes (7): SettingsDialog(), DeleteAccountModal(), useAccountActions(), useAccountDeletion(), useEmailChange(), AccountPage(), EmailModal()

### Community 76 - "theme-provider.tsx"
Cohesion: 0.33
Nodes (6): Accent, Theme, ThemeContext, ThemeProvider(), readPreference(), writePreference()

### Community 77 - "ChatContextMenu.tsx"
Cohesion: 0.50
Nodes (4): ChatContextMenu(), resolveReactionTarget(), isMuted(), shouldNotifyForReaction()

### Community 78 - "settings.devices.tsx"
Cohesion: 0.70
Nodes (4): useDeviceList(), useOtherDevicesConfirmation(), DevicesPage(), relativeTime()

### Community 79 - "useNotificationPreview.ts"
Cohesion: 0.80
Nodes (3): useNotificationPreview(), inAppNotification(), playNotificationSound()

## Knowledge Gaps
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `useAuth()` connect `useAuth` to `useAction`, `_authenticated.chats.$chatId.tsx`, `useConversationController.ts`, `auth.ts`, `media.ts`, `lib/auth-provider.tsx`, `outboxSync.ts`, `CallEventCard.tsx`, `router.tsx`, `hooks.ts`, `chat-background-provider.tsx`, `ref_tanstack_react_router`, `MessageBubble.tsx`, `GroupSettingsScreen`, `useStoryNavigation.ts`, `messageKey`, `CallProvider.tsx`, `useComposerController.ts`, `App.tsx`, `ref_lucide_react`, `ref_tanstack_react_router`, `components.tsx`, `callStore.ts`, `MessageList.tsx`, `ChannelInfoScreen.tsx`, `useChatsPage.ts`, `SettingsPage`, `ChannelHeader.tsx`, `useMessageText`, `MediaPreviewModal.tsx`, `ChatListItemSurface.tsx`, `CommunityModerationModals.tsx`, `useStartCall.ts`, `permissions.ts`, `useI18n`, `auth-surfaces.tsx`, `QueryState`, `useChats`, `SettingsDialog`, `settings.devices.tsx`?**
  _High betweenness centrality (0.126) - this node is a cross-community bridge._
- **Should `_authenticated.chats.$chatId.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.07932310946589106 - nodes in this community are weakly interconnected._
- **Why does `Button` connect `components.tsx` to `useAction`, `_authenticated.chats.$chatId.tsx`, `auth.ts`, `media.ts`, `lib/auth-provider.tsx`, `ChatSettingsLayer.tsx`, `useAuth`, `ref_react`, `router.tsx`, `clipboard-paste.tsx`, `hooks.ts`, `ref_tanstack_react_router`, `SharedFilesTab.tsx`, `cn`, `GroupSettingsScreen`, `useStoryNavigation.ts`, `App.tsx`, `ref_lucide_react`, `ref_tanstack_react_router`, `shared.tsx`, `button.tsx`, `Modal`, `ChannelInfoScreen.tsx`, `useChatsPage.ts`, `SettingsPage`, `ChannelHeader.tsx`, `InstallPwaButton.tsx`, `MediaPreviewModal.tsx`, `CommunityModerationModals.tsx`, `permissions.ts`, `useI18n`, `auth-surfaces.tsx`, `QueryState`, `useCreateCommunityChatDialog.ts`, `_authenticated.chats.new-group.tsx`, `EditMessageModal.tsx`, `AvatarPickerModal.tsx`, `BackButton`, `SettingsDialog`, `settings.devices.tsx`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **Should `useConversationController.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09543193125282677 - nodes in this community are weakly interconnected._
- **Why does `useMessageText()` connect `useMessageText` to `_authenticated.chats.$chatId.tsx`, `useConversationController.ts`, `media.ts`, `lib/auth-provider.tsx`, `ChatSettingsLayer.tsx`, `useAuth`, `clipboard-paste.tsx`, `ref_tanstack_react_router`, `SharedFilesTab.tsx`, `MessageBubble.tsx`, `GroupSettingsScreen`, `useStoryNavigation.ts`, `useComposerController.ts`, `ref_lucide_react`, `button.tsx`, `Modal`, `chatActions.ts`, `Avatar`, `ChatLayout.tsx`, `MessageList.tsx`, `ChannelInfoScreen.tsx`, `useChatsPage.ts`, `ChannelHeader.tsx`, `InstallPwaButton.tsx`, `MediaPreviewModal.tsx`, `ChatListItemSurface.tsx`, `CommunityModerationModals.tsx`, `permissions.ts`, `useI18n`, `QueryState`, `useCreateCommunityChatDialog.ts`, `useChats`, `EmojiPanel.tsx`, `EditMessageModal.tsx`, `BackButton`?**
  _High betweenness centrality (0.047) - this node is a cross-community bridge._
- **Should `auth.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.052160493827160495 - nodes in this community are weakly interconnected._
- **Should `media.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1069182389937107 - nodes in this community are weakly interconnected._