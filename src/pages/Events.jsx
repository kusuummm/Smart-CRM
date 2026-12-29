import { useState, useCallback, useEffect } from 'react';
import { Plus, Calendar, X, Gift, Edit2, Loader2, BellRing, Mail, MessageCircle, LayoutDashboard, Video, ExternalLink, Clock } from 'lucide-react';
import { PageHeader } from '../components/Common';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { useConfirm } from '../context/ConfirmContext';
import { eventTypes } from '../data/mockData';
import { getEvents, createEvent, updateEvent, deleteEvent as deleteEventRequest, triggerReminder } from '../api/events';
import { getMeetings, createMeeting, deleteMeeting, sendMeetingReminderNow } from '../api/meetings';
import { getCustomers } from '../api/customers';
import { isAdminOrOwner } from '../utils/permissions';
import { sanitizeUrl } from '../utils/sanitizeUrl';

const emptyForm = {
  customerId: '',
  type: 'birthday',
  date: new Date().toISOString().split('T')[0],
  description: '',
  reminder: '1 day before',
};

export default function Events({ onNavigate }) {
  const { user } = useAuth();
  const { confirm } = useConfirm();
  const isAdmin = isAdminOrOwner(user);
  const [activeTab, setActiveTab] = useState('events');
  const [events, setEvents] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMeetingModalOpen, setIsMeetingModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [deleteMeetingConfirm, setDeleteMeetingConfirm] = useState(null);
  const [typeFilter, setTypeFilter] = useState('');
  const [reminding, setReminding] = useState(null);
  const [remindingMeeting, setRemindingMeeting] = useState(null);
  const { addToast } = useToast();

  const [form, setForm] = useState(emptyForm);
  const [meetingForm, setMeetingForm] = useState({
    customerId: '',
    title: 'Client Consultation & Demo',
    date: new Date().toISOString().split('T')[0],
    time: '15:00',
    meetingLink: '',
    agenda: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [eventData, meetingData, customerData] = await Promise.all([
        getEvents({ limit: 1000 }),
        getMeetings({ limit: 200 }).catch(() => ({ meetings: [] })),
        getCustomers({ limit: 1000 }),
      ]);
      setEvents(eventData.events || []);
      setMeetings(meetingData.meetings || []);
      setCustomers(customerData.customers || []);
    } catch (error) {
      addToast(error.response?.data?.message || 'Failed to load events', 'error');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = events.filter(e => !typeFilter || e.type === typeFilter);

  const openAdd = () => {
    setEditingEvent(null);
    setForm(emptyForm);
    setIsModalOpen(true);
  };

  const openEdit = (event) => {
    setEditingEvent(event);
    setForm({
      customerId: event.customerId,
      type: event.type,
      date: event.date,
      description: event.description,
      reminder: event.reminder,
    });
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.customerId || !form.date) { addToast('Please select a customer and date', 'error'); return; }

    setSaving(true);
    try {
      if (editingEvent) {
        const data = await updateEvent(editingEvent._id, form);
        setEvents(events.map(e => (e._id === editingEvent._id ? data.event : e)));
        addToast('Event updated!', 'success');
      } else {
        const data = await createEvent(form);
        setEvents([...events, data.event]);
        addToast('Event added!', 'success');
      }
      setIsModalOpen(false);
    } catch (error) {
      addToast(error.response?.data?.message || 'Failed to save event', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    try {
      await deleteEventRequest(deleteConfirm._id);
      setEvents(events.filter(e => e._id !== deleteConfirm._id));
      addToast('Event deleted!', 'success');
    } catch (error) {
      addToast(error.response?.data?.message || 'Failed to delete event', 'error');
    } finally {
      setDeleteConfirm(null);
    }
  };

  const handleSaveMeeting = async () => {
    if (!meetingForm.customerId || !meetingForm.date || !meetingForm.time) {
      addToast('Select a customer, date, and time', 'error');
      return;
    }
    setSaving(true);
    try {
      const data = await createMeeting(meetingForm);
      if (data?.meeting) {
        setMeetings((prev) => [data.meeting, ...prev]);
      }
      addToast('Meeting scheduled!', 'success');
      setIsMeetingModalOpen(false);
      setMeetingForm({
        customerId: '',
        title: 'Client Consultation & Demo',
        date: new Date().toISOString().split('T')[0],
        time: '15:00',
        meetingLink: '',
        agenda: '',
      });
    } catch (error) {
      addToast(error.response?.data?.message || 'Failed to schedule meeting', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMeeting = async () => {
    if (!deleteMeetingConfirm) return;
    try {
      await deleteMeeting(deleteMeetingConfirm._id);
      setMeetings((prev) => prev.filter((m) => m._id !== deleteMeetingConfirm._id));
      addToast('Meeting cancelled!', 'success');
    } catch (error) {
      addToast(error.response?.data?.message || 'Failed to cancel meeting', 'error');
    } finally {
      setDeleteMeetingConfirm(null);
    }
  };

  const handleSendMeetingReminder = async (meeting) => {
    setRemindingMeeting(meeting._id);
    try {
      await sendMeetingReminderNow(meeting._id);
      addToast(`Reminder sent for "${meeting.title}"`, 'success');
    } catch (error) {
      addToast(error.response?.data?.message || 'Failed to send meeting reminder', 'error');
    } finally {
      setRemindingMeeting(null);
    }
  };

  const handleSendReminder = async (event) => {
    const ok = await confirm({
      title: 'Send Event Reminder?',
      message: `Trigger automated reminder notification (Email, WhatsApp, Dashboard) for ${event.customerName}?`,
      confirmText: 'Send Reminder',
      type: 'info'
    });
    if (!ok) return;

    setReminding(event._id);
    try {
      const data = await triggerReminder(event._id, ['dashboard', 'email', 'whatsapp']);
      setEvents(events.map(e => (e._id === event._id ? data.event : e)));

      const sent = [];
      if (data.results.email) sent.push('Email');
      if (data.results.whatsapp) sent.push('WhatsApp');
      if (data.results.dashboard) sent.push('Dashboard');
      const failed = [];
      if (data.results.email === false) failed.push('Email');
      if (data.results.whatsapp === false) failed.push('WhatsApp');

      if (sent.length) addToast(`Reminder sent via ${sent.join(', ')}`, 'success');
      if (failed.length) addToast(`${failed.join(', ')} reminder failed (check customer contact info / API credentials)`, 'error');
      if (!sent.length && !failed.length) addToast('Customer has no email or mobile on file to remind', 'error');
    } catch (error) {
      addToast(error.response?.data?.message || 'Failed to send reminder', 'error');
    } finally {
      setReminding(null);
    }
  };

  const getIcon = (type) => {
    const icons = { birthday: Gift, anniversary: Calendar, emi: Calendar, renewal: Calendar };
    return icons[type] || Calendar;
  };

  const upcoming = events.filter(e => e.status === 'upcoming');
  const thisWeek = upcoming.filter(e => {
    const eventDate = new Date(e.date);
    const today = new Date();
    const diffTime = eventDate - today;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays <= 7 && diffDays >= 0;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAdmin ? "Meetings & Event Calendar" : "Meetings, Events & Milestones"}
        subtitle={isAdmin ? "Schedule client meetings and track birthdays, anniversaries, and renewals across all customers" : "Schedule consultations and track renewal dates for your assigned customers"}
        action={
          <div className="flex items-center gap-2">
            <button onClick={() => setIsMeetingModalOpen(true)} className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 cursor-pointer">
              <Video size={17} /> Schedule Meeting
            </button>
            <button onClick={openAdd} className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 cursor-pointer">
              <Plus size={18} /> Add Event
            </button>
          </div>
        }
      />

      <div className="flex flex-wrap gap-2 bg-white dark:bg-dark-800 p-1.5 rounded-xl border border-dark-200 dark:border-dark-700 w-fit">
        <button
          onClick={() => setActiveTab('events')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer ${
            activeTab === 'events' ? 'bg-primary-600 text-white' : 'text-dark-600 dark:text-dark-300 hover:bg-dark-100 dark:hover:bg-dark-700'
          }`}
        >
          <Calendar size={15} /> Events ({events.length})
        </button>
        <button
          onClick={() => setActiveTab('meetings')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer ${
            activeTab === 'meetings' ? 'bg-primary-600 text-white' : 'text-dark-600 dark:text-dark-300 hover:bg-dark-100 dark:hover:bg-dark-700'
          }`}
        >
          <Video size={15} /> Meetings ({meetings.length})
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-dark-800 rounded-xl p-5 border border-dark-200 dark:border-dark-700 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/50 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <Calendar size={22} />
            </div>
            <div>
              <p className="text-2xl font-bold text-dark-900 dark:text-white">{events.length}</p>
              <p className="text-xs text-dark-500 dark:text-dark-400">Total Events</p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-dark-800 rounded-xl p-5 border border-dark-200 dark:border-dark-700 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <Gift size={22} />
            </div>
            <div>
              <p className="text-2xl font-bold text-dark-900 dark:text-white">{upcoming.length}</p>
              <p className="text-xs text-dark-500 dark:text-dark-400">Upcoming Milestones</p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-dark-800 rounded-xl p-5 border border-dark-200 dark:border-dark-700 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/50 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <Calendar size={22} />
            </div>
            <div>
              <p className="text-2xl font-bold text-dark-900 dark:text-white">{thisWeek.length}</p>
              <p className="text-xs text-dark-500 dark:text-dark-400">This Week</p>
            </div>
          </div>
        </div>
      </div>

      {activeTab === 'events' && (
      <>
      <div className="bg-white rounded-xl p-4 border border-dark-200 shadow-sm dark:bg-dark-800 dark:border-dark-700">
        <div className="flex flex-wrap gap-4">
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="px-3 py-2 border border-dark-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-dark-700">
            <option value="">All Types</option>
            {eventTypes.map(t => <option key={t} value={t} className="capitalize">{t}</option>)}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-dark-400 dark:text-dark-500">
          <Loader2 className="animate-spin mr-2" size={20} /> Loading events...
        </div>
      ) : (
      <div className="bg-white rounded-xl border border-dark-200 shadow-sm overflow-hidden dark:bg-dark-800 dark:border-dark-700">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-dark-50 dark:bg-dark-700">
              <th className="px-4 py-3 text-left text-xs font-semibold text-dark-500 uppercase dark:text-dark-400">Customer</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-dark-500 uppercase dark:text-dark-400">Event Type</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-dark-500 uppercase dark:text-dark-400">Date</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-dark-500 uppercase dark:text-dark-400">Description</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-dark-500 uppercase dark:text-dark-400">Reminder</th>
              <th className="px-4 py-3 text-center text-xs font-semibold text-dark-500 uppercase dark:text-dark-400">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dark-200 dark:divide-dark-700">
            {filtered.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-dark-400 dark:text-dark-500">No events found</td></tr>
            ) : (
              filtered.map(event => {
                const Icon = getIcon(event.type);
                return (
                  <tr key={event._id} className="hover:bg-dark-50 dark:hover:bg-dark-700">
                    <td className="px-4 py-3 font-medium text-dark-900 dark:text-white">{event.customerName}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 capitalize">
                        <Icon className="w-4 h-4 text-dark-500 dark:text-dark-400" />
                        {event.type}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-dark-700 dark:text-gray-300">{event.date}</td>
                    <td className="px-4 py-3 text-dark-600 max-w-xs truncate dark:text-dark-300">{event.description}</td>
                    <td className="px-4 py-3 text-dark-700 dark:text-gray-300">
                      <div>{event.reminder}</div>
                      {(event.remindedVia?.email || event.remindedVia?.whatsapp || event.remindedVia?.dashboard) && (
                        <div className="flex items-center gap-1.5 mt-1">
                          {event.remindedVia.email && <Mail size={12} className="text-red-500" title="Email reminder sent" />}
                          {event.remindedVia.whatsapp && <MessageCircle size={12} className="text-green-500" title="WhatsApp reminder sent" />}
                          {event.remindedVia.dashboard && <LayoutDashboard size={12} className="text-blue-500" title="Shown on dashboard" />}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-2">
                        <button onClick={() => handleSendReminder(event)} disabled={reminding === event._id} className="p-1.5 rounded-lg hover:bg-sky-50 dark:hover:bg-sky-950/40 text-sky-600 dark:text-sky-400 disabled:opacity-50" title="Send Reminder Now">
                          {reminding === event._id ? <Loader2 size={16} className="animate-spin" /> : <BellRing size={16} />}
                        </button>
                        <button onClick={() => openEdit(event)} className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600" title="Edit">
                          <Edit2 size={16} />
                        </button>
                        <button onClick={() => setDeleteConfirm(event)} className="p-1.5 rounded-lg hover:bg-red-50 text-red-600" title="Delete">
                          <X size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      )}
      </>
      )}

      {activeTab === 'meetings' && (
        <div className="bg-white rounded-xl border border-dark-200 shadow-sm overflow-hidden dark:bg-dark-800 dark:border-dark-700">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-dark-50 dark:bg-dark-700">
                <th className="px-4 py-3 text-left text-xs font-semibold text-dark-500 uppercase dark:text-dark-400">Title</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-dark-500 uppercase dark:text-dark-400">Customer</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-dark-500 uppercase dark:text-dark-400">Date & Time</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-dark-500 uppercase dark:text-dark-400">Link / Agenda</th>
                <th className="px-4 py-3 text-center text-xs font-semibold text-dark-500 uppercase dark:text-dark-400">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dark-200 dark:divide-dark-700">
              {meetings.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-dark-400 dark:text-dark-500">No meetings scheduled yet</td></tr>
              ) : (
                meetings.map((m) => {
                  const safeLink = m.meetingLink ? sanitizeUrl(m.meetingLink) : null;
                  return (
                    <tr key={m._id} className="hover:bg-dark-50 dark:hover:bg-dark-700">
                      <td className="px-4 py-3 font-semibold text-dark-900 dark:text-white">{m.title}</td>
                      <td className="px-4 py-3 text-dark-700 dark:text-gray-300">{m.customerName || m.customerId?.name || '—'}</td>
                      <td className="px-4 py-3 text-dark-700 dark:text-gray-300">
                        <div className="flex items-center gap-1.5">
                          <Clock size={13} className="text-dark-400" />
                          <span>{m.date} {m.time}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-dark-600 dark:text-dark-300 max-w-xs truncate">
                        {safeLink ? (
                          <a href={safeLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary-600 dark:text-primary-400 hover:underline font-medium">
                            Join Meeting <ExternalLink size={12} />
                          </a>
                        ) : (
                          m.agenda || m.location || '—'
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => handleSendMeetingReminder(m)}
                            disabled={remindingMeeting === m._id}
                            className="p-1.5 rounded-lg hover:bg-sky-50 dark:hover:bg-sky-950/40 text-sky-600 dark:text-sky-400 disabled:opacity-50 cursor-pointer"
                            title="Send Meeting Reminder"
                          >
                            {remindingMeeting === m._id ? <Loader2 size={16} className="animate-spin" /> : <BellRing size={16} />}
                          </button>
                          <button
                            onClick={() => setDeleteMeetingConfirm(m)}
                            className="p-1.5 rounded-lg hover:bg-red-50 text-red-600 cursor-pointer"
                            title="Cancel Meeting"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal isOpen={isMeetingModalOpen} onClose={() => setIsMeetingModalOpen(false)} title="Schedule Meeting" size="md">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-dark-700 mb-1 dark:text-gray-300">Customer *</label>
            <select
              value={meetingForm.customerId}
              onChange={(e) => setMeetingForm({ ...meetingForm, customerId: e.target.value })}
              className="w-full px-3 py-2 border border-dark-200 rounded-lg text-sm dark:border-dark-700"
            >
              <option value="">Select customer</option>
              {customers.map((c) => <option key={c._id} value={c._id}>{c.name} ({c.mobile})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-dark-700 mb-1 dark:text-gray-300">Title *</label>
            <input
              value={meetingForm.title}
              onChange={(e) => setMeetingForm({ ...meetingForm, title: e.target.value })}
              className="w-full px-3 py-2 border border-dark-200 rounded-lg text-sm dark:border-dark-700"
              placeholder="Client Consultation & Demo"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-dark-700 mb-1 dark:text-gray-300">Date *</label>
              <input
                type="date"
                value={meetingForm.date}
                onChange={(e) => setMeetingForm({ ...meetingForm, date: e.target.value })}
                className="w-full px-3 py-2 border border-dark-200 rounded-lg text-sm dark:border-dark-700"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-dark-700 mb-1 dark:text-gray-300">Time *</label>
              <input
                type="time"
                value={meetingForm.time}
                onChange={(e) => setMeetingForm({ ...meetingForm, time: e.target.value })}
                className="w-full px-3 py-2 border border-dark-200 rounded-lg text-sm dark:border-dark-700"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-dark-700 mb-1 dark:text-gray-300">Meeting Link (optional)</label>
            <input
              value={meetingForm.meetingLink}
              onChange={(e) => setMeetingForm({ ...meetingForm, meetingLink: e.target.value })}
              className="w-full px-3 py-2 border border-dark-200 rounded-lg text-sm dark:border-dark-700"
              placeholder="https://meet.google.com/..."
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-dark-700 mb-1 dark:text-gray-300">Agenda</label>
            <input
              value={meetingForm.agenda}
              onChange={(e) => setMeetingForm({ ...meetingForm, agenda: e.target.value })}
              className="w-full px-3 py-2 border border-dark-200 rounded-lg text-sm dark:border-dark-700"
              placeholder="Brief meeting notes"
            />
          </div>
        </div>
        <div className="flex justify-end gap-3 mt-6">
          <button onClick={() => setIsMeetingModalOpen(false)} className="px-4 py-2 text-sm font-medium text-dark-700 bg-dark-100 rounded-lg hover:bg-dark-200 dark:text-gray-300 dark:bg-dark-700">Cancel</button>
          <button onClick={handleSaveMeeting} disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50">{saving ? 'Saving...' : 'Schedule Meeting'}</button>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={!!deleteMeetingConfirm}
        onClose={() => setDeleteMeetingConfirm(null)}
        onConfirm={handleDeleteMeeting}
        title="Cancel Meeting"
        message={`Cancel meeting "${deleteMeetingConfirm?.title}" for ${deleteMeetingConfirm?.customerName || 'customer'}?`}
        confirmText="Cancel Meeting"
        type="danger"
      />

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingEvent ? 'Edit Event' : 'Add Event'} size="md">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-dark-700 mb-1 dark:text-gray-300">Customer *</label>
            <select
              value={form.customerId}
              onChange={(e) => setForm({ ...form, customerId: e.target.value })}
              disabled={!!editingEvent}
              className="w-full px-3 py-2 border border-dark-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-dark-700 disabled:opacity-60"
            >
              <option value="">Select customer</option>
              {customers.map(c => <option key={c._id} value={c._id}>{c.name} ({c.mobile})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-dark-700 mb-1 dark:text-gray-300">Event Type *</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
                className="w-full px-3 py-2 border border-dark-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 capitalize dark:border-dark-700"
              >
                {eventTypes.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-dark-700 mb-1 dark:text-gray-300">Date *</label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full px-3 py-2 border border-dark-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-dark-700"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-dark-700 mb-1 dark:text-gray-300">Description</label>
            <input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 border border-dark-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-dark-700"
              placeholder="Enter description"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-dark-700 mb-1 dark:text-gray-300">Reminder</label>
            <select
              value={form.reminder}
              onChange={(e) => setForm({ ...form, reminder: e.target.value })}
              className="w-full px-3 py-2 border border-dark-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-dark-700"
            >
              <option value="1 day before">1 day before</option>
              <option value="2 days before">2 days before</option>
              <option value="3 days before">3 days before</option>
              <option value="1 week before">1 week before</option>
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-3 mt-6">
          <button onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-sm font-medium text-dark-700 bg-dark-100 rounded-lg hover:bg-dark-200 dark:text-gray-300 dark:bg-dark-700 dark:hover:bg-dark-600">Cancel</button>
          <button onClick={handleSave} disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-50">{saving ? 'Saving...' : `${editingEvent ? 'Update' : 'Add'} Event`}</button>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={handleDelete}
        title="Delete Event"
        message={`Delete event "${deleteConfirm?.description}" for ${deleteConfirm?.customerName}?`}
        confirmText="Delete"
        type="danger"
      />
    </div>
  );
}
