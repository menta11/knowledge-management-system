import { create } from 'zustand';
import { aiApi } from '../api/ai';
import type { AIConversation, AIMessage, ConversationCreate } from '../types';

interface AIState {
  conversations: AIConversation[];
  currentConversationId: string | null;
  messages: AIMessage[];
  loading: boolean;
  sending: boolean;

  fetchConversations: () => Promise<void>;
  createConversation: (data?: ConversationCreate) => Promise<AIConversation>;
  deleteConversation: (id: string) => Promise<void>;
  setCurrentConversation: (id: string | null) => void;
  fetchMessages: (conversationId: string) => Promise<void>;
  sendMessage: (content: string, documentId?: string) => Promise<void>;
}

export const useAIStore = create<AIState>((set, get) => ({
  conversations: [],
  currentConversationId: null,
  messages: [],
  loading: false,
  sending: false,

  fetchConversations: async () => {
    try {
      const conversations = await aiApi.conversations();
      set({ conversations });
    } catch {
      // ignore
    }
  },

  createConversation: async (data) => {
    const conversation = await aiApi.createConversation(data);
    set((state) => ({
      conversations: [conversation, ...state.conversations],
      currentConversationId: conversation.id,
      messages: [],
    }));
    return conversation;
  },

  deleteConversation: async (id) => {
    await aiApi.deleteConversation(id);
    set((state) => {
      const conversations = state.conversations.filter((c) => c.id !== id);
      const currentConversationId =
        state.currentConversationId === id
          ? conversations[0]?.id ?? null
          : state.currentConversationId;
      return { conversations, currentConversationId };
    });
  },

  setCurrentConversation: (id) => {
    set({ currentConversationId: id, messages: [] });
    if (id) {
      get().fetchMessages(id);
    }
  },

  fetchMessages: async (conversationId) => {
    set({ loading: true });
    try {
      const messages = await aiApi.messages(conversationId);
      set({ messages, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  sendMessage: async (content, documentId?) => {
    const { currentConversationId } = get();
    if (!currentConversationId) return;

    // 乐观更新：先显示用户消息
    const tempUserMsg: AIMessage = {
      id: `temp-${Date.now()}`,
      conversation_id: currentConversationId,
      role: 'user',
      content,
      tokens_used: null,
      created_at: new Date().toISOString(),
    };
    set((state) => ({ messages: [...state.messages, tempUserMsg], sending: true }));

    try {
      const aiMsg = await aiApi.sendMessage(currentConversationId, content, documentId);
      set((state) => ({
        messages: [...state.messages, aiMsg],
        sending: false,
      }));
    } catch {
      const errorMsg: AIMessage = {
        id: `error-${Date.now()}`,
        conversation_id: currentConversationId,
        role: 'assistant',
        content: 'AI 请求失败，请检查 AI 服务商配置是否正确（设置 → AI 模型配置 → 测试连接）。',
        tokens_used: null,
        created_at: new Date().toISOString(),
      };
      set((state) => ({ messages: [...state.messages, errorMsg], sending: false }));
    }
  },
}));
