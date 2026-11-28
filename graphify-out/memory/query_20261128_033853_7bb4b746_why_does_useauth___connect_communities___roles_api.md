---
type: "query"
date: "2026-11-28T03:38:53.954498+00:00"
question: "Why does useAuth() connect Communities & Roles API to Settings & I18n Surfaces, Channel Chat View, Conversation Controller, Auth & Push Notifications and other communities?"
contributor: "graphify"
outcome: "useful"
source_nodes: ["useAuth()", "useConversationController()", "Conversation()", "usePreferences()", "refreshCommunities()"]
---

# Q: Why does useAuth() connect Communities & Roles API to Settings & I18n Surfaces, Channel Chat View, Conversation Controller, Auth & Push Notifications and other communities?

## Answer

Expanded from original query via vocab: [auth, authenticated, provider, communities, roles, settings, channel, chat, conversation, controller, push, notification]. BFS was too broad (939 nodes); traced with explain + undirected paths. useAuth() (lib/auth-provider.tsx:L38, community 10, degree 251) is a cross-cutting dependency consumed by imports/calls from nearly every feature, not a logical bridge between domains. 1-hop edges: calls useConversationController() at features/messages/hooks/useConversationController.ts:L23; calls Conversation() at routes/_authenticated.chats..tsx:L44. 2-hop edges: useAuth() imports chat-background-provider.tsx at app/providers/chat-background-provider.tsx:L13 which imports usePreferences() at L12 (features/settings/preferences-provider.tsx:L180); useAuth() imports useAddMembers.ts at features/chat-settings/hooks/useAddMembers.ts:L6 which imports refreshCommunities() at L3. Direct imports also from hooks.ts:L2, useComposerController.ts:L4, _authenticated.tsx:L17, MessageList.tsx:L11, CallProvider.tsx:L5, preferences-provider.tsx:L13. All cited edges are EXTRACTED. Caveat: graph health reported 19 dangling and 48 collapsed edges.

## Outcome

- Signal: useful

## Source Nodes

- useAuth()
- useConversationController()
- Conversation()
- usePreferences()
- refreshCommunities()