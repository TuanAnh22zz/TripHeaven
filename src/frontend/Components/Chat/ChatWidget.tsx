import React, { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  createChatConversation,
  deleteChatConversation,
  getChatConversation,
  listChatConversations,
  streamChatMessage,
} from '../../services/chat.service';
import { ChatMessageView } from '../../types/chat.types';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowUp, faBookOpen, faClockRotateLeft, faCompass, faMapLocationDot, faPaperPlane, faPlane, faPlus, faTrash, faUsers } from '@fortawesome/free-solid-svg-icons';
import { Link } from 'react-router-dom';

const suggestions = [
  { text: 'Tìm tour Đà Lạt', icon: faMapLocationDot },
  { text: 'Điểm đến cho gia đình', icon: faUsers },
  { text: 'Kinh nghiệm du lịch', icon: faBookOpen },
];

function renderInlineMarkdown(text: string, lineKey: string) {
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)]+\)|https?:\/\/[^\s]+)/g;
  const pieces = text.split(pattern);
  return pieces.map((piece, index) => {
    if (piece.startsWith('**') && piece.endsWith('**')) return <strong key={`${lineKey}-${index}`} className="font-semibold text-slate-800">{piece.slice(2, -2)}</strong>;
    if (piece.startsWith('`') && piece.endsWith('`')) return <code key={`${lineKey}-${index}`} className="rounded bg-slate-100 px-1 py-0.5 text-[0.92em] text-main">{piece.slice(1, -1)}</code>;
    const markdownLink = piece.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    const url = markdownLink?.[2] || (piece.startsWith('http') ? piece.replace(/[),.!?]+$/, '') : '');
    if (url) return <a key={`${lineKey}-${index}`} href={url} target="_blank" rel="noreferrer" className="break-all text-main underline underline-offset-2">{markdownLink?.[1] || url}</a>;
    return piece;
  });
}

function AssistantText({ content }: { content: string }) {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  const isTableRow = (line: string) => line.trim().startsWith('|') && line.trim().includes('|');
  const cells = (line: string) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
  const isTableDivider = (line: string) => isTableRow(line) && cells(line).every((cell) => /^:?-{3,}:?$/.test(cell));
  let index = 0;
  while (index < lines.length) {
    if (index + 1 < lines.length && isTableRow(lines[index]) && isTableDivider(lines[index + 1])) {
      const tableKey = `table-${index}`;
      const headers = cells(lines[index]);
      const rows: string[][] = [];
      index += 2;
      while (index < lines.length && isTableRow(lines[index])) {
        rows.push(cells(lines[index]));
        index += 1;
      }
      blocks.push(<div key={tableKey} className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[460px] border-collapse text-left text-xs sm:text-sm"><thead className="bg-main/5 text-slate-800"><tr>{headers.map((cell, cellIndex) => <th key={cellIndex} className="border-b border-slate-200 px-3 py-2.5 font-semibold">{renderInlineMarkdown(cell, `${tableKey}-head-${cellIndex}`)}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={rowIndex} className="even:bg-slate-50">{headers.map((_, cellIndex) => <td key={cellIndex} className="border-b border-slate-100 px-3 py-2.5 align-top">{renderInlineMarkdown(row[cellIndex] || '—', `${tableKey}-${rowIndex}-${cellIndex}`)}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }

    const line = lines[index];
    const trimmed = line.trim();
    if (!trimmed) {
      blocks.push(<div key={`line-${index}`} className="h-1" />);
      index += 1;
      continue;
    }
    const heading = trimmed.match(/^#{1,3}\s+(.+)$/);
    if (heading) blocks.push(<p key={`line-${index}`} className="pt-1 font-semibold text-slate-800">{renderInlineMarkdown(heading[1], `line-${index}`)}</p>);
    else {
      const bullet = trimmed.match(/^(?:[-*•])\s+(.+)$/);
      const numbered = trimmed.match(/^\d+[.)]\s+(.+)$/);
      if (bullet) blocks.push(<div key={`line-${index}`} className="flex gap-2 pl-1"><span className="text-main">•</span><span>{renderInlineMarkdown(bullet[1], `line-${index}`)}</span></div>);
      else if (numbered) blocks.push(<div key={`line-${index}`} className="pl-1">{renderInlineMarkdown(trimmed, `line-${index}`)}</div>);
      else blocks.push(<p key={`line-${index}`}>{renderInlineMarkdown(line, `line-${index}`)}</p>);
    }
    index += 1;
  }
  return <div className="space-y-2">{blocks}</div>;
}

interface ChatWidgetProps {
  embedded?: boolean;
  initialPrompt?: string;
  onClose?: () => void;
}

const ChatWidget: React.FC<ChatWidgetProps> = (props) => {
  const { user, token } = useAuth();
  return <ChatSession key={user?.user_id ?? 'guest'} {...props} firstName={user?.first_name} token={token} />;
};

function ChatSession({ embedded = false, initialPrompt = '', onClose, firstName, token }: ChatWidgetProps & {
  firstName?: string;
  token: string | null;
}) {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(embedded);
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [conversations, setConversations] = useState<any[]>([]);
  const [messages, setMessages] = useState<ChatMessageView[]>([]);
  const [input, setInput] = useState(initialPrompt);
  const scrollRef = useRef<HTMLDivElement>(null);
  const initialized = useRef(false);

  useEffect(() => {
    if (!isOpen || initialized.current) return;
    initialized.current = true;
    void initialize();
  }, [isOpen]);

  useEffect(() => {
    if (initialPrompt) setInput(initialPrompt);
  }, [initialPrompt]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, isSending]);

  const initialize = async () => {
    setIsLoading(true);
    try {
      const list = await listChatConversations(token);
      setConversations(list);
      if (list.length) {
        await openConversation(list[0].conversation_id);
      } else {
        const created = await createChatConversation(token);
        setConversationId(created.conversation_id);
        setMessages([]);
        await refreshConversations();
      }
    } catch (error) {
      initialized.current = false;
      console.error('Không thể khởi tạo chat:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const refreshConversations = async () => {
    try { setConversations(await listChatConversations(token)); } catch { /* keep the current chat usable */ }
  };

  const openConversation = async (id: number) => {
    setIsLoading(true);
    try {
      const result = await getChatConversation(id, token);
      setConversationId(id);
      setMessages((result.messages || []).map((message: any) => ({
        role: message.role,
        content: message.content,
        sources: message.sources || [],
        tours: message.tour_cards || [],
      })));
    } catch (error) {
      console.error('Không thể tải hội thoại:', error);
    } finally {
      setIsLoading(false);
      setShowHistory(false);
    }
  };

  const startNewConversation = async () => {
    setIsLoading(true);
    try {
      const created = await createChatConversation(token);
      setConversationId(created.conversation_id);
      setMessages([]);
      await refreshConversations();
      setShowHistory(false);
    } catch (error) {
      console.error('Không thể tạo hội thoại:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const removeConversation = async (event: React.MouseEvent, id: number) => {
    event.stopPropagation();
    try {
      await deleteChatConversation(id, token);
      const remaining = conversations.filter((item) => item.conversation_id !== id);
      setConversations(remaining);
      if (conversationId === id) {
        if (remaining.length) await openConversation(remaining[0].conversation_id);
        else await startNewConversation();
      }
    } catch (error) {
      console.error('Không thể xóa hội thoại:', error);
    }
  };

  const send = async (rawMessage: string, retryIndex?: number) => {
    const text = rawMessage.trim();
    if (!text || isLoading || isSending) return;
    let activeConversationId = conversationId;
    if (!activeConversationId) {
      try {
        const created = await createChatConversation(token);
        activeConversationId = created.conversation_id;
        setConversationId(activeConversationId);
      } catch {
        setMessages((items) => [...items, { role: 'assistant', content: 'Chưa thể kết nối với trợ lý lúc này. Bạn thử lại sau nhé.' }]);
        return;
      }
    }
    if (!activeConversationId) return;

    if (retryIndex === undefined) setInput('');
    setIsSending(true);
    const assistantMessageIndex = retryIndex ?? messages.length + 1;
    setMessages((items) => {
      const withoutOldSuggestions = items.map((item) => ({ ...item, quickReplies: undefined }));
      if (retryIndex !== undefined) return withoutOldSuggestions.map((item, index) => index === retryIndex ? { role: 'assistant', content: '', status: 'understanding', failed: false } : item);
      return [...withoutOldSuggestions, { role: 'user', content: text }, { role: 'assistant', content: '', status: 'understanding' }];
    });
    const updateAssistant = (update: (message: ChatMessageView) => ChatMessageView) => {
      setMessages((items) => items.map((item, index) =>
        index === assistantMessageIndex && item.role === 'assistant' ? update(item) : item,
      ));
    };
    const markFailed = (message: string) => updateAssistant((item) => ({
      ...item, content: item.content || message, failed: true,
    }));
    try {
      await streamChatMessage(activeConversationId, text, token, {
        onStatus: (status) => updateAssistant((item) => item.content ? item : { ...item, status }),
        onDelta: (delta) => updateAssistant((item) => ({ ...item, content: item.content + delta, status: undefined })),
        onSources: (sources, tours, finalAnswer) => updateAssistant((item) => ({
          ...item, sources, tours, content: finalAnswer ?? item.content,
        })),
        onComplete: (quickReplies) => updateAssistant((item) => ({ ...item, quickReplies, status: undefined })),
        onError: markFailed,
      });
      await refreshConversations();
    } catch (error) {
      markFailed(error instanceof Error ? error.message : 'Không gửi được tin nhắn.');
    } finally {
      setIsSending(false);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void send(input);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void send(input);
    }
  };

  const widgetContent = (
    <div className={embedded ? 'flex w-full justify-center font-sans' : 'fixed bottom-32 right-10 z-[1100] font-sans'}>
      {isOpen && (
        <section
          className={`${embedded ? 'h-[min(700px,calc(100vh-120px))] w-[min(820px,calc(100vw-32px))]' : 'mb-3 h-[min(680px,82vh)] w-[min(390px,calc(100vw-24px))]'} flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl`}
          aria-label="Trợ lý du lịch Trip Heaven"
        >
          <header className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-white px-4 py-3.5 text-slate-800 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-main text-base text-white">
                <FontAwesomeIcon icon={faCompass} />
              </div>
              <div className="min-w-0">
                <strong className="block truncate text-sm font-semibold">Trip Heaven AI</strong>
                  <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                  <span className={`h-1.5 w-1.5 rounded-full ${isSending ? 'animate-pulse bg-amber-500' : 'bg-main'}`} />
                  {isSending ? 'Đang theo dõi nhu cầu của bạn' : 'Đang sẵn sàng hỗ trợ'}
                </span>
              </div>
            </div>
            <div className="relative flex shrink-0 items-center gap-1.5">
              <button type="button" aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới" disabled={isLoading || isSending} onClick={startNewConversation} className="flex h-9 w-9 items-center justify-center rounded-lg text-sm text-slate-500 transition hover:bg-main/10 hover:text-main">
                <FontAwesomeIcon icon={faPlus} />
              </button>
              <button type="button" aria-label="Lịch sử trò chuyện" title="Lịch sử trò chuyện" onClick={() => setShowHistory((open) => !open)} className={`flex h-9 w-9 items-center justify-center rounded-lg text-sm transition ${showHistory ? 'bg-main/10 text-main' : 'text-slate-500 hover:bg-main/10 hover:text-main'}`}>
                <FontAwesomeIcon icon={faClockRotateLeft} />
              </button>
              {!embedded && <button type="button" aria-label="Đóng chat" title="Đóng chat" onClick={() => setIsOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-lg text-xl text-slate-500 transition hover:bg-slate-100">×</button>}
            </div>
          </header>

          {showHistory && (
            <div className="max-h-52 shrink-0 overflow-y-auto border-b border-slate-100 bg-white p-3">
              <p className="mb-2 px-2 text-xs font-semibold text-slate-500">Cuộc trò chuyện gần đây</p>
              {conversations.length ? conversations.map((conversation) => (
                <div key={conversation.conversation_id} className="mb-1 flex items-center gap-1 rounded-xl pr-1 transition hover:bg-main/10">
                  <button disabled={isLoading || isSending} onClick={() => void openConversation(conversation.conversation_id)} className="min-w-0 flex-1 truncate px-3 py-2.5 text-left text-sm text-slate-600 hover:text-main">{conversation.title}</button>
                  <button type="button" aria-label="Xóa cuộc trò chuyện" title="Xóa cuộc trò chuyện" disabled={isLoading || isSending} onClick={(event) => void removeConversation(event, conversation.conversation_id)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><FontAwesomeIcon icon={faTrash} className="text-xs" /></button>
                </div>
              )) : <p className="rounded-xl bg-slate-50 px-3 py-3 text-sm text-slate-500">Chưa có cuộc trò chuyện nào.</p>}
            </div>
          )}

          <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto bg-[#f8faf8] p-4 sm:p-6">
            {isLoading && (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                <span className="h-2 w-2 animate-pulse rounded-full bg-main" /> Đang chuẩn bị chuyến đi của bạn...
              </div>
            )}
            {!isLoading && messages.length === 0 && (
              <div className="flex min-h-full flex-col items-center justify-center py-6 text-center">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-main/10 text-lg text-main">
                  <FontAwesomeIcon icon={faCompass} />
                </div>
                <h2 className="text-lg font-semibold text-slate-800 sm:text-xl">Chào{firstName ? ` ${firstName}` : ''}, bạn muốn khám phá đâu?</h2>
                <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">Hỏi mình về tour, điểm đến hoặc kinh nghiệm du lịch.</p>
                <div className="mt-5 flex w-full max-w-2xl flex-wrap justify-center gap-2">
                  {suggestions.map((suggestion) => (
                    <button key={suggestion.text} onClick={() => void send(suggestion.text)} className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 transition hover:border-main/40 hover:bg-main/5 hover:text-main">
                      <FontAwesomeIcon icon={suggestion.icon} className="text-main" />
                      {suggestion.text}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((message, index) => {
              const isUser = message.role === 'user';
              return (
                <div key={`${index}-${message.role}`} className={`flex items-end gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}>
                  {!isUser && <div className="mb-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-main text-xs text-white shadow-sm"><FontAwesomeIcon icon={faCompass} /></div>}
                  <div className={`${isUser ? 'max-w-[86%] sm:max-w-[78%]' : 'max-w-[88%] flex-1'}`}>
                    {!isUser && <div className="mb-1.5 ml-1 text-[11px] font-medium text-slate-500">Trip Heaven AI</div>}
                    <div className={`break-words text-[13px] leading-6 sm:text-sm ${isUser ? 'whitespace-pre-wrap rounded-2xl rounded-br-md bg-main px-4 py-2.5 text-white shadow-md shadow-[0_5px_15px_rgba(76,175,80,0.2)]' : 'rounded-2xl rounded-bl-md border border-slate-100 bg-white px-4 py-3 text-slate-700 shadow-sm'}`}>
                      {message.content ? (isUser ? message.content : <AssistantText content={message.content} />) : isSending && index === messages.length - 1 ? <span className="inline-flex items-center gap-2 text-slate-500"><span className="h-1.5 w-1.5 animate-bounce rounded-full bg-main" />{message.status === 'searching' ? 'Đang tìm tour phù hợp...' : message.status === 'answering' ? 'Đang soạn gợi ý...' : 'Đang tìm hiểu nhu cầu...'}</span> : ''}
                    </div>
                    {!isUser && !isSending && message.quickReplies?.length ? <div className="mt-2 flex flex-wrap gap-2">{message.quickReplies.map((reply) => <button key={reply} type="button" onClick={() => void send(reply)} className="rounded-full border border-main/25 bg-white px-3 py-1.5 text-xs font-medium text-[#388e3c] transition hover:border-main hover:bg-main/10">{reply}</button>)}</div> : null}
                    {!isUser && message.failed && <button type="button" onClick={() => { const precedingUser = [...messages.slice(0, index)].reverse().find((item) => item.role === 'user'); if (precedingUser) void send(precedingUser.content, index); }} disabled={isSending} className="mt-2 rounded-lg border border-main/20 px-3 py-1.5 text-xs font-semibold text-main hover:bg-main/5 disabled:opacity-50">Thử lại</button>}
                    {!isUser && message.tours?.map((tour) => (
                      <article key={tour.tour_id} className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md shadow-slate-900/5">
                        {tour.image && <img src={tour.image} alt={tour.name} className="h-36 w-full object-cover sm:h-44" />}
                        <div className="p-4">
                          <h3 className="text-sm font-bold text-slate-800">{tour.name}</h3>
                          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500"><FontAwesomeIcon icon={faMapLocationDot} className="text-main" />{tour.duration_days} ngày · {tour.destinations.join(', ')}</p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {tour.price_options.slice(0, 2).map((price) => <span key={price.label} className="rounded-lg bg-main/10 px-2.5 py-1.5 text-xs font-semibold text-main">{price.label}: {price.price.toLocaleString('vi-VN')} ₫</span>)}
                          </div>
                          <button type="button" onClick={() => { if (embedded) onClose?.(); else setIsOpen(false); navigate(`/trip/${tour.tour_id}`); }} className="mt-4 rounded-xl bg-main px-4 py-2 text-xs font-bold text-white transition hover:brightness-95">Xem chi tiết tour <span aria-hidden="true">→</span></button>
                        </div>
                      </article>
                    ))}
                    {!isUser && message.sources?.length ? <div className="mt-2 flex flex-wrap items-center gap-1.5 px-1 text-[10px] text-slate-400"><span><FontAwesomeIcon icon={faCompass} className="mr-1 text-main" />Nguồn:</span>{message.sources.map((source) => source.url && source.url.startsWith('/') ? <Link key={source.key} to={source.url} className="rounded-full bg-main/5 px-2 py-1 font-medium text-main hover:bg-main/10">[{source.ref}] {source.title}</Link> : <span key={source.key} className="rounded-full bg-slate-100 px-2 py-1">[{source.ref}] {source.title}</span>)}</div> : null}
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={onSubmit} className="shrink-0 border-t border-slate-100 bg-white px-3 pb-3 pt-3 sm:px-4">
            <div className="flex items-end gap-2 rounded-[22px] border border-slate-200 bg-slate-50 p-2 transition focus-within:border-main focus-within:bg-white focus-within:shadow-[0_0_0_3px_rgba(76,175,80,0.14)]">
              <textarea value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={onKeyDown} rows={1} maxLength={4000} placeholder="Bạn muốn đi đâu tiếp theo?" aria-label="Tin nhắn gửi trợ lý" className="max-h-24 min-h-10 flex-1 resize-y bg-transparent px-2.5 py-2.5 text-sm text-slate-700 outline-none placeholder:text-slate-400" />
              <button type="submit" disabled={!input.trim() || isLoading || isSending} aria-label="Gửi tin nhắn" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[15px] bg-main text-sm text-white shadow-sm transition hover:brightness-95 hover:shadow-md disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none">
                <FontAwesomeIcon icon={faArrowUp} />
              </button>
            </div>
            <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[9px] text-slate-400 sm:text-[10px]"><FontAwesomeIcon icon={faPaperPlane} /> Enter để gửi · Shift + Enter để xuống dòng</p>
          </form>
        </section>
      )}
      {!embedded && (
        <div className="group relative flex h-[70px] w-[70px] items-center justify-center">
          <div className="absolute h-full w-full animate-spin_slow rounded-full border-2 border-dashed border-main transition duration-500 group-hover:border-[#43A047]" />
          <button type="button" onClick={() => setIsOpen((open) => !open)} aria-label={isOpen ? 'Đóng trợ lý du lịch' : 'Mở trợ lý du lịch'} title={isOpen ? 'Đóng trợ lý du lịch' : 'Mở trợ lý du lịch'} className="relative flex h-[60px] w-[60px] items-center justify-center rounded-full bg-main text-xl text-white shadow-lg transition duration-500 group-hover:scale-105 group-hover:bg-[#43A047]">
            {isOpen ? '×' : <FontAwesomeIcon icon={faPlane} />}
          </button>
        </div>
      )}
    </div>
  );

  return embedded ? widgetContent : createPortal(widgetContent, document.body);
}

export default ChatWidget;
