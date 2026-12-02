import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Loader2,
  Paperclip,
  Plus,
  Send,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';

const SUGGESTED_PROMPTS = [
  'I want to become a Data Scientist. Analyze my gaps and build a roadmap.',
  'I completed a Machine Learning project. Help me log it and update my profile.',
  'Find me software engineering internships I can apply for right now.',
  'Audit my current readiness and tell me what to focus on this week.',
];

export function AgentView({
  compact = false,
  onDataChanged,
  onCloseDrawer,
}: {
  compact?: boolean;
  onDataChanged: () => Promise<void>;
  onCloseDrawer?: () => void;
}) {
  const { apiFetch } = useAuth();
  const { showToast } = useToast();

  const [conversations, setConversations] = useState<{ id: number; title: string }[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<
    { id: number; role: string; content: string; actionsExecuted?: { tool: string; summary: string }[] }[]
  >([]);
  const [input, setInput] = useState('');
  const [attachment, setAttachment] = useState<{ name: string; mimeType: string; data: string } | null>(null);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const skipNextLoadForConvIdRef = useRef<number | null>(null);

  const loadConversations = async (selectFirst = true) => {
    try {
      const list = await apiFetch<{ id: number; title: string }[]>('/api/agent/conversations');
      setConversations(list);
      if (selectFirst && list.length && !activeConvId) {
        setActiveConvId(list[0].id);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadConversations(true);
  }, []);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    if (skipNextLoadForConvIdRef.current === activeConvId) {
      skipNextLoadForConvIdRef.current = null;
      return;
    }
    let cancelled = false;
    apiFetch<any[]>(`/api/agent/conversations/${activeConvId}/messages`)
      .then((rows) => {
        if (!cancelled) setMessages(rows);
      })
      .catch((err: any) => {
        if (!cancelled) {
          showToast({ title: 'Could not load conversation', description: err?.message, variant: 'error' });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeConvId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleFileAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const base64 = raw.includes(',') ? raw.split(',')[1] : raw;
      const inferredMime =
        file.type ||
        (file.name.endsWith('.md') || file.name.endsWith('.txt') ? 'text/plain' : 'application/pdf');
      setAttachment({
        name: file.name,
        mimeType: inferredMime,
        data: base64,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || sending) return;

    setSending(true);
    setInput('');
    const tempUserMsg = { id: Date.now(), role: 'user', content: text };
    setMessages((prev) => [...prev, tempUserMsg]);

    try {
      const res = await apiFetch<{
        conversationId: number;
        message: any;
        actionsExecuted: any[];
      }>('/api/agent/chat', {
        method: 'POST',
        body: JSON.stringify({
          conversationId: activeConvId,
          message: text,
          attachment: attachment || undefined,
        }),
      });
      setAttachment(null);
      if (!activeConvId && res.conversationId) {
        skipNextLoadForConvIdRef.current = res.conversationId;
        setActiveConvId(res.conversationId);
        await loadConversations(false);
      }
      const assistantMsg = res.message || {
        id: Date.now() + 1,
        role: 'assistant',
        content: 'Completed your request.',
        actionsExecuted: res.actionsExecuted || [],
      };
      setMessages((prev) => [...prev, assistantMsg]);
      if (res.actionsExecuted?.length > 0) {
        await onDataChanged();
      }
    } catch (err: any) {
      const errText = err?.message || 'Unable to reach CareerOS Agent right now.';
      showToast({ title: 'Agent error', description: errText, variant: 'error' });
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 2,
          role: 'assistant',
          content: `I ran into an issue answering that (${errText}). Please try again.`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const startNewChat = async () => {
    try {
      const conv = await apiFetch<{ id: number; title: string }>('/api/agent/conversations', {
        method: 'POST',
        body: JSON.stringify({ title: 'New Strategy Session' }),
      });
      skipNextLoadForConvIdRef.current = conv.id;
      setConversations((prev) => [conv, ...prev]);
      setActiveConvId(conv.id);
      setMessages([]);
    } catch (err: any) {
      showToast({ title: 'Could not start new chat', description: err.message, variant: 'error' });
    }
  };

  return (
    <div className={compact ? 'flex flex-col h-full' : 'grid lg:grid-cols-12 gap-6 h-[calc(100vh-140px)] min-h-[560px]'}>
      {/* Conversations Sidebar (Full view only) */}
      {!compact && (
        <aside className="lg:col-span-3 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-sm font-semibold">Strategy Sessions</h2>
            <button
              onClick={startNewChat}
              className="p-1.5 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A]"
              aria-label="New conversation"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto space-y-1.5">
            {conversations.map((c) => (
              <button
                key={c.id}
                onClick={() => setActiveConvId(c.id)}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs truncate transition-colors ${
                  activeConvId === c.id
                    ? 'bg-[#FFFFFF] dark:bg-[#0A0A0A] font-medium border border-[#E7DDD4] dark:border-[#292929]'
                    : 'text-[#82766E] dark:text-[#A0A0A0] hover:bg-[#FFFFFF]/60 dark:hover:bg-[#0A0A0A]/50'
                }`}
              >
                {c.title}
              </button>
            ))}
          </div>
        </aside>
      )}

      {/* Main Chat Area */}
      <div
        className={`${
          compact ? 'flex-1 flex flex-col h-full' : 'lg:col-span-9 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] flex flex-col overflow-hidden'
        }`}
      >
        <header className="px-5 py-3.5 border-b border-[#E7DDD4] dark:border-[#292929] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Bot className="w-4 h-4 text-[#5C3825] dark:text-[#FFD600]" />
            <div>
              <h2 className="font-display text-sm font-semibold">CareerOS AI Strategist</h2>
              <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                Connected to your profile, skills, roadmap, projects, and live jobs
              </p>
            </div>
          </div>
          {onCloseDrawer && (
            <button onClick={onCloseDrawer} className="p-1.5 text-[#82766E] hover:text-[#211A16] dark:hover:text-white">
              <X className="w-4 h-4" />
            </button>
          )}
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="space-y-4 max-w-xl mx-auto py-8">
              <p className="text-sm text-[#82766E] dark:text-[#A0A0A0] text-center">
                Ask your CareerOS Agent to pivot career paths, log projects, inspect uploaded resumes, or search live internships.
              </p>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {SUGGESTED_PROMPTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => handleSend(p)}
                    className="p-3 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#0A0A0A] hover:border-[#5C3825] dark:hover:border-[#FFD600] text-left text-xs leading-relaxed transition-colors"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A]'
                      : 'bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929]'
                  }`}
                >
                  {m.content}
                </div>
                {m.actionsExecuted && m.actionsExecuted.length > 0 && (
                  <div className="mt-2 space-y-1 max-w-[85%]">
                    {m.actionsExecuted.map((act, idx) => (
                      <div
                        key={idx}
                        className="inline-flex items-center gap-1.5 mr-2 px-2.5 py-1 rounded-md border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#151515] text-xs font-mono text-[#5C3825] dark:text-[#FFD600]"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{act.summary}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
          {sending && (
            <div className="flex items-center gap-2 text-xs text-[#82766E] dark:text-[#A0A0A0]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Analyzing workspace &amp; executing actions...</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3.5 border-t border-[#E7DDD4] dark:border-[#292929] space-y-2"
        >
          {attachment && (
            <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] text-xs">
              <span>Attached: {attachment.name}</span>
              <button type="button" onClick={() => setAttachment(null)}>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <div className="flex items-center gap-2">
            <label className="cursor-pointer p-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] hover:border-[#5C3825] dark:hover:border-[#FFD600]">
              <Paperclip className="w-4 h-4 text-[#82766E] dark:text-[#A0A0A0]" />
              <input
                type="file"
                accept=".pdf,.txt,.md"
                onChange={handleFileAttach}
                className="hidden"
              />
            </label>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask CareerOS Agent or attach a resume/JD..."
              className="flex-1 px-3.5 py-2 rounded-lg bg-[#F7F3EF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-xs font-semibold disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" /> Send
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}