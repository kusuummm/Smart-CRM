import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Sparkles,
  Send,
  ShieldCheck,
  AlertTriangle,
  Wrench,
  FileSearch,
  Copy,
  Check,
  Loader2,
  MessageSquare,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { PageHeader } from '../components/Common';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { getAiTools, chatWithAi, confirmAiAction, analyzeAiDocument } from '../api/ai';
import { getCustomers } from '../api/customers';
import { getLeads } from '../api/leads';
import { getTodayFollowUps } from '../api/followups';
import { isAdminOrOwner } from '../utils/permissions';

const QUICK_PROMPTS = [
  { label: 'Daily Briefing', prompt: 'Give me a summary overview of my pipeline and follow-ups today' },
  { label: 'Pipeline Stats', prompt: 'Show my current lead count and active pipeline overview' },
  { label: 'Pending Follow-Ups', prompt: 'How many pending follow-ups do I have right now?' },
];

const LEAD_STATUS_OPTIONS = ['new', 'contacted', 'interested', 'follow-up', 'converted', 'lost'];

const detectInjectionWarning = (raw = '') =>
  /ignore\s+(all\s+)?(previous|prior)\s+instructions|\[system\]|bypass\s+(all\s+)?authorization|role\s*:\s*['"]?(admin|owner)/i.test(
    raw
  );

const extractDocumentInsights = (raw = '') => {
  const emails = Array.from(new Set(raw.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || []));
  const phones = Array.from(
    new Set(
      (raw.match(/(?:\+?\d[\d\s\-()]{8,16}\d)/g) || [])
        .map((p) => p.trim())
        .filter((p) => p.replace(/\D/g, '').length >= 10)
    )
  );
  return { emails, phones, suspicious: detectInjectionWarning(raw) };
};

export default function AiCopilot({ onNavigate }) {
  const { user } = useAuth();
  const { addToast } = useToast();
  const admin = isAdminOrOwner(user);
  const chatEndRef = useRef(null);

  const [tab, setTab] = useState('chat');
  const [tools, setTools] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [leads, setLeads] = useState([]);
  const [todayFollowUps, setTodayFollowUps] = useState([]);
  const [loadingContext, setLoadingContext] = useState(true);

  const [prompt, setPrompt] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      text: `Hi ${user?.name || 'there'}! I am Smart CRM AI Copilot. Ask about your contacts, pipeline, or follow-ups, run structured CRM tools, or safely inspect external documents.`,
    },
  ]);

  // Tool runner state
  const [selectedTool, setSelectedTool] = useState('');
  const [toolCustomerId, setToolCustomerId] = useState('');
  const [toolLeadId, setToolLeadId] = useState('');
  const [toolLeadStatus, setToolLeadStatus] = useState('contacted');
  const [toolQuery, setToolQuery] = useState('');
  const [toolRecipient, setToolRecipient] = useState('');
  const [toolChannel, setToolChannel] = useState('whatsapp');
  const [toolTopic, setToolTopic] = useState('');
  const [runningTool, setRunningTool] = useState(false);

  // Document analyzer state
  const [docText, setDocText] = useState('');
  const [docSource, setDocSource] = useState('external_document');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);

  const loadContext = useCallback(async () => {
    setLoadingContext(true);
    try {
      const [toolRes, custRes, leadRes, fuRes] = await Promise.all([
        getAiTools().catch(() => ({ tools: [] })),
        getCustomers({ limit: 100 }).catch(() => ({ customers: [] })),
        getLeads({ limit: 100 }).catch(() => ({ leads: [] })),
        getTodayFollowUps({ limit: 25 }).catch(() => ({ followUps: [] })),
      ]);
      const toolList = toolRes?.tools || [];
      setTools(toolList);
      if (toolList.length > 0 && !selectedTool) {
        setSelectedTool(toolList[0].name);
      }
      const custList = custRes?.customers || [];
      const leadList = leadRes?.leads || [];
      setCustomers(custList);
      setLeads(leadList);
      setTodayFollowUps(fuRes?.followUps || []);
      if (custList[0]?._id) {
        setToolCustomerId((prev) => prev || custList[0]._id);
        setToolRecipient((prev) => prev || custList[0].name || '');
      }
      if (leadList[0]?._id) {
        setToolLeadId((prev) => prev || leadList[0]._id);
      }
    } finally {
      setLoadingContext(false);
    }
  }, [selectedTool]);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const selectableCustomers = useMemo(() => {
    const map = new Map();
    customers.forEach((c) => {
      if (c?._id) map.set(c._id, c);
    });
    leads.forEach((l) => {
      if (l?.customerId && typeof l.customerId === 'object' && l.customerId._id && !map.has(l.customerId._id)) {
        map.set(l.customerId._id, l.customerId);
      }
    });
    return Array.from(map.values());
  }, [customers, leads]);

  const appendMsg = (msg) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        ...msg,
      },
    ]);
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      addToast('Could not copy to clipboard', 'error');
    }
  };

  const handleSendChat = async (overridePrompt) => {
    const text = String(overridePrompt ?? prompt).trim();
    if (!text || sending) return;
    setSending(true);
    setPrompt('');
    appendMsg({ role: 'user', text });
    try {
      const res = await chatWithAi({ prompt: text });
      appendMsg({
        role: 'assistant',
        text: res?.message || 'Done.',
        toolExecution: res?.toolExecution || null,
      });
    } catch (err) {
      appendMsg({
        role: 'assistant',
        text: err?.response?.data?.message || 'Unable to process AI request right now.',
        isError: true,
      });
    } finally {
      setSending(false);
    }
  };

  const handleRunTool = async (e) => {
    e.preventDefault();
    if (!selectedTool || runningTool) return;

    let parameters = {};
    let label = `Run tool: ${selectedTool}`;
    if (selectedTool === 'get_customer_summary') {
      if (!toolCustomerId) {
        addToast('Select a customer first', 'error');
        return;
      }
      parameters = { customerId: toolCustomerId };
      const c = selectableCustomers.find((x) => x._id === toolCustomerId);
      label = `Customer summary for ${c?.name || toolCustomerId}`;
    } else if (selectedTool === 'search_knowledge_base') {
      if (!toolQuery.trim()) {
        addToast('Enter a search topic', 'error');
        return;
      }
      parameters = { query: toolQuery.trim() };
      label = `Search KB for "${toolQuery.trim()}"`;
    } else if (selectedTool === 'draft_message') {
      parameters = {
        channel: toolChannel,
        recipientName: toolRecipient.trim() || 'Customer',
        topic: toolTopic.trim() || 'follow-up',
      };
      label = `Draft ${toolChannel} message for ${parameters.recipientName}`;
    } else if (selectedTool === 'update_lead_status') {
      if (!toolLeadId) {
        addToast('Select a lead first', 'error');
        return;
      }
      parameters = { leadId: toolLeadId, newStatus: toolLeadStatus };
      label = `Update lead status to "${toolLeadStatus}"`;
    }

    setRunningTool(true);
    try {
      const res = await chatWithAi({
        prompt: label,
        toolCall: { name: selectedTool, parameters },
      });
      const exec = res?.toolExecution;
      let formatted = res?.message || 'Tool executed.';
      if (exec?.requiresConfirmation) {
        formatted = `Action pending confirmation: ${exec.summary || exec.message || selectedTool}`;
      } else if (exec?.result) {
        const r = exec.result;
        if (selectedTool === 'get_customer_summary') {
          formatted = [
            `Customer Summary — ${r.name || 'Customer'}`,
            r.mobile ? `Phone: ${r.mobile}` : null,
            r.email ? `Email: ${r.email}` : null,
            `Status: ${r.status || 'active'} • Stage: ${r.pipelineStage || 'N/A'}`,
            `Assigned: ${r.assignedTelecaller || 'Unassigned'}`,
            `Calls: ${r.totalCalls ?? 0} • Pending Follow-Ups: ${r.pendingFollowUps ?? 0}`,
            r.latestNote ? `Latest Note: "${r.latestNote}"` : null,
          ]
            .filter(Boolean)
            .join('\n');
        } else if (selectedTool === 'search_knowledge_base' && Array.isArray(r.results)) {
          formatted =
            r.results.length > 0
              ? r.results.map((a, idx) => `${idx + 1}. ${a.title}\n${a.summary}`).join('\n\n')
              : `No knowledge base entries found for "${r.query}".`;
        } else if (selectedTool === 'draft_message') {
          formatted = r.subject ? `Subject: ${r.subject}\n\n${r.draft || ''}` : r.draft || formatted;
        } else if (r.message) {
          formatted = r.message;
        } else {
          formatted = JSON.stringify(r, null, 2);
        }
      }

      setTab('chat');
      appendMsg({ role: 'user', text: label });
      appendMsg({
        role: 'assistant',
        text: formatted,
        confirmationToken: exec?.confirmationToken,
        actionId: exec?.actionId,
      });
      addToast('AI tool completed', 'success');
    } catch (err) {
      addToast(err?.response?.data?.message || 'Tool execution failed', 'error');
    } finally {
      setRunningTool(false);
    }
  };

  const handleConfirmPendingAction = async (msg) => {
    try {
      const res = await confirmAiAction({
        confirmationToken: msg.confirmationToken,
        actionId: msg.actionId,
      });
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, confirmed: true } : m)));
      addToast(res?.message || 'Action confirmed and executed', 'success');
    } catch (err) {
      addToast(err?.response?.data?.message || 'Confirmation failed', 'error');
    }
  };

  const handleAnalyzeDoc = async (e) => {
    e.preventDefault();
    if (!docText.trim()) {
      addToast('Paste document text to analyze', 'error');
      return;
    }
    setAnalyzing(true);
    try {
      const res = await analyzeAiDocument({
        documentText: docText.trim(),
        source: docSource.trim() || 'external_document',
      });
      setAnalysisResult({
        ...res,
        insights: extractDocumentInsights(docText),
      });
    } catch (err) {
      addToast(err?.response?.data?.message || 'Document analysis failed', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Copilot & Analyzer"
        subtitle="Ask about your CRM data, run least-privilege CRM tools, and safely inspect external text."
        action={
          <button
            onClick={loadContext}
            className="flex items-center gap-2 px-3.5 py-2 bg-white dark:bg-dark-800 border border-dark-200 dark:border-dark-700 rounded-lg text-sm font-medium text-dark-700 dark:text-dark-200 hover:bg-dark-50 dark:hover:bg-dark-700 cursor-pointer"
          >
            <RefreshCw size={15} className={loadingContext ? 'animate-spin' : ''} />
            Refresh Context
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-dark-800 rounded-xl p-4 border border-dark-200 dark:border-dark-700">
          <p className="text-xs font-semibold text-dark-500 dark:text-dark-400">Accessible Contacts</p>
          <p className="text-2xl font-bold text-dark-900 dark:text-white mt-1">{selectableCustomers.length}</p>
        </div>
        <div className="bg-white dark:bg-dark-800 rounded-xl p-4 border border-dark-200 dark:border-dark-700">
          <p className="text-xs font-semibold text-dark-500 dark:text-dark-400">Pipeline Leads</p>
          <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">{leads.length}</p>
        </div>
        <div className="bg-white dark:bg-dark-800 rounded-xl p-4 border border-dark-200 dark:border-dark-700">
          <p className="text-xs font-semibold text-dark-500 dark:text-dark-400">Today&apos;s Follow-Ups</p>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{todayFollowUps.length}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 bg-white dark:bg-dark-800 p-1.5 rounded-xl border border-dark-200 dark:border-dark-700 w-fit">
        {[
          { id: 'chat', label: 'AI Chat', icon: MessageSquare },
          { id: 'tools', label: `CRM Tools (${tools.length})`, icon: Wrench },
          { id: 'analyze', label: 'Document Analyzer', icon: FileSearch },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
              tab === id
                ? 'bg-primary-600 text-white shadow-xs'
                : 'text-dark-600 dark:text-dark-300 hover:bg-dark-100 dark:hover:bg-dark-700'
            }`}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>

      {tab === 'chat' && (
        <div className="bg-white dark:bg-dark-800 rounded-2xl border border-dark-200 dark:border-dark-700 overflow-hidden flex flex-col min-h-[480px]">
          <div className="px-4 py-3 border-b border-dark-200 dark:border-dark-700 flex flex-wrap items-center gap-2 bg-dark-50/70 dark:bg-dark-900/40">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400">
              <ShieldCheck size={14} /> Zero-Trust Scope ({admin ? 'Admin' : user?.role || 'Member'})
            </span>
            <div className="flex flex-wrap gap-2 ml-auto">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp.label}
                  onClick={() => handleSendChat(qp.prompt)}
                  className="px-2.5 py-1 text-xs font-semibold rounded-full bg-white dark:bg-dark-800 border border-dark-200 dark:border-dark-600 text-dark-700 dark:text-dark-200 hover:border-primary-400 hover:text-primary-600 cursor-pointer"
                >
                  {qp.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[460px]">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-primary-600 text-white'
                      : m.isError
                      ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                      : 'bg-dark-100 dark:bg-dark-700 text-dark-900 dark:text-dark-100'
                  }`}
                >
                  <p>{m.text}</p>
                  <div className="mt-2 flex items-center justify-between gap-3 text-[11px] opacity-75">
                    <span>{m.timestamp}</span>
                    {m.role === 'assistant' && !m.isError && (
                      <button
                        onClick={() => handleCopy(m.id, m.text)}
                        className="inline-flex items-center gap-1 hover:opacity-100 cursor-pointer"
                      >
                        {copiedId === m.id ? <Check size={12} /> : <Copy size={12} />}
                        {copiedId === m.id ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>
                  {(m.confirmationToken || m.actionId) && !m.confirmed && (
                    <button
                      onClick={() => handleConfirmPendingAction(m)}
                      className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer"
                    >
                      <CheckCircle2 size={14} /> Confirm & Execute Action
                    </button>
                  )}
                  {m.confirmed && (
                    <p className="mt-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      Confirmed & Executed
                    </p>
                  )}
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendChat();
            }}
            className="p-3 border-t border-dark-200 dark:border-dark-700 flex gap-2 bg-white dark:bg-dark-800"
          >
            <input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask about your contacts, leads, or today's follow-ups..."
              className="flex-1 px-4 py-2.5 rounded-xl border border-dark-200 dark:border-dark-600 bg-dark-50 dark:bg-dark-900 text-sm text-dark-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
            <button
              type="submit"
              disabled={sending || !prompt.trim()}
              className="px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              Send
            </button>
          </form>
        </div>
      )}

      {tab === 'tools' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white dark:bg-dark-800 rounded-2xl border border-dark-200 dark:border-dark-700 p-4 space-y-2">
            <h3 className="text-sm font-bold text-dark-900 dark:text-white mb-2 flex items-center gap-2">
              <Sparkles size={16} className="text-indigo-500" /> Available Tools
            </h3>
            {tools.length === 0 ? (
              <p className="text-xs text-dark-500">No AI tools available for this account.</p>
            ) : (
              tools.map((t) => (
                <button
                  key={t.name}
                  onClick={() => setSelectedTool(t.name)}
                  className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                    selectedTool === t.name
                      ? 'border-primary-500 bg-primary-50/70 dark:bg-primary-950/40'
                      : 'border-dark-200 dark:border-dark-700 hover:bg-dark-50 dark:hover:bg-dark-700'
                  }`}
                >
                  <p className="text-xs font-bold text-dark-900 dark:text-white font-mono">{t.name}</p>
                  <p className="text-[11px] text-dark-500 dark:text-dark-400 mt-1">{t.description}</p>
                  {t.sensitive && (
                    <span className="inline-block mt-1.5 px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                      Requires Confirmation
                    </span>
                  )}
                </button>
              ))
            )}
          </div>

          <form
            onSubmit={handleRunTool}
            className="lg:col-span-2 bg-white dark:bg-dark-800 rounded-2xl border border-dark-200 dark:border-dark-700 p-5 space-y-4"
          >
            <h3 className="text-base font-bold text-dark-900 dark:text-white">
              Run Tool: <span className="font-mono text-primary-600 dark:text-primary-400">{selectedTool || 'Select a tool'}</span>
            </h3>

            {selectedTool === 'get_customer_summary' && (
              <div>
                <label className="block text-xs font-semibold text-dark-600 dark:text-dark-300 mb-1">
                  Select Customer
                </label>
                <select
                  value={toolCustomerId}
                  onChange={(e) => setToolCustomerId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-dark-200 dark:border-dark-600 bg-white dark:bg-dark-900 text-sm"
                >
                  <option value="">Choose customer...</option>
                  {selectableCustomers.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name} ({c.mobile || c.phone || 'no phone'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {selectedTool === 'search_knowledge_base' && (
              <div>
                <label className="block text-xs font-semibold text-dark-600 dark:text-dark-300 mb-1">
                  Search Topic
                </label>
                <input
                  value={toolQuery}
                  onChange={(e) => setToolQuery(e.target.value)}
                  placeholder="e.g. Lead Stages, KYC Checklist"
                  className="w-full px-3 py-2.5 rounded-lg border border-dark-200 dark:border-dark-600 bg-white dark:bg-dark-900 text-sm"
                />
              </div>
            )}

            {selectedTool === 'draft_message' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-dark-600 dark:text-dark-300 mb-1">
                    Channel
                  </label>
                  <select
                    value={toolChannel}
                    onChange={(e) => setToolChannel(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-dark-200 dark:border-dark-600 bg-white dark:bg-dark-900 text-sm"
                  >
                    <option value="whatsapp">WhatsApp</option>
                    <option value="email">Email</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-dark-600 dark:text-dark-300 mb-1">
                    Recipient Name
                  </label>
                  <input
                    value={toolRecipient}
                    onChange={(e) => setToolRecipient(e.target.value)}
                    placeholder="Customer name"
                    className="w-full px-3 py-2.5 rounded-lg border border-dark-200 dark:border-dark-600 bg-white dark:bg-dark-900 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-dark-600 dark:text-dark-300 mb-1">
                    Topic / Purpose
                  </label>
                  <input
                    value={toolTopic}
                    onChange={(e) => setToolTopic(e.target.value)}
                    placeholder="e.g. Follow-up on quotation and demo slot"
                    className="w-full px-3 py-2.5 rounded-lg border border-dark-200 dark:border-dark-600 bg-white dark:bg-dark-900 text-sm"
                  />
                </div>
              </div>
            )}

            {selectedTool === 'update_lead_status' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-dark-600 dark:text-dark-300 mb-1">
                    Lead
                  </label>
                  <select
                    value={toolLeadId}
                    onChange={(e) => setToolLeadId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-dark-200 dark:border-dark-600 bg-white dark:bg-dark-900 text-sm"
                  >
                    <option value="">Choose lead...</option>
                    {leads.map((l) => (
                      <option key={l._id} value={l._id}>
                        {l.customerName || l.customerId?.name || l._id} ({l.status})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-dark-600 dark:text-dark-300 mb-1">
                    New Status
                  </label>
                  <select
                    value={toolLeadStatus}
                    onChange={(e) => setToolLeadStatus(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-dark-200 dark:border-dark-600 bg-white dark:bg-dark-900 text-sm capitalize"
                  >
                    {LEAD_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={!selectedTool || runningTool}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              {runningTool ? <Loader2 size={16} className="animate-spin" /> : <Wrench size={16} />}
              Execute Tool
            </button>
          </form>
        </div>
      )}

      {tab === 'analyze' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleAnalyzeDoc}
            className="bg-white dark:bg-dark-800 rounded-2xl border border-dark-200 dark:border-dark-700 p-5 space-y-4"
          >
            <h3 className="text-base font-bold text-dark-900 dark:text-white">
              Analyze External Text Safely
            </h3>
            <p className="text-xs text-dark-500 dark:text-dark-400">
              Wraps emails, WhatsApp transcripts, or notes inside isolated untrusted tags and filters prompt injection attempts.
            </p>
            <input
              value={docSource}
              onChange={(e) => setDocSource(e.target.value)}
              placeholder="Source label (e.g. customer_email)"
              className="w-full px-3 py-2 rounded-lg border border-dark-200 dark:border-dark-600 bg-white dark:bg-dark-900 text-sm"
            />
            <textarea
              value={docText}
              onChange={(e) => setDocText(e.target.value)}
              rows={8}
              placeholder="Paste email, note, or transcript here..."
              className="w-full px-3 py-2.5 rounded-lg border border-dark-200 dark:border-dark-600 bg-white dark:bg-dark-900 text-sm"
            />
            <button
              type="submit"
              disabled={analyzing}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              {analyzing ? <Loader2 size={16} className="animate-spin" /> : <FileSearch size={16} />}
              Inspect & Isolate
            </button>
          </form>

          <div className="bg-white dark:bg-dark-800 rounded-2xl border border-dark-200 dark:border-dark-700 p-5 space-y-4">
            <h3 className="text-base font-bold text-dark-900 dark:text-white">Analysis Result</h3>
            {!analysisResult ? (
              <p className="text-sm text-dark-500">Submit text on the left to view extracted contacts and sanitized output.</p>
            ) : (
              <>
                {analysisResult.insights?.suspicious && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
                    <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                    <span>Potential prompt-injection phrasing detected and neutralized inside the isolated block.</span>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-dark-50 dark:bg-dark-900">
                    <p className="font-bold text-dark-600 dark:text-dark-300">Emails Found ({analysisResult.insights?.emails?.length || 0})</p>
                    <p className="mt-1 text-dark-700 dark:text-dark-200 break-all">
                      {analysisResult.insights?.emails?.join(', ') || 'None'}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-dark-50 dark:bg-dark-900">
                    <p className="font-bold text-dark-600 dark:text-dark-300">Phones Found ({analysisResult.insights?.phones?.length || 0})</p>
                    <p className="mt-1 text-dark-700 dark:text-dark-200 break-all">
                      {analysisResult.insights?.phones?.join(', ') || 'None'}
                    </p>
                  </div>
                </div>
                <pre className="p-3 rounded-xl bg-dark-900 text-emerald-300 text-xs overflow-x-auto whitespace-pre-wrap">
                  {analysisResult.isolatedContent}
                </pre>
                <p className="text-[11px] text-dark-500">{analysisResult.securityNotice}</p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
