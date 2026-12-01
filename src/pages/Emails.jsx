import { useState, useCallback, useEffect, useMemo } from 'react';
import { Send, Mail, Loader2, Search, Calendar, User, ChevronDown, ChevronUp } from 'lucide-react';
import { PageHeader } from '../components/Common';
import Modal from '../components/Modal';
import { useToast } from '../components/Toast';
import { useConfirm } from '../context/ConfirmContext';
import { statusColors } from '../data/mockData';
import { getEmailLogs, sendCustomerEmail } from '../api/emails';
import { getCustomers } from '../api/customers';

const formatEmailDate = (iso) => {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatEmailTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export default function Emails({ onNavigate }) {
  const [logs, setLogs] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [clientSearch, setClientSearch] = useState('');
  const [selectedClientKey, setSelectedClientKey] = useState('all');
  const [expandedEmailId, setExpandedEmailId] = useState(null);
  const [form, setForm] = useState({ customerId: '', subject: '', body: '', type: 'welcome' });
  const { addToast } = useToast();
  const { confirm } = useConfirm();

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [logData, customerData] = await Promise.all([
        getEmailLogs({ limit: 1000 }),
        getCustomers({ limit: 1000 }),
      ]);
      setLogs(logData.logs || []);
      setCustomers(customerData.customers || []);
    } catch (error) {
      addToast(error.response?.data?.message || 'Failed to load emails', 'error');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Build unified client list (customers + any logged recipients), grouped cleanly with their emails
  const clientGroups = useMemo(() => {
    const map = new Map();

    const getGroupKey = (customerObj, logObj) => {
      const cid = customerObj?._id || logObj?.customerId;
      if (cid) return `id:${String(cid)}`;
      const cName = (customerObj?.name || logObj?.customerName || '').trim();
      if (cName) return `name:${cName.toLowerCase()}`;
      return `email:${(customerObj?.email || logObj?.email || 'unknown').toLowerCase()}`;
    };

    customers.forEach((c) => {
      const key = getGroupKey(c, null);
      map.set(key, {
        key,
        customerId: c._id,
        name: c.name || 'Unnamed Client',
        email: c.email || '',
        phone: c.mobile || c.phone || '',
        company: c.company || '',
        mails: [],
        latestAt: 0,
      });
    });

    logs.forEach((l) => {
      const cidKey = l.customerId ? `id:${String(l.customerId)}` : null;
      const nameKey = l.customerName ? `name:${l.customerName.trim().toLowerCase()}` : null;
      let targetGroup = (cidKey && map.get(cidKey)) || (nameKey && map.get(nameKey));

      if (!targetGroup) {
        // Try matching an existing customer by name or email
        for (const grp of map.values()) {
          if (
            (l.customerName && grp.name.toLowerCase() === l.customerName.trim().toLowerCase()) ||
            (l.email && grp.email && grp.email.toLowerCase() === l.email.toLowerCase())
          ) {
            targetGroup = grp;
            break;
          }
        }
      }

      if (!targetGroup) {
        const key = getGroupKey(null, l);
        targetGroup = {
          key,
          customerId: l.customerId || '',
          name: l.customerName || l.email || 'Client',
          email: l.email || '',
          phone: '',
          company: '',
          mails: [],
          latestAt: 0,
        };
        map.set(key, targetGroup);
      }

      targetGroup.mails.push(l);
      const ts = new Date(l.createdAt).getTime() || 0;
      if (ts > targetGroup.latestAt) targetGroup.latestAt = ts;
      if (!targetGroup.email && l.email) targetGroup.email = l.email;
    });

    const list = Array.from(map.values()).map((g) => ({
      ...g,
      mails: [...g.mails].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
    }));

    // Clients with mails sorted by most recent mail first, then alphabetical
    return list.sort((a, b) => {
      if (b.latestAt !== a.latestAt) return b.latestAt - a.latestAt;
      return a.name.localeCompare(b.name);
    });
  }, [customers, logs]);

  // Auto-select first client that has emails once data arrives (if currently on default)
  useEffect(() => {
    if (!loading && clientGroups.length > 0 && selectedClientKey === 'all') {
      const firstWithMails = clientGroups.find((g) => g.mails.length > 0);
      if (firstWithMails) {
        setSelectedClientKey(firstWithMails.key);
      }
    }
  }, [loading, clientGroups, selectedClientKey]);

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clientGroups;
    return clientGroups.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [clientGroups, clientSearch]);

  const selectedClient = useMemo(
    () => (selectedClientKey === 'all' ? null : clientGroups.find((g) => g.key === selectedClientKey) || null),
    [clientGroups, selectedClientKey]
  );

  const visibleLogs = useMemo(() => {
    if (selectedClient) return selectedClient.mails;
    return [...logs].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [selectedClient, logs]);

  const openSendModalForClient = () => {
    setForm({
      customerId: selectedClient?.customerId || '',
      subject: '',
      body: '',
      type: 'welcome',
    });
    setIsModalOpen(true);
  };

  const handleSend = async () => {
    if (!form.customerId) { addToast('Please select a customer', 'error'); return; }

    const selectedCust = customers.find(c => c._id === form.customerId);
    if (!selectedCust?.email) {
      addToast('Selected customer has no email address. Please edit their profile first.', 'error');
      return;
    }
    if (selectedCust.email.endsWith('@example.com') || selectedCust.email.endsWith('@crm.com')) {
      addToast('Customer has a placeholder email (@example.com / @crm.com). Please edit their profile with a real email.', 'error');
      return;
    }

    const ok = await confirm({
      title: 'Dispatch Email?',
      message: `Send this email to "${selectedCust.name}" (${selectedCust.email})?`,
      confirmText: 'Send Email',
      type: 'primary',
    });
    if (!ok) return;

    setSending(true);
    try {
      const data = await sendCustomerEmail(form);
      if (data?.log) {
        setLogs((prev) => [data.log, ...prev]);
      }
      addToast('Email dispatched successfully! (Check Spam/Junk if not in Inbox)', 'success');
      setIsModalOpen(false);
      setForm({ customerId: '', subject: '', body: '', type: 'welcome' });
    } catch (error) {
      const log = error.response?.data?.log;
      if (log) {
        setLogs((prev) => [log, ...prev]);
      }
      addToast(error.response?.data?.message || 'Failed to send email', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Emails"
        subtitle="Select a client on the left to view all emails sent to them"
        action={
          <button
            onClick={openSendModalForClient}
            className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 cursor-pointer"
          >
            <Mail size={18} /> Send Email
          </button>
        }
      />

      {loading ? (
        <div className="flex items-center justify-center py-16 text-dark-400 dark:text-dark-500">
          <Loader2 className="animate-spin mr-2" size={20} /> Loading emails...
        </div>
      ) : (
        <div className="bg-white dark:bg-dark-800 rounded-2xl border border-dark-200 dark:border-dark-700 shadow-sm overflow-hidden flex flex-col md:flex-row min-h-[540px] max-h-[calc(100vh-11rem)]">
          {/* Left Panel: Client List */}
          <div className="w-full md:w-80 lg:w-96 border-b md:border-b-0 md:border-r border-dark-200 dark:border-dark-700 flex flex-col shrink-0 max-h-[260px] md:max-h-none">
            <div className="p-3 border-b border-dark-200 dark:border-dark-700 space-y-2 bg-dark-50/60 dark:bg-dark-900/40">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400" />
                <input
                  type="text"
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  placeholder="Search clients..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-dark-200 dark:border-dark-700 bg-white dark:bg-dark-800 text-xs text-dark-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
              <button
                type="button"
                onClick={() => setSelectedClientKey('all')}
                className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  selectedClientKey === 'all'
                    ? 'bg-primary-600 text-white shadow-2xs'
                    : 'bg-white dark:bg-dark-800 text-dark-700 dark:text-dark-200 border border-dark-200 dark:border-dark-700 hover:bg-dark-50 dark:hover:bg-dark-700'
                }`}
              >
                <span>All Clients</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-black/10 dark:bg-white/10">
                  {logs.length}
                </span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-dark-100 dark:divide-dark-700/60">
              {filteredClients.length === 0 ? (
                <div className="p-6 text-center text-xs text-dark-400">No clients found</div>
              ) : (
                filteredClients.map((client) => {
                  const isSelected = selectedClientKey === client.key;
                  const latestMail = client.mails[0];
                  return (
                    <button
                      key={client.key}
                      type="button"
                      onClick={() => {
                        setSelectedClientKey(client.key);
                        setExpandedEmailId(null);
                      }}
                      className={`w-full text-left px-3.5 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-primary-50 dark:bg-primary-950/40 border-l-4 border-primary-600'
                          : 'hover:bg-dark-50 dark:hover:bg-dark-700/50 border-l-4 border-transparent'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-full bg-primary-100 dark:bg-primary-900/50 text-primary-700 dark:text-primary-300 flex items-center justify-center font-bold text-xs shrink-0">
                        {(client.name || 'C').slice(0, 2).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-dark-900 dark:text-white truncate">
                            {client.name}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-dark-100 dark:bg-dark-700 text-dark-600 dark:text-dark-300 shrink-0">
                            {client.mails.length}
                          </span>
                        </div>
                        <p className="text-[11px] text-dark-500 dark:text-dark-400 truncate mt-0.5">
                          {client.email || client.phone || 'No email on file'}
                        </p>
                        {latestMail && (
                          <div className="flex items-center justify-between gap-2 mt-1">
                            <span className="text-[10px] text-dark-400 truncate">
                              {latestMail.subject}
                            </span>
                            <span className="text-[10px] font-medium text-dark-400 whitespace-nowrap shrink-0">
                              {formatEmailDate(latestMail.createdAt)}
                            </span>
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Panel: All Mails Sent to Selected Client */}
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-3 border-b border-dark-200 dark:border-dark-700 bg-dark-50/40 dark:bg-dark-900/30 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-primary-500/10 text-primary-600 dark:text-primary-400 flex items-center justify-center shrink-0">
                  <User size={16} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-dark-900 dark:text-white truncate">
                    {selectedClient ? selectedClient.name : 'All Sent Emails'}
                  </h3>
                  <p className="text-[11px] text-dark-500 dark:text-dark-400 truncate">
                    {selectedClient
                      ? `${selectedClient.email || 'No primary email'} • ${visibleLogs.length} email(s)`
                      : `${visibleLogs.length} total email(s) across all clients`}
                  </p>
                </div>
              </div>
              {selectedClient && (
                <button
                  type="button"
                  onClick={openSendModalForClient}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
                >
                  <Send size={13} />
                  <span>Send Email to {selectedClient.name.split(' ')[0]}</span>
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5">
              {visibleLogs.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center text-dark-400 dark:text-dark-500">
                  <Mail size={28} className="mb-2 opacity-60" />
                  <p className="text-sm font-semibold">
                    {selectedClient
                      ? `No emails sent to ${selectedClient.name} yet`
                      : 'No emails sent yet'}
                  </p>
                </div>
              ) : (
                visibleLogs.map((log) => {
                  const isExpanded = expandedEmailId === log._id;
                  const bodyText = log.body || log.bodySnippet || '';
                  return (
                    <div
                      key={log._id}
                      onClick={() => setExpandedEmailId(isExpanded ? null : log._id)}
                      className="p-3.5 sm:p-4 rounded-xl border border-dark-200 dark:border-dark-700 bg-white dark:bg-dark-900/40 hover:border-primary-300 dark:hover:border-primary-700 transition-colors cursor-pointer space-y-2"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            {!selectedClient && log.customerName && (
                              <span className="text-xs font-bold text-primary-700 dark:text-primary-300">
                                {log.customerName}
                              </span>
                            )}
                            <span className="px-2 py-0.5 text-[11px] bg-dark-100 text-dark-700 rounded-full capitalize dark:text-gray-300 dark:bg-dark-700">
                              {log.type || 'general'}
                            </span>
                            <span
                              className={`px-2 py-0.5 text-[11px] font-medium rounded-full capitalize ${
                                statusColors[log.status] || 'bg-dark-100 text-dark-700'
                              }`}
                            >
                              {log.status}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-dark-900 dark:text-white break-words">
                            {log.subject}
                          </h4>
                          <p className="text-xs text-dark-500 dark:text-dark-400 break-all">
                            To: <span className="font-medium text-dark-700 dark:text-dark-300">{log.email}</span>
                          </p>
                        </div>

                        {/* Full non-truncated Date & Time */}
                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 shrink-0 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-dark-50 dark:bg-dark-800 border border-dark-200 dark:border-dark-700 text-xs font-semibold text-dark-800 dark:text-dark-200">
                            <Calendar size={12} className="text-dark-400 shrink-0" />
                            <span>{formatEmailDate(log.createdAt)}</span>
                            <span className="text-dark-400 font-normal">•</span>
                            <span className="text-[11px] text-dark-500 dark:text-dark-400 font-mono">
                              {formatEmailTime(log.createdAt)}
                            </span>
                          </div>
                          {bodyText && (
                            <span className="text-[11px] text-primary-600 dark:text-primary-400 inline-flex items-center gap-0.5 font-medium">
                              {isExpanded ? (
                                <>
                                  Hide details <ChevronUp size={12} />
                                </>
                              ) : (
                                <>
                                  View message <ChevronDown size={12} />
                                </>
                              )}
                            </span>
                          )}
                        </div>
                      </div>

                      {log.error && (
                        <p className="text-[11px] text-red-500 dark:text-red-400 break-words">
                          Error: {log.error}
                        </p>
                      )}

                      {isExpanded && bodyText && (
                        <div className="pt-2.5 mt-2 border-t border-dark-100 dark:border-dark-700/70 text-xs text-dark-700 dark:text-dark-300 whitespace-pre-wrap leading-relaxed">
                          {bodyText}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Send Email" size="md">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-dark-700 mb-1 dark:text-gray-300">Customer *</label>
            <select
              value={form.customerId}
              onChange={(e) => setForm({ ...form, customerId: e.target.value })}
              className="w-full px-3 py-2 border border-dark-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-dark-700"
            >
              <option value="">Select customer</option>
              {customers.map(c => <option key={c._id} value={c._id}>{c.name} ({c.email || 'no email on file'})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-dark-700 mb-1 dark:text-gray-300">Email Type</label>
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              className="w-full px-3 py-2 border border-dark-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-dark-700"
            >
              <option value="welcome">Welcome</option>
              <option value="follow-up">Follow-up</option>
              <option value="offer">Offer</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-dark-700 mb-1 dark:text-gray-300">Subject <span className="text-dark-400 font-normal">(leave blank to use the {form.type} template)</span></label>
            <input
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              className="w-full px-3 py-2 border border-dark-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-dark-700"
              placeholder="Email subject"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-dark-700 mb-1 dark:text-gray-300">Message <span className="text-dark-400 font-normal">(leave blank to use the {form.type} template)</span></label>
            <textarea
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              rows={5}
              className="w-full px-3 py-2 border border-dark-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-dark-700"
              placeholder="Enter email content..."
            />
          </div>
        </div>
        <div className="flex justify-end gap-3 mt-6">
          <button onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-sm font-medium text-dark-700 bg-dark-100 rounded-lg hover:bg-dark-200 dark:text-gray-300 dark:bg-dark-700 dark:hover:bg-dark-600">Cancel</button>
          <button onClick={handleSend} disabled={sending} className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-50">
            {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            {sending ? 'Sending email...' : 'Send Email'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
