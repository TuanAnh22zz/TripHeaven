import axios from 'axios';
import api from './api';
import type { ChatSource, ChatTourCard } from '../types/chat.types';

const GUEST_TOKEN_KEY = 'tripheaven_chat_guest_token';
const chatApi = axios.create({ baseURL: api.defaults.baseURL });
let pendingCreation = Promise.resolve();

function chatHeaders(token: string | null): Record<string, string> {
  const guestToken = sessionStorage.getItem(GUEST_TOKEN_KEY);
  return {
    ...(guestToken ? { 'x-chat-guest-token': guestToken } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export function createChatConversation(token: string | null) {
  // Both chat launchers share one browser session. Read its guest token after the previous creation finishes.
  const creation = pendingCreation.then(async () => {
    const response = await chatApi.post('/chat/conversations', { title: 'Cuộc trò chuyện mới' }, {
      headers: chatHeaders(token),
    });
    const result = response.data?.data ?? response.data;
    if (result.guest_token) sessionStorage.setItem(GUEST_TOKEN_KEY, result.guest_token);
    return result.conversation;
  });
  pendingCreation = creation.then(() => undefined, () => undefined);
  return creation;
}

export async function listChatConversations(token: string | null) {
  const response = await chatApi.get('/chat/conversations', { headers: chatHeaders(token) });
  const result = response.data?.data ?? response.data;
  return Array.isArray(result) ? result : [];
}

export async function getChatConversation(id: number, token: string | null) {
  const response = await chatApi.get(`/chat/conversations/${id}`, { headers: chatHeaders(token) });
  return response.data?.data ?? response.data;
}

export async function deleteChatConversation(id: number, token: string | null) {
  const response = await chatApi.delete(`/chat/conversations/${id}`, { headers: chatHeaders(token) });
  return response.data?.data ?? response.data;
}

export async function streamChatMessage(
  id: number,
  message: string,
  token: string | null,
  handlers: {
    onDelta: (text: string) => void;
    onSources: (sources: ChatSource[], tours: ChatTourCard[], finalAnswer?: string) => void;
    onStatus: (status: string) => void;
    onComplete: (quickReplies: string[]) => void;
    onError: (message: string) => void;
  },
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
    ...chatHeaders(token),
  };

  const response = await fetch(`${chatApi.defaults.baseURL}/chat/conversations/${id}/messages`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ message }),
  });
  if (!response.ok || !response.body) {
    const errorPayload = await response.json().catch(() => null);
    throw new Error(errorPayload?.message || 'Không gửi được tin nhắn.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() || '';
    for (const frame of frames) {
      const eventLine = frame.split('\n').find((line) => line.startsWith('event:'));
      const dataLine = frame.split('\n').find((line) => line.startsWith('data:'));
      if (!eventLine || !dataLine) continue;
      const event = eventLine.slice(6).trim();
      let data: any;
      try { data = JSON.parse(dataLine.slice(5).trim()); } catch { continue; }
      if (event === 'status') handlers.onStatus(data.status || 'answering');
      if (event === 'delta') handlers.onDelta(data.content || '');
      if (event === 'sources') handlers.onSources(data.sources || [], data.tours || []);
      if (event === 'complete') {
        handlers.onSources(data.sources || [], data.tours || [], typeof data.answer === 'string' ? data.answer : undefined);
        handlers.onComplete(Array.isArray(data.quick_replies) ? data.quick_replies : []);
      }
      if (event === 'chat_error') handlers.onError(data.message || 'Đã xảy ra lỗi khi trả lời.');
    }
  }
}
