import { useState, useMemo, useEffect, useCallback } from 'react';
import {
  BarChart2,
  BarChart3,
  Calendar,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Clock,
  RotateCcw,
  Users,
  Building2,
  X,
  Check,
  TrendingUp,
  Download,
  Info,
  ArrowUpRight,
  Zap,
  Activity,
} from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { getCalls } from '../api/callHistory';
import { getCustomers } from '../api/customers';
import { getUsers } from '../api/users';
import ReportDetails from './ReportDetails';

const InsightsChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="bg-slate-900/95 dark:bg-dark-900/95 backdrop-blur-md text-white text-xs rounded-xl p-3 shadow-2xl border border-slate-700/60 min-w-[150px] space-y-1.5 animate-in fade-in duration-150">
      <p className="font-bold text-slate-300 pb-1 border-b border-slate-800 text-[11px] uppercase tracking-wider">
        {label}
      </p>
      {payload.map((entry, idx) => (
        <div key={idx} className="flex items-center justify-between gap-3 text-xs">
          <span className="flex items-center gap-1.5 text-slate-300 font-medium">
            <span
              className="w-2.5 h-2.5 rounded-full shadow-2xs"
              style={{ backgroundColor: entry.color || entry.fill }}
            />
            {entry.name}:
          </span>
          <span className="font-bold text-white font-mono">{entry.value}</span>
        </div>
      ))}
    </div>
  );
};

export default function Reports({ onNavigate, initialTab = 'activity' }) {
  const { user } = useAuth();
  const { addToast } = useToast();

  // Active Team & Team Switcher
  const [activeTeam, setActiveTeam] = useState({
    name: 'Main Business Team',
    number: 'Active',
  });
  const [showSwitchTeamModal, setShowSwitchTeamModal] = useState(false);

  // Tabs: 'activity' (Call Activity) | 'insights' (Insights & Analytics) | 'team' (Team) | 'customers' (Customers)
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Helper: Format local Date -> YYYY-MM-DD and readable label
  const toYMD = (d) => {
    const dt = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(dt.getTime())) return '';
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const formatDisplayDate = (ymd) => {
    if (!ymd) return '';
    const [y, m, d] = ymd.split('-').map(Number);
    if (!y || !m || !d) return ymd;
    return new Date(y, m - 1, d).toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
  };

  // Dynamic Period & Refresh State
  const todayYMD = useMemo(() => toYMD(new Date()), []);
  const thirtyDaysAgoYMD = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return toYMD(d);
  }, []);

  const [periodPreset, setPeriodPreset] = useState('30d'); // 'today' | '7d' | '30d' | 'month' | 'all' | 'custom'
  const [customStartDate, setCustomStartDate] = useState(thirtyDaysAgoYMD);
  const [customEndDate, setCustomEndDate] = useState(todayYMD);
  const [showPeriodDropdown, setShowPeriodDropdown] = useState(false);

  const activeDateRange = useMemo(() => {
    const now = new Date();
    const endYMD = toYMD(now);
    if (periodPreset === 'today') {
      return { start: endYMD, end: endYMD, label: `${formatDisplayDate(endYMD)} – ${formatDisplayDate(endYMD)}` };
    }
    if (periodPreset === '7d') {
      const s = new Date(now);
      s.setDate(s.getDate() - 6);
      const startYMD = toYMD(s);
      return { start: startYMD, end: endYMD, label: `${formatDisplayDate(startYMD)} – ${formatDisplayDate(endYMD)}` };
    }
    if (periodPreset === '30d') {
      const s = new Date(now);
      s.setDate(s.getDate() - 29);
      const startYMD = toYMD(s);
      return { start: startYMD, end: endYMD, label: `${formatDisplayDate(startYMD)} – ${formatDisplayDate(endYMD)}` };
    }
    if (periodPreset === 'month') {
      const s = new Date(now.getFullYear(), now.getMonth(), 1);
      const startYMD = toYMD(s);
      return { start: startYMD, end: endYMD, label: `${formatDisplayDate(startYMD)} – ${formatDisplayDate(endYMD)}` };
    }
    if (periodPreset === 'custom') {
      const s = customStartDate && customEndDate && customStartDate > customEndDate ? customEndDate : customStartDate;
      const e = customStartDate && customEndDate && customStartDate > customEndDate ? customStartDate : customEndDate;
      return {
        start: s || '',
        end: e || '',
        label: s && e ? `${formatDisplayDate(s)} – ${formatDisplayDate(e)}` : 'Custom Range',
      };
    }
    return { start: '', end: '', label: 'All Time' };
  }, [periodPreset, customStartDate, customEndDate]);

  const period = activeDateRange.label;
  const [refreshing, setRefreshing] = useState(false);
  const [lastSynced, setLastSynced] = useState('Just now');
  const [showStaffLevelInsights, setShowStaffLevelInsights] = useState(false);

  // Staff Filters & Directory Data
  const [staffDirectory, setStaffDirectory] = useState([]);
  const [customersDirectory, setCustomersDirectory] = useState([]);
  const allStaffMembers = useMemo(() => {
    if (staffDirectory.length > 0) {
      return staffDirectory.map((u) => u.name || u.email).filter(Boolean);
    }
    return user?.name ? [user.name] : ['Current User'];
  }, [staffDirectory, user]);
  const [selectedStaffList, setSelectedStaffList] = useState(() =>
    user?.name ? [user.name] : ['Current User']
  );
  const [showStaffDropdown, setShowStaffDropdown] = useState(false);

  // Dedicated Page View Mode: 'overview' (Graphs Dashboard) | 'detail' (Dedicated Detail Page)
  const [viewMode, setViewMode] = useState('overview');
  const [currentDetailFilter, setCurrentDetailFilter] = useState({
    category: 'all',
    subStatus: 'all',
    title: '',
  });

  // Duration calculation helpers
  const parseDurationSeconds = (dur) => {
    if (!dur) return 0;
    if (typeof dur === 'number') return dur;
    const str = String(dur).trim().toLowerCase();
    let totalSec = 0;
    const mMatch = str.match(/(\d+)\s*m/);
    if (mMatch) totalSec += parseInt(mMatch[1], 10) * 60;
    const sMatch = str.match(/(\d+)\s*s/);
    if (sMatch) totalSec += parseInt(sMatch[1], 10);
    if (!mMatch && !sMatch) {
      const num = parseInt(str, 10);
      if (!isNaN(num)) totalSec += num;
    }
    return totalSec;
  };

  const formatSeconds = (sec) => {
    if (!sec || sec <= 0) return '0s';
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    if (m > 0 && s > 0) return `${m}m ${s}s`;
    if (m > 0) return `${m}m`;
    return `${s}s`;
  };

  // Real Call Records, Customers, and Staff loaded dynamically from CRM backend
  const [calls, setCalls] = useState([]);
  const [loadingCalls, setLoadingCalls] = useState(false);

  const loadReportsAndInsights = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) {
      setRefreshing(true);
    } else {
      setLoadingCalls(true);
    }
    const localCalls = JSON.parse(localStorage.getItem('smartcrm_all_calls') || '[]');
    try {
      const [callsRes, custsRes, usersRes] = await Promise.all([
        getCalls({ limit: 500 }).catch(() => ({ calls: [] })),
        getCustomers({ limit: 500 }).catch(() => ({ customers: [] })),
        getUsers().catch(() => ({ users: [] })),
      ]);

      const serverCalls = callsRes.calls || [];
      const existingIds = new Set(serverCalls.map((c) => c._id));
      const localOnly = localCalls
        .filter((l) => !existingIds.has(l.id))
        .map((l) => ({
          _id: l.id,
          customerName: l.customerName || 'Customer',
          phone: l.customerPhone || l.customerNumber || '',
          company: l.company || '-',
          calledBy: l.calledBy,
          calledByName: l.calledByName || l.staff || user?.name || 'Agent',
          callType: (l.callType || 'outgoing').toLowerCase(),
          status: l.status || (l.callStatus === 'Answered' ? 'connected' : 'missed'),
          subStatus: l.status === 'connected' ? 'Connected' : 'Not answered',
          duration: l.duration || '0s',
          durationSec: parseDurationSeconds(l.duration),
          date: l.date || 'Today',
          createdAt: l.createdAt || new Date().toISOString(),
          time: l.time || '',
          remarks: l.remarks || '',
        }));

      const mappedServer = serverCalls.map((c) => {
        const type = (c.callType || c.type || 'outgoing').toLowerCase();
        const isConn = c.status === 'connected';
        let subStatus = 'Not answered';
        if (type === 'outgoing') {
          subStatus = isConn ? 'Connected' : 'Not answered';
        } else if (type === 'incoming') {
          subStatus = isConn ? 'Answered' : 'Missed';
        } else if (type === 'missed') {
          subStatus = 'Not answered';
        }
        return {
          _id: c._id,
          customerName: c.customerName || c.customerId?.name || 'Customer',
          phone: c.customerPhone || c.customerId?.mobile || c.mobile || '',
          company: c.company || c.customerId?.company || '-',
          calledBy: c.calledBy,
          calledByName: c.calledByName || user?.name || 'Agent',
          callType: type,
          status: c.status || (isConn ? 'connected' : 'missed'),
          subStatus: c.subStatus || subStatus,
          duration: c.duration ? (String(c.duration).includes('s') ? c.duration : `${c.duration}s`) : '0s',
          durationSec: parseDurationSeconds(c.duration),
          date: c.date || 'Today',
          createdAt: c.createdAt || c.date || new Date().toISOString(),
          time: c.time || '',
          remarks: c.remarks || '',
        };
      });

      setCalls([...localOnly, ...mappedServer]);
      if (custsRes.customers) setCustomersDirectory(custsRes.customers);
      if (usersRes.users && usersRes.users.length > 0) {
        setStaffDirectory(usersRes.users);
        setSelectedStaffList((prev) =>
          prev.length === 0 ? usersRes.users.map((u) => u.name || u.email).filter(Boolean) : prev
        );
      }

      setLastSynced(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      if (forceRefresh) {
        addToast('Reports & insights refreshed live', 'success');
      }
    } catch {
      const fallbackLocal = localCalls.map((l) => ({
        _id: l.id,
        customerName: l.customerName || 'Customer',
        phone: l.customerPhone || l.customerNumber || '',
        company: l.company || '-',
        calledBy: l.calledBy,
        calledByName: l.calledByName || l.staff || user?.name || 'Agent',
        callType: (l.callType || 'outgoing').toLowerCase(),
        status: l.status || (l.callStatus === 'Answered' ? 'connected' : 'missed'),
        subStatus: l.status === 'connected' ? 'Connected' : 'Not answered',
        duration: l.duration || '0s',
        durationSec: parseDurationSeconds(l.duration),
        date: l.date || 'Today',
        createdAt: l.createdAt || new Date().toISOString(),
        time: l.time || '',
        remarks: l.remarks || '',
      }));
      setCalls(fallbackLocal);
    } finally {
      setLoadingCalls(false);
      setRefreshing(false);
    }
  }, [user, addToast]);

  useEffect(() => {
    loadReportsAndInsights(false);
  }, [loadReportsAndInsights]);

  // Filtered by selected staff AND active date range
  const getCallYMD = useCallback(
    (c) => {
      if (c.createdAt) {
        const parsed = toYMD(c.createdAt);
        if (parsed) return parsed;
      }
      if (!c.date || String(c.date).toLowerCase() === 'today') {
        return todayYMD;
      }
      if (/^\d{4}-\d{2}-\d{2}/.test(String(c.date))) {
        return String(c.date).slice(0, 10);
      }
      const parsed = toYMD(c.date);
      return parsed || todayYMD;
    },
    [todayYMD]
  );

  const filteredCalls = useMemo(() => {
    return calls.filter((c) => {
      const staffMatch =
        selectedStaffList.length === 0 ||
        selectedStaffList.some(
          (st) =>
            (c.calledByName || '').toLowerCase().includes(st.toLowerCase()) ||
            st.toLowerCase().includes((c.calledByName || '').toLowerCase())
        );
      if (!staffMatch) return false;

      if (activeDateRange.start || activeDateRange.end) {
        const callYMD = getCallYMD(c);
        if (activeDateRange.start && callYMD < activeDateRange.start) return false;
        if (activeDateRange.end && callYMD > activeDateRange.end) return false;
      }
      return true;
    });
  }, [calls, selectedStaffList, activeDateRange, getCallYMD]);

  // Open Dedicated Report Element Details Page (No Popups)
  const handleOpenDetailPage = ({ category, subStatus = 'all', title }) => {
    const filterObj = {
      category,
      subStatus: subStatus || 'all',
      title: title || '',
    };
    setCurrentDetailFilter(filterObj);
    setViewMode('detail');
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    if (onNavigate) {
      onNavigate('report-detail', filterObj);
    }
  };

  // Custom Chart Tooltip displaying click hint
  const ClickableChartTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      const item = payload[0];
      return (
        <div className="bg-dark-900/95 dark:bg-dark-800 text-white px-3 py-2 rounded-xl text-xs shadow-2xl border border-dark-700 pointer-events-none space-y-1">
          <p className="font-semibold flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full inline-block"
              style={{ backgroundColor: item.payload?.color || item.color }}
            />
            <span>
              {item.name} : <strong className="text-amber-300">{item.payload?.label || item.value}</strong>
            </span>
          </p>
          <p className="text-[10px] text-blue-300 font-semibold flex items-center gap-1">
            <span>Click slice to view detailed report</span>
          </p>
        </div>
      );
    }
    return null;
  };

  // Real KPI Metrics + Detailed Insights Computations
  const metrics = useMemo(() => {
    const missed = filteredCalls.filter((c) => c.callType === 'missed' || c.status === 'missed').length;
    const outgoingCalls = filteredCalls.filter((c) => c.callType === 'outgoing');
    const incomingCalls = filteredCalls.filter((c) => c.callType === 'incoming');
    const connectedCalls = filteredCalls.filter((c) =>
      ['connected', 'answered'].includes((c.status || '').toLowerCase())
    );
    const outgoingConnected = outgoingCalls.filter((c) =>
      ['connected', 'answered'].includes((c.status || '').toLowerCase())
    );
    const incomingConnected = incomingCalls.filter((c) =>
      ['connected', 'answered'].includes((c.status || '').toLowerCase())
    );
    const totalSec = filteredCalls.reduce((acc, c) => acc + (c.durationSec || 0), 0);
    const outgoingSec = outgoingConnected.reduce((acc, c) => acc + (c.durationSec || 0), 0);
    const incomingSec = incomingConnected.reduce((acc, c) => acc + (c.durationSec || 0), 0);
    return {
      missed,
      outgoing: outgoingCalls.length,
      incoming: incomingCalls.length,
      connectedCalls: connectedCalls.length,
      totalTalktime: formatSeconds(totalSec),
      totalSec,
      avgOutgoingDuration: outgoingConnected.length
        ? formatSeconds(Math.round(outgoingSec / outgoingConnected.length))
        : '0s',
      avgIncomingDuration: incomingConnected.length
        ? formatSeconds(Math.round(incomingSec / incomingConnected.length))
        : '0s',
      connectionRate: outgoingCalls.length
        ? `${Math.round((connectedCalls.length / outgoingCalls.length) * 100)}%`
        : '0%',
      uniqueCustomers: customersDirectory.length,
    };
  }, [filteredCalls, customersDirectory.length]);

  // Insights Charts Data: Daily Call Outcomes Breakdown & Talk Time Velocity (Last 7 Days)
  const performanceBarData = useMemo(() => {
    const result = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayLabel = i === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' });
      const dayCalls = filteredCalls.filter((c) => String(c.date || c.createdAt || '').slice(0, 10) === dateStr);
      result.push({
        day: dayLabel,
        outgoing: dayCalls.filter((c) => c.callType === 'outgoing').length,
        connected: dayCalls.filter((c) => ['connected', 'answered'].includes((c.status || '').toLowerCase())).length,
        missed: dayCalls.filter((c) => ['missed', 'unanswered'].includes((c.status || '').toLowerCase())).length,
      });
    }
    return result;
  }, [filteredCalls]);

  const talkTimeAreaData = useMemo(() => {
    const result = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayLabel = i === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' });
      const dayCalls = filteredCalls.filter((c) => String(c.date || c.createdAt || '').slice(0, 10) === dateStr);
      const dayConnected = dayCalls.filter((c) => ['connected', 'answered'].includes((c.status || '').toLowerCase()));
      const totalSec = dayConnected.reduce((sum, c) => sum + (c.durationSec || 0), 0);
      result.push({
        day: dayLabel,
        talkTimeMinutes: +(totalSec / 60).toFixed(1),
      });
    }
    return result;
  }, [filteredCalls]);

  const staffRows = useMemo(() => {
    const usersToMap = staffDirectory.length > 0 ? staffDirectory : user ? [user] : [];
    return usersToMap.map((u) => {
      const uName = u.name || u.email || 'Agent';
      const uCalls = calls.filter(
        (c) => (u._id && String(c.calledBy) === String(u._id)) || c.calledByName === uName
      );
      const uConn = uCalls.filter((c) => ['connected', 'answered'].includes((c.status || '').toLowerCase()));
      const uOut = uCalls.filter((c) => c.callType === 'outgoing').length;
      const uInc = uCalls.filter((c) => c.callType === 'incoming').length;
      const uSec = uConn.reduce((sum, c) => sum + (c.durationSec || 0), 0);
      return {
        name: uName,
        phone: u.phone || '-',
        outgoing: uOut,
        incoming: uInc,
        connected: uConn.length,
        totalTalkTime: formatSeconds(uSec),
        avgDuration: uConn.length ? formatSeconds(Math.round(uSec / uConn.length)) : '0s',
        efficiency: uOut > 0 ? `${Math.round((uConn.length / uOut) * 100)}%` : '—',
        status: u.status === 'active' || !u.status ? 'Available' : 'Offline',
      };
    });
  }, [staffDirectory, user, calls]);

  const customerEngagementRows = useMemo(() => {
    const byCustomer = new Map();
    filteredCalls.forEach((c) => {
      const key = c.phone || c.customerName || 'Customer';
      const existing = byCustomer.get(key) || {
        name: c.customerName || 'Customer',
        phone: c.phone || '-',
        company: c.company || '-',
        totalCalls: 0,
        connectedCalls: 0,
        totalSec: 0,
        lastStatus: c.subStatus || c.status || '-',
      };
      existing.totalCalls += 1;
      if (['connected', 'answered'].includes((c.status || '').toLowerCase())) {
        existing.connectedCalls += 1;
      }
      existing.totalSec += c.durationSec || 0;
      byCustomer.set(key, existing);
    });
    return Array.from(byCustomer.values())
      .map((row) => ({ ...row, talktime: formatSeconds(row.totalSec) }))
      .sort((a, b) => b.totalCalls - a.totalCalls);
  }, [filteredCalls]);

  // Donut 1: Real Missed calls breakdown
  const missedData = useMemo(() => {
    const missedCalls = filteredCalls.filter((c) => c.callType === 'missed' || c.status === 'missed');
    const dnd = missedCalls.filter((c) => /dnd|decline/i.test(c.subStatus || c.remarks || '')).length;
    const busy = missedCalls.filter((c) => /busy/i.test(c.subStatus || c.remarks || '')).length;
    const noNetwork = missedCalls.filter((c) => /network|unreachable|coverage/i.test(c.subStatus || c.remarks || '')).length;
    const notAnswered = Math.max(0, missedCalls.length - dnd - busy - noNetwork);
    return [
      { name: 'DND/Decline', value: dnd, color: '#94a3b8' },
      { name: 'Line busy', value: busy, color: '#f59e0b' },
      { name: 'No network', value: noNetwork, color: '#ef4444' },
      { name: 'Not answered', value: notAnswered, color: '#8b5cf6' },
    ];
  }, [filteredCalls]);

  // Donut 2: Real Incoming calls breakdown
  const incomingData = useMemo(() => {
    const incomingCalls = filteredCalls.filter((c) => c.callType === 'incoming');
    const answered = incomingCalls.filter((c) => c.status === 'connected' || /answered/i.test(c.subStatus || '')).length;
    const missed = incomingCalls.filter((c) => c.status === 'missed' || /missed|unanswered/i.test(c.subStatus || '')).length;
    const dnd = incomingCalls.filter((c) => /dnd/i.test(c.subStatus || c.remarks || '')).length;
    return [
      { name: 'Answered', value: answered, color: '#10b981' },
      { name: 'Missed', value: missed, color: '#ef4444' },
      { name: 'DND', value: dnd, color: '#64748b' },
    ];
  }, [filteredCalls]);

  // Donut 3: Real Outgoing calls breakdown
  const outgoingData = useMemo(() => {
    const outgoingCalls = filteredCalls.filter((c) => c.callType === 'outgoing');
    const connected = outgoingCalls.filter((c) => c.status === 'connected' || /connected/i.test(c.subStatus || '')).length;
    const notConnected = Math.max(0, outgoingCalls.length - connected);
    return [
      { name: 'Not connected', value: notConnected, color: '#ef4444' },
      { name: 'Connected', value: connected, color: '#10b981' },
    ];
  }, [filteredCalls]);

  // Donut 4: Real Total talktime breakdown
  const talktimeData = useMemo(() => {
    const outgoingSec = filteredCalls
      .filter((c) => c.callType === 'outgoing')
      .reduce((acc, c) => acc + (c.durationSec || 0), 0);
    const incomingSec = filteredCalls
      .filter((c) => c.callType === 'incoming')
      .reduce((acc, c) => acc + (c.durationSec || 0), 0);
    return [
      { name: 'Outgoing', value: outgoingSec, label: formatSeconds(outgoingSec), color: '#3b82f6' },
      { name: 'Incoming', value: incomingSec, label: formatSeconds(incomingSec), color: '#06b6d4' },
    ];
  }, [filteredCalls]);

  const removeStaffFilter = (staffName) => {
    setSelectedStaffList((prev) => prev.filter((s) => s !== staffName));
  };

  const resetFilters = () => {
    setSelectedStaffList(allStaffMembers);
    setPeriodPreset('30d');
    setCustomStartDate(thirtyDaysAgoYMD);
    setCustomEndDate(todayYMD);
    setShowPeriodDropdown(false);
    addToast('Filters reset to default', 'info');
  };

  // Dedicated Report Elements Details Page (No Popups)
  if (viewMode === 'detail') {
    return (
      <ReportDetails
        filter={currentDetailFilter}
        onBack={() => setViewMode('overview')}
        onNavigate={onNavigate}
        staffName={selectedStaffList[0] || user?.name || 'Kusum Rathore'}
        period={period}
        calls={filteredCalls}
      />
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 animate-in fade-in duration-200">
      {/* 1. Unified Reports & Insights Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center flex-shrink-0 shadow-xs mt-0.5">
            <BarChart2 size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-dark-900 dark:text-white">
                Reports &amp; Insights
              </h1>
              <span className="text-dark-400 font-normal text-lg">/</span>
              <span className="text-dark-600 dark:text-dark-300 font-semibold text-lg">
                {activeTeam.name}
              </span>
              <span className="text-[11px] font-semibold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-400 px-2.5 py-0.5 rounded-full border border-emerald-200/60 dark:border-emerald-800/40">
                Live Data
              </span>
            </div>
            <p className="text-xs sm:text-sm text-dark-500 dark:text-dark-400 mt-0.5">
              Unified call reports, live analytics, team performance, and customer engagement for {activeTeam.name}.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-xs text-dark-400 font-medium">Synced: {lastSynced}</span>
          <button
            onClick={() => loadReportsAndInsights(true)}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dark-200 dark:border-dark-700 bg-white dark:bg-dark-800 text-xs font-semibold text-dark-700 dark:text-dark-200 hover:bg-dark-50 dark:hover:bg-dark-700 shadow-2xs transition-colors cursor-pointer"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin text-blue-600' : 'text-dark-500'} />
            <span>Refresh</span>
          </button>
          <button
            onClick={() => setShowSwitchTeamModal(true)}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-dark-200 dark:border-dark-700 bg-white dark:bg-dark-800 text-xs font-semibold text-dark-700 dark:text-dark-200 hover:bg-dark-50 dark:hover:bg-dark-700 shadow-2xs transition-colors cursor-pointer"
          >
            <Building2 size={14} className="text-dark-500" />
            <span>Switch team</span>
          </button>
        </div>
      </div>

      {/* 2. Top Navigation Tabs: Call Activity | Insights & Analytics | Team | Customers */}
      <div className="flex border-b border-dark-200 dark:border-dark-700 gap-6 text-sm font-semibold overflow-x-auto scrollbar-none">
        <button
          onClick={() => setActiveTab('activity')}
          className={`flex items-center gap-2 pb-3 border-b-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'activity'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-bold'
              : 'border-transparent text-dark-500 hover:text-dark-800 dark:hover:text-dark-200'
          }`}
        >
          <PhoneCall size={16} />
          <span>Call Activity</span>
        </button>

        <button
          onClick={() => setActiveTab('insights')}
          className={`flex items-center gap-2 pb-3 border-b-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'insights'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-bold'
              : 'border-transparent text-dark-500 hover:text-dark-800 dark:hover:text-dark-200'
          }`}
        >
          <BarChart2 size={16} />
          <span>Insights &amp; Analytics</span>
        </button>

        <button
          onClick={() => setActiveTab('team')}
          className={`flex items-center gap-2 pb-3 border-b-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'team'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-bold'
              : 'border-transparent text-dark-500 hover:text-dark-800 dark:hover:text-dark-200'
          }`}
        >
          <Users size={16} />
          <span>Team</span>
        </button>

        <button
          onClick={() => setActiveTab('customers')}
          className={`flex items-center gap-2 pb-3 border-b-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'customers'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-bold'
              : 'border-transparent text-dark-500 hover:text-dark-800 dark:hover:text-dark-200'
          }`}
        >
          <Users size={16} />
          <span>Customers</span>
        </button>
      </div>

      {/* 3. Filter Card Container */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-dark-800 border border-dark-200 dark:border-dark-700 shadow-xs space-y-4">
        {/* Filter Title & Reset */}
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 font-bold text-dark-900 dark:text-white">
            <span>Filters</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              {selectedStaffList.length}
            </span>
          </div>

          <button
            onClick={resetFilters}
            className="flex items-center gap-1 font-semibold text-dark-500 hover:text-dark-800 dark:text-dark-400 dark:hover:text-white transition-colors cursor-pointer"
          >
            <X size={14} />
            <span>Reset</span>
          </button>
        </div>

        {/* 2 Main Filter Inputs: STAFF & PERIOD */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {/* STAFF Input Box */}
          <div className="relative">
            <label className="block text-dark-400 font-bold uppercase tracking-wider text-[10px] mb-1.5">
              STAFF
            </label>
            <div
              onClick={() => setShowStaffDropdown(!showStaffDropdown)}
              className="flex items-center justify-between px-3 py-2 rounded-xl border border-dark-200 dark:border-dark-700 bg-white dark:bg-dark-900 cursor-pointer shadow-2xs min-h-[38px]"
            >
              <div className="flex items-center gap-1.5 flex-wrap overflow-hidden">
                {selectedStaffList.slice(0, 2).map((st) => (
                  <span
                    key={st}
                    className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[11px] font-semibold"
                  >
                    {st}
                  </span>
                ))}
                {selectedStaffList.length > 2 && (
                  <span className="text-dark-500 dark:text-dark-400 font-semibold text-[11px]">
                    +{selectedStaffList.length - 2} more
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 text-dark-400">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedStaffList([]);
                  }}
                  className="hover:text-dark-700 dark:hover:text-white cursor-pointer"
                >
                  <X size={14} />
                </button>
                <ChevronDown size={14} />
              </div>
            </div>

            {/* Staff Dropdown Options */}
            {showStaffDropdown && (
              <div className="absolute left-0 mt-2 w-full rounded-2xl border border-dark-200 dark:border-dark-700 bg-white dark:bg-dark-800 p-2.5 shadow-2xl z-30 space-y-1">
                <div className="flex justify-between items-center px-1 pb-1 border-b border-dark-100 dark:border-dark-700 text-[11px] font-bold">
                  <span className="text-dark-400 uppercase">Select Staff</span>
                  <button
                    onClick={() => setSelectedStaffList(allStaffMembers)}
                    className="text-blue-600 hover:underline"
                  >
                    Select All
                  </button>
                </div>
                {allStaffMembers.map((member) => {
                  const isChecked = selectedStaffList.includes(member);
                  return (
                    <div
                      key={member}
                      onClick={() => {
                        if (isChecked) {
                          setSelectedStaffList((prev) => prev.filter((m) => m !== member));
                        } else {
                          setSelectedStaffList((prev) => [...prev, member]);
                        }
                      }}
                      className="flex items-center justify-between p-2 rounded-lg hover:bg-dark-50 dark:hover:bg-dark-700 cursor-pointer text-xs"
                    >
                      <span className="font-semibold text-dark-800 dark:text-dark-200">
                        {member}
                      </span>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {}}
                        className="rounded text-blue-600"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* PERIOD Input Box (Interactive Date Range Selector) */}
          <div className="relative">
            <label className="block text-dark-400 font-bold uppercase tracking-wider text-[10px] mb-1.5">
              PERIOD
            </label>
            <div
              onClick={() => {
                setShowPeriodDropdown(!showPeriodDropdown);
                setShowStaffDropdown(false);
              }}
              className="flex items-center justify-between px-3 py-2 rounded-xl border border-dark-200 dark:border-dark-700 bg-white dark:bg-dark-900 cursor-pointer shadow-2xs min-h-[38px] hover:border-dark-300 dark:hover:border-dark-600 transition-colors"
            >
              <div className="flex items-center gap-2 text-dark-700 dark:text-dark-200 font-medium truncate">
                <Calendar size={14} className="text-dark-400 shrink-0" />
                <span className="truncate">{period}</span>
              </div>
              <div className="flex items-center gap-1 text-dark-400 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPeriodPreset('all');
                    setShowPeriodDropdown(false);
                    addToast('Period set to All Time', 'info');
                  }}
                  title="Clear date restriction (All Time)"
                  className="hover:text-dark-700 dark:hover:text-white cursor-pointer"
                >
                  <X size={14} />
                </button>
                <ChevronDown size={14} />
              </div>
            </div>

            {showPeriodDropdown && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 mt-2 w-full sm:w-80 rounded-2xl border border-dark-200 dark:border-dark-700 bg-white dark:bg-dark-800 p-3 shadow-2xl z-30 space-y-3"
              >
                <div className="text-[11px] font-bold text-dark-400 uppercase px-1">
                  Select Reporting Period
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'today', label: 'Today' },
                    { id: '7d', label: 'Last 7 Days' },
                    { id: '30d', label: 'Last 30 Days' },
                    { id: 'month', label: 'This Month' },
                    { id: 'all', label: 'All Time' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setPeriodPreset(opt.id);
                        setShowPeriodDropdown(false);
                      }}
                      className={`px-2.5 py-2 rounded-lg text-left text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                        periodPreset === opt.id
                          ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'hover:bg-dark-50 dark:hover:bg-dark-700 text-dark-700 dark:text-dark-200'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {periodPreset === opt.id && <Check size={13} className="text-blue-600" />}
                    </button>
                  ))}
                </div>

                <div className="pt-2.5 border-t border-dark-100 dark:border-dark-700 space-y-2">
                  <div className="text-[11px] font-bold text-dark-400 uppercase px-1">
                    Custom Date Range
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-dark-500 mb-1">From</label>
                      <input
                        type="date"
                        value={customStartDate}
                        max={todayYMD}
                        onChange={(e) => {
                          setCustomStartDate(e.target.value);
                          setPeriodPreset('custom');
                        }}
                        className="w-full px-2 py-1.5 rounded-lg border border-dark-200 dark:border-dark-700 bg-white dark:bg-dark-900 text-dark-900 dark:text-white text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-dark-500 mb-1">To</label>
                      <input
                        type="date"
                        value={customEndDate}
                        max={todayYMD}
                        onChange={(e) => {
                          setCustomEndDate(e.target.value);
                          setPeriodPreset('custom');
                        }}
                        className="w-full px-2 py-1.5 rounded-lg border border-dark-200 dark:border-dark-700 bg-white dark:bg-dark-900 text-dark-900 dark:text-white text-[11px]"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPeriodPreset('custom');
                      setShowPeriodDropdown(false);
                    }}
                    className="w-full py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    Apply Custom Range
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Active Staff Filter Chips */}
        <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-dark-100 dark:border-dark-700/60 text-xs">
          <span className="font-bold text-dark-400 uppercase text-[10px]">
            STAFF {selectedStaffList.length}
          </span>
          {selectedStaffList.map((st) => (
            <span
              key={st}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium text-[11px] border border-blue-200 dark:border-blue-900/60"
            >
              <span>{st}</span>
              <button
                onClick={() => removeStaffFilter(st)}
                className="hover:text-rose-600 font-bold"
              >
                ×
              </button>
            </span>
          ))}
          {selectedStaffList.length > 0 && (
            <button
              onClick={() => setSelectedStaffList([])}
              className="text-blue-600 hover:underline font-semibold text-[11px] ml-1"
            >
              Clear all
            </button>
          )}
        </div>
      </div>

      {/* 4. Four KPI Metric Cards Row matching Screenshot 1 */}
      {activeTab === 'activity' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Card 1: Missed Calls */}
            <div
              onClick={() =>
                handleOpenDetailPage({
                  category: 'missed',
                  subStatus: 'all',
                  title: 'Detailed Report: All Missed Calls',
                })
              }
              className="p-5 rounded-2xl bg-white dark:bg-dark-800 border border-dark-200 dark:border-dark-700 shadow-xs space-y-3 cursor-pointer hover:shadow-md hover:border-rose-400 dark:hover:border-rose-500 transition-all group"
              title="Click to view detailed report of all missed calls"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-rose-500">
                  <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/60 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <PhoneMissed size={16} />
                  </div>
                  <span className="text-xs font-semibold text-dark-600 dark:text-dark-300">
                    Missed
                  </span>
                </div>
                <span className="text-[10px] text-rose-500 font-semibold opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition-opacity">
                  View <ArrowUpRight size={12} />
                </span>
              </div>
              <p className="text-3xl font-extrabold text-dark-900 dark:text-white">
                {metrics.missed}
              </p>
            </div>

            {/* Card 2: Outgoing Calls */}
            <div
              onClick={() =>
                handleOpenDetailPage({
                  category: 'outgoing',
                  subStatus: 'all',
                  title: 'Detailed Report: All Outgoing Calls',
                })
              }
              className="p-5 rounded-2xl bg-white dark:bg-dark-800 border border-dark-200 dark:border-dark-700 shadow-xs space-y-3 cursor-pointer hover:shadow-md hover:border-emerald-400 dark:hover:border-emerald-500 transition-all group"
              title="Click to view detailed report of all outgoing calls"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-emerald-600">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <PhoneOutgoing size={16} />
                  </div>
                  <span className="text-xs font-semibold text-dark-600 dark:text-dark-300">
                    Outgoing
                  </span>
                </div>
                <span className="text-[10px] text-emerald-600 font-semibold opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition-opacity">
                  View <ArrowUpRight size={12} />
                </span>
              </div>
              <p className="text-3xl font-extrabold text-dark-900 dark:text-white">
                {metrics.outgoing}
              </p>
            </div>

            {/* Card 3: Incoming Calls */}
            <div
              onClick={() =>
                handleOpenDetailPage({
                  category: 'incoming',
                  subStatus: 'all',
                  title: 'Detailed Report: All Incoming Calls',
                })
              }
              className="p-5 rounded-2xl bg-white dark:bg-dark-800 border border-dark-200 dark:border-dark-700 shadow-xs space-y-3 cursor-pointer hover:shadow-md hover:border-blue-400 dark:hover:border-blue-500 transition-all group"
              title="Click to view detailed report of all incoming calls"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-blue-600">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <PhoneIncoming size={16} />
                  </div>
                  <span className="text-xs font-semibold text-dark-600 dark:text-dark-300">
                    Incoming
                  </span>
                </div>
                <span className="text-[10px] text-blue-600 font-semibold opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition-opacity">
                  View <ArrowUpRight size={12} />
                </span>
              </div>
              <p className="text-3xl font-extrabold text-dark-900 dark:text-white">
                {metrics.incoming}
              </p>
            </div>

            {/* Card 4: Total talktime */}
            <div
              onClick={() =>
                handleOpenDetailPage({
                  category: 'talktime',
                  subStatus: 'all',
                  title: 'Detailed Report: Total Talktime Call Breakdown',
                })
              }
              className="p-5 rounded-2xl bg-white dark:bg-dark-800 border border-dark-200 dark:border-dark-700 shadow-xs space-y-3 cursor-pointer hover:shadow-md hover:border-primary-400 dark:hover:border-primary-500 transition-all group"
              title="Click to view detailed talktime breakdown"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-primary-600 dark:text-primary-400">
                  <div className="w-8 h-8 rounded-lg bg-primary-50 dark:bg-primary-950/60 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Clock size={16} />
                  </div>
                  <span className="text-xs font-semibold text-dark-600 dark:text-dark-300">
                    Total talktime
                  </span>
                </div>
                <span className="text-[10px] text-primary-600 dark:text-primary-400 font-semibold opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition-opacity">
                  View <ArrowUpRight size={12} />
                </span>
              </div>
              <p className="text-3xl font-extrabold text-dark-900 dark:text-white">
                {metrics.totalTalktime}
              </p>
            </div>
          </div>

          {/* 5. Four Donut Breakdown Charts Grid matching Screenshot 2 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Chart 1: Missed calls breakdown */}
            <div className="p-6 rounded-2xl bg-white dark:bg-dark-800 border border-dark-200 dark:border-dark-700 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3
                    onClick={() =>
                      handleOpenDetailPage({
                        category: 'missed',
                        subStatus: 'all',
                        title: 'Detailed Report: All Missed Calls',
                      })
                    }
                    className="font-bold text-dark-900 dark:text-white text-sm cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center gap-1.5 group"
                  >
                    <span>Missed calls</span>
                    <ArrowUpRight size={13} className="text-dark-400 group-hover:text-blue-600 transition-colors" />
                  </h3>
                  <p className="text-[11px] text-dark-400 mt-0.5">
                    Breakdown for the selected range (Click any slice or legend for details)
                  </p>
                </div>
                <div
                  onClick={() =>
                    handleOpenDetailPage({
                      category: 'missed',
                      subStatus: 'all',
                      title: 'Detailed Report: All Missed Calls',
                    })
                  }
                  className="text-right cursor-pointer hover:opacity-80 transition-opacity"
                  title="Click to view all missed calls"
                >
                  <span className="text-[10px] text-dark-400 font-bold uppercase">TOTAL</span>
                  <p className="font-extrabold text-dark-900 dark:text-white text-lg">{metrics.missed}</p>
                </div>
              </div>

              <div className="flex items-center gap-6 pt-2">
                <div className="w-36 h-36 relative flex-shrink-0 flex items-center justify-center">
                  {missedData.reduce((acc, d) => acc + d.value, 0) === 0 ? (
                    <div className="w-28 h-28 rounded-full border-2 border-dashed border-dark-200 dark:border-dark-700 flex flex-col items-center justify-center text-center p-2">
                      <span className="text-lg font-bold text-dark-400 dark:text-dark-500">0</span>
                      <span className="text-[9px] text-dark-400 dark:text-dark-500">No calls</span>
                    </div>
                  ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={missedData}
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={65}
                        paddingAngle={3}
                        dataKey="value"
                        stroke="none"
                        cursor="pointer"
                        onClick={(entry) =>
                          handleOpenDetailPage({
                            category: 'missed',
                            subStatus: entry.name,
                            title: `Detailed Report: Missed Calls — ${entry.name}`,
                          })
                        }
                      >
                        {missedData.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={entry.color}
                            cursor="pointer"
                            className="hover:opacity-80 transition-opacity cursor-pointer"
                            onClick={() =>
                              handleOpenDetailPage({
                                category: 'missed',
                                subStatus: entry.name,
                                title: `Detailed Report: Missed Calls — ${entry.name}`,
                              })
                            }
                          />
                        ))}
                      </Pie>
                      <Tooltip content={<ClickableChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                  )}
                </div>

                <div className="flex-1 space-y-1.5 text-xs">
                  {missedData.map((item) => (
                    <div
                      key={item.name}
                      onClick={() =>
                        handleOpenDetailPage({
                          category: 'missed',
                          subStatus: item.name,
                          title: `Detailed Report: Missed Calls — ${item.name}`,
                        })
                      }
                      className="flex items-center justify-between p-1.5 -mx-1.5 rounded-lg hover:bg-dark-100 dark:hover:bg-dark-700/60 cursor-pointer transition-colors group"
                      title={`Click to view detailed report for ${item.name}`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full group-hover:scale-125 transition-transform"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-dark-600 dark:text-dark-300 group-hover:text-blue-600 dark:group-hover:text-blue-400 font-medium">
                          {item.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-dark-900 dark:text-white">{item.value}</span>
                        <ArrowUpRight
                          size={12}
                          className="text-dark-400 opacity-0 group-hover:opacity-100 transition-opacity"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Chart 2: Incoming calls breakdown */}
            <div className="p-6 rounded-2xl bg-white dark:bg-dark-800 border border-dark-200 dark:border-dark-700 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3
                    onClick={() =>
                      handleOpenDetailPage({
                        category: 'incoming',
                        subStatus: 'all',
                        title: 'Detailed Report: All Incoming Calls',
                      })
                    }
                    className="font-bold text-dark-900 dark:text-white text-sm cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center gap-1.5 group"
                  >
                    <span>Incoming calls</span>
                    <ArrowUpRight size={13} className="text-dark-400 group-hover:text-blue-600 transition-colors" />
                  </h3>
                  <p className="text-[11px] text-dark-400 mt-0.5">
                    Breakdown for the selected range (Click any slice or legend for details)
                  </p>
                </div>
                <div
                  onClick={() =>
                    handleOpenDetailPage({
                      category: 'incoming',
                      subStatus: 'all',
                      title: 'Detailed Report: All Incoming Calls',
                    })
                  }
                  className="text-right cursor-pointer hover:opacity-80 transition-opacity"
                  title="Click to view all incoming calls"
                >
                  <span className="text-[10px] text-dark-400 font-bold uppercase">TOTAL</span>
                  <p className="font-extrabold text-dark-900 dark:text-white text-lg">{incomingData.reduce((a, b) => a + b.value, 0)}</p>
                </div>
              </div>

              <div className="flex items-center gap-6 pt-2">
                <div className="w-36 h-36 relative flex-shrink-0 flex items-center justify-center">
                  {incomingData.reduce((acc, d) => acc + d.value, 0) === 0 ? (
                    <div className="w-28 h-28 rounded-full border-2 border-dashed border-dark-200 dark:border-dark-700 flex flex-col items-center justify-center text-center p-2">
                      <span className="text-lg font-bold text-dark-400 dark:text-dark-500">0</span>
                      <span className="text-[9px] text-dark-400 dark:text-dark-500">No calls</span>
                    </div>
                  ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={incomingData}
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={65}
                        paddingAngle={3}
                        dataKey="value"
                        stroke="none"
                        cursor="pointer"
                        onClick={(entry) =>
                          handleOpenDetailPage({
                            category: 'incoming',
                            subStatus: entry.name,
                            title: `Detailed Report: Incoming Calls — ${entry.name}`,
                          })
                        }
                      >
                        {incomingData.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={entry.color}
                            cursor="pointer"
                            className="hover:opacity-80 transition-opacity cursor-pointer"
                            onClick={() =>
                              handleOpenDetailPage({
                                category: 'incoming',
                                subStatus: entry.name,
                                title: `Detailed Report: Incoming Calls — ${entry.name}`,
                              })
                            }
                          />
                        ))}
                      </Pie>
                      <Tooltip content={<ClickableChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                  )}
                </div>

                <div className="flex-1 space-y-1.5 text-xs">
                  {incomingData.map((item) => (
                    <div
                      key={item.name}
                      onClick={() =>
                        handleOpenDetailPage({
                          category: 'incoming',
                          subStatus: item.name,
                          title: `Detailed Report: Incoming Calls — ${item.name}`,
                        })
                      }
                      className="flex items-center justify-between p-1.5 -mx-1.5 rounded-lg hover:bg-dark-100 dark:hover:bg-dark-700/60 cursor-pointer transition-colors group"
                      title={`Click to view detailed report for ${item.name}`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full group-hover:scale-125 transition-transform"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-dark-600 dark:text-dark-300 group-hover:text-blue-600 dark:group-hover:text-blue-400 font-medium">
                          {item.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-dark-900 dark:text-white">{item.value}</span>
                        <ArrowUpRight
                          size={12}
                          className="text-dark-400 opacity-0 group-hover:opacity-100 transition-opacity"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Chart 3: Outgoing calls breakdown */}
            <div className="p-6 rounded-2xl bg-white dark:bg-dark-800 border border-dark-200 dark:border-dark-700 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3
                    onClick={() =>
                      handleOpenDetailPage({
                        category: 'outgoing',
                        subStatus: 'all',
                        title: 'Detailed Report: All Outgoing Calls',
                      })
                    }
                    className="font-bold text-dark-900 dark:text-white text-sm cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center gap-1.5 group"
                  >
                    <span>Outgoing calls</span>
                    <ArrowUpRight size={13} className="text-dark-400 group-hover:text-blue-600 transition-colors" />
                  </h3>
                  <p className="text-[11px] text-dark-400 mt-0.5">
                    Breakdown for the selected range (Click any slice or legend for details)
                  </p>
                </div>
                <div
                  onClick={() =>
                    handleOpenDetailPage({
                      category: 'outgoing',
                      subStatus: 'all',
                      title: 'Detailed Report: All Outgoing Calls',
                    })
                  }
                  className="text-right cursor-pointer hover:opacity-80 transition-opacity"
                  title="Click to view all outgoing calls"
                >
                  <span className="text-[10px] text-dark-400 font-bold uppercase">TOTAL</span>
                  <p className="font-extrabold text-dark-900 dark:text-white text-lg">{metrics.outgoing}</p>
                </div>
              </div>

              <div className="flex items-center gap-6 pt-2">
                <div className="w-36 h-36 relative flex-shrink-0 flex items-center justify-center">
                  {outgoingData.reduce((acc, d) => acc + d.value, 0) === 0 ? (
                    <div className="w-28 h-28 rounded-full border-2 border-dashed border-dark-200 dark:border-dark-700 flex flex-col items-center justify-center text-center p-2">
                      <span className="text-lg font-bold text-dark-400 dark:text-dark-500">0</span>
                      <span className="text-[9px] text-dark-400 dark:text-dark-500">No calls</span>
                    </div>
                  ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={outgoingData}
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={65}
                        paddingAngle={3}
                        dataKey="value"
                        stroke="none"
                        cursor="pointer"
                        onClick={(entry) =>
                          handleOpenDetailPage({
                            category: 'outgoing',
                            subStatus: entry.name,
                            title: `Detailed Report: Outgoing Calls — ${entry.name}`,
                          })
                        }
                      >
                        {outgoingData.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={entry.color}
                            cursor="pointer"
                            className="hover:opacity-80 transition-opacity cursor-pointer"
                            onClick={() =>
                              handleOpenDetailPage({
                                category: 'outgoing',
                                subStatus: entry.name,
                                title: `Detailed Report: Outgoing Calls — ${entry.name}`,
                              })
                            }
                          />
                        ))}
                      </Pie>
                      <Tooltip content={<ClickableChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                  )}
                </div>

                <div className="flex-1 space-y-1.5 text-xs">
                  {outgoingData.map((item) => (
                    <div
                      key={item.name}
                      onClick={() =>
                        handleOpenDetailPage({
                          category: 'outgoing',
                          subStatus: item.name,
                          title: `Detailed Report: Outgoing Calls — ${item.name}`,
                        })
                      }
                      className="flex items-center justify-between p-1.5 -mx-1.5 rounded-lg hover:bg-dark-100 dark:hover:bg-dark-700/60 cursor-pointer transition-colors group"
                      title={`Click to view detailed report for ${item.name}`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full group-hover:scale-125 transition-transform"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-dark-600 dark:text-dark-300 group-hover:text-blue-600 dark:group-hover:text-blue-400 font-medium">
                          {item.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-dark-900 dark:text-white">{item.value}</span>
                        <ArrowUpRight
                          size={12}
                          className="text-dark-400 opacity-0 group-hover:opacity-100 transition-opacity"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Chart 4: Total talktime breakdown */}
            <div className="p-6 rounded-2xl bg-white dark:bg-dark-800 border border-dark-200 dark:border-dark-700 shadow-xs space-y-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <div>
                    <h3
                      onClick={() =>
                        handleOpenDetailPage({
                          category: 'talktime',
                          subStatus: 'all',
                          title: 'Detailed Report: Total Talktime Call Breakdown',
                        })
                      }
                      className="font-bold text-dark-900 dark:text-white text-sm cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center gap-1.5 group"
                    >
                      <span>Total talktime</span>
                      <ArrowUpRight size={13} className="text-dark-400 group-hover:text-blue-600 transition-colors" />
                    </h3>
                    <p className="text-[11px] text-dark-400 mt-0.5">
                      Breakdown for the selected range (Click any slice or legend for details)
                    </p>
                  </div>
                  <div
                    onClick={() =>
                      handleOpenDetailPage({
                        category: 'talktime',
                        subStatus: 'all',
                        title: 'Detailed Report: Total Talktime Call Breakdown',
                      })
                    }
                    className="text-right cursor-pointer hover:opacity-80 transition-opacity"
                    title="Click to view all talktime calls"
                  >
                    <span className="text-[10px] text-dark-400 font-bold uppercase">TOTAL</span>
                    <p className="font-extrabold text-dark-900 dark:text-white text-lg">{metrics.totalTalktime}</p>
                  </div>
                </div>

                <div className="flex items-center gap-6 pt-4">
                  <div className="w-36 h-36 relative flex-shrink-0 flex items-center justify-center">
                    {talktimeData.reduce((acc, d) => acc + d.value, 0) === 0 ? (
                      <div className="w-28 h-28 rounded-full border-2 border-dashed border-dark-200 dark:border-dark-700 flex flex-col items-center justify-center text-center p-2">
                        <span className="text-lg font-bold text-dark-400 dark:text-dark-500">0s</span>
                        <span className="text-[9px] text-dark-400 dark:text-dark-500">No talktime</span>
                      </div>
                    ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={talktimeData}
                          cx="50%"
                          cy="50%"
                          innerRadius={45}
                          outerRadius={65}
                          paddingAngle={3}
                          dataKey="value"
                          stroke="none"
                          cursor="pointer"
                          onClick={(entry) =>
                            handleOpenDetailPage({
                              category: 'talktime',
                              subStatus: entry.name,
                              title: `Detailed Report: Talktime — ${entry.name}`,
                            })
                          }
                        >
                          {talktimeData.map((entry, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={entry.color}
                              cursor="pointer"
                              className="hover:opacity-80 transition-opacity cursor-pointer"
                              onClick={() =>
                                handleOpenDetailPage({
                                  category: 'talktime',
                                  subStatus: entry.name,
                                  title: `Detailed Report: Talktime — ${entry.name}`,
                                })
                              }
                            />
                          ))}
                        </Pie>
                        <Tooltip content={<ClickableChartTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                    )}
                  </div>

                  <div className="flex-1 space-y-1.5 text-xs">
                    {talktimeData.map((item) => (
                      <div
                        key={item.name}
                        onClick={() =>
                          handleOpenDetailPage({
                            category: 'talktime',
                            subStatus: item.name,
                            title: `Detailed Report: Talktime — ${item.name}`,
                          })
                        }
                        className="flex items-center justify-between p-1.5 -mx-1.5 rounded-lg hover:bg-dark-100 dark:hover:bg-dark-700/60 cursor-pointer transition-colors group"
                        title={`Click to view detailed report for ${item.name}`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full group-hover:scale-125 transition-transform"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="text-dark-600 dark:text-dark-300 group-hover:text-blue-600 dark:group-hover:text-blue-400 font-medium">
                            {item.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-dark-900 dark:text-white font-mono">
                            {item.label}
                          </span>
                          <ArrowUpRight
                            size={12}
                            className="text-dark-400 opacity-0 group-hover:opacity-100 transition-opacity"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-dark-400 dark:text-dark-500 pt-3 border-t border-dark-100 dark:border-dark-700/60 leading-relaxed">
                Note: Talktime reflects actual connected conversation duration across logged calls.
              </p>
            </div>
          </div>
        </>
      )}

      {/* Tab 2: Live Insights & Analytics View */}
      {activeTab === 'insights' && (
        <div className="space-y-6 animate-in fade-in duration-150">
          {/* Executive KPI Tiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-white dark:bg-dark-800 border border-dark-200/90 dark:border-dark-700 shadow-xs relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-dark-600 dark:text-dark-400">
                  Connection Rate
                </span>
                <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
                  <PhoneCall size={15} />
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-heading font-extrabold text-dark-900 dark:text-white mt-3">
                {metrics.connectionRate}
              </p>
              <div className="mt-3">
                <div className="h-1.5 w-full bg-dark-100 dark:bg-dark-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                    style={{ width: metrics.connectionRate }}
                  />
                </div>
                <span className="text-[10px] text-dark-500 dark:text-dark-400 mt-1 block">
                  {metrics.connectedCalls} connected of {metrics.outgoing} outgoing calls
                </span>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-dark-800 border border-dark-200/90 dark:border-dark-700 shadow-xs relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-dark-600 dark:text-dark-400">
                  Avg Talk Duration
                </span>
                <div className="w-8 h-8 rounded-xl bg-blue-500/15 text-blue-600 flex items-center justify-center">
                  <Clock size={15} />
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-heading font-extrabold text-dark-900 dark:text-white mt-3">
                {metrics.avgOutgoingDuration}
              </p>
              <div className="mt-3">
                <div className="h-1.5 w-full bg-dark-100 dark:bg-dark-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full"
                    style={{ width: metrics.connectedCalls > 0 ? '70%' : '0%' }}
                  />
                </div>
                <span className="text-[10px] text-dark-500 dark:text-dark-400 mt-1 block">
                  Per answered conversation
                </span>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-dark-800 border border-dark-200/90 dark:border-dark-700 shadow-xs relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-dark-600 dark:text-dark-400">
                  Total Spoken Time
                </span>
                <div className="w-8 h-8 rounded-xl bg-violet-500/15 text-violet-600 flex items-center justify-center">
                  <Activity size={15} />
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-heading font-extrabold text-dark-900 dark:text-white mt-3">
                {metrics.totalTalktime}
              </p>
              <div className="mt-3">
                <div className="h-1.5 w-full bg-dark-100 dark:bg-dark-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-violet-500 rounded-full"
                    style={{ width: metrics.connectedCalls > 0 ? '80%' : '0%' }}
                  />
                </div>
                <span className="text-[10px] text-dark-500 dark:text-dark-400 mt-1 block">
                  Cumulative call duration
                </span>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-dark-800 border border-dark-200/90 dark:border-dark-700 shadow-xs relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-dark-600 dark:text-dark-400">
                  Missed Calls
                </span>
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center">
                  <Zap size={15} />
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-heading font-extrabold text-dark-900 dark:text-white mt-3">
                {metrics.missed}
              </p>
              <div className="mt-3">
                <div className="h-1.5 w-full bg-dark-100 dark:bg-dark-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-500 rounded-full"
                    style={{ width: metrics.missed > 0 ? '45%' : '0%' }}
                  />
                </div>
                <span className="text-[10px] text-dark-500 dark:text-dark-400 mt-1 block">
                  {metrics.missed > 0 ? 'Pending callbacks in queue' : 'Clean queue'}
                </span>
              </div>
            </div>
          </div>

          {/* Performance Bar Chart & Talk Time Area Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-white dark:bg-dark-800 border border-dark-200/90 dark:border-dark-700 shadow-xs space-y-4">
              <div>
                <h3 className="text-base font-heading font-bold text-dark-900 dark:text-white flex items-center gap-2">
                  <span>Call Outcomes Breakdown</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                    Daily Activity
                  </span>
                </h3>
                <p className="text-xs text-dark-500 dark:text-dark-400 mt-0.5">
                  Outgoing vs Connected vs Missed calls by day
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs font-medium pt-1">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-md bg-blue-500"></span>
                  <span className="text-dark-700 dark:text-dark-300">Outgoing</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-md bg-emerald-500"></span>
                  <span className="text-dark-700 dark:text-dark-300">Connected</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-md bg-rose-400"></span>
                  <span className="text-dark-700 dark:text-dark-300">Missed</span>
                </div>
              </div>
              <div className="w-full h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={performanceBarData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" opacity={0.15} />
                    <XAxis dataKey="day" stroke="#94a3b8" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis stroke="#94a3b8" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip content={<InsightsChartTooltip />} />
                    <Bar dataKey="outgoing" name="Outgoing" fill="#3b82f6" radius={[5, 5, 0, 0]} />
                    <Bar dataKey="connected" name="Connected" fill="#10b981" radius={[5, 5, 0, 0]} />
                    <Bar dataKey="missed" name="Missed" fill="#f43f5e" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-white dark:bg-dark-800 border border-dark-200/90 dark:border-dark-700 shadow-xs space-y-4">
              <div>
                <h3 className="text-base font-heading font-bold text-dark-900 dark:text-white flex items-center gap-2">
                  <span>Talk Time Velocity</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                    Minutes Spoken
                  </span>
                </h3>
                <p className="text-xs text-dark-500 dark:text-dark-400 mt-0.5">
                  Total duration of telephony conversations
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs font-medium pt-1">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-violet-500"></span>
                  <span className="text-dark-700 dark:text-dark-300">Talk Time (Minutes)</span>
                </div>
              </div>
              <div className="w-full h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={talkTimeAreaData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="reportsInsightsViolet" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" opacity={0.15} />
                    <XAxis dataKey="day" stroke="#94a3b8" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis stroke="#94a3b8" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<InsightsChartTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="talkTimeMinutes"
                      name="Talk Time (Mins)"
                      stroke="#8b5cf6"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#reportsInsightsViolet)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Detailed Telephony Breakdowns */}
          <div className="p-6 rounded-2xl bg-white dark:bg-dark-800 border border-dark-200/90 dark:border-dark-700 shadow-xs space-y-5">
            <h3 className="text-sm font-heading font-bold text-dark-900 dark:text-white">
              Detailed Telephony Breakdowns
            </h3>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-6 divide-y lg:divide-y-0 lg:divide-x divide-dark-200 dark:divide-dark-700/60 pt-1">
              <div className="px-4 py-1 first:pl-0">
                <span className="text-xs text-dark-500 font-medium">Outgoing Calls</span>
                <p className="text-2xl sm:text-3xl font-heading font-extrabold text-dark-900 dark:text-white mt-1">
                  {metrics.outgoing}
                </p>
              </div>
              <div className="px-4 py-1">
                <span className="text-xs text-dark-500 font-medium">Incoming Calls</span>
                <p className="text-2xl sm:text-3xl font-heading font-extrabold text-dark-900 dark:text-white mt-1">
                  {metrics.incoming}
                </p>
              </div>
              <div className="px-4 py-1">
                <span className="text-xs text-dark-500 font-medium">Connected Calls</span>
                <p className="text-2xl sm:text-3xl font-heading font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                  {metrics.connectedCalls}
                </p>
              </div>
              <div className="px-4 py-1">
                <span className="text-xs text-dark-500 font-medium">Active Customers</span>
                <p className="text-2xl sm:text-3xl font-heading font-extrabold text-teal-600 dark:text-teal-400 mt-1">
                  {metrics.uniqueCustomers}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-6 divide-y lg:divide-y-0 lg:divide-x divide-dark-200 dark:divide-dark-700/60 pt-4 border-t border-dark-100 dark:border-dark-700/50">
              <div className="px-4 py-1 first:pl-0">
                <span className="text-xs text-dark-500 font-medium">Missed Calls</span>
                <p className="text-2xl sm:text-3xl font-heading font-extrabold text-rose-600 dark:text-rose-400 mt-1">
                  {metrics.missed}
                </p>
              </div>
              <div className="px-4 py-1">
                <span className="text-xs text-dark-500 font-medium">Total Talk Time</span>
                <p className="text-2xl sm:text-3xl font-heading font-extrabold text-violet-600 dark:text-violet-400 mt-1">
                  {metrics.totalTalktime}
                </p>
              </div>
              <div className="px-4 py-1">
                <span className="text-xs text-dark-500 font-medium">Avg Outgoing Duration</span>
                <p className="text-2xl sm:text-3xl font-heading font-extrabold text-dark-900 dark:text-white mt-1">
                  {metrics.avgOutgoingDuration}
                </p>
              </div>
              <div className="px-4 py-1">
                <span className="text-xs text-dark-500 font-medium">Avg Incoming Duration</span>
                <p className="text-2xl sm:text-3xl font-heading font-extrabold text-dark-900 dark:text-white mt-1">
                  {metrics.avgIncomingDuration}
                </p>
              </div>
            </div>
          </div>

          {/* Staff Level Insights Accordion */}
          <div className="rounded-2xl bg-white dark:bg-dark-800 border border-dark-200/90 dark:border-dark-700 shadow-xs overflow-hidden transition-all">
            <div
              onClick={() => setShowStaffLevelInsights(!showStaffLevelInsights)}
              className="p-5 flex items-center justify-between cursor-pointer select-none hover:bg-dark-50/50 dark:hover:bg-dark-700/50 transition-colors"
            >
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-heading font-bold text-dark-900 dark:text-white">
                  Staff Level Performance &amp; Leaderboard
                </h3>
                <span className="text-xs text-dark-400 font-medium">({staffRows.length} members)</span>
              </div>
              <button type="button" className="text-dark-400 hover:text-dark-700 cursor-pointer">
                {showStaffLevelInsights ? <ChevronUp size={19} /> : <ChevronDown size={19} />}
              </button>
            </div>

            {showStaffLevelInsights && (
              <div className="p-5 pt-0 border-t border-dark-100 dark:border-dark-700/60 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-dark-200 dark:border-dark-700 text-dark-400 uppercase tracking-wider font-semibold">
                      <th className="py-3 px-2">Staff Member</th>
                      <th className="py-3 px-2">Outgoing</th>
                      <th className="py-3 px-2">Incoming</th>
                      <th className="py-3 px-2">Connected</th>
                      <th className="py-3 px-2">Total Talk Time</th>
                      <th className="py-3 px-2">Avg Duration</th>
                      <th className="py-3 px-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-dark-100 dark:divide-dark-700/40">
                    {staffRows.map((st) => (
                      <tr key={st.name} className="hover:bg-dark-50/50">
                        <td className="py-3 px-2 font-bold text-dark-900 dark:text-white">
                          <p className="font-semibold text-dark-900 dark:text-white">{st.name}</p>
                          <span className="text-[10px] text-dark-400">{st.phone}</span>
                        </td>
                        <td className="py-3 px-2 font-semibold text-dark-800 dark:text-dark-200">{st.outgoing}</td>
                        <td className="py-3 px-2 font-semibold text-dark-800 dark:text-dark-200">{st.incoming}</td>
                        <td className="py-3 px-2 font-semibold text-emerald-600 dark:text-emerald-400">{st.connected}</td>
                        <td className="py-3 px-2 font-mono text-dark-700 dark:text-dark-300">{st.totalTalkTime}</td>
                        <td className="py-3 px-2 font-mono text-dark-700 dark:text-dark-300">{st.avgDuration}</td>
                        <td className="py-3 px-2">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                            {st.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Team Performance View */}
      {activeTab === 'team' && (
        <div className="p-6 rounded-2xl bg-white dark:bg-dark-800 border border-dark-200 dark:border-dark-700 shadow-xs space-y-4">
          <h3 className="font-bold text-dark-900 dark:text-white text-base">
            Lead Performance Breakdown
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-dark-200 dark:border-dark-700 text-dark-400 uppercase font-bold">
                  <th className="py-3 px-3">Staff Member</th>
                  <th className="py-3 px-3">Outgoing</th>
                  <th className="py-3 px-3">Incoming</th>
                  <th className="py-3 px-3">Connected</th>
                  <th className="py-3 px-3">Talktime</th>
                  <th className="py-3 px-3">Efficiency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-100 dark:divide-dark-700/60">
                {staffRows.map((row) => (
                  <tr key={row.name} className="hover:bg-dark-50/50">
                    <td className="py-3 px-3 font-bold text-dark-900 dark:text-white">{row.name}</td>
                    <td className="py-3 px-3 font-semibold">{row.outgoing}</td>
                    <td className="py-3 px-3 font-semibold">{row.incoming}</td>
                    <td className="py-3 px-3 font-semibold text-emerald-600">{row.connected}</td>
                    <td className="py-3 px-3 font-mono">{row.totalTalkTime}</td>
                    <td className="py-3 px-3 font-bold text-blue-600">{row.efficiency}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Customers View */}
      {activeTab === 'customers' && (
        <div className="p-6 rounded-2xl bg-white dark:bg-dark-800 border border-dark-200 dark:border-dark-700 shadow-xs space-y-4">
          <h3 className="font-bold text-dark-900 dark:text-white text-base">
            Customer Call Engagement
          </h3>
          <p className="text-xs text-dark-500">
            Customer interactions and call duration recorded in your pipeline.
          </p>
          {customerEngagementRows.length === 0 ? (
            <div className="py-8 text-center text-dark-400 text-xs">
              No customer call engagement logged yet for this reporting period.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-dark-200 dark:border-dark-700 text-dark-400 uppercase font-bold">
                    <th className="py-3 px-3">Customer</th>
                    <th className="py-3 px-3">Phone</th>
                    <th className="py-3 px-3">Total Calls</th>
                    <th className="py-3 px-3">Connected</th>
                    <th className="py-3 px-3">Talktime</th>
                    <th className="py-3 px-3">Last Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-dark-100 dark:divide-dark-700/60">
                  {customerEngagementRows.map((row) => (
                    <tr key={`${row.name}-${row.phone}`} className="hover:bg-dark-50/50">
                      <td className="py-3 px-3 font-bold text-dark-900 dark:text-white">{row.name}</td>
                      <td className="py-3 px-3 font-mono text-dark-600 dark:text-dark-300">{row.phone}</td>
                      <td className="py-3 px-3 font-semibold">{row.totalCalls}</td>
                      <td className="py-3 px-3 font-semibold text-emerald-600">{row.connectedCalls}</td>
                      <td className="py-3 px-3 font-mono">{row.talktime}</td>
                      <td className="py-3 px-3 capitalize text-dark-600 dark:text-dark-300">{row.lastStatus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Switch Team Modal */}
      {showSwitchTeamModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white dark:bg-dark-900 rounded-2xl border border-dark-200 dark:border-dark-700 max-w-sm w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-dark-900 dark:text-white text-base">
                Switch Organization / Team
              </h3>
              <button
                onClick={() => setShowSwitchTeamModal(false)}
                className="text-dark-400 hover:text-dark-700"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              {[
                { name: 'Main Business Team', number: 'Active' },
              ].map((tm) => (
                <div
                  key={tm.name}
                  onClick={() => {
                    setActiveTeam(tm);
                    setShowSwitchTeamModal(false);
                    addToast(`Switched active team view to ${tm.name}`, 'success');
                  }}
                  className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                    activeTeam.name === tm.name
                      ? 'border-blue-600 bg-blue-50 text-blue-700 font-bold dark:bg-blue-950 dark:text-blue-300'
                      : 'border-dark-200 hover:bg-dark-50 text-dark-700'
                  }`}
                >
                  <div>
                    <p className="font-bold truncate max-w-[200px]">{tm.name}</p>
                    <p className="font-mono text-[11px] text-dark-500">{tm.number}</p>
                  </div>
                  {activeTeam.name === tm.name && <Check size={16} className="text-blue-600" />}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
