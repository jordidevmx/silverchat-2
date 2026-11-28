# Graph Report - src  (2026-11-28)

## Corpus Check
- 478 files · ~155,669 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 17 file(s) not represented in the graph (top: .css 14, (none) 3)

## Summary
- 1980 nodes · 8666 edges · 75 communities (70 shown, 5 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 23 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `9dd2b2b8`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- useI18n
- _authenticated.chats.$chatId.tsx
- useConversationController.ts
- auth.ts
- callStore.ts
- media.ts
- useChats.ts
- lib/auth-provider.tsx
- gif-core.ts
- Button
- useAuth
- ref_react
- outboxSync.ts
- CallEventCard.tsx
- router.tsx
- message-cache.ts
- clipboard-paste.tsx
- ref_lucide_react
- chat-background-provider.tsx
- BackButton
- SharedFilesTab.tsx
- MessageBubble.tsx
- cn
- GroupSettingsScreen.tsx
- useStoryNavigation.ts
- messages/types.ts
- CallProvider.tsx
- useComposerController.ts
- swipeToReply.ts
- App.tsx
- VoiceRecorder.tsx
- ref_tanstack_react_router
- components.tsx
- shared.tsx
- useCreateChannelDialog.ts
- settings.appearance.tsx
- Avatar
- MessageActionsProvider.tsx
- toast.tsx
- chatActions.ts
- QueryState
- _authenticated.tsx
- FloatingCallWindow.tsx
- security-banners.tsx
- ChannelInfoScreen.tsx
- Composer.tsx
- qr.ts
- callEvent.ts
- useCreateGroupChat.ts
- useMessageText
- InstallPwaButton.tsx
- useLiveKitRoom.ts
- toast.ts
- MediaPreviewModal.tsx
- ChatListItemSurface.tsx
- CommunityModerationModals.tsx
- useStartCall.ts
- useChatUIStore
- pwa-install.ts
- auth-surfaces.tsx
- messages/i18n.ts
- useCreateCommunityChatDialog.ts
- AppNavigation.tsx
- EmojiPanel.tsx
- Formatters
- sheet.tsx
- communities/types.ts
- chat-background-store.ts
- EditMessageModal.tsx
- avatar-upload.ts
- CallControls.tsx
- _authenticated.communities.$communityId.info.tsx
- CommunityChatView
- useNotificationPermission.ts
- vite-env.d.ts

## God Nodes (most connected - your core abstractions)
1. `useAuth()` - 251 edges
2. `useMessageText()` - 185 edges
3. `Button` - 175 edges
4. `useI18n()` - 99 edges
5. `cn()` - 97 edges
6. `supabase` - 94 edges
7. `Avatar()` - 75 edges
8. `QueryState()` - 68 edges
9. `useChatUIStore` - 47 edges
10. `Modal()` - 40 edges

## Surprising Connections (you probably didn't know these)
- `DialogHeader()` --calls--> `cn()`  [EXTRACTED]
  components/ui/dialog.tsx → lib/utils.ts
- `DialogFooter()` --calls--> `cn()`  [EXTRACTED]
  components/ui/dialog.tsx → lib/utils.ts
- `SectionHeading()` --calls--> `cn()`  [EXTRACTED]
  components/ui/settings-row.tsx → lib/utils.ts
- `SheetHeader()` --calls--> `cn()`  [EXTRACTED]
  components/ui/sheet.tsx → lib/utils.ts
- `SheetFooter()` --calls--> `cn()`  [EXTRACTED]
  components/ui/sheet.tsx → lib/utils.ts

## Import Cycles
- None detected.

## Communities (75 total, 5 thin omitted)

### Community 0 - "useI18n"
Cohesion: 0.06
Nodes (62): I18nContext, spanish, useI18n(), UpdateAvailableBanner(), AvatarPickerModal(), DisableReadReceiptsModal(), LogoutConfirmModal(), ManageExclusionsModal() (+54 more)

### Community 1 - "_authenticated.chats.$chatId.tsx"
Cohesion: 0.06
Nodes (56): ConversationShell(), SystemPill(), ChatGrowthCard(), ChatGrowthHost(), useChatGrowthController(), buildChannelGrowthModel(), buildChatGrowthModel(), buildStoryShareText() (+48 more)

### Community 2 - "useConversationController.ts"
Cohesion: 0.09
Nodes (52): callsKey(), fetchCalls(), MembershipRow, ProfileRow, useCalls(), useSharedMedia(), allRows(), chunks() (+44 more)

### Community 3 - "auth.ts"
Cohesion: 0.07
Nodes (52): IOSInstallInstructions(), readDismissed(), NotificationPermissionPrompt(), persistDismissed(), readDismissed(), generateBackupCodes(), RefreshBody, SessionPayload (+44 more)

### Community 4 - "callStore.ts"
Cohesion: 0.09
Nodes (43): useCallLifecycle(), CallsQueryRow, useIncomingCall(), StartCallInput, acceptIncomingCall(), busyRejectCall(), CallActionOutcome, CallWriteResult (+35 more)

### Community 5 - "media.ts"
Cohesion: 0.12
Nodes (35): SharedMediaTileSurface(), StoryCardSurface(), SharedMediaTab(), Tile(), AudioMessage(), DownloadButton(), ImageMessage(), VideoMessage() (+27 more)

### Community 6 - "useChats.ts"
Cohesion: 0.12
Nodes (39): useLeaveGroup(), useChatMutations(), chatKey(), fetchChats(), ReactionPayload, resolveReactionTarget(), useChats(), useChatsRealtime() (+31 more)

### Community 7 - "lib/auth-provider.tsx"
Cohesion: 0.14
Nodes (22): useChannelDeletion(), useChannelHeaderActions(), useCreateChannel(), useFollowChannel(), useMuteChannel(), useUnfollowChannel(), useDeleteStory(), viewedThisSession (+14 more)

### Community 8 - "gif-core.ts"
Cohesion: 0.09
Nodes (39): AnimatedGifInspection, assertGifGuardrails(), AVATAR_GIF_POLICY, BACKGROUND_GIF_POLICY, computeFittedDimensions(), EXT_TO_IMAGE_MIME, GENERIC_BINARY_MIMES, GIF87A (+31 more)

### Community 9 - "Button"
Cohesion: 0.15
Nodes (26): Button, ButtonProps, buttonVariants, ChatSettingsDialog(), ChatSettingsScreenSurface(), MemberRowSurface(), PublicProfileSurface(), AddMembersModal() (+18 more)

### Community 10 - "useAuth"
Cohesion: 0.17
Nodes (24): useAddMembers(), useAddMembersDialog(), useClearChat(), useGroupMembers(), GroupSettingsPatch, useGroupSettings(), refreshChatSettings(), CommunityChatPhotoPicker() (+16 more)

### Community 11 - "ref_react"
Cohesion: 0.14
Nodes (24): ChatContextMenu(), ChatFilters(), ChatFiltersSurface(), ChatList(), ChatListItem(), ChatSearchBar(), ChatsEmptyState(), ChatsEmptyStateSurface() (+16 more)

### Community 12 - "outboxSync.ts"
Cohesion: 0.12
Nodes (35): useOutboxSync(), clearUserOutbox(), enqueueOutboxEntry(), isValidEntry(), notifyOutboxChange(), OutboxEntry, outboxEvent, outboxStorageKey() (+27 more)

### Community 13 - "CallEventCard.tsx"
Cohesion: 0.13
Nodes (27): Avatar(), sizes, initialsOf(), CallEventCard(), CallEventCardProps, CallEventChatContext, CallEventGlyph(), outcomeTone (+19 more)

### Community 14 - "router.tsx"
Cohesion: 0.07
Nodes (29): authenticated, AuthErrorPage, CheckEmailPage, communityChildren, communityRoute, LoginPage, MfaVerifyPage, PickUsernamePage (+21 more)

### Community 15 - "message-cache.ts"
Cohesion: 0.08
Nodes (32): cacheChats(), clearOfflineSessionHint(), indexedDbBackend, MAX_CACHED_CHATS, MAX_CACHED_MESSAGES, OfflineStoreBackend, readCachedChats(), readOfflineSessionHint() (+24 more)

### Community 16 - "clipboard-paste.tsx"
Cohesion: 0.09
Nodes (34): clearMemoryDraftMedia(), registerBeforeSignOut(), ClipboardReasonHint, ClipboardRejectionReason, DataTransferExtractionResult, DataTransferItemLike, DataTransferLike, decodeHtmlDataUrlImage() (+26 more)

### Community 17 - "ref_lucide_react"
Cohesion: 0.14
Nodes (21): BackupCodesSurface(), SettingsDialog(), SettingsPageSurface(), SettingsToggle(), Switch, DeleteAccountModal(), SettingsPage(), SettingRow() (+13 more)

### Community 18 - "chat-background-provider.tsx"
Cohesion: 0.14
Nodes (29): ChatBackgroundProvider(), ChatBackgroundValue, Context, readOwnerDim(), readOwnerSelection(), CHAT_BACKGROUNDS_BUCKET, deleteCustomBackgroundFile(), fetchCustomBackgroundBlob() (+21 more)

### Community 19 - "BackButton"
Cohesion: 0.17
Nodes (22): BackButton(), BackButtonProps, SearchField(), Skeleton(), ChannelInviteAdminModal(), ChatContactRow(), ChatListSkeleton(), useNewChatPage() (+14 more)

### Community 20 - "SharedFilesTab.tsx"
Cohesion: 0.12
Nodes (24): SharedFileRowSurface(), TimelineDate(), FileIconTile(), icons, FileRow(), SharedFilesTab(), useSharedFileDownload(), FileMessage() (+16 more)

### Community 21 - "MessageBubble.tsx"
Cohesion: 0.13
Nodes (21): BubbleSurface(), ConversationHeaderSurface(), MessageSurface(), ReactionChip(), TimelineUnread(), ReplySurface(), CallEligibilityInput, CallEligibilityResult (+13 more)

### Community 22 - "cn"
Cohesion: 0.11
Nodes (19): CardContent, CardDescription, CardFooter, CardHeader, CardTitle, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem (+11 more)

### Community 23 - "GroupSettingsScreen.tsx"
Cohesion: 0.17
Nodes (23): CardSurface(), extractPermissions(), GroupInviteCard(), GroupJoinRequestsSection(), GroupFields(), GroupSettingsScreen(), useGroupFields(), canEditCommunityChatDescription() (+15 more)

### Community 24 - "useStoryNavigation.ts"
Cohesion: 0.12
Nodes (27): ActiveGesture, buildRestUserSlots(), computeVelocityStoriesPerSec(), FaceNodes, GesturePhase, sameNumberArray(), useReducedMotionPreference(), useStoryNavigation() (+19 more)

### Community 25 - "messages/types.ts"
Cohesion: 0.16
Nodes (20): Profile, useChatSettingsLayer(), useMarkAsRead(), Action, useMessageActions(), UI, useReactions(), useRealtimeMessages() (+12 more)

### Community 26 - "CallProvider.tsx"
Cohesion: 0.20
Nodes (21): ActiveCallModal(), DraggablePiP(), CallAvatar(), CallModalShell(), ActiveCallSession(), CallNotice(), CallProvider(), CallVideo() (+13 more)

### Community 27 - "useComposerController.ts"
Cohesion: 0.15
Nodes (25): cleanupExpiredDraftMedia(), deleteDraftMediaForChat(), DraftMediaEntry, DraftMediaFile, DraftMediaRecord, fromEntries(), loadDraftMedia(), makeKey() (+17 more)

### Community 28 - "swipeToReply.ts"
Cohesion: 0.12
Nodes (27): ActivePointerGesture, computeReleaseVelocity(), isInteractiveSwipeExclusion(), isMouseTargetOverSelectableText(), prefersReducedMotion(), SwipePhase, triggerArmHaptic(), useSwipeToReply() (+19 more)

### Community 29 - "App.tsx"
Cohesion: 0.16
Nodes (17): App(), AuthenticatedRouter(), queryClient, ConnectionBanner(), OfflineBanner(), AppSkeleton(), InfrastructureNotice(), TopBanner() (+9 more)

### Community 30 - "VoiceRecorder.tsx"
Cohesion: 0.16
Nodes (17): quickReactionEmoji, VoiceWaveform(), VoicePlayer(), VoiceRecorder(), useMediaSend(), useUploadProgress(), useVoicePlayback(), Recording (+9 more)

### Community 31 - "ref_tanstack_react_router"
Cohesion: 0.20
Nodes (14): useCheckEmail(), useEmailForm(), useMfaVerification(), useOnboardingWelcome(), usePickUsername(), nextDestination(), safeRedirect(), searchParams() (+6 more)

### Community 32 - "components.tsx"
Cohesion: 0.24
Nodes (16): RouteErrorState(), AuthenticatedDestination(), Root(), CodeInput(), InlineError(), Input, AuthFrame(), SessionExpiredModal() (+8 more)

### Community 33 - "shared.tsx"
Cohesion: 0.20
Nodes (17): settings, ChannelFollowButton(), ChannelRowContent(), SectionHeading(), SettingsRow(), settingsRowClassName, SettingsRowContent(), SettingsShellSurface() (+9 more)

### Community 34 - "useCreateChannelDialog.ts"
Cohesion: 0.15
Nodes (17): CreateCommunityModal(), CreateChannelModal(), StoryCreator(), StoryTextEditor(), useCreateChannelDialog(), ChannelInvitationBatchResult, ChannelInvitationOutcome, MAX_CHANNEL_INVITATIONS_PER_BATCH (+9 more)

### Community 35 - "settings.appearance.tsx"
Cohesion: 0.12
Nodes (17): useChatBackground(), Accent, Theme, ThemeContext, useTheme(), ChatBackgroundHost(), ChatDoodlePattern(), AccentChoice() (+9 more)

### Community 36 - "Avatar"
Cohesion: 0.18
Nodes (17): StoryProgressSurface(), StoryReplySurface(), StoryProgressBar(), StoryReplyInput(), EMPTY_USER_IDS, StoryViewer(), ViewerStage(), StoryViewersSheet() (+9 more)

### Community 37 - "MessageActionsProvider.tsx"
Cohesion: 0.19
Nodes (15): DeleteMessageModal(), ForwardModal(), Context, MessageActionsProvider(), actionIcons, MessageContextMenu(), useDeleteMessageDialog(), useForwardDialog() (+7 more)

### Community 38 - "toast.tsx"
Cohesion: 0.16
Nodes (18): I18nProvider(), resolveLanguage(), ThemeProvider(), hasNativePopover(), measureToastViewportArea(), ToastCard(), ToastStatusIcon(), ToastViewport() (+10 more)

### Community 39 - "chatActions.ts"
Cohesion: 0.17
Nodes (17): ChatMenuItem, ChatMenuSurface(), ChatOptionsMenu(), MenuProps, formatReportNotice(), useReportDialog(), ReportSubmissionResult, useSubmitReport() (+9 more)

### Community 40 - "QueryState"
Cohesion: 0.19
Nodes (13): CommunityCardSurface(), CommunityChatRowContent(), FloatingActionButton(), icons, PinnedSection(), SidebarActions(), CommunitiesList(), CommunityCard() (+5 more)

### Community 41 - "_authenticated.tsx"
Cohesion: 0.19
Nodes (16): ShellBackdrop(), AuthState, ActiveCallBanner(), useCallTimer(), formatDuration(), resolveActiveCallSurface(), ChatDetailsPanel(), ChatEmptyPane() (+8 more)

### Community 42 - "FloatingCallWindow.tsx"
Cohesion: 0.19
Nodes (20): boundsForViewport(), FloatingCallWindow(), readSafeAreaInsets(), readViewport(), ZERO_INSETS, clampFloatingPosition(), FloatingBounds, FloatingBoundsInput (+12 more)

### Community 43 - "security-banners.tsx"
Cohesion: 0.26
Nodes (17): getStorage(), SecurityBanners(), deviceAlertKey(), DeviceAlertState, DeviceRecord, dismissDeviceAlert(), dismissReenrollmentBanner(), findNewDeviceAlert() (+9 more)

### Community 44 - "ChannelInfoScreen.tsx"
Cohesion: 0.23
Nodes (13): ChannelInfoSurface(), MotionOverlay(), ChannelInfoScreen(), EditFields(), ChannelInviteContactsPanel(), ChannelStaffModal(), useUpdateChannelInfo(), ChannelStaffMember (+5 more)

### Community 45 - "Composer.tsx"
Cohesion: 0.22
Nodes (13): ComposerDock(), AttachmentMenu(), Composer(), EmojiPanel, AttachmentInspectModal(), AttachmentThumbImage(), ComposerAttachmentTray(), useObjectUrl() (+5 more)

### Community 46 - "qr.ts"
Cohesion: 0.18
Nodes (18): buildCodewords(), buildFunctionGrid(), encodeDataBits(), encodeQrMatrix(), formatBits(), GF_EXP, GF_LOG, gfMul() (+10 more)

### Community 47 - "callEvent.ts"
Cohesion: 0.19
Nodes (16): CALL_EVENT_PREFIX, CallEventDirection, callEventFromLog(), CallOutcome, deriveOutcome(), DurationFormatConstructor, encodeCallEvent(), formatCallEventDuration() (+8 more)

### Community 48 - "useCreateGroupChat.ts"
Cohesion: 0.17
Nodes (15): saveGroupAvatar(), CreateGroupChatInput, formatGroupChatError(), useCreateGroupChat(), validateGroupChatInput(), GroupPermissionsControl(), GroupPermissionsControlProps, PERMISSION_ITEMS (+7 more)

### Community 49 - "useMessageText"
Cohesion: 0.28
Nodes (10): ContactMessage(), LocationMessage(), StickerMessage(), SystemMessage(), TextMessage(), MessageContent(), useMessageText(), Member (+2 more)

### Community 50 - "InstallPwaButton.tsx"
Cohesion: 0.18
Nodes (10): DialogContent, DialogDescription, DialogFooter(), DialogHeader(), DialogOverlay, DialogTitle, InstallPwaButton(), label (+2 more)

### Community 51 - "useLiveKitRoom.ts"
Cohesion: 0.17
Nodes (7): useLiveKitRoom(), fetchLiveKitToken(), LiveKitJoinInfo, RoomConnectionDeps, RoomLike, startRoomConnection(), getAccessToken()

### Community 52 - "toast.ts"
Cohesion: 0.21
Nodes (13): NotifyOptions, createToastStore(), CreateToastStoreOptions, MAX_VISIBLE_TOASTS, toast, TOAST_DURATION_MS, TOAST_EXIT_MS, ToastAction (+5 more)

### Community 53 - "MediaPreviewModal.tsx"
Cohesion: 0.31
Nodes (13): MediaPreviewModal(), ModalMediaItem, cleanupUploads(), prepareAndUpload(), safeFilename(), uploadToStorage(), videoThumbnail(), useCreateStory() (+5 more)

### Community 54 - "ChatListItemSurface.tsx"
Cohesion: 0.22
Nodes (10): Badge, BadgeProps, badgeVariants, ChatListItemSurface(), mediaIcons, SwipeActions(), SwipeActionsSurface(), ChatAction (+2 more)

### Community 55 - "CommunityModerationModals.tsx"
Cohesion: 0.33
Nodes (14): Modal(), CommunityAuditLogModal(), CommunityBansModal(), CommunityMembersModerationModal(), SILENCE_PRESETS, TransferCommunityOwnershipModal(), CommunitySettingsActions(), parseCustomSilenceMinutes() (+6 more)

### Community 56 - "useStartCall.ts"
Cohesion: 0.21
Nodes (13): CallStartError, isBusyError(), resolveParticipant(), startCall(), useStartCall(), isPermissionError(), requestCallPermissions(), canStartCallInPhase() (+5 more)

### Community 57 - "useChatUIStore"
Cohesion: 0.26
Nodes (10): useContactProfile(), useContactProfileActions(), directPairKey(), ChatModal, NoticeAction, useChatUIStore, CreateDirectChatInput, formatDirectChatError() (+2 more)

### Community 58 - "pwa-install.ts"
Cohesion: 0.19
Nodes (9): rootElement, changes, InstallPrompt, listenForPwaInstall(), promptInstall(), standalone, status(), subscribe() (+1 more)

### Community 59 - "auth-surfaces.tsx"
Cohesion: 0.29
Nodes (10): LandingPage, AuthCard(), AuthSurface(), AuthSurfaceCopy, LandingSurface(), LandingSurfaceCopy, lines(), PublicBrand() (+2 more)

### Community 60 - "messages/i18n.ts"
Cohesion: 0.26
Nodes (7): ConversationMessageKey, conversationStrings, formatConversationText(), SlidePlaybackReport, StoryCubeSlide(), safeStoryColor(), STORY_COLORS

### Community 61 - "useCreateCommunityChatDialog.ts"
Cohesion: 0.27
Nodes (6): modalStack, CreateCommunityChatModal(), CreationDialog(), useCreateCommunityChat(), useCreateCommunityChatDialog(), CommunityWritePolicy

### Community 62 - "AppNavigation.tsx"
Cohesion: 0.38
Nodes (7): BrandLockup(), BrandMark(), AppNavigation(), cleanupDrafts(), useAppNavigation(), badgeText(), navigationUnread()

### Community 63 - "EmojiPanel.tsx"
Cohesion: 0.31
Nodes (6): QuickReactions(), EmojiPanel(), pickerComponents, EmojiPanel, ReactionsPicker(), resolveEmojiData()

### Community 65 - "sheet.tsx"
Cohesion: 0.28
Nodes (8): SheetContent, SheetContentProps, SheetDescription, SheetFooter(), SheetHeader(), SheetOverlay, SheetTitle, sheetVariants

### Community 66 - "communities/types.ts"
Cohesion: 0.33
Nodes (6): CommunityAction, Community, CommunityChat, CommunityMember, Tables, CommunityRole

### Community 67 - "chat-background-store.ts"
Cohesion: 0.42
Nodes (8): BackgroundRecord, CachedBackgroundRecord, deleteCustomBackground(), loadCustomBackground(), loadCustomBackgroundRecord(), makeKey(), openBackgroundDb(), saveCustomBackground()

### Community 68 - "EditMessageModal.tsx"
Cohesion: 0.50
Nodes (4): Textarea, EditMessageModal(), useEditMessageDialog(), MAX_TEXT_LENGTH

### Community 69 - "avatar-upload.ts"
Cohesion: 0.40
Nodes (3): deleteAvatarFile(), optimizeAvatar(), readImageDimensions()

### Community 70 - "CallControls.tsx"
Cohesion: 0.67
Nodes (3): CallControls(), CallControlState, CallRoundButton()

## Knowledge Gaps
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `useAuth()` connect `useAuth` to `useI18n`, `_authenticated.chats.$chatId.tsx`, `useConversationController.ts`, `auth.ts`, `media.ts`, `useChats.ts`, `lib/auth-provider.tsx`, `Button`, `outboxSync.ts`, `CallEventCard.tsx`, `router.tsx`, `ref_lucide_react`, `chat-background-provider.tsx`, `BackButton`, `MessageBubble.tsx`, `GroupSettingsScreen.tsx`, `messages/types.ts`, `CallProvider.tsx`, `useComposerController.ts`, `App.tsx`, `VoiceRecorder.tsx`, `ref_tanstack_react_router`, `components.tsx`, `shared.tsx`, `useCreateChannelDialog.ts`, `Avatar`, `MessageActionsProvider.tsx`, `chatActions.ts`, `_authenticated.tsx`, `security-banners.tsx`, `ChannelInfoScreen.tsx`, `useCreateGroupChat.ts`, `MediaPreviewModal.tsx`, `ChatListItemSurface.tsx`, `CommunityModerationModals.tsx`, `useStartCall.ts`, `useChatUIStore`, `auth-surfaces.tsx`, `useCreateCommunityChatDialog.ts`?**
  _High betweenness centrality (0.120) - this node is a cross-community bridge._
- **Should `useI18n` be split into smaller, more focused modules?**
  _Cohesion score 0.06184210526315789 - nodes in this community are weakly interconnected._
- **Why does `Button` connect `Button` to `useI18n`, `_authenticated.chats.$chatId.tsx`, `auth.ts`, `useChats.ts`, `lib/auth-provider.tsx`, `useAuth`, `ref_react`, `router.tsx`, `clipboard-paste.tsx`, `ref_lucide_react`, `BackButton`, `SharedFilesTab.tsx`, `cn`, `GroupSettingsScreen.tsx`, `App.tsx`, `VoiceRecorder.tsx`, `ref_tanstack_react_router`, `components.tsx`, `shared.tsx`, `useCreateChannelDialog.ts`, `Avatar`, `MessageActionsProvider.tsx`, `QueryState`, `_authenticated.tsx`, `ChannelInfoScreen.tsx`, `Composer.tsx`, `useCreateGroupChat.ts`, `InstallPwaButton.tsx`, `MediaPreviewModal.tsx`, `CommunityModerationModals.tsx`, `auth-surfaces.tsx`, `messages/i18n.ts`, `useCreateCommunityChatDialog.ts`, `EditMessageModal.tsx`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **Should `_authenticated.chats.$chatId.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.062317429406037 - nodes in this community are weakly interconnected._
- **Why does `cn()` connect `cn` to `_authenticated.chats.$chatId.tsx`, `Button`, `CallEventCard.tsx`, `ref_lucide_react`, `BackButton`, `SharedFilesTab.tsx`, `MessageBubble.tsx`, `GroupSettingsScreen.tsx`, `App.tsx`, `VoiceRecorder.tsx`, `components.tsx`, `shared.tsx`, `settings.appearance.tsx`, `Avatar`, `toast.tsx`, `QueryState`, `_authenticated.tsx`, `FloatingCallWindow.tsx`, `Composer.tsx`, `InstallPwaButton.tsx`, `ChatListItemSurface.tsx`, `auth-surfaces.tsx`, `AppNavigation.tsx`, `sheet.tsx`, `EditMessageModal.tsx`, `CallControls.tsx`?**
  _High betweenness centrality (0.049) - this node is a cross-community bridge._
- **Should `useConversationController.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08735733099209833 - nodes in this community are weakly interconnected._
- **Should `auth.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07093253968253968 - nodes in this community are weakly interconnected._