# Graph Report - src  (2026-11-27)

## Corpus Check
- 478 files · ~155,669 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 17 file(s) not represented in the graph (top: .css 14, (none) 3)

## Summary
- 1980 nodes · 8666 edges · 75 communities (70 shown, 5 thin omitted)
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

### Community 0 - "Settings & I18n Surfaces"
Cohesion: 0.06
Nodes (62): I18nContext, spanish, useI18n(), UpdateAvailableBanner(), AvatarPickerModal(), DisableReadReceiptsModal(), LogoutConfirmModal(), ManageExclusionsModal() (+54 more)

### Community 1 - "Channel Chat View"
Cohesion: 0.06
Nodes (56): ConversationShell(), SystemPill(), ChatGrowthCard(), ChatGrowthHost(), useChatGrowthController(), buildChannelGrowthModel(), buildChatGrowthModel(), buildStoryShareText() (+48 more)

### Community 2 - "Conversation Controller"
Cohesion: 0.09
Nodes (52): callsKey(), fetchCalls(), MembershipRow, ProfileRow, useCalls(), useSharedMedia(), allRows(), chunks() (+44 more)

### Community 3 - "Auth & Push Notifications"
Cohesion: 0.07
Nodes (52): IOSInstallInstructions(), readDismissed(), NotificationPermissionPrompt(), persistDismissed(), readDismissed(), generateBackupCodes(), RefreshBody, SessionPayload (+44 more)

### Community 4 - "Call State Management"
Cohesion: 0.09
Nodes (43): useCallLifecycle(), CallsQueryRow, useIncomingCall(), StartCallInput, acceptIncomingCall(), busyRejectCall(), CallActionOutcome, CallWriteResult (+35 more)

### Community 5 - "Message Media & Avatars"
Cohesion: 0.12
Nodes (35): SharedMediaTileSurface(), StoryCardSurface(), SharedMediaTab(), Tile(), AudioMessage(), DownloadButton(), ImageMessage(), VideoMessage() (+27 more)

### Community 6 - "Chats Data & Display"
Cohesion: 0.12
Nodes (39): useLeaveGroup(), useChatMutations(), chatKey(), fetchChats(), ReactionPayload, resolveReactionTarget(), useChats(), useChatsRealtime() (+31 more)

### Community 7 - "Novedades Feed Providers"
Cohesion: 0.14
Nodes (22): useChannelDeletion(), useChannelHeaderActions(), useCreateChannel(), useFollowChannel(), useMuteChannel(), useUnfollowChannel(), useDeleteStory(), viewedThisSession (+14 more)

### Community 8 - "GIF Processing Core"
Cohesion: 0.09
Nodes (39): AnimatedGifInspection, assertGifGuardrails(), AVATAR_GIF_POLICY, BACKGROUND_GIF_POLICY, computeFittedDimensions(), EXT_TO_IMAGE_MIME, GENERIC_BINARY_MIMES, GIF87A (+31 more)

### Community 9 - "Chat Settings Layer"
Cohesion: 0.15
Nodes (26): Button, ButtonProps, buttonVariants, ChatSettingsDialog(), ChatSettingsScreenSurface(), MemberRowSurface(), PublicProfileSurface(), AddMembersModal() (+18 more)

### Community 10 - "Communities & Roles API"
Cohesion: 0.17
Nodes (24): useAddMembers(), useAddMembersDialog(), useClearChat(), useGroupMembers(), GroupSettingsPatch, useGroupSettings(), refreshChatSettings(), CommunityChatPhotoPicker() (+16 more)

### Community 11 - "Chat List & Text"
Cohesion: 0.14
Nodes (24): ChatContextMenu(), ChatFilters(), ChatFiltersSurface(), ChatList(), ChatListItem(), ChatSearchBar(), ChatsEmptyState(), ChatsEmptyStateSurface() (+16 more)

### Community 12 - "Offline Outbox Sync"
Cohesion: 0.12
Nodes (35): useOutboxSync(), clearUserOutbox(), enqueueOutboxEntry(), isValidEntry(), notifyOutboxChange(), OutboxEntry, outboxEvent, outboxStorageKey() (+27 more)

### Community 13 - "Call UI & Events"
Cohesion: 0.13
Nodes (27): Avatar(), sizes, initialsOf(), CallEventCard(), CallEventCardProps, CallEventChatContext, CallEventGlyph(), outcomeTone (+19 more)

### Community 14 - "Router & Authentication"
Cohesion: 0.07
Nodes (29): authenticated, AuthErrorPage, CheckEmailPage, communityChildren, communityRoute, LoginPage, MfaVerifyPage, PickUsernamePage (+21 more)

### Community 15 - "Message Cache & Offline DB"
Cohesion: 0.08
Nodes (32): cacheChats(), clearOfflineSessionHint(), indexedDbBackend, MAX_CACHED_CHATS, MAX_CACHED_MESSAGES, OfflineStoreBackend, readCachedChats(), readOfflineSessionHint() (+24 more)

### Community 16 - "Clipboard Image Paste"
Cohesion: 0.09
Nodes (34): clearMemoryDraftMedia(), registerBeforeSignOut(), ClipboardReasonHint, ClipboardRejectionReason, DataTransferExtractionResult, DataTransferItemLike, DataTransferLike, decodeHtmlDataUrlImage() (+26 more)

### Community 17 - "Settings Surfaces & UI"
Cohesion: 0.14
Nodes (21): BackupCodesSurface(), SettingsDialog(), SettingsPageSurface(), SettingsToggle(), Switch, DeleteAccountModal(), SettingsPage(), SettingRow() (+13 more)

### Community 18 - "Chat Background Validation"
Cohesion: 0.14
Nodes (29): ChatBackgroundProvider(), ChatBackgroundValue, Context, readOwnerDim(), readOwnerSelection(), CHAT_BACKGROUNDS_BUCKET, deleteCustomBackgroundFile(), fetchCustomBackgroundBlob() (+21 more)

### Community 19 - "Chat Navigation & Invites"
Cohesion: 0.17
Nodes (22): BackButton(), BackButtonProps, SearchField(), Skeleton(), ChannelInviteAdminModal(), ChatContactRow(), ChatListSkeleton(), useNewChatPage() (+14 more)

### Community 20 - "Shared Files & Formatters"
Cohesion: 0.12
Nodes (24): SharedFileRowSurface(), TimelineDate(), FileIconTile(), icons, FileRow(), SharedFilesTab(), useSharedFileDownload(), FileMessage() (+16 more)

### Community 21 - "Message Bubbles & Header"
Cohesion: 0.13
Nodes (21): BubbleSurface(), ConversationHeaderSurface(), MessageSurface(), ReactionChip(), TimelineUnread(), ReplySurface(), CallEligibilityInput, CallEligibilityResult (+13 more)

### Community 22 - "UI Primitives & Utilities"
Cohesion: 0.11
Nodes (19): CardContent, CardDescription, CardFooter, CardHeader, CardTitle, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem (+11 more)

### Community 23 - "Group Permissions & Roles"
Cohesion: 0.17
Nodes (23): CardSurface(), extractPermissions(), GroupInviteCard(), GroupJoinRequestsSection(), GroupFields(), GroupSettingsScreen(), useGroupFields(), canEditCommunityChatDescription() (+15 more)

### Community 24 - "Story Navigation Engine"
Cohesion: 0.12
Nodes (27): ActiveGesture, buildRestUserSlots(), computeVelocityStoriesPerSec(), FaceNodes, GesturePhase, sameNumberArray(), useReducedMotionPreference(), useStoryNavigation() (+19 more)

### Community 25 - "Message Actions & Types"
Cohesion: 0.16
Nodes (20): Profile, useChatSettingsLayer(), useMarkAsRead(), Action, useMessageActions(), UI, useReactions(), useRealtimeMessages() (+12 more)

### Community 26 - "Call Provider & Modals"
Cohesion: 0.20
Nodes (21): ActiveCallModal(), DraggablePiP(), CallAvatar(), CallModalShell(), ActiveCallSession(), CallNotice(), CallProvider(), CallVideo() (+13 more)

### Community 27 - "Composer Controller & Drafts"
Cohesion: 0.15
Nodes (25): cleanupExpiredDraftMedia(), deleteDraftMediaForChat(), DraftMediaEntry, DraftMediaFile, DraftMediaRecord, fromEntries(), loadDraftMedia(), makeKey() (+17 more)

### Community 28 - "Swipe To Reply"
Cohesion: 0.12
Nodes (27): ActivePointerGesture, computeReleaseVelocity(), isInteractiveSwipeExclusion(), isMouseTargetOverSelectableText(), prefersReducedMotion(), SwipePhase, triggerArmHaptic(), useSwipeToReply() (+19 more)

### Community 29 - "App Shell & Connectivity"
Cohesion: 0.16
Nodes (17): App(), AuthenticatedRouter(), queryClient, ConnectionBanner(), OfflineBanner(), AppSkeleton(), InfrastructureNotice(), TopBanner() (+9 more)

### Community 30 - "Voice Recording"
Cohesion: 0.16
Nodes (17): quickReactionEmoji, VoiceWaveform(), VoicePlayer(), VoiceRecorder(), useMediaSend(), useUploadProgress(), useVoicePlayback(), Recording (+9 more)

### Community 31 - "Auth Routes & Onboarding"
Cohesion: 0.20
Nodes (14): useCheckEmail(), useEmailForm(), useMfaVerification(), useOnboardingWelcome(), usePickUsername(), nextDestination(), safeRedirect(), searchParams() (+6 more)

### Community 32 - "Auth Surfaces & Forms"
Cohesion: 0.24
Nodes (16): RouteErrorState(), AuthenticatedDestination(), Root(), CodeInput(), InlineError(), Input, AuthFrame(), SessionExpiredModal() (+8 more)

### Community 33 - "Novedades Navigation"
Cohesion: 0.20
Nodes (17): settings, ChannelFollowButton(), ChannelRowContent(), SectionHeading(), SettingsRow(), settingsRowClassName, SettingsRowContent(), SettingsShellSurface() (+9 more)

### Community 34 - "Channel & Story Creation"
Cohesion: 0.15
Nodes (17): CreateCommunityModal(), CreateChannelModal(), StoryCreator(), StoryTextEditor(), useCreateChannelDialog(), ChannelInvitationBatchResult, ChannelInvitationOutcome, MAX_CHANNEL_INVITATIONS_PER_BATCH (+9 more)

### Community 35 - "Appearance & Theme"
Cohesion: 0.12
Nodes (17): useChatBackground(), Accent, Theme, ThemeContext, useTheme(), ChatBackgroundHost(), ChatDoodlePattern(), AccentChoice() (+9 more)

### Community 36 - "Story Viewer & Avatar"
Cohesion: 0.18
Nodes (17): StoryProgressSurface(), StoryReplySurface(), StoryProgressBar(), StoryReplyInput(), EMPTY_USER_IDS, StoryViewer(), ViewerStage(), StoryViewersSheet() (+9 more)

### Community 37 - "Message Actions Matrix"
Cohesion: 0.19
Nodes (15): DeleteMessageModal(), ForwardModal(), Context, MessageActionsProvider(), actionIcons, MessageContextMenu(), useDeleteMessageDialog(), useForwardDialog() (+7 more)

### Community 38 - "Toasts & Language"
Cohesion: 0.16
Nodes (18): I18nProvider(), resolveLanguage(), ThemeProvider(), hasNativePopover(), measureToastViewportArea(), ToastCard(), ToastStatusIcon(), ToastViewport() (+10 more)

### Community 39 - "Chat Options & Reporting"
Cohesion: 0.17
Nodes (17): ChatMenuItem, ChatMenuSurface(), ChatOptionsMenu(), MenuProps, formatReportNotice(), useReportDialog(), ReportSubmissionResult, useSubmitReport() (+9 more)

### Community 40 - "Communities Navigation"
Cohesion: 0.19
Nodes (13): CommunityCardSurface(), CommunityChatRowContent(), FloatingActionButton(), icons, PinnedSection(), SidebarActions(), CommunitiesList(), CommunityCard() (+5 more)

### Community 41 - "Authenticated Layout"
Cohesion: 0.19
Nodes (16): ShellBackdrop(), AuthState, ActiveCallBanner(), useCallTimer(), formatDuration(), resolveActiveCallSurface(), ChatDetailsPanel(), ChatEmptyPane() (+8 more)

### Community 42 - "Floating Call Window"
Cohesion: 0.19
Nodes (20): boundsForViewport(), FloatingCallWindow(), readSafeAreaInsets(), readViewport(), ZERO_INSETS, clampFloatingPosition(), FloatingBounds, FloatingBoundsInput (+12 more)

### Community 43 - "Security Banners"
Cohesion: 0.26
Nodes (17): getStorage(), SecurityBanners(), deviceAlertKey(), DeviceAlertState, DeviceRecord, dismissDeviceAlert(), dismissReenrollmentBanner(), findNewDeviceAlert() (+9 more)

### Community 44 - "Channel Info & Staff"
Cohesion: 0.23
Nodes (13): ChannelInfoSurface(), MotionOverlay(), ChannelInfoScreen(), EditFields(), ChannelInviteContactsPanel(), ChannelStaffModal(), useUpdateChannelInfo(), ChannelStaffMember (+5 more)

### Community 45 - "Message Composer"
Cohesion: 0.22
Nodes (13): ComposerDock(), AttachmentMenu(), Composer(), EmojiPanel, AttachmentInspectModal(), AttachmentThumbImage(), ComposerAttachmentTray(), useObjectUrl() (+5 more)

### Community 46 - "QR Encoding"
Cohesion: 0.18
Nodes (18): buildCodewords(), buildFunctionGrid(), encodeDataBits(), encodeQrMatrix(), formatBits(), GF_EXP, GF_LOG, gfMul() (+10 more)

### Community 47 - "Call Event Parsing"
Cohesion: 0.19
Nodes (16): CALL_EVENT_PREFIX, CallEventDirection, callEventFromLog(), CallOutcome, deriveOutcome(), DurationFormatConstructor, encodeCallEvent(), formatCallEventDuration() (+8 more)

### Community 48 - "Group Creation & Roles"
Cohesion: 0.17
Nodes (15): saveGroupAvatar(), CreateGroupChatInput, formatGroupChatError(), useCreateGroupChat(), validateGroupChatInput(), GroupPermissionsControl(), GroupPermissionsControlProps, PERMISSION_ITEMS (+7 more)

### Community 49 - "Message Text Rendering"
Cohesion: 0.28
Nodes (10): ContactMessage(), LocationMessage(), StickerMessage(), SystemMessage(), TextMessage(), MessageContent(), useMessageText(), Member (+2 more)

### Community 50 - "PWA Install Buttons"
Cohesion: 0.18
Nodes (10): DialogContent, DialogDescription, DialogFooter(), DialogHeader(), DialogOverlay, DialogTitle, InstallPwaButton(), label (+2 more)

### Community 51 - "LiveKit Room Connection"
Cohesion: 0.17
Nodes (7): useLiveKitRoom(), fetchLiveKitToken(), LiveKitJoinInfo, RoomConnectionDeps, RoomLike, startRoomConnection(), getAccessToken()

### Community 52 - "Toast Store"
Cohesion: 0.21
Nodes (13): NotifyOptions, createToastStore(), CreateToastStoreOptions, MAX_VISIBLE_TOASTS, toast, TOAST_DURATION_MS, TOAST_EXIT_MS, ToastAction (+5 more)

### Community 53 - "Media Upload & Preview"
Cohesion: 0.31
Nodes (13): MediaPreviewModal(), ModalMediaItem, cleanupUploads(), prepareAndUpload(), safeFilename(), uploadToStorage(), videoThumbnail(), useCreateStory() (+5 more)

### Community 54 - "Chat List Items"
Cohesion: 0.22
Nodes (10): Badge, BadgeProps, badgeVariants, ChatListItemSurface(), mediaIcons, SwipeActions(), SwipeActionsSurface(), ChatAction (+2 more)

### Community 55 - "Community Moderation"
Cohesion: 0.33
Nodes (14): Modal(), CommunityAuditLogModal(), CommunityBansModal(), CommunityMembersModerationModal(), SILENCE_PRESETS, TransferCommunityOwnershipModal(), CommunitySettingsActions(), parseCustomSilenceMinutes() (+6 more)

### Community 56 - "Call Start Flow"
Cohesion: 0.21
Nodes (13): CallStartError, isBusyError(), resolveParticipant(), startCall(), useStartCall(), isPermissionError(), requestCallPermissions(), canStartCallInPhase() (+5 more)

### Community 57 - "Chat UI Store"
Cohesion: 0.26
Nodes (10): useContactProfile(), useContactProfileActions(), directPairKey(), ChatModal, NoticeAction, useChatUIStore, CreateDirectChatInput, formatDirectChatError() (+2 more)

### Community 58 - "PWA Install Status"
Cohesion: 0.19
Nodes (9): rootElement, changes, InstallPrompt, listenForPwaInstall(), promptInstall(), standalone, status(), subscribe() (+1 more)

### Community 59 - "Auth Surfaces & Routing"
Cohesion: 0.29
Nodes (10): LandingPage, AuthCard(), AuthSurface(), AuthSurfaceCopy, LandingSurface(), LandingSurfaceCopy, lines(), PublicBrand() (+2 more)

### Community 60 - "Story Editor & i18n"
Cohesion: 0.26
Nodes (7): ConversationMessageKey, conversationStrings, formatConversationText(), SlidePlaybackReport, StoryCubeSlide(), safeStoryColor(), STORY_COLORS

### Community 61 - "Community Chat Creation"
Cohesion: 0.27
Nodes (6): modalStack, CreateCommunityChatModal(), CreationDialog(), useCreateCommunityChat(), useCreateCommunityChatDialog(), CommunityWritePolicy

### Community 62 - "App Navigation & Brand"
Cohesion: 0.38
Nodes (7): BrandLockup(), BrandMark(), AppNavigation(), cleanupDrafts(), useAppNavigation(), badgeText(), navigationUnread()

### Community 63 - "Emoji & Reactions"
Cohesion: 0.31
Nodes (6): QuickReactions(), EmojiPanel(), pickerComponents, EmojiPanel, ReactionsPicker(), resolveEmojiData()

### Community 65 - "Sheet Primitives"
Cohesion: 0.28
Nodes (8): SheetContent, SheetContentProps, SheetDescription, SheetFooter(), SheetHeader(), SheetOverlay, SheetTitle, sheetVariants

### Community 66 - "Community Actions & Types"
Cohesion: 0.33
Nodes (6): CommunityAction, Community, CommunityChat, CommunityMember, Tables, CommunityRole

### Community 67 - "Chat Background Store"
Cohesion: 0.42
Nodes (8): BackgroundRecord, CachedBackgroundRecord, deleteCustomBackground(), loadCustomBackground(), loadCustomBackgroundRecord(), makeKey(), openBackgroundDb(), saveCustomBackground()

### Community 68 - "Text Length Limits"
Cohesion: 0.50
Nodes (4): Textarea, EditMessageModal(), useEditMessageDialog(), MAX_TEXT_LENGTH

### Community 69 - "Avatar Upload"
Cohesion: 0.40
Nodes (3): deleteAvatarFile(), optimizeAvatar(), readImageDimensions()

### Community 70 - "Call Controls"
Cohesion: 0.67
Nodes (3): CallControls(), CallControlState, CallRoundButton()

## Knowledge Gaps
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `useAuth()` connect `Communities & Roles API` to `Settings & I18n Surfaces`, `Channel Chat View`, `Conversation Controller`, `Auth & Push Notifications`, `Message Media & Avatars`, `Chats Data & Display`, `Novedades Feed Providers`, `Chat Settings Layer`, `Offline Outbox Sync`, `Call UI & Events`, `Router & Authentication`, `Settings Surfaces & UI`, `Chat Background Validation`, `Chat Navigation & Invites`, `Message Bubbles & Header`, `Group Permissions & Roles`, `Message Actions & Types`, `Call Provider & Modals`, `Composer Controller & Drafts`, `App Shell & Connectivity`, `Voice Recording`, `Auth Routes & Onboarding`, `Auth Surfaces & Forms`, `Novedades Navigation`, `Channel & Story Creation`, `Story Viewer & Avatar`, `Message Actions Matrix`, `Chat Options & Reporting`, `Authenticated Layout`, `Security Banners`, `Channel Info & Staff`, `Group Creation & Roles`, `Media Upload & Preview`, `Chat List Items`, `Community Moderation`, `Call Start Flow`, `Chat UI Store`, `Auth Surfaces & Routing`, `Community Chat Creation`?**
  _High betweenness centrality (0.120) - this node is a cross-community bridge._
- **Should `Settings & I18n Surfaces` be split into smaller, more focused modules?**
  _Cohesion score 0.06184210526315789 - nodes in this community are weakly interconnected._
- **Why does `Button` connect `Chat Settings Layer` to `Settings & I18n Surfaces`, `Channel Chat View`, `Auth & Push Notifications`, `Chats Data & Display`, `Novedades Feed Providers`, `Communities & Roles API`, `Chat List & Text`, `Router & Authentication`, `Clipboard Image Paste`, `Settings Surfaces & UI`, `Chat Navigation & Invites`, `Shared Files & Formatters`, `UI Primitives & Utilities`, `Group Permissions & Roles`, `App Shell & Connectivity`, `Voice Recording`, `Auth Routes & Onboarding`, `Auth Surfaces & Forms`, `Novedades Navigation`, `Channel & Story Creation`, `Story Viewer & Avatar`, `Message Actions Matrix`, `Communities Navigation`, `Authenticated Layout`, `Channel Info & Staff`, `Message Composer`, `Group Creation & Roles`, `PWA Install Buttons`, `Media Upload & Preview`, `Community Moderation`, `Auth Surfaces & Routing`, `Story Editor & i18n`, `Community Chat Creation`, `Text Length Limits`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **Should `Channel Chat View` be split into smaller, more focused modules?**
  _Cohesion score 0.062317429406037 - nodes in this community are weakly interconnected._
- **Why does `cn()` connect `UI Primitives & Utilities` to `Channel Chat View`, `Chat Settings Layer`, `Call UI & Events`, `Settings Surfaces & UI`, `Chat Navigation & Invites`, `Shared Files & Formatters`, `Message Bubbles & Header`, `Group Permissions & Roles`, `App Shell & Connectivity`, `Voice Recording`, `Auth Surfaces & Forms`, `Novedades Navigation`, `Appearance & Theme`, `Story Viewer & Avatar`, `Toasts & Language`, `Communities Navigation`, `Authenticated Layout`, `Floating Call Window`, `Message Composer`, `PWA Install Buttons`, `Chat List Items`, `Auth Surfaces & Routing`, `App Navigation & Brand`, `Sheet Primitives`, `Text Length Limits`, `Call Controls`?**
  _High betweenness centrality (0.049) - this node is a cross-community bridge._
- **Should `Conversation Controller` be split into smaller, more focused modules?**
  _Cohesion score 0.08735733099209833 - nodes in this community are weakly interconnected._
- **Should `Auth & Push Notifications` be split into smaller, more focused modules?**
  _Cohesion score 0.07093253968253968 - nodes in this community are weakly interconnected._