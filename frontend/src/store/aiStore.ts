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
  addMessages: (messages: { role: string; content: string }[]) => Promise<void>;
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

  addMessages: async (messages) => {
    const { currentConversationId } = get();
    if (!currentConversationId) return;

    // 乐观更新：先显示所有消息
    const tempMessages: AIMessage[] = messages.map((m, i) => ({
      id: `temp-batch-${Date.now()}-${i}`,
      conversation_id: currentConversationId,
      role: m.role as AIMessage['role'],
      content: m.content,
      tokens_used: null,
      created_at: new Date().toISOString(),
    }));
    set((state) => ({ messages: [...state.messages, ...tempMessages], sending: true }));

    try {
      const savedMessages = await aiApi.saveMessages(currentConversationId, messages);
      // 用服务端返回的真实消息替换临时消息
      set((state) => ({
        messages: [
          ...state.messages.filter((m) => !m.id.startsWith('temp-batch-')),
          ...savedMessages,
        ],
        sending: false,
      }));
    } catch {
      set((state) => ({
        messages: state.messages.map((m) =>
          m.id.startsWith('temp-batch-')
            ? { ...m, content: `${m.content}\n\n⚠️ 保存失败` }
            : m,
        ),
        sending: false,
      }));
    }
  },
}));
