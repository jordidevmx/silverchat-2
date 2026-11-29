# Graph Report - src  (2026-11-28)

## Corpus Check
- 15 files · ~157,751 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 2002 nodes · 8702 edges · 81 communities (77 shown, 4 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 23 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Settings & I18n Surfaces
- Channel Chat View
- Conversation Controller
- Auth & Push Notifications
- Call State Management
- Message Media & Avatars
- Chats Data & Display
- Novedades Feed Providers
- GIF Processing Core
- Chat Settings Layer
- Communities & Roles API
- Chat List & Text
- Offline Outbox Sync
- Call UI & Events
- Router & Authentication
- Message Cache & Offline DB
- Clipboard Image Paste
- Settings Surfaces & UI
- Chat Background Validation
- Chat Navigation & Invites
- Shared Files & Formatters
- Message Bubbles & Header
- UI Primitives & Utilities
- Group Permissions & Roles
- Story Navigation Engine
- Message Actions & Types
- Call Provider & Modals
- Composer Controller & Drafts
- Swipe To Reply
- App Shell & Connectivity
- Voice Recording
- Auth Routes & Onboarding
- Auth Surfaces & Forms
- Novedades Navigation
- Channel & Story Creation
- Appearance & Theme
- Story Viewer & Avatar
- Message Actions Matrix
- Toasts & Language
- Chat Options & Reporting
- Communities Navigation
- Authenticated Layout
- Floating Call Window
- Security Banners
- Channel Info & Staff
- Message Composer
- QR Encoding
- Call Event Parsing
- Group Creation & Roles
- Message Text Rendering
- PWA Install Buttons
- LiveKit Room Connection
- Toast Store
- Media Upload & Preview
- Chat List Items
- Community Moderation
- Call Start Flow
- Chat UI Store
- PWA Install Status
- Auth Surfaces & Routing
- Story Editor & i18n
- Community Chat Creation
- App Navigation & Brand
- Emoji & Reactions
- Formatters
- Sheet Primitives
- Community Actions & Types
- Chat Background Store
- Text Length Limits
- Avatar Upload
- Call Controls
- Community Info Screen
- Community Chat View
- Notification Permission
- Vite Environment Types
- Forward Modal & Targets
- Loading Skeletons
- Call Controls
- Community Info Screen
- Notification Permission Hook
- Vite Env Types

## God Nodes (most connected - your core abstractions)
1. `useAuth()` - 250 edges
2. `useMessageText()` - 185 edges
3. `Button` - 171 edges
4. `useI18n()` - 111 edges
5. `cn()` - 97 edges
6. `supabase` - 95 edges
7. `Avatar()` - 73 edges
8. `QueryState()` - 68 edges
9. `useChatUIStore` - 47 edges
10. `Message` - 40 edges

## Surprising Connections (you probably didn't know these)
- `SettingsPage()` --calls--> `useI18n()`  [EXTRACTED]
  features/settings/components/shared.tsx → app/providers/i18n-provider.tsx
- `Toggle()` --calls--> `useI18n()`  [EXTRACTED]
  features/settings/components/shared.tsx → app/providers/i18n-provider.tsx
- `DialogFooter()` --calls--> `cn()`  [EXTRACTED]
  components/ui/dialog.tsx → lib/utils.ts
- `DialogHeader()` --calls--> `cn()`  [EXTRACTED]
  components/ui/dialog.tsx → lib/utils.ts
- `HoverCardContent` --calls--> `cn()`  [EXTRACTED]
  components/ui/hover-card.tsx → lib/utils.ts

## Import Cycles
- None detected.

## Communities (81 total, 4 thin omitted)

### Community 0 - "Settings & I18n Surfaces"
Cohesion: 0.06
Nodes (57): hasNativePopover(), measureToastViewportArea(), ToastCard(), ToastStatusIcon(), ToastViewport(), ViewportArea, ChannelInviteAdminModal(), ChatModal (+49 more)

### Community 1 - "Channel Chat View"
Cohesion: 0.11
Nodes (38): I18nContext, spanish, useI18n(), BackupCodesSurface(), AccentChoice(), BackgroundChoice(), SETTINGS_ACCENTS, SettingsDialog() (+30 more)

### Community 2 - "Conversation Controller"
Cohesion: 0.08
Nodes (46): ChatBackgroundProvider(), ChatBackgroundValue, Context, readOwnerDim(), readOwnerSelection(), Accent, Theme, ThemeContext (+38 more)

### Community 3 - "Auth & Push Notifications"
Cohesion: 0.09
Nodes (37): useChatBackground(), ChatBackgroundHost(), ChatDoodlePattern(), ConversationShell(), ChatGrowthCard(), ChatGrowthHost(), useChatGrowthController(), buildChannelGrowthModel() (+29 more)

### Community 4 - "Call State Management"
Cohesion: 0.07
Nodes (44): StoryProgressSurface(), StoryReplySurface(), SlidePlaybackReport, StoryProgressBar(), StoryReplyInput(), EMPTY_USER_IDS, StoryViewer(), ViewerStage() (+36 more)

### Community 5 - "Message Media & Avatars"
Cohesion: 0.13
Nodes (25): useChannelDeletion(), useChannelHeaderActions(), useCreateChannel(), useFollowChannel(), useMuteChannel(), useUnfollowChannel(), useCreateStory(), useDeleteStory() (+17 more)

### Community 6 - "Chats Data & Display"
Cohesion: 0.13
Nodes (30): BackButton(), BackButtonProps, ChannelFollowButton(), ChannelRowContent(), ConversationHeaderSurface(), SearchField(), settingsRowClassName, SettingsRowContent() (+22 more)

### Community 7 - "Novedades Feed Providers"
Cohesion: 0.13
Nodes (36): callsKey(), fetchCalls(), MembershipRow, ProfileRow, useCalls(), allRows(), useCommunities(), useCommunity() (+28 more)

### Community 8 - "GIF Processing Core"
Cohesion: 0.12
Nodes (29): PublicProfileSurface(), ContactProfileModal(), ReportModal(), useContactProfile(), useContactProfileActions(), directPairKey(), invalidateBlockState(), blockUser() (+21 more)

### Community 9 - "Chat Settings Layer"
Cohesion: 0.13
Nodes (27): UpdateAvailableBanner(), Button, ButtonProps, buttonVariants, ChatContextMenu(), ChatFilters(), ChatFiltersSurface(), ChatList() (+19 more)

### Community 10 - "Communities & Roles API"
Cohesion: 0.17
Nodes (27): SharedMediaTileSurface(), StoryCardSurface(), SharedMediaTab(), Tile(), AudioMessage(), ContactMessage(), DownloadButton(), FileMessage() (+19 more)

### Community 11 - "Chat List & Text"
Cohesion: 0.11
Nodes (36): useCallLifecycle(), useIncomingCall(), acceptIncomingCall(), busyRejectCall(), CallActionOutcome, CallWriteResult, declineIncomingCall(), hangupActiveCall() (+28 more)

### Community 12 - "Offline Outbox Sync"
Cohesion: 0.09
Nodes (37): AnimatedGifInspection, assertGifGuardrails(), AVATAR_GIF_POLICY, BACKGROUND_GIF_POLICY, computeFittedDimensions(), EXT_TO_IMAGE_MIME, GENERIC_BINARY_MIMES, GIF87A (+29 more)

### Community 13 - "Call UI & Events"
Cohesion: 0.12
Nodes (32): CardSurface(), extractPermissions(), GroupInviteCard(), GroupJoinRequestsSection(), GroupFields(), GroupSettingsScreen(), useGroupFields(), ChatDetails (+24 more)

### Community 14 - "Router & Authentication"
Cohesion: 0.09
Nodes (37): clearMemoryDraftMedia(), StoryCreator(), StoryTextEditor(), registerBeforeSignOut(), ClipboardReasonHint, ClipboardRejectionReason, DataTransferExtractionResult, DataTransferItemLike (+29 more)

### Community 15 - "Message Cache & Offline DB"
Cohesion: 0.18
Nodes (22): useAddMembers(), GroupSettingsPatch, useGroupSettings(), useCommunityChats(), useCommunityMembers(), useCommunitySettingsActions(), useCreateCommunity(), useCreateCommunityChat() (+14 more)

### Community 16 - "Clipboard Image Paste"
Cohesion: 0.11
Nodes (28): useCommunityConversation(), useChat(), cacheChatDetails(), cacheChats(), indexedDbBackend, MAX_CACHED_CHATS, MAX_CACHED_MESSAGES, OfflineStoreBackend (+20 more)

### Community 17 - "Settings Surfaces & UI"
Cohesion: 0.17
Nodes (16): generateBackupCodes(), useCheckEmail(), useEmailForm(), useMfaVerification(), useOnboardingWelcome(), usePickUsername(), nextDestination(), safeRedirect() (+8 more)

### Community 18 - "Chat Background Validation"
Cohesion: 0.18
Nodes (23): ActiveCallModal(), DraggablePiP(), CallAvatar(), initialsOf(), CallModalShell(), ActiveCallSession(), CallNotice(), CallProvider() (+15 more)

### Community 19 - "Chat Navigation & Invites"
Cohesion: 0.15
Nodes (22): Avatar(), sizes, CallEventCard(), CallEventChatContext, CallEventGlyph(), outcomeTone, useOutcomeLabel(), CallLogItem() (+14 more)

### Community 20 - "Shared Files & Formatters"
Cohesion: 0.14
Nodes (22): useSharedMedia(), chunks(), fetchChats(), ReactionPayload, useMessageRequests(), useRequestMutation(), receiptStatus(), reactionNotificationStore (+14 more)

### Community 21 - "Message Bubbles & Header"
Cohesion: 0.09
Nodes (25): authenticated, AuthErrorPage, CheckEmailPage, communityChildren, communityRoute, LoginPage, PickUsernamePage, PostLoginPage (+17 more)

### Community 22 - "UI Primitives & Utilities"
Cohesion: 0.16
Nodes (22): SharedFileRowSurface(), FileIconTile(), icons, FileRow(), SharedFilesTab(), useSharedFileDownload(), MediaPreviewModal(), ModalMediaItem (+14 more)

### Community 23 - "Group Permissions & Roles"
Cohesion: 0.22
Nodes (17): RouteErrorState(), AuthenticatedDestination(), MfaVerifyPage, Root(), CodeInput(), InlineError(), Input, AuthFrame() (+9 more)

### Community 24 - "Story Navigation Engine"
Cohesion: 0.13
Nodes (25): CallEventCardProps, CALL_EVENT_PREFIX, CallEventDirection, callEventFromLog(), CallEventModel, CallEventPayload, CallOutcome, deriveOutcome() (+17 more)

### Community 25 - "Message Actions & Types"
Cohesion: 0.18
Nodes (20): draftEvent, readDrafts(), writeDraft(), useChatFilters(), useChatMutations(), useChatsPage(), Chat, Draft (+12 more)

### Community 26 - "Call Provider & Modals"
Cohesion: 0.12
Nodes (27): ActivePointerGesture, computeReleaseVelocity(), isInteractiveSwipeExclusion(), isMouseTargetOverSelectableText(), prefersReducedMotion(), SwipePhase, triggerArmHaptic(), useSwipeToReply() (+19 more)

### Community 27 - "Composer Controller & Drafts"
Cohesion: 0.16
Nodes (18): App(), AuthenticatedRouter(), queryClient, ConnectionBanner(), I18nProvider(), resolveLanguage(), router, OfflineBanner() (+10 more)

### Community 28 - "Swipe To Reply"
Cohesion: 0.14
Nodes (17): useTheme(), CommunityCardSurface(), CommunityChatRowContent(), FloatingActionButton(), icons, label, nextTheme, SidebarActions() (+9 more)

### Community 29 - "App Shell & Connectivity"
Cohesion: 0.16
Nodes (17): BubbleSurface(), MessageSurface(), SystemPill(), TimelineDate(), TimelineUnread(), isReactionUnread(), SystemMessage(), DateSeparator() (+9 more)

### Community 30 - "Voice Recording"
Cohesion: 0.18
Nodes (18): ChatSettingsDialog(), ChatSettingsScreenSurface(), MemberRowSurface(), AddMembersModal(), ChatSettingsLayer(), ChatSettingsLoading(), GroupMembersList(), SharedMediaView() (+10 more)

### Community 31 - "Auth Routes & Onboarding"
Cohesion: 0.18
Nodes (16): VoiceWaveform(), VoicePlayer(), VoiceRecorder(), useMediaSend(), useUploadProgress(), useVoicePlayback(), Recording, useVoiceRecorder() (+8 more)

### Community 32 - "Auth Surfaces & Forms"
Cohesion: 0.14
Nodes (22): cleanupDrafts(), useAppNavigation(), chatKey(), resolveReactionTarget(), useChats(), useChatsRealtime(), MessageType, navigationUnread() (+14 more)

### Community 33 - "Novedades Navigation"
Cohesion: 0.14
Nodes (20): MediaSigningContext, MediaSigningTarget, resolveAvatarSigningTarget(), resolveMediaSigningTarget(), SignChannelMediaPayload, getBucketTtlSeconds(), getSignedUrl(), STORY_COLORS (+12 more)

### Community 34 - "Channel & Story Creation"
Cohesion: 0.18
Nodes (17): Modal(), modalStack, SettingsRow(), CommunityAuditLogModal(), CommunityBansModal(), CommunityMembersModerationModal(), SILENCE_PRESETS, TransferCommunityOwnershipModal() (+9 more)

### Community 35 - "Appearance & Theme"
Cohesion: 0.17
Nodes (22): useOutboxSync(), toOutboxMessage(), activeFlushes, addWaiter(), clearOutboxRetryTimer(), deliverOutboxEntry(), enqueueAndSendMessage(), entryWaiters (+14 more)

### Community 36 - "Story Viewer & Avatar"
Cohesion: 0.16
Nodes (17): ShellBackdrop(), ActiveCallBanner(), useCallTimer(), CallGroup, DayLabels, durationFormatter, formatDuration(), maximizeActiveCall() (+9 more)

### Community 37 - "Message Actions Matrix"
Cohesion: 0.17
Nodes (18): ChatMenuSurface(), ChatOptionsMenu(), MenuProps, ClearChatModal(), formatReportNotice(), useClearChatDialog(), useReportDialog(), useClearChat() (+10 more)

### Community 38 - "Toasts & Language"
Cohesion: 0.14
Nodes (19): CallsQueryRow, CallStartError, isBusyError(), resolveParticipant(), startCall(), StartCallInput, useStartCall(), isPermissionError() (+11 more)

### Community 39 - "Chat Options & Reporting"
Cohesion: 0.21
Nodes (15): TextMessage(), Action, useMessageActions(), useReactions(), invalidateActions(), MessagePages, patchMessage(), senderProfile() (+7 more)

### Community 40 - "Communities Navigation"
Cohesion: 0.21
Nodes (14): DeleteMessageModal(), Context, MessageActionsProvider(), actionIcons, MessageContextMenu(), useDeleteMessageDialog(), UI, useMessageActionsController() (+6 more)

### Community 41 - "Authenticated Layout"
Cohesion: 0.18
Nodes (20): boundsForViewport(), FloatingCallWindow(), readSafeAreaInsets(), readViewport(), ZERO_INSETS, clampFloatingPosition(), FloatingBounds, FloatingBoundsInput (+12 more)

### Community 42 - "Floating Call Window"
Cohesion: 0.16
Nodes (18): authApi(), AuthError, beforeSignOut, getSessionSnapshot(), listeners, logoutSession(), AuthProvider(), refreshAccessToken() (+10 more)

### Community 43 - "Security Banners"
Cohesion: 0.24
Nodes (13): LeaveGroupModal(), useChatSettingsLayer(), useLeaveGroup(), refreshChatSettings(), ChatAction, saveGroupAvatar(), useChatUIStore, formatGroupChatError() (+5 more)

### Community 44 - "Channel Info & Staff"
Cohesion: 0.18
Nodes (16): createDraftWriter(), AttachmentInspectModal(), AttachmentThumbImage(), ComposerAttachmentItem, ComposerAttachmentTray(), useObjectUrl(), AttachmentDraftState, useComposerController() (+8 more)

### Community 45 - "Message Composer"
Cohesion: 0.25
Nodes (17): getDeviceName(), getOrCreateDeviceFingerprint(), applicationServerKeysMatch(), getVapidPublicKey(), isPushSupported(), PushSyncIntent, resolvePushSyncIntent(), subscribeToPush() (+9 more)

### Community 46 - "QR Encoding"
Cohesion: 0.26
Nodes (17): getStorage(), SecurityBanners(), deviceAlertKey(), DeviceAlertState, DeviceRecord, dismissDeviceAlert(), dismissReenrollmentBanner(), findNewDeviceAlert() (+9 more)

### Community 47 - "Call Event Parsing"
Cohesion: 0.19
Nodes (16): CardContent, CardDescription, CardFooter, CardHeader, CardTitle, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem (+8 more)

### Community 48 - "Group Creation & Roles"
Cohesion: 0.23
Nodes (15): ChannelInfoSurface(), MotionOverlay(), MuteSubmenu(), muteUntil(), ChannelInfoScreen(), EditFields(), ChannelInviteContactsPanel(), ChannelStaffModal() (+7 more)

### Community 49 - "Message Text Rendering"
Cohesion: 0.18
Nodes (18): buildCodewords(), buildFunctionGrid(), encodeDataBits(), encodeQrMatrix(), formatBits(), GF_EXP, GF_LOG, gfMul() (+10 more)

### Community 50 - "PWA Install Buttons"
Cohesion: 0.17
Nodes (10): quickReactionEmoji, QuickReactions(), EmojiPanel(), pickerComponents, EmojiPanel, ReactionsPicker(), ConversationMessageKey, conversationStrings (+2 more)

### Community 51 - "LiveKit Room Connection"
Cohesion: 0.25
Nodes (11): PhotoEditorPanelProps, AvatarPickerModal(), useAvatarPicker(), useProfileRefresh(), cropAvatar(), deleteAvatarFile(), optimizeAvatar(), saveAvatar() (+3 more)

### Community 52 - "Toast Store"
Cohesion: 0.17
Nodes (7): useLiveKitRoom(), fetchLiveKitToken(), LiveKitJoinInfo, RoomConnectionDeps, RoomLike, startRoomConnection(), getAccessToken()

### Community 53 - "Media Upload & Preview"
Cohesion: 0.14
Nodes (6): useFormatters(), BYTE_UNITS, createFormatters(), DateInput, Formatters, toDate()

### Community 54 - "Chat List Items"
Cohesion: 0.26
Nodes (10): ComposerDock(), AttachmentMenu(), Composer(), EmojiPanel, ContactPicker(), MentionAutocomplete(), useContactPicker(), SendInput (+2 more)

### Community 55 - "Community Moderation"
Cohesion: 0.23
Nodes (15): cleanupExpiredDraftMedia(), deleteDraftMediaForChat(), DraftMediaEntry, DraftMediaFile, DraftMediaRecord, fromEntries(), loadDraftMedia(), makeKey() (+7 more)

### Community 56 - "Call Start Flow"
Cohesion: 0.24
Nodes (12): DeleteAccountModal(), SettingRow(), useAccountActions(), useAccountDeletion(), useDeletionCancellation(), useEmailChange(), useProfile(), useProfileForm() (+4 more)

### Community 57 - "Chat UI Store"
Cohesion: 0.16
Nodes (9): rootElement, ChatMenuItem, changes, InstallPrompt, listenForPwaInstall(), standalone, status(), subscribe() (+1 more)

### Community 58 - "PWA Install Status"
Cohesion: 0.29
Nodes (10): ReactionChip(), ReplySurface(), useMessageActionUI(), MessageBubble(), PinnedMessagesBar(), ReactionsDisplay(), ReplyPreview(), messageStatus() (+2 more)

### Community 59 - "Auth Surfaces & Routing"
Cohesion: 0.13
Nodes (13): AuthState, Profile, RefreshBody, SessionPayload, CompositeTypes, Constants, DatabaseWithoutInternals, DefaultSchema (+5 more)

### Community 60 - "Story Editor & i18n"
Cohesion: 0.23
Nodes (13): Assurance, deriveSecuritySummary(), FactorLike, factorSignatureOf(), FactorState, factorStateOf(), IndicatorStatus, SecurityIndicator (+5 more)

### Community 61 - "Community Chat Creation"
Cohesion: 0.26
Nodes (8): DialogContent, DialogDescription, DialogFooter(), DialogHeader(), DialogOverlay, DialogTitle, InstallPwaButton(), promptInstall()

### Community 62 - "App Navigation & Brand"
Cohesion: 0.15
Nodes (4): HoverCardContent, PopoverContent, Separator, twMerge

### Community 63 - "Emoji & Reactions"
Cohesion: 0.26
Nodes (10): ChatListItemSurface(), mediaIcons, SwipeActions(), SwipeActionsSurface(), ChatAction, badgeText(), computeChatDisplay(), resolveMessagePreview() (+2 more)

### Community 64 - "Formatters"
Cohesion: 0.33
Nodes (11): clearChatOutbox(), clearUserOutbox(), enqueueOutboxEntry(), isValidEntry(), notifyOutboxChange(), outboxStorageKey(), outboxStoragePrefix, readOutbox() (+3 more)

### Community 65 - "Sheet Primitives"
Cohesion: 0.29
Nodes (10): LandingPage, AuthCard(), AuthSurface(), AuthSurfaceCopy, LandingSurface(), LandingSurfaceCopy, lines(), PublicBrand() (+2 more)

### Community 66 - "Community Actions & Types"
Cohesion: 0.33
Nodes (9): IOSInstallInstructions(), readDismissed(), detectIOSPlatform(), IOS_INSTALL_DISMISSED_KEY, IOSPlatformInfo, NavigatorLike, parseIOSVersion(), shouldShowIOSInstallInstructions() (+1 more)

### Community 67 - "Chat Background Store"
Cohesion: 0.27
Nodes (8): Switch, CreateGroupChatInput, GroupPermissionsControl(), GroupPermissionsControlProps, PERMISSION_ITEMS, applyGroupPreset(), resolveGroupPreset(), GroupPermissions

### Community 68 - "Text Length Limits"
Cohesion: 0.44
Nodes (6): BrandLockup(), BrandMark(), AppNavigation(), LogoutConfirmModal(), useLogoutConfirmation(), AboutPage()

### Community 69 - "Avatar Upload"
Cohesion: 0.24
Nodes (8): SheetContent, SheetContentProps, SheetDescription, SheetFooter(), SheetHeader(), SheetOverlay, SheetTitle, sheetVariants

### Community 70 - "Call Controls"
Cohesion: 0.24
Nodes (5): defaultCreateWorkbox(), registerServiceWorker(), RegisterSWDeps, WorkboxLike, useServiceWorkerUpdate()

### Community 71 - "Community Info Screen"
Cohesion: 0.50
Nodes (4): Textarea, EditMessageModal(), useEditMessageDialog(), MAX_TEXT_LENGTH

### Community 72 - "Community Chat View"
Cohesion: 0.43
Nodes (4): Badge, BadgeProps, badgeVariants, ScrollToBottomButton()

### Community 73 - "Notification Permission"
Cohesion: 0.29
Nodes (6): CommunityChat, CommunityMember, Tables, OutboxEntry, Profile, Database

### Community 74 - "Vite Environment Types"
Cohesion: 0.53
Nodes (5): NotificationPermissionPrompt(), persistDismissed(), readDismissed(), NOTIF_PROMPT_DISMISSED_KEY, shouldShowNotificationPrompt()

### Community 75 - "Forward Modal & Targets"
Cohesion: 0.60
Nodes (3): ForwardModal(), useForwardDialog(), filterForwardTargets()

### Community 77 - "Call Controls"
Cohesion: 0.67
Nodes (3): CallControls(), CallControlState, CallRoundButton()

## Knowledge Gaps
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `useAuth()` connect `Message Cache & Offline DB` to `Settings & I18n Surfaces`, `Channel Chat View`, `Conversation Controller`, `Auth & Push Notifications`, `Call State Management`, `Message Media & Avatars`, `Chats Data & Display`, `Novedades Feed Providers`, `GIF Processing Core`, `Communities & Roles API`, `Call UI & Events`, `Clipboard Image Paste`, `Settings Surfaces & UI`, `Chat Background Validation`, `Chat Navigation & Invites`, `Shared Files & Formatters`, `Message Bubbles & Header`, `UI Primitives & Utilities`, `Group Permissions & Roles`, `Message Actions & Types`, `Composer Controller & Drafts`, `App Shell & Connectivity`, `Voice Recording`, `Auth Routes & Onboarding`, `Auth Surfaces & Forms`, `Novedades Navigation`, `Channel & Story Creation`, `Appearance & Theme`, `Story Viewer & Avatar`, `Message Actions Matrix`, `Toasts & Language`, `Chat Options & Reporting`, `Communities Navigation`, `Security Banners`, `Channel Info & Staff`, `QR Encoding`, `Group Creation & Roles`, `PWA Install Buttons`, `LiveKit Room Connection`, `Call Start Flow`, `PWA Install Status`, `Story Editor & i18n`, `Emoji & Reactions`, `Sheet Primitives`, `Vite Environment Types`?**
  _High betweenness centrality (0.134) - this node is a cross-community bridge._
- **Should `Settings & I18n Surfaces` be split into smaller, more focused modules?**
  _Cohesion score 0.058018018018018015 - nodes in this community are weakly interconnected._
- **Why does `Button` connect `Chat Settings Layer` to `Settings & I18n Surfaces`, `Channel Chat View`, `Auth & Push Notifications`, `Call State Management`, `Message Media & Avatars`, `Chats Data & Display`, `GIF Processing Core`, `Call UI & Events`, `Router & Authentication`, `Message Cache & Offline DB`, `Message Bubbles & Header`, `UI Primitives & Utilities`, `Group Permissions & Roles`, `Message Actions & Types`, `Composer Controller & Drafts`, `Swipe To Reply`, `Voice Recording`, `Auth Routes & Onboarding`, `Novedades Navigation`, `Channel & Story Creation`, `Story Viewer & Avatar`, `Message Actions Matrix`, `Communities Navigation`, `Security Banners`, `Channel Info & Staff`, `Call Event Parsing`, `Group Creation & Roles`, `LiveKit Room Connection`, `Chat List Items`, `Call Start Flow`, `Community Chat Creation`, `Sheet Primitives`, `Chat Background Store`, `Text Length Limits`, `Community Info Screen`, `Vite Environment Types`, `Forward Modal & Targets`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **Should `Channel Chat View` be split into smaller, more focused modules?**
  _Cohesion score 0.11046171829339567 - nodes in this community are weakly interconnected._
- **Why does `useMessageText()` connect `Communities & Roles API` to `Settings & I18n Surfaces`, `Channel Chat View`, `Auth & Push Notifications`, `Call State Management`, `Message Media & Avatars`, `Chats Data & Display`, `GIF Processing Core`, `Chat Settings Layer`, `Call UI & Events`, `Router & Authentication`, `Message Cache & Offline DB`, `Shared Files & Formatters`, `Message Bubbles & Header`, `UI Primitives & Utilities`, `Message Actions & Types`, `Swipe To Reply`, `App Shell & Connectivity`, `Voice Recording`, `Auth Routes & Onboarding`, `Novedades Navigation`, `Channel & Story Creation`, `Story Viewer & Avatar`, `Message Actions Matrix`, `Communities Navigation`, `Security Banners`, `Channel Info & Staff`, `Group Creation & Roles`, `PWA Install Buttons`, `Chat List Items`, `PWA Install Status`, `Community Chat Creation`, `Community Info Screen`, `Community Chat View`, `Forward Modal & Targets`?**
  _High betweenness centrality (0.047) - this node is a cross-community bridge._
- **Should `Conversation Controller` be split into smaller, more focused modules?**
  _Cohesion score 0.08106219426974144 - nodes in this community are weakly interconnected._
- **Should `Auth & Push Notifications` be split into smaller, more focused modules?**
  _Cohesion score 0.09014675052410902 - nodes in this community are weakly interconnected._