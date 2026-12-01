import { useState, useEffect, useRef } from 'react';
import {
  Search,
  Bell,
  Settings,
  User,
  Moon,
  Sun,
  LogOut,
  Users,
  ChevronDown,
  Loader2,
  Wallet,
  Radio,
  Menu,
  Shield,
  Phone,
  Target,
  PhoneCall,
  Sparkles,
  Gift,
  AlertTriangle,
  Pin,
  Crown,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useNotifications } from '../hooks/useNotifications';
import { getRoleInfo, isAdminOrOwner, isManager } from '../utils/permissions';
import { formatCurrency } from '../utils/balance';

const getNotifIcon = (type) => {
  switch (type) {
    case 'lead':
      return (
        <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300 flex items-center justify-center shrink-0">
          <Target size={14} />
        </span>
      );
    case 'followup':
      return (
        <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center justify-center shrink-0">
          <PhoneCall size={14} />
        </span>
      );
    case 'conversion':
      return (
        <span className="w-7 h-7 rounded-lg bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-300 flex items-center justify-center shrink-0">
          <Sparkles size={14} />
        </span>
      );
    case 'event':
      return (
        <span className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300 flex items-center justify-center shrink-0">
          <Gift size={14} />
        </span>
      );
    case 'whatsapp':
      return (
        <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300 flex items-center justify-center shrink-0">
          <AlertTriangle size={14} />
        </span>
      );
    default:
      return (
        <span className="w-7 h-7 rounded-lg bg-dark-100 text-dark-600 dark:bg-dark-800 dark:text-dark-300 flex items-center justify-center shrink-0">
          <Pin size={14} />
        </span>
      );
  }
};

const timeAgo = (isoString) => {
  if (!isoString) return 'Just now';
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
};

export default function Header({
  user,
  isAdmin,
  currentPage,
  onToggleSidebar,
  onNavigate,
  onLogout,
}) {
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  const { notifications, unreadCount, loading: notifLoading, markRead, markAllRead } = useNotifications();
  const notifRef = useRef(null);
  const settingsRef = useRef(null);
  const profileRef = useRef(null);

  const { darkMode, toggleDarkMode, t } = useApp();

  useEffect(() => {
    function handleClickOutside(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) setShowNotifications(false);
      if (settingsRef.current && !settingsRef.current.contains(e.target)) setShowSettings(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setShowProfile(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleNotifClick = (notif) => {
    if (!notif.read) markRead(notif.id);
    setShowNotifications(false);
    if (notif.route && onNavigate) onNavigate(notif.route);
  };

  const handleNavigate = (route) => {
    setShowSettings(false);
    setShowProfile(false);
    if (onNavigate) onNavigate(route);
  };

  // Format user display values from authenticated session
  const displayName = user?.name
    ? user.name.toUpperCase()
    : user?.email
    ? user.email.split('@')[0].toUpperCase()
    : 'USER';
  const displayPhone = user?.phone || '';

  // Wallet & balance visibility strictly restricted to Admin / Owner accounts
  const canViewWallet = Boolean(isAdmin || isAdminOrOwner(user));

  const [liveBalance, setLiveBalance] = useState(() => {
    if (!canViewWallet) return '';
    if (user?.balance !== undefined) return formatCurrency(user.balance);
    try {
      const cached = typeof window !== 'undefined' ? localStorage.getItem('crm_wallet_balance') : null;
      return cached ? formatCurrency(cached) : '₹0.0';
    } catch {
      return '₹0.0';
    }
  });

  useEffect(() => {
    if (!canViewWallet) {
      try {
        localStorage.removeItem('crm_wallet_balance');
      } catch {}
      setLiveBalance('');
      return;
    }
    if (user?.balance !== undefined) {
      setLiveBalance(formatCurrency(user.balance));
    }
  }, [canViewWallet, user?.balance]);

  useEffect(() => {
    if (!canViewWallet) return;
    const handleWalletUpdated = (e) => {
      if (e.detail?.balance !== undefined) {
        setLiveBalance(formatCurrency(e.detail.balance));
      }
    };
    window.addEventListener('smartcrm:wallet-updated', handleWalletUpdated);
    return () => window.removeEventListener('smartcrm:wallet-updated', handleWalletUpdated);
  }, [canViewWallet]);

  const displayBalance = liveBalance;

  return (
    <header className="fixed top-0 left-0 right-0 h-16 w-full bg-[#0b1329]/95 backdrop-blur-md border-b border-[#1c2c54]/80 flex items-center justify-between px-4 sm:px-6 z-30 shadow-md shadow-black/20">
      {/* Left Section: Sidebar Toggle & Panel Badge */}
      <div className="flex items-center gap-3 sm:gap-4">
        <button
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar"
          className="p-1.5 rounded-lg hover:bg-[#182647] text-slate-300 hover:text-white transition-colors cursor-pointer"
          title="Toggle Sidebar"
        >
          <Menu size={18} />
        </button>

        {/* Panel Role Badge with Hierarchy */}
        {(() => {
          const roleInfo = getRoleInfo(user?.role);
          const RoleIcon = roleInfo.icon;
          if (isAdminOrOwner(user)) {
            return (
              <div className="flex items-center gap-2">
                <span
                  onClick={() => onNavigate?.('admin-panel')}
                  style={{
                    borderColor: 'var(--color-primary-400, #38bdf8)',
                    background:
                      'linear-gradient(90deg, rgba(var(--color-primary-500-rgb, 43, 73, 138), 0.25) 0%, rgba(24, 38, 71, 0.9) 100%)',
                    color: 'var(--color-primary-300, #7dd3fc)',
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wider uppercase border shadow-2xs cursor-pointer hover:border-primary-400 hover:text-white transition-all"
                  title={`Go to ${roleInfo.name} Control Center`}
                >
                  <RoleIcon size={13} style={{ color: 'var(--color-primary-400, #38bdf8)' }} />
                  {roleInfo.badge} DESK
                </span>
              </div>
            );
          }
          if (isManager(user)) {
            return (
              <span
                onClick={() => onNavigate?.('teams')}
                style={{
                  borderColor: 'var(--color-primary-400, #38bdf8)',
                  background:
                    'linear-gradient(90deg, rgba(var(--color-primary-500-rgb, 43, 73, 138), 0.25) 0%, rgba(24, 38, 71, 0.9) 100%)',
                  color: 'var(--color-primary-300, #7dd3fc)',
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wider uppercase border shadow-2xs cursor-pointer hover:border-primary-400 hover:text-white transition-all"
                title="Go to Team Manager Supervision"
              >
                <RoleIcon size={13} style={{ color: 'var(--color-primary-400, #38bdf8)' }} />
                MANAGER DESK
              </span>
            );
          }
          return (
            <span
              onClick={() => onNavigate?.('home')}
              style={{
                borderColor: 'var(--color-primary-400, #38bdf8)',
                background:
                  'linear-gradient(90deg, rgba(var(--color-primary-500-rgb, 43, 73, 138), 0.25) 0%, rgba(24, 38, 71, 0.9) 100%)',
                color: 'var(--color-primary-300, #7dd3fc)',
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wider uppercase border shadow-xs cursor-pointer hover:border-primary-400 hover:text-white transition-all"
              title="Go to Employee Workspace"
            >
              <Phone size={13} style={{ color: 'var(--color-primary-400, #38bdf8)' }} />
              EMPLOYEE PANEL
            </span>
          );
        })()}

        {/* Notifications Icon Button (Left Side) - Opens Dedicated Notifications Page */}
        <div className="relative">
          <button
            onClick={() => {
              setShowNotifications(false);
              setShowSettings(false);
              setShowProfile(false);
              if (unreadCount > 0) {
                markAllRead();
              }
              if (onNavigate) {
                onNavigate('notifications');
              }
            }}
            className={`p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-[#182647] transition-colors cursor-pointer relative ${
              currentPage === 'notifications' ? 'bg-[#182647] text-white ring-1 ring-sky-400' : ''
            }`}
            title="Open Notifications Center"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 bg-rose-500 text-white text-[9px] font-bold rounded-full min-w-[16px] h-4 px-1 flex items-center justify-center">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute left-0 mt-2 w-[340px] sm:w-[380px] bg-white dark:bg-dark-800 rounded-xl shadow-2xl border border-dark-200 dark:border-dark-700 z-50 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-dark-200 dark:border-dark-700 flex items-center justify-between bg-dark-50/50 dark:bg-dark-900/30">
                <h3 className="text-sm font-semibold text-dark-900 dark:text-white">
                  Notifications
                </h3>
                <span className="text-xs text-dark-500">{unreadCount} unread</span>
              </div>
              <div className="max-h-[300px] overflow-y-auto">
                {notifLoading ? (
                  <div className="flex items-center justify-center py-8 text-dark-400">
                    <Loader2 className="animate-spin mr-2" size={16} />
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center text-xs text-dark-400">
                    You're all caught up - no new alerts.
                  </div>
                ) : (
                  notifications.map((notif) => (
                    <div
                      key={notif.id}
                      onClick={() => handleNotifClick(notif)}
                      className={`px-4 py-2.5 hover:bg-dark-50 dark:hover:bg-dark-700 cursor-pointer border-b border-dark-100 dark:border-dark-700/50 flex gap-2.5 ${
                        !notif.read ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                      }`}
                    >
                      <div className="shrink-0">{getNotifIcon(notif.type)}</div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-dark-900 dark:text-white truncate">
                          {notif.title}
                        </p>
                        <p className="text-[11px] text-dark-500 truncate">{notif.message}</p>
                        <p className="text-[10px] text-dark-400 mt-0.5">{timeAgo(notif.time)}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="px-3 py-2 border-t border-dark-200 dark:border-dark-700 flex justify-between items-center text-xs">
                <button onClick={markAllRead} className="text-dark-500 hover:text-dark-800 dark:hover:text-dark-200 cursor-pointer">
                  Mark all as read
                </button>
                <button
                  onClick={() => {
                    setShowNotifications(false);
                    onNavigate?.('call-history');
                  }}
                  className="text-blue-600 font-medium hover:underline"
                >
                  View Activity
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Center Section: Command Palette Trigger (Ctrl + K) */}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent('smartcrm:open-command-palette'))}
        className="hidden md:flex items-center justify-between w-64 sm:w-80 lg:w-96 px-3.5 py-1.5 rounded-xl bg-[#131f3e]/90 hover:bg-[#182850] text-slate-300 hover:text-white border border-[#213564] hover:border-blue-400/60 text-xs transition-all cursor-pointer shadow-2xs"
        title="Universal Search (Ctrl + K)"
      >
        <div className="flex items-center gap-2">
          <Search size={14} className="text-blue-400" />
          <span className="text-slate-100 font-semibold">Search CRM pages, leads, actions...</span>
        </div>
        <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-[#0b1222] border border-[#2b4172] text-slate-300">
          Ctrl K
        </kbd>
      </button>

      {/* Right Section: Balance, User Profile, Quick Actions, Logout */}
      <div className="flex items-center gap-3 sm:gap-4">
        {/* Quick Phone Dialer Button */}
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('smartcrm:open-dialer'))}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-600/90 hover:bg-emerald-600 text-white border border-emerald-500/60 transition-all cursor-pointer shadow-xs"
          title="Open Phone Dialer"
        >
          <PhoneCall size={13} />
          <span className="hidden md:inline">Dialer</span>
        </button>

        {/* Available Balance Pill (Admin & Owner only) */}
        {canViewWallet && (
          <button
            onClick={() => onNavigate?.('wallet')}
            title="Open Wallet & Recharges"
            className="hidden sm:flex items-center gap-2 px-3 py-1.5 text-[13px] rounded-lg bg-gradient-to-r from-[#182647] to-[#1a2d58] border border-[#2a3a5e] hover:border-primary-400 text-slate-200 transition-all cursor-pointer shadow-2xs group"
          >
            <div
              style={{
                backgroundColor: 'rgba(var(--color-primary-500-rgb, 43, 73, 138), 0.22)',
                color: 'var(--color-primary-400, #38bdf8)',
              }}
              className="w-5 h-5 rounded-md flex items-center justify-center group-hover:scale-110 transition-transform"
            >
              <Wallet size={13} />
            </div>
            <span className="font-bold text-[11.5px] text-slate-200">AVL BAL :</span>
            <span className="flex items-center gap-1.5 font-black text-[13px] text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              {displayBalance || '₹0.0'}
            </span>
          </button>
        )}

        {/* User Info (Name + Phone) */}
        <div
          onClick={() => handleNavigate('settings')}
          className="cursor-pointer text-right select-none group flex items-center gap-2"
        >
          <div className="hidden xs:block text-right">
            <p className="text-[14px] font-bold text-white uppercase tracking-tight leading-tight group-hover:text-sky-300 transition-colors">
              {displayName}
            </p>
            {displayPhone ? (
              <p className="text-[12px] text-slate-300 font-medium leading-tight mt-0.5">
                {displayPhone}
              </p>
            ) : user?.email ? (
              <p className="text-[12px] text-slate-300 font-medium leading-tight mt-0.5">
                {user.email}
              </p>
            ) : null}
          </div>
        </div>

        {/* Quick Settings Icon */}
        <div className="relative" ref={settingsRef}>
          <button
            onClick={() => {
              setShowSettings(!showSettings);
              setShowNotifications(false);
              setShowProfile(false);
            }}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-[#182647] transition-colors cursor-pointer"
            title="Settings"
          >
            <Settings size={18} />
          </button>

          {showSettings && (
            <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-dark-800 rounded-xl shadow-2xl border border-dark-200 dark:border-dark-700 z-50 p-2 space-y-1">
              <button
                onClick={toggleDarkMode}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs hover:bg-dark-100 dark:hover:bg-dark-700 transition-colors"
              >
                <div className="flex items-center gap-2 text-dark-700 dark:text-dark-200">
                  {darkMode ? <Moon size={16} /> : <Sun size={16} />}
                  <span>{darkMode ? 'Dark Mode' : 'Light Mode'}</span>
                </div>
                <span className="text-[10px] text-dark-400">{darkMode ? 'ON' : 'OFF'}</span>
              </button>
              <div className="border-t border-dark-200 dark:border-dark-700 my-1"></div>
              <button
                onClick={() => handleNavigate('settings')}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-dark-700 dark:text-dark-200 hover:bg-dark-100 dark:hover:bg-dark-700"
              >
                <Settings size={16} />
                <span>All Settings</span>
              </button>
              <button
                onClick={() => {
                  setShowSettings(false);
                  onLogout?.();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
              >
                <LogOut size={16} />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
