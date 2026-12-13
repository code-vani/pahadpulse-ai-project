import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  AlertCircle,
  Bot,
  Check,
  Copy,
  History,
  Maximize2,
  MessageSquare,
  Minimize2,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { AppRoute, useApp } from '../contexts/AppContext';
import { getDistrictDisplayName, getProductDisplayName } from '../lib/i18n';

export const FloatingAssistant: React.FC = () => {
  const {
    route,
    user,
    language,
    t,
    selectedDistrict,
    activeProduct,
    activeHorizonDays,
    assistantOpen,
    setAssistantOpen,
    assistantMinimized,
    setAssistantMinimized,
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
  const [showSessions, setShowSessions] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (assistantOpen && !assistantMinimized) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, chatSending, assistantOpen, assistantMinimized]);

  // Never render the chatbot for unauthenticated visitors
  if (!user) return null;

  const handleCopy = (id: string, content: string) => {
    navigator.clipboard.writeText(content).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || chatSending) return;
    setInput('');
    await sendChatMessage(text);
  };

  const navMap: Record<AppRoute, string> = {
    landing: t.landing.navHome,
    login: t.auth.signInBtn,
    signup: t.auth.createAccountBtn,
    'forgot-password': t.auth.resetTitle,
    overview: t.nav.overview,
    markets: t.nav.markets,
    demand: t.nav.demand,
    price: t.nav.price,
    yield: t.nav.yield,
    tourism: t.nav.tourism,
    sustainable: t.nav.sustainable,
    comparison: t.nav.comparison,
    heatmap: t.nav.heatmap,
    assistant: t.nav.assistant,
    alerts: t.nav.alerts,
    calculator: t.nav.calculator,
    reports: t.nav.reports,
    products: t.nav.products,
    settings: t.nav.settings,
    admin: t.nav.admin,
  };

  const pageLabel = navMap[route] || t.nav.overview;
  const districtLabel = getDistrictDisplayName(selectedDistrict, language);
  const productLabel = getProductDisplayName(activeProduct, language);

  if (!assistantOpen) {
    return (
      <div className="fixed bottom-5 right-5 z-40" data-testid="floating-ai-launcher">
        <button
          type="button"
          onClick={() => {
            setAssistantOpen(true);
            setAssistantMinimized(false);
          }}
          aria-label={t.assistant.openAria}
          className="group flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-[#173F35] text-[#F7F5ED] shadow-lg shadow-[#173F35]/25 border border-[#C5A66A]/35 hover:bg-[#285B48] transition-all cursor-pointer"
        >
          <div className="w-7 h-7 rounded-xl bg-[#285B48] group-hover:bg-[#173F35] flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4 text-[#C5A66A]" />
          </div>
          <span className="text-xs font-semibold tracking-tight whitespace-nowrap">
            {t.assistant.launcherLabel}
          </span>
          {chatMessages.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-md bg-[#C5A66A] text-[#101714] text-[10px] font-bold tabular-nums">
              {chatMessages.length}
            </span>
          )}
        </button>
      </div>
    );
  }

  if (assistantMinimized) {
    return (
      <div
        data-testid="floating-ai-minimized"
        className="fixed bottom-5 right-5 z-50 w-72 sm:w-80 rounded-2xl bg-[#173F35] text-[#F7F5ED] shadow-xl border border-[#C5A66A]/35 px-4 py-3 flex items-center justify-between gap-3"
      >
        <button
          type="button"
          onClick={() => setAssistantMinimized(false)}
          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
        >
          <Bot className="w-4 h-4 text-[#C5A66A] shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold truncate">{t.assistant.title}</p>
            <p className="text-[11px] text-[#A8B99A] truncate">
              {districtLabel} · {productLabel}
            </p>
          </div>
        </button>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setAssistantMinimized(false)}
            aria-label={t.assistant.restore}
            className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setAssistantOpen(false)}
            aria-label={t.assistant.close}
            className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <section
      data-testid="floating-ai-panel"
      aria-label={t.assistant.title}
      className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-50 w-[calc(100vw-2rem)] sm:w-[420px] max-h-[min(640px,calc(100vh-3.5rem))] flex flex-col rounded-2xl bg-white dark:bg-[#17211D] text-[#252C29] dark:text-[#F2EFE5] shadow-2xl border border-[#252C29]/15 dark:border-white/15 overflow-hidden"
    >
      {/* Panel Header */}
      <div className="px-4 py-3 bg-[#173F35] text-[#F7F5ED] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#285B48] text-[#C5A66A] flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold tracking-tight truncate">{t.assistant.title}</h2>
            <p className="text-[11px] text-[#A8B99A] truncate">
              {pageLabel} · {districtLabel} · {productLabel}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {user.emailVerified && (
            <button
              type="button"
              onClick={() => setShowSessions((s) => !s)}
              title={t.assistant.sessionsLabel}
              aria-label={t.assistant.sessionsLabel}
              className={`p-1.5 rounded-lg hover:bg-white/10 cursor-pointer ${
                showSessions ? 'bg-white/15 text-[#C5A66A]' : 'text-[#F7F5ED]/85'
              }`}
            >
              <History className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={startNewChatSession}
            title={t.assistant.newChat}
            aria-label={t.assistant.newChat}
            className="p-1.5 rounded-lg hover:bg-white/10 text-[#F7F5ED]/85 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={clearActiveChat}
            title={t.assistant.clearChat}
            aria-label={t.assistant.clearChat}
            className="p-1.5 rounded-lg hover:bg-white/10 text-[#F7F5ED]/85 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setAssistantMinimized(true)}
            title={t.assistant.minimize}
            aria-label={t.assistant.minimize}
            className="p-1.5 rounded-lg hover:bg-white/10 text-[#F7F5ED]/85 cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setAssistantOpen(false)}
            title={t.assistant.close}
            aria-label={t.assistant.close}
            className="p-1.5 rounded-lg hover:bg-white/10 text-[#F7F5ED]/85 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Active Context Subbar */}
      <div className="px-4 py-2 bg-[#EFEEE4] dark:bg-[#101714] border-b border-[#252C29]/10 dark:border-white/10 flex items-center justify-between gap-2 text-[11px] shrink-0">
        <span className="truncate text-[#252C29]/75 dark:text-[#F2EFE5]/75">
          {t.assistant.contextPrefix}: <strong>{districtLabel}</strong> · {productLabel} ({activeHorizonDays}
          {t.common.daysShort})
        </span>
        {chatSessions.length > 0 && (
          <button
            type="button"
            onClick={() => setShowSessions((s) => !s)}
            className="text-[#285B48] dark:text-[#C5A66A] font-semibold hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.assistant.sessionsLabel} ({chatSessions.length})
          </button>
        )}
      </div>

      {/* Collapsible Saved Sessions Drawer */}
      {showSessions && (
        <div className="px-4 py-2.5 bg-[#F7F5ED] dark:bg-[#101714] border-b border-[#252C29]/10 dark:border-white/10 max-h-36 overflow-y-auto space-y-1.5 shrink-0">
          {chatSessions.length === 0 ? (
            <p className="text-[11px] text-[#252C29]/60 dark:text-[#F2EFE5]/60">{t.assistant.noSessions}</p>
          ) : (
            chatSessions.map((sess) => (
              <div
                key={sess.id}
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11px] ${
                  activeChatSessionId === sess.id
                    ? 'bg-[#285B48] text-white'
                    : 'bg-white dark:bg-[#17211D] hover:bg-[#EFEEE4] dark:hover:bg-white/10'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    selectChatSession(sess.id);
                    setShowSessions(false);
                  }}
                  className="truncate text-left flex-1 cursor-pointer font-medium"
                >
                  {sess.title}
                </button>
                <button
                  type="button"
                  onClick={() => deleteChatSessionById(sess.id)}
                  aria-label={t.common.delete}
                  className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Conversation Thread */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[240px]">
        {chatMessages.length === 0 ? (
          <div className="space-y-3 py-2">
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/10 dark:border-white/10">
              <MessageSquare className="w-4 h-4 text-[#285B48] dark:text-[#C5A66A] shrink-0 mt-0.5" />
              <p className="text-xs leading-relaxed text-[#252C29]/80 dark:text-[#F2EFE5]/80">
                {t.assistant.emptyIntroPrefix} <strong>{districtLabel}</strong> {t.assistant.emptyIntroMid}{' '}
                <strong>{productLabel}</strong> {t.assistant.emptyIntroSuffix}
              </p>
            </div>
            <div className="space-y-1.5">
              {t.assistant.quickPrompts.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={chatSending}
                  onClick={() => sendChatMessage(q)}
                  className="w-full text-left px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/10 dark:border-white/10 text-xs hover:border-[#285B48] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          chatMessages.map((m) => (
            <div key={m.id} className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed space-y-1.5 ${
                  m.sender === 'user'
                    ? 'bg-[#173F35] text-[#F7F5ED]'
                    : 'bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/10 dark:border-white/10'
                }`}
              >
                {m.sender === 'assistant' ? (
                  <>
                    <div className="prose prose-xs dark:prose-invert max-w-none">
                      <ReactMarkdown>{m.content}</ReactMarkdown>
                    </div>
                    <div className="pt-1.5 border-t border-[#252C29]/10 dark:border-white/10 flex items-center justify-between gap-2 text-[10px] text-[#252C29]/60 dark:text-[#F2EFE5]/60">
                      <span className="truncate">{m.groundedContext || t.assistant.groundedVia}</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(m.id, m.content)}
                        className="inline-flex items-center gap-1 hover:text-[#173F35] dark:hover:text-white cursor-pointer shrink-0"
                      >
                        {copiedId === m.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {copiedId === m.id ? t.assistant.copied : t.assistant.copy}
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
            <div className="px-3.5 py-2.5 rounded-2xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/10 dark:border-white/10 text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70">
              {t.assistant.analyzingPrefix} {districtLabel} {t.assistant.analyzingSuffix}
            </div>
          </div>
        )}

        {chatError && !chatSending && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/60 dark:border-amber-700/50 space-y-2 text-xs">
            <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{chatError}</span>
            </div>
            {lastPromptText && (
              <button
                type="button"
                onClick={retryLastChatMessage}
                disabled={chatSending}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#173F35] text-white text-[11px] font-semibold hover:bg-[#285B48] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-3 h-3" />
                {t.assistant.retryRequest}
              </button>
            )}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-[#252C29]/10 dark:border-white/10 bg-white dark:bg-[#17211D] flex items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`${t.assistant.inputPlaceholderPrefix} ${districtLabel} (${productLabel})...`}
          className="flex-1 px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15 text-xs focus:outline-none focus:ring-2 focus:ring-[#285B48]"
        />
        <button
          type="submit"
          disabled={chatSending || !input.trim()}
          aria-label={t.assistant.sendAria}
          className="inline-flex items-center justify-center p-2.5 rounded-xl bg-[#173F35] text-[#F7F5ED] hover:bg-[#285B48] transition-colors cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </section>
  );
};
