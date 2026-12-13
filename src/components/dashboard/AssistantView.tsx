import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { AlertCircle, Bot, Check, Copy, Plus, RefreshCw, Send, Trash2 } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';

const SUGGESTED_PROMPTS = [
  'Which products have increasing demand in Uttarakhand?',
  'What is the predicted apple price in Nainital?',
  'When is the best expected time to sell honey?',
  'What are the sustainable tourism opportunities in Mussoorie and Almora?',
  'How can mountain farmers improve profitability?',
];

export const AIAssistantView: React.FC = () => {
  const {
    selectedDistrict,
    activeProduct,
    activeHorizonDays,
    chatSessions,
    activeChatSessionId,
    chatMessages,
    chatSending,
    chatError,
    lastPromptText,
    sendChatMessage,
    retryLastChatMessage,
    startNewChatSession,
    selectChatSession,
    deleteChatSessionById,
    clearActiveChat,
  } = useApp();

  const [input, setInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatSending]);

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || chatSending) return;
    if (!promptText) setInput('');
    await sendChatMessage(text);
  };

  const handleCopy = (id: string, content: string) => {
    navigator.clipboard.writeText(content).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    });
  };

  return (
    <div className="grid lg:grid-cols-12 gap-6 min-h-[640px]">
      {/* Chat History Sidebar */}
      <div className="lg:col-span-3 p-4 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 flex flex-col justify-between space-y-4">
        <div className="space-y-3">
          <button
            type="button"
            onClick={startNewChatSession}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#173F35] text-[#F7F5ED] text-xs font-semibold hover:bg-[#285B48] cursor-pointer"
          >
            <Plus className="w-4 h-4" /> New Conversation
          </button>

          <p className="text-xs font-semibold text-[#252C29]/60 dark:text-[#F2EFE5]/60 px-1">
            Saved Sessions
          </p>

          <div className="space-y-1 max-h-[420px] overflow-y-auto">
            {chatSessions.length === 0 ? (
              <p className="text-xs text-[#252C29]/55 dark:text-[#F2EFE5]/55 px-1 py-2">
                No saved conversations yet.
              </p>
            ) : (
              chatSessions.map((s) => (
                <div
                  key={s.id}
                  className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs cursor-pointer ${
                    activeChatSessionId === s.id
                      ? 'bg-[#EFEEE4] dark:bg-[#285B48]/40 font-semibold text-[#173F35] dark:text-white'
                      : 'hover:bg-[#F7F5ED] dark:hover:bg-white/5'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectChatSession(s.id)}
                    className="flex-1 text-left truncate cursor-pointer"
                  >
                    {s.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteChatSessionById(s.id)}
                    aria-label="Delete session"
                    className="opacity-60 hover:opacity-100 text-red-600 dark:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={clearActiveChat}
          className="w-full py-2 px-3 rounded-xl border border-[#252C29]/15 dark:border-white/15 text-xs font-medium hover:bg-[#F7F5ED] dark:hover:bg-white/5 cursor-pointer"
        >
          Clear Current View
        </button>
      </div>

      {/* Main Chat Panel */}
      <div className="lg:col-span-9 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#252C29]/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#173F35] text-[#C5A66A] flex items-center justify-center">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">
                PahadPulse Intelligence Assistant
              </h2>
              <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">
                Grounded in backend forecasts, Open-Meteo weather &amp; curated Uttarakhand tourism records
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-[#285B48] dark:text-[#A8B99A]">
            Context: {selectedDistrict} · {activeProduct} ({activeHorizonDays}d)
          </span>
        </div>

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 max-h-[480px]">
          {chatMessages.length === 0 ? (
            <div className="py-8 space-y-6">
              <div className="max-w-lg space-y-2">
                <h3 className="text-lg font-bold text-[#173F35] dark:text-[#F7F5ED]">
                  Ask about Himalayan markets, crop windows, or sustainable tourism
                </h3>
                <p className="text-sm text-[#252C29]/70 dark:text-[#F2EFE5]/70">
                  Every data-dependent answer retrieves backend market projections and Open-Meteo weather before Gemini synthesizes recommendations.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={chatSending}
                    onClick={() => handleSend(p)}
                    className="px-3.5 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/12 dark:border-white/12 text-xs font-medium text-left hover:border-[#285B48] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            chatMessages.map((m) => (
              <div key={m.id} className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-2xl rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-2 ${
                    m.sender === 'user'
                      ? 'bg-[#173F35] text-[#F7F5ED]'
                      : 'bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/10 dark:border-white/10 text-[#252C29] dark:text-[#F2EFE5]'
                  }`}
                >
                  {m.sender === 'assistant' ? (
                    <>
                      <div className="prose prose-sm dark:prose-invert max-w-none">
                        <ReactMarkdown>{m.content}</ReactMarkdown>
                      </div>
                      <div className="pt-2 border-t border-[#252C29]/10 dark:border-white/10 flex items-center justify-between gap-3 text-[11px] text-[#252C29]/60 dark:text-[#F2EFE5]/60">
                        <span className="truncate">{m.groundedContext || 'Grounded via PahadPulse Backend'}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(m.id, m.content)}
                          className="inline-flex items-center gap-1 hover:text-[#173F35] dark:hover:text-white cursor-pointer shrink-0"
                        >
                          {copiedId === m.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          {copiedId === m.id ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    </>
                  ) : (
                    <p>{m.content}</p>
                  )}
                </div>
              </div>
            ))
          )}

          {chatSending && (
            <div className="flex justify-start">
              <div className="px-4 py-3 rounded-2xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/10 dark:border-white/10 text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70">
                Retrieving forecasts &amp; generating grounded analysis...
              </div>
            </div>
          )}

          {chatError && !chatSending && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/60 dark:border-amber-700/50 space-y-2 text-xs">
              <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{chatError}</span>
              </div>
              {lastPromptText && (
                <button
                  type="button"
                  onClick={retryLastChatMessage}
                  disabled={chatSending}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#173F35] text-white text-xs font-semibold hover:bg-[#285B48] cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry Last Request
                </button>
              )}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-4 border-t border-[#252C29]/10 dark:border-white/10 flex items-center gap-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask PahadPulse Intelligence Assistant..."
            className="flex-1 px-4 py-2.5 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#285B48]"
          />
          <button
            type="submit"
            disabled={chatSending || !input.trim()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#173F35] text-[#F7F5ED] text-sm font-semibold hover:bg-[#285B48] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
};
