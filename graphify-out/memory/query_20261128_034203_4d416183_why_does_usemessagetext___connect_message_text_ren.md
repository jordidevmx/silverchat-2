---
type: "query"
date: "2026-11-28T03:42:03.231568+00:00"
question: "Why does useMessageText() connect Message Text Rendering to Message Bubbles, Settings & I18n, Chat Settings and Calls?"
contributor: "graphify"
outcome: "useful"
source_nodes: ["useMessageText()", "useI18n()", "MessageBubble()", "useChatSettingsLayer()", "ChannelView.tsx", "CallEventCard()", "ChatSettingsLayer()"]
---

# Q: Why does useMessageText() connect Message Text Rendering to Message Bubbles, Settings & I18n, Chat Settings and Calls?

## Answer

Expanded from original query via vocab: [message, text, i18n, bubble, chat, settings, channel, view, call, conversation, actions, composer]. Used explain + undirected paths. useMessageText() (features/messages/i18n.ts:L4, community 49 Message Text Rendering, degree 185) is a thin adapter that calls useI18n() at features/messages/i18n.ts:L5 and is imported/called by 185 connections across nearly every text-rendering surface. 1-hop: calls MessageBubble() at features/messages/components/MessageBubble.tsx:L48; calls useI18n() at features/messages/i18n.ts:L5; calls useChatSettingsLayer() at features/chat-settings/hooks/useChatSettingsLayer.ts:L21; imports ChannelView.tsx at features/novedades/components/channels/ChannelView.tsx:L18. 2-hop: MessageBubble.tsx:L19 -> CallEventCard() via MessageBubble.tsx:L12; ChatOptionsMenu.tsx:L24 -> ChatDetails via L25 (15 equal routes); ChatOptionsMenu():L63 -> ChatSettingsLayer() via ChatSettingsLayer.tsx:L54 (12 equal routes). All cited edges EXTRACTED. Same graph health caveat: 19 dangling, 48 collapsed edges.

## Outcome

- Signal: useful

## Source Nodes

- useMessageText()
- useI18n()
- MessageBubble()
- useChatSettingsLayer()
- ChannelView.tsx
- CallEventCard()
- ChatSettingsLayer()