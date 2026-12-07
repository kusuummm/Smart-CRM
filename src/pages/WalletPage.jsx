import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Wallet,
  ChevronDown,
  ChevronUp,
  Info,
  CheckCircle2,
  ExternalLink,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  Download,
  ShieldCheck,
  Building2,
  X,
  CreditCard,
  Gift,
  QrCode,
  Smartphone,
  Copy,
  Check,
  RefreshCw,
  AlertCircle,
  AlertTriangle,
  Search,
  Filter,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { useConfirm } from '../context/ConfirmContext';
import { getWallet, getPricingCatalog, createWalletOrder, rechargeWallet } from '../api/wallet';
import { isAdminOrOwner } from '../utils/permissions';
import { parseCleanBalance, formatCurrency } from '../utils/balance';

export default function WalletPage({ onNavigate }) {
  const { user, updateUser } = useAuth();
  const canManageWallet = isAdminOrOwner(user);
  const { addToast } = useToast();
  const { confirm } = useConfirm();

  useEffect(() => {
    if (!canManageWallet) {
      try {
        localStorage.removeItem('crm_wallet_balance');
      } catch {}
      onNavigate?.('home');
    }
  }, [canManageWallet, onNavigate]);

  // Organizations (derived dynamically from user profile)
  const orgOptions = useMemo(() => {
    const names = [
      user?.organizationName,
      user?.company,
      user?.workspaceName,
      'Main Organization',
    ].filter((v) => typeof v === 'string' && v.trim());
    return Array.from(new Set(names));
  }, [user?.organizationName, user?.company, user?.workspaceName]);
  const [selectedOrg, setSelectedOrg] = useState(() => orgOptions[0] || 'Main Organization');

  useEffect(() => {
    if (orgOptions.length > 0 && !orgOptions.includes(selectedOrg)) {
      setSelectedOrg(orgOptions[0]);
    }
  }, [orgOptions, selectedOrg]);

  // Balance state
  const [balance, setBalance] = useState(() => {
    if (!canManageWallet) return 0;
    try {
      const cached = localStorage.getItem('crm_wallet_balance');
      if (cached !== null && cached !== undefined && cached !== '') {
        return parseCleanBalance(cached);
      }
    } catch {}
    return parseCleanBalance(user?.balance);
  });

  // Keep balance in sync if user context updates from external events
  useEffect(() => {
    if (!canManageWallet) return;
    if (user?.balance !== undefined) {
      const parsed = parseCleanBalance(user.balance);
      setBalance((prev) => (prev === 0 && parsed > 0 ? parsed : prev));
    }
  }, [canManageWallet, user?.balance]);

  const [freeAiMinutes, setFreeAiMinutes] = useState(179);
  const [pricingCatalog, setPricingCatalog] = useState(null);
  const [pricesOpen, setPricesOpen] = useState(true);

  // Modals state
  const [isAddMoneyOpen, setIsAddMoneyOpen] = useState(false);
  const [isManageAutoPayOpen, setIsManageAutoPayOpen] = useState(false);
  const [isDetailedViewOpen, setIsDetailedViewOpen] = useState(false);
  const [isLearnMoreOpen, setIsLearnMoreOpen] = useState(false);

  // AutoPay configuration state (persisted per user)
  const autoPayStorageKey = useMemo(
    () => `smartcrm_autopay_${user?._id || user?.id || 'admin'}`,
    [user?._id, user?.id]
  );
  const [autoPayConfig, setAutoPayConfig] = useState(() => {
    try {
      const saved = localStorage.getItem(`smartcrm_autopay_${user?._id || user?.id || 'admin'}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          return {
            active: parsed.active !== undefined ? Boolean(parsed.active) : true,
            amount: Number(parsed.amount) || 200,
            triggerBelow: Number(parsed.triggerBelow) || 50,
          };
        }
      }
    } catch {}
    return {
      active: true,
      amount: 200,
      triggerBelow: 50,
    };
  });

  // Add Money Form state
  const rechargeOptions = [200, 500, 1000, 2000, 5000];
  const [selectedRecharge, setSelectedRecharge] = useState(200);
  const [customRecharge, setCustomRecharge] = useState('');
  const [paymentTab, setPaymentTab] = useState('upi_qr'); // 'upi_qr' | 'gateway'
  const [copiedField, setCopiedField] = useState(null);

  // Order & Gateway state
  const [isGeneratingOrder, setIsGeneratingOrder] = useState(false);
  const [orderData, setOrderData] = useState(null);
  const [orderError, setOrderError] = useState('');
  const [gatewayWarning, setGatewayWarning] = useState(false);
  const [upiDesktopNotice, setUpiDesktopNotice] = useState(false);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const orderRequestIdRef = useRef(0);
  const customDebounceRef = useRef(null);

  // Live Database Transactions Ledger
  const [transactions, setTransactions] = useState([]);
  const [loadingTransactions, setLoadingTransactions] = useState(true);

  // Ledger Search & Filter
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerFilter, setLedgerFilter] = useState('all'); // 'all' | 'credit' | 'debit'

  const userRef = useRef(user);
  const updateUserRef = useRef(updateUser);
  useEffect(() => {
    userRef.current = user;
    updateUserRef.current = updateUser;
  }, [user, updateUser]);

  // Fetch real balance, transactions, and pricing catalog from MongoDB (Admin & Owner only)
  const fetchWalletData = useCallback(async () => {
    if (!canManageWallet) {
      setLoadingTransactions(false);
      return;
    }
    try {
      setLoadingTransactions(true);
      const [res, catalogRes] = await Promise.all([
        getWallet(),
        getPricingCatalog().catch(() => null),
      ]);

      if (catalogRes?.success) {
        setPricingCatalog(catalogRes);
      }

      if (!res) return;

      const realBal =
        res.balance !== undefined
          ? parseCleanBalance(res.balance)
          : res.wallet?.balance !== undefined
          ? parseCleanBalance(res.wallet.balance)
          : null;

      if (realBal !== null) {
        setBalance(realBal);
        try {
          localStorage.setItem('crm_wallet_balance', String(realBal));
        } catch {}
        const currUser = userRef.current;
        const currUpdate = updateUserRef.current;
        if (currUpdate && currUser && currUser.balance !== `₹${realBal.toFixed(1)}`) {
          currUpdate({ ...currUser, balance: `₹${realBal.toFixed(1)}` });
        }
      }

      if (res.wallet?.freeAiMinutes !== undefined) {
        setFreeAiMinutes(Number(res.wallet.freeAiMinutes));
      }

      const txs = res.wallet?.transactions || res.transactions || [];
      setTransactions(Array.isArray(txs) ? txs : []);
    } catch (err) {
      console.warn('Wallet fetch fallback:', err);
    } finally {
      setLoadingTransactions(false);
    }
  }, [canManageWallet]);

  useEffect(() => {
    fetchWalletData();
  }, [fetchWalletData]);

  // Keep wallet data dynamically synced on window focus or external wallet updates
  useEffect(() => {
    if (!canManageWallet) return;
    const handleSync = () => fetchWalletData();
    window.addEventListener('focus', handleSync);
    window.addEventListener('smartcrm:wallet-updated', handleSync);
    return () => {
      window.removeEventListener('focus', handleSync);
      window.removeEventListener('smartcrm:wallet-updated', handleSync);
    };
  }, [canManageWallet, fetchWalletData]);

  // Current effective recharge amount
  const effectiveAmount = useMemo(() => {
    if (customRecharge && !isNaN(parseFloat(customRecharge)) && parseFloat(customRecharge) > 0) {
      return parseFloat(customRecharge);
    }
    return selectedRecharge || 200;
  }, [customRecharge, selectedRecharge]);

  // Fetch Dynamic Server Order & UPI QR when amount or modal changes (no client-side fake order fallback)
  const loadOrder = useCallback(async (amt) => {
    const reqId = ++orderRequestIdRef.current;
    if (!amt || amt < 10) {
      setIsGeneratingOrder(false);
      setOrderData(null);
      setOrderError('Minimum wallet recharge amount is ₹10.');
      return;
    }
    setIsGeneratingOrder(true);
    setOrderError('');
    try {
      const res = await createWalletOrder({ amount: amt });
      if (reqId !== orderRequestIdRef.current) return;
      if (res?.success) {
        setOrderData(res);
      } else {
        setOrderData(null);
        setOrderError(res?.message || 'Unable to initialize payment order.');
      }
    } catch (err) {
      if (reqId !== orderRequestIdRef.current) return;
      setOrderData(null);
      setOrderError(err.response?.data?.message || 'Unable to connect to payment server.');
    } finally {
      if (reqId === orderRequestIdRef.current) {
        setIsGeneratingOrder(false);
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      if (customDebounceRef.current) clearTimeout(customDebounceRef.current);
    };
  }, []);

  // When Add Money modal opens, generate order for current amount
  const handleOpenAddMoney = () => {
    setGatewayWarning(false);
    setUpiDesktopNotice(false);
    setPaymentTab('upi_qr');
    setIsAddMoneyOpen(true);
    loadOrder(effectiveAmount);
  };

  // When user selects a different amount, regenerate order and QR immediately
  const handleSelectAmount = (amt) => {
    if (customDebounceRef.current) clearTimeout(customDebounceRef.current);
    setGatewayWarning(false);
    setUpiDesktopNotice(false);
    setSelectedRecharge(amt);
    setCustomRecharge('');
    loadOrder(amt);
  };

  const handleCustomAmountChange = (val) => {
    if (customDebounceRef.current) clearTimeout(customDebounceRef.current);
    setGatewayWarning(false);
    setUpiDesktopNotice(false);
    setCustomRecharge(val);
    const num = parseFloat(val);
    if (!val.trim()) {
      loadOrder(selectedRecharge || 200);
      return;
    }
    if (!isNaN(num) && num >= 10) {
      setIsGeneratingOrder(true);
      setOrderError('');
      customDebounceRef.current = setTimeout(() => {
        loadOrder(num);
      }, 300);
    } else {
      orderRequestIdRef.current += 1;
      setIsGeneratingOrder(false);
      setOrderData(null);
      setOrderError('Minimum wallet recharge amount is ₹10.');
    }
  };

  const handleCopy = (text, field) => {
    try {
      navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
      addToast('Copied to clipboard!', 'info');
    } catch {}
  };

  // Handler: Open UPI app on mobile, or guide desktop users (since desktop browsers cannot handle upi:// deep links)
  const handleOpenUpiApp = () => {
    const upiUrl = orderData?.upi?.url;
    if (!upiUrl) {
      addToast('UPI payment link is still loading. Please try again in a moment.', 'warning');
      return;
    }

    const isMobile =
      typeof navigator !== 'undefined' &&
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

    if (!isMobile) {
      setUpiDesktopNotice(true);
      addToast(
        'UPI app links only open on mobile devices. Scan the QR code on the left with your phone or use Razorpay Checkout.',
        'warning'
      );
      return;
    }

    setUpiDesktopNotice(false);
    window.location.href = upiUrl;

    setTimeout(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        addToast(
          'No UPI app opened automatically. Please scan the QR code or use Pay via Razorpay.',
          'warning'
        );
      }
    }, 1500);
  };

  // Verify & Complete Payment ONLY using authoritative Razorpay payment proof + server response
  const processVerifiedRecharge = async (payload) => {
    setIsProcessingPayment(true);
    try {
      const res = await rechargeWallet(payload);
      if (res?.balance === undefined && res?.wallet?.balance === undefined) {
        throw new Error('Server did not return a verified wallet balance.');
      }
      const newBal = parseCleanBalance(res.balance !== undefined ? res.balance : res.wallet.balance);

      setBalance(newBal);
      try {
        localStorage.setItem('crm_wallet_balance', String(newBal));
      } catch {}

      if (updateUser && user) {
        updateUser({ ...user, balance: `₹${newBal.toFixed(1)}` });
      }

      // Dispatch event to update Header AVL BAL immediately
      try {
        window.dispatchEvent(new CustomEvent('smartcrm:wallet-updated', { detail: { balance: newBal } }));
      } catch {}

      // Refresh real transactions from DB
      await fetchWalletData();

      setIsAddMoneyOpen(false);
      setCustomRecharge('');
      addToast(`Payment Verified! ₹${Number(res.amountProcessed || payload.amount).toLocaleString()} credited to your CRM wallet.`, 'success');
    } catch (err) {
      addToast(err.response?.data?.message || err.message || 'Payment verification failed. Wallet was not credited.', 'error');
    } finally {
      setIsProcessingPayment(false);
    }
  };

  // Handler: Launch Razorpay Standard Checkout (UPI, QR, Cards, NetBanking) — never simulates or credits without confirmed payment
  const handleLaunchRazorpay = async () => {
    if (!effectiveAmount || effectiveAmount < 10) {
      addToast('Minimum wallet recharge is ₹10.', 'error');
      return;
    }

    const keyId = orderData?.keyId;
    const serverOrderId = orderData?.orderId || orderData?.order?.id;

    if (!orderData?.gatewayConfigured || !keyId || !serverOrderId) {
      setGatewayWarning(true);
      addToast(
        'Please configure Razorpay payment gateway credentials (RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET) on the backend server to complete live payments.',
        'warning'
      );
      return;
    }

    setGatewayWarning(false);

    setIsProcessingPayment(true);
    const loadScript = () =>
      new Promise((resolve) => {
        if (window.Razorpay) return resolve(true);
        const s = document.createElement('script');
        s.src = 'https://checkout.razorpay.com/v1/checkout.js';
        s.onload = () => resolve(true);
        s.onerror = () => resolve(false);
        document.body.appendChild(s);
      });

    const loaded = await loadScript();
    if (!loaded) {
      setIsProcessingPayment(false);
      addToast('Could not load Razorpay Checkout SDK. Please check your network and try again.', 'error');
      return;
    }

    const options = {
      key: keyId,
      amount: Math.round(effectiveAmount * 100),
      currency: 'INR',
      name: 'Smart CRM',
      description: `Wallet Balance Top-up (₹${effectiveAmount})`,
      order_id: serverOrderId,
      prefill: {
        name: user?.name || '',
        email: user?.email || '',
        contact: user?.phone || '',
      },
      theme: {
        color: '#2563eb',
      },
      modal: {
        ondismiss: () => {
          setIsProcessingPayment(false);
          addToast('Payment cancelled. No amount was added to your wallet.', 'info');
        },
      },
      handler: async function (response) {
        if (!response?.razorpay_payment_id || !response?.razorpay_order_id || !response?.razorpay_signature) {
          setIsProcessingPayment(false);
          addToast('Incomplete payment confirmation received. Wallet was not credited.', 'error');
          return;
        }
        await processVerifiedRecharge({
          orderId: response.razorpay_order_id,
          amount: effectiveAmount,
          paymentMethod: 'Razorpay Gateway',
          paymentId: response.razorpay_payment_id,
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature,
        });
      },
    };

    try {
      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (failureResp) => {
        setIsProcessingPayment(false);
        const reason = failureResp?.error?.description || 'Payment failed or was declined.';
        addToast(`Payment failed: ${reason}. Wallet was not credited.`, 'error');
      });
      rzp.open();
    } catch (err) {
      setIsProcessingPayment(false);
      addToast('Unable to open Razorpay Checkout. Wallet was not credited.', 'error');
    }
  };

  // AutoPay configuration submit
  const handleSaveAutoPay = async (e) => {
    e.preventDefault();
    const safeAmount = Math.max(100, Number(autoPayConfig.amount) || 200);
    const safeTrigger = Math.max(10, Number(autoPayConfig.triggerBelow) || 50);
    const ok = await confirm({
      title: 'Update AutoPay Settings',
      message: autoPayConfig.active
        ? `Enable UPI AutoPay to recharge ₹${safeAmount} whenever balance dips below ₹${safeTrigger}?`
        : 'Pause automatic UPI AutoPay recharges for this wallet?',
      confirmText: 'Save AutoPay Settings',
      cancelText: 'Cancel',
      type: 'primary',
    });
    if (!ok) return;

    const nextConfig = {
      active: Boolean(autoPayConfig.active),
      amount: safeAmount,
      triggerBelow: safeTrigger,
    };
    setAutoPayConfig(nextConfig);
    try {
      localStorage.setItem(autoPayStorageKey, JSON.stringify(nextConfig));
    } catch {}
    setIsManageAutoPayOpen(false);
    addToast('UPI AutoPay settings updated successfully!', 'success');
  };

  // Filtered transactions for Detailed View Ledger
  const filteredTransactions = useMemo(() => {
    let list = [...transactions];
    if (ledgerFilter !== 'all') {
      list = list.filter((t) => (t.type || '').toLowerCase() === ledgerFilter);
    }
    if (ledgerSearch.trim()) {
      const q = ledgerSearch.trim().toLowerCase();
      list = list.filter(
        (t) =>
          (t.description || '').toLowerCase().includes(q) ||
          (t.paymentId || '').toLowerCase().includes(q) ||
          (t.date || '').toLowerCase().includes(q) ||
          String(t.amount || '').includes(q)
      );
    }
    return list;
  }, [transactions, ledgerFilter, ledgerSearch]);

  // Real CSV Statement Download
  const handleExportLedgerCSV = () => {
    if (!transactions || transactions.length === 0) {
      addToast('No transaction records available to export', 'error');
      return;
    }

    const headers = ['Date & Time', 'Transaction ID / Reference', 'Type', 'Description', 'Amount (INR)', 'Status'];
    const rows = filteredTransactions.map((tx) => [
      `"${tx.date || new Date(tx.createdAt).toLocaleString()}"`,
      `"${tx.paymentId || tx._id || '-'}"`,
      `"${(tx.type || 'credit').toUpperCase()}"`,
      `"${(tx.description || '').replace(/"/g, '""')}"`,
      `"${tx.amount ? tx.amount.toFixed(2) : '0.00'}"`,
      `"${tx.status || 'completed'}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `smart_crm_wallet_statement_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    addToast(`Exported ${filteredTransactions.length} transactions to CSV statement!`, 'success');
  };

  if (!canManageWallet) {
    return (
      <div className="max-w-lg mx-auto my-12 bg-white dark:bg-dark-800 rounded-2xl border border-dark-200 dark:border-dark-700 p-8 text-center shadow-sm">
        <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-3">
          <AlertCircle size={24} />
        </div>
        <h2 className="text-lg font-bold text-dark-900 dark:text-white mb-1">Access Restricted</h2>
        <p className="text-xs text-dark-500 dark:text-dark-400 mb-4">
          Wallet balance and billing management are restricted to Organization Administrators.
        </p>
        <button
          type="button"
          onClick={() => onNavigate?.('home')}
          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
        >
          Return to Workspace
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6 max-w-full overflow-x-hidden">
      {/* Top Organization Dropdown Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5">
        <label className="text-xs font-semibold text-dark-600 dark:text-dark-300 whitespace-nowrap">
          Select Org:
        </label>
        <div className="relative w-full sm:min-w-[240px] sm:max-w-sm">
          <select
            value={selectedOrg}
            onChange={(e) => setSelectedOrg(e.target.value)}
            className="w-full appearance-none pl-3.5 pr-8 py-2 text-xs font-medium rounded-xl bg-white dark:bg-dark-800 border border-dark-200 dark:border-dark-700 text-dark-900 dark:text-white shadow-2xs focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            {orgOptions.map((orgName) => (
              <option key={orgName} value={orgName}>
                {orgName}
              </option>
            ))}
          </select>
          <ChevronDown
            size={14}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-dark-400 pointer-events-none"
          />
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* =========================================================================
            LEFT COLUMN (Wallet Balance, Add Money, AutoPay, Feature Prices)
            ========================================================================= */}
        <div className="lg:col-span-7 space-y-4">
          {/* Header Row: Your Wallet + Learn More */}
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-lg sm:text-xl font-bold text-dark-900 dark:text-white flex items-center gap-2">
              <Wallet className="text-blue-600 shrink-0" size={22} />
              <span>Your Wallet</span>
            </h1>
            <button
              type="button"
              onClick={() => setIsLearnMoreOpen(true)}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
            >
              Learn More
            </button>
          </div>

          {/* AVAILABLE BALANCE CARD */}
          <div className="bg-[#f0f7ff] dark:bg-blue-950/25 rounded-2xl border border-blue-200/80 dark:border-blue-900/60 p-4 sm:p-6 shadow-2xs space-y-4 sm:space-y-5">
            <div>
              <p className="text-[11px] sm:text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                AVAILABLE BALANCE
              </p>
              <div className="text-3xl sm:text-4xl font-extrabold text-[#2563eb] dark:text-blue-400 mt-1.5 sm:mt-2 break-all">
                ₹{parseCleanBalance(balance).toFixed(1)}
              </div>
            </div>

            {/* Free credits for AI Call Summary inner pill */}
            <div className="bg-white dark:bg-dark-800 rounded-xl border border-blue-100 dark:border-blue-900/50 p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-orange-50 dark:bg-orange-950/40 text-orange-600 flex items-center justify-center shrink-0">
                  <Gift size={16} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-dark-900 dark:text-white">Free credits</p>
                  <p className="text-[11px] text-dark-400 font-medium">For AI Call Summary</p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                  Avl : {freeAiMinutes} mins
                </span>
                <button
                  type="button"
                  title="Free promotional credits for AI lead notes and call transcription"
                  onClick={() =>
                    addToast(
                      `You have ${freeAiMinutes} complimentary AI Call Summary minutes remaining.`,
                      'info'
                    )
                  }
                  className="text-blue-400 hover:text-blue-600 transition-colors cursor-pointer"
                >
                  <Info size={16} />
                </button>
              </div>
            </div>
          </div>

          {/* ADD MONEY PRIMARY ACTION BUTTON */}
          <button
            type="button"
            onClick={handleOpenAddMoney}
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs tracking-wider uppercase transition-colors shadow-xs cursor-pointer flex items-center justify-center gap-2"
          >
            <Plus size={16} />
            <span>ADD MONEY</span>
          </button>

          {/* AutoPay Card */}
          <div className="bg-white dark:bg-dark-800 rounded-2xl border border-dark-200 dark:border-dark-700 p-4 shadow-2xs space-y-3">
            {/* Header: UPI AutoPay + Manage Link */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <span className="px-1.5 py-0.5 rounded bg-dark-100 dark:bg-dark-700 font-extrabold text-[10px] tracking-tight text-dark-800 dark:text-dark-200 border border-dark-200 dark:border-dark-600">
                  UPI AutoPay
                </span>
                <span className="text-xs font-bold text-dark-900 dark:text-white">
                  {autoPayConfig.active ? 'AutoPay active' : 'AutoPay paused'}
                </span>
                {autoPayConfig.active ? (
                  <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                ) : (
                  <AlertCircle size={15} className="text-amber-500 shrink-0" />
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsManageAutoPayOpen(true)}
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline tracking-wider uppercase cursor-pointer shrink-0"
              >
                MANAGE
              </button>
            </div>

            {/* Threshold and recharge rows */}
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between text-dark-600 dark:text-dark-400">
                <span>Recharge amount</span>
                <span className="font-bold text-dark-900 dark:text-white">
                  ₹{autoPayConfig.amount}
                </span>
              </div>
              <div className="flex items-center justify-between text-dark-600 dark:text-dark-400">
                <span>Triggers below</span>
                <span className="font-bold text-dark-900 dark:text-white">
                  ₹{autoPayConfig.triggerBelow}
                </span>
              </div>
            </div>

            {/* Disclaimer */}
            <p className="text-[11px] text-dark-400 pt-2 border-t border-dark-100 dark:border-dark-700/60">
              Recharges reflect instantly in your active balance
            </p>
          </div>

          {/* Check feature prices Accordion */}
          <div className="bg-white dark:bg-dark-800 rounded-2xl border border-dark-200 dark:border-dark-700 p-4 sm:p-5 shadow-2xs space-y-3">
            <button
              type="button"
              onClick={() => setPricesOpen(!pricesOpen)}
              className="w-full flex items-center justify-between gap-2 text-xs sm:text-sm font-bold text-dark-900 dark:text-white cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <span>Check feature prices</span>
                {pricingCatalog?.currency && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                    {pricingCatalog.currency}
                  </span>
                )}
              </span>
              {pricesOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {pricesOpen && (
              <div className="space-y-3 pt-1">
                {/* Rates Table with blue border */}
                <div className="border border-blue-200 dark:border-blue-900/70 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-blue-50/50 dark:bg-blue-950/40 border-b border-blue-200 dark:border-blue-900/70 text-dark-700 dark:text-dark-200 font-bold">
                      <tr>
                        <th className="py-2.5 px-3 sm:px-3.5">Services</th>
                        <th className="py-2.5 px-3 sm:px-3.5 whitespace-nowrap">Prices</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-blue-100 dark:divide-blue-900/40">
                      <tr>
                        <td className="py-3 px-3 sm:px-3.5">
                          <p className="font-bold text-dark-900 dark:text-white">
                            WhatsApp Templates
                          </p>
                          <p className="text-[11px] text-dark-500">per delivered message</p>
                        </td>
                        <td className="py-3 px-3 sm:px-3.5 whitespace-nowrap">
                          <p className="text-xs font-bold text-blue-600 dark:text-blue-400">
                            Meta Rate ^
                          </p>
                          <p className="text-xs font-bold text-dark-900 dark:text-white">₹0.2</p>
                        </td>
                      </tr>
                      <tr>
                        <td className="py-3 px-3 sm:px-3.5">
                          <p className="font-bold text-dark-900 dark:text-white">
                            AI Call Summaries
                          </p>
                          <p className="text-[11px] text-dark-500">
                            per min (billed in 30sec pulse)*
                          </p>
                        </td>
                        <td className="py-3 px-3 sm:px-3.5 whitespace-nowrap">
                          <p className="text-xs font-bold text-dark-900 dark:text-white">₹0.5</p>
                        </td>
                      </tr>
                      <tr>
                        <td className="py-3 px-3 sm:px-3.5">
                          <p className="font-bold text-dark-900 dark:text-white">
                            Outbound Browser Calling
                          </p>
                          <p className="text-[11px] text-dark-500">
                            In-CRM Web Dialer per min*
                          </p>
                        </td>
                        <td className="py-3 px-3 sm:px-3.5 whitespace-nowrap">
                          <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">Free / Included</p>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Footnotes disclaimers */}
                <div className="space-y-1.5 text-[11px] text-dark-500 dark:text-dark-400 leading-relaxed pt-1">
                  <p>
                    ^ Only ₹0.2 is charged when a template message is successfully delivered.
                    WhatsApp (Meta) charges are extra and billed via your linked WhatsApp Cloud account.
                  </p>
                  <p>
                    * AI Summary is billed at 30-second pulse, rounded up to the next minute.
                  </p>
                  <p>
                    * All incoming calls to your verified business virtual numbers are 100% free.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* =========================================================================
            RIGHT COLUMN (Recent activity + Detailed View + Live Transactions)
            ========================================================================= */}
        <div className="lg:col-span-5 bg-white dark:bg-dark-800 rounded-2xl border border-dark-200 dark:border-dark-700 p-4 sm:p-5 shadow-2xs flex flex-col justify-between min-h-[320px] lg:min-h-[460px]">
          {/* Header Row: Recent activity + Refresh + DETAILED VIEW button */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
              <h2 className="text-base font-bold text-dark-900 dark:text-white flex items-center gap-2">
                <span>Recent activity</span>
                <button
                  type="button"
                  onClick={fetchWalletData}
                  disabled={loadingTransactions}
                  title="Refresh live wallet balance and activity"
                  className="p-1 rounded-lg text-dark-400 hover:text-blue-600 hover:bg-dark-100 dark:hover:bg-dark-700 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={13} className={loadingTransactions ? 'animate-spin text-blue-600' : ''} />
                </button>
              </h2>
              <button
                type="button"
                onClick={() => setIsDetailedViewOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] tracking-wider uppercase transition-colors shadow-xs cursor-pointer"
              >
                DETAILED VIEW
              </button>
            </div>
            <p className="text-xs text-dark-400 font-medium">Real-time database ledger</p>
          </div>

          {/* Center Area: Live activity list */}
          <div className="flex-1 flex flex-col justify-center py-5 sm:py-6">
            {transactions.length === 0 ? (
              <div className="text-center py-12 sm:py-16">
                <Wallet size={36} className="mx-auto text-dark-300 dark:text-dark-600 mb-2 opacity-60" />
                <p className="text-xs sm:text-sm font-medium text-dark-400 dark:text-dark-500">
                  No activity found
                </p>
                <p className="text-[11px] text-dark-400 mt-1">Recharges will appear here in real time</p>
              </div>
            ) : (
              <div className="w-full space-y-2.5">
                {transactions.slice(0, 5).map((act, idx) => {
                  const isCredit = act.type === 'credit';
                  return (
                    <div
                      key={act._id || act.id || idx}
                      className="p-3 rounded-xl bg-dark-50 dark:bg-dark-900/60 border border-dark-100 dark:border-dark-700 flex items-center justify-between gap-2.5 text-left text-xs hover:border-dark-300 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            isCredit
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600'
                              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-600'
                          }`}
                        >
                          {isCredit ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-dark-900 dark:text-white truncate">
                            {act.description || (isCredit ? 'Wallet Top-up' : 'Usage Charge')}
                          </p>
                          <p className="text-[10px] text-dark-400 truncate">
                            {act.date || new Date(act.createdAt).toLocaleString()} • Ref: {act.paymentId || 'UPI'}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`font-black text-xs shrink-0 ${
                          isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isCredit ? '+' : '-'}₹{parseFloat(act.amount || 0).toFixed(2)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="text-center pt-2 border-t border-dark-100 dark:border-dark-700/60">
            <span className="text-[10px] text-dark-400 flex items-center justify-center gap-1">
              <ShieldCheck size={12} className="text-emerald-500" />
              Transactions verified and synced with MongoDB & Cloud Gateway
            </span>
          </div>
        </div>
      </div>

      {/* =========================================================================
          MODAL 1: ADD MONEY (FULL GATEWAY + DYNAMIC UPI SUITE)
          ========================================================================= */}
      {isAddMoneyOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-dark-800 rounded-2xl sm:rounded-3xl max-w-lg w-full max-h-[92dvh] overflow-y-auto border border-dark-200 dark:border-dark-700 p-4 sm:p-6 shadow-2xl space-y-4">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-dark-100 dark:border-dark-700">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 flex items-center justify-center shrink-0">
                  <Wallet size={18} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-dark-900 dark:text-white truncate">
                    Add Money to Wallet
                  </h3>
                  <p className="text-[11px] text-dark-400 truncate">Instant credit for virtual calls &amp; messaging</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddMoneyOpen(false)}
                className="text-dark-400 hover:text-dark-600 p-1.5 rounded-lg hover:bg-dark-100 dark:hover:bg-dark-700 cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Step 1: Select Amount */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-dark-800 dark:text-dark-200">
                1. Select Recharge Amount
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {rechargeOptions.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleSelectAmount(amt)}
                    className={`py-2.5 sm:py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      selectedRecharge === amt && !customRecharge
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-dark-50 dark:bg-dark-900 border-dark-200 dark:border-dark-700 text-dark-800 dark:text-dark-200 hover:border-blue-300'
                    }`}
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>

              {/* Custom Amount input */}
              <div className="pt-1">
                <input
                  type="number"
                  min={10}
                  inputMode="numeric"
                  value={customRecharge}
                  onChange={(e) => handleCustomAmountChange(e.target.value)}
                  placeholder="Or enter custom amount in ₹ (e.g. 1500)"
                  className="w-full px-3 py-2.5 sm:py-2 text-xs rounded-xl bg-dark-50 dark:bg-dark-900 border border-dark-200 dark:border-dark-700 text-dark-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
                />
              </div>
            </div>

            {/* Step 2: Dynamic UPI QR & Razorpay Checkout */}
            <div className="space-y-3 pt-2 border-t border-dark-100 dark:border-dark-700">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-bold text-dark-800 dark:text-dark-200">
                  2. Choose Payment Method
                </label>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1 shrink-0">
                  <ShieldCheck size={12} />
                  Amount: ₹{effectiveAmount}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 sm:gap-2 bg-dark-100 dark:bg-dark-900 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setPaymentTab('upi_qr')}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer ${
                    paymentTab === 'upi_qr'
                      ? 'bg-white dark:bg-dark-800 text-blue-600 shadow-2xs'
                      : 'text-dark-500 hover:text-dark-800 dark:hover:text-dark-200'
                  }`}
                >
                  <QrCode size={14} className="shrink-0" />
                  <span className="truncate">Dynamic UPI QR</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentTab('gateway')}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer ${
                    paymentTab === 'gateway'
                      ? 'bg-white dark:bg-dark-800 text-blue-600 shadow-2xs'
                      : 'text-dark-500 hover:text-dark-800 dark:hover:text-dark-200'
                  }`}
                >
                  <CreditCard size={14} className="shrink-0" />
                  <span className="truncate">Razorpay Checkout</span>
                </button>
              </div>

              {isGeneratingOrder ? (
                <div className="bg-dark-50/70 dark:bg-dark-900/40 p-6 rounded-2xl border border-dark-200 dark:border-dark-700 flex items-center justify-center gap-2 text-xs text-dark-500">
                  <RefreshCw size={15} className="animate-spin text-blue-600 shrink-0" />
                  <span>Generating payment QR &amp; order for ₹{effectiveAmount}...</span>
                </div>
              ) : orderError ? (
                <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold">Order Creation Failed</p>
                    <p>{orderError}</p>
                  </div>
                </div>
              ) : paymentTab === 'upi_qr' ? (
                <div className="bg-dark-50/70 dark:bg-dark-900/40 p-3.5 sm:p-4 rounded-2xl border border-dark-200 dark:border-dark-700 space-y-3">
                  <div className="flex flex-col sm:flex-row items-center gap-3.5 sm:gap-4 justify-center">
                    <div className="bg-white p-3 rounded-2xl border border-dark-200 shadow-xs flex flex-col items-center shrink-0">
                      {orderData?.upi?.qrCode ? (
                        <img
                          src={orderData.upi.qrCode}
                          alt={`Dynamic UPI QR Code for ₹${orderData?.upi?.amount ?? effectiveAmount}`}
                          className="w-36 h-36 sm:w-40 sm:h-40 object-contain rounded-lg"
                        />
                      ) : (
                        <div className="w-36 h-36 sm:w-40 sm:h-40 flex flex-col items-center justify-center text-dark-400 gap-2">
                          <QrCode size={36} className="text-blue-600" />
                          <span className="text-[11px] font-medium text-center">Scan with any UPI App</span>
                        </div>
                      )}
                      <div className="flex items-center gap-1.5 mt-1.5">
                        <p className="text-[11px] font-bold text-dark-700 uppercase tracking-tight">
                          Scan to Pay ₹{orderData?.upi?.amount ?? effectiveAmount}
                        </p>
                        <button
                          type="button"
                          onClick={() => loadOrder(effectiveAmount)}
                          title="Regenerate QR"
                          className="text-dark-400 hover:text-blue-600 cursor-pointer"
                        >
                          <RefreshCw size={11} />
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 space-y-2 text-xs w-full min-w-0">
                      <div className="p-2.5 rounded-xl bg-white dark:bg-dark-800 border border-dark-200 dark:border-dark-700 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-dark-400 text-[11px]">Payee VPA:</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(orderData?.upi?.vpa || 'paymanent@upi', 'vpa')}
                            className="text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-semibold text-[11px] cursor-pointer shrink-0"
                          >
                            {copiedField === 'vpa' ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                            <span>{copiedField === 'vpa' ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                        <p className="font-mono font-bold text-dark-900 dark:text-white text-xs truncate">
                          {orderData?.upi?.vpa || 'paymanent@upi'}
                        </p>
                      </div>

                      <div className="p-2.5 rounded-xl bg-white dark:bg-dark-800 border border-dark-200 dark:border-dark-700 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-dark-400 text-[11px]">Selected QR Amount:</span>
                          <p className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                            ₹{orderData?.upi?.amount ?? effectiveAmount}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(String(orderData?.upi?.amount ?? effectiveAmount), 'amount')}
                          className="text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-semibold text-[11px] cursor-pointer shrink-0"
                        >
                          {copiedField === 'amount' ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                          <span>{copiedField === 'amount' ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>

                      {orderData?.upi?.url && (
                        <div className="space-y-1.5">
                          <button
                            type="button"
                            onClick={handleOpenUpiApp}
                            className="w-full py-2.5 sm:py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                          >
                            <Smartphone size={14} className="shrink-0" />
                            <span>Open UPI App (₹{orderData?.upi?.amount ?? effectiveAmount})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy(orderData.upi.url, 'upi_link')}
                            className="w-full py-1.5 px-3 rounded-xl bg-white dark:bg-dark-800 border border-dark-200 dark:border-dark-700 hover:border-blue-300 text-dark-600 dark:text-dark-300 font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            {copiedField === 'upi_link' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                            <span>{copiedField === 'upi_link' ? 'UPI Payment Link Copied' : 'Copy UPI Payment Link'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  {upiDesktopNotice && (
                    <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-[11px] text-blue-800 dark:text-blue-300 flex items-start gap-2">
                      <Info size={14} className="shrink-0 mt-0.5 text-blue-600" />
                      <span>
                        Desktop browsers cannot launch mobile <code className="font-mono">upi://</code> apps directly. Scan the QR code above with GPay / PhonePe / Paytm on your phone, or click <strong>Pay ₹{orderData?.upi?.amount ?? effectiveAmount} via Razorpay</strong>.
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-dark-50/70 dark:bg-dark-900/40 p-3.5 sm:p-4 rounded-2xl border border-dark-200 dark:border-dark-700 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-dark-500 dark:text-dark-400">Server Order ID:</span>
                    <span className="font-mono font-bold text-dark-900 dark:text-white truncate">
                      {orderData?.orderId || 'Pending'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-dark-500 dark:text-dark-400">Payable Amount:</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                      ₹{orderData?.pricing?.total ?? orderData?.upi?.amount ?? effectiveAmount}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900 text-[11px] text-blue-800 dark:text-blue-300 flex items-start gap-2">
                    <ShieldCheck size={16} className="shrink-0 text-blue-600 mt-0.5" />
                    <span>
                      Supports UPI (GPay / PhonePe / Paytm / QR), Credit &amp; Debit Cards, and NetBanking via Razorpay. Wallet balance is credited automatically once payment capture is verified.
                    </span>
                  </div>
                </div>
              )}

              {gatewayWarning && (
                <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
                  <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
                  <div className="space-y-1">
                    <p className="font-bold">Add Payment Gateway to Complete Payment</p>
                    <p className="leading-relaxed">
                      Razorpay checkout is not active yet because <code className="font-mono">RAZORPAY_KEY_ID</code> and <code className="font-mono">RAZORPAY_KEY_SECRET</code> are not configured on the backend server. Please add your Razorpay payment gateway credentials to enable live payments and wallet top-ups.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 sm:gap-2.5 pt-3 border-t border-dark-100 dark:border-dark-700">
              <button
                type="button"
                onClick={() => setIsAddMoneyOpen(false)}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl text-xs font-semibold text-dark-600 dark:text-dark-300 hover:bg-dark-100 dark:hover:bg-dark-700 transition-colors cursor-pointer text-center"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={
                  isProcessingPayment ||
                  isGeneratingOrder ||
                  Boolean(orderError) ||
                  !effectiveAmount ||
                  effectiveAmount < 10
                }
                onClick={handleLaunchRazorpay}
                className="w-full sm:w-auto justify-center px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                {isProcessingPayment ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>Verifying Payment...</span>
                  </>
                ) : (
                  <>
                    <CreditCard size={14} />
                    <span>Pay ₹{effectiveAmount} via Razorpay</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 2: DETAILED VIEW MODAL (100% REAL DATABASE LEDGER)
          ========================================================================= */}
      {isDetailedViewOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-dark-800 rounded-2xl sm:rounded-3xl max-w-4xl w-full max-h-[92dvh] overflow-y-auto border border-dark-200 dark:border-dark-700 p-4 sm:p-6 shadow-2xl space-y-4">
            {/* Header */}
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-dark-100 dark:border-dark-700">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-dark-900 dark:text-white flex items-center gap-2">
                  <Wallet size={18} className="text-blue-600 shrink-0" />
                  <span>Detailed Wallet Ledger</span>
                </h3>
                <p className="text-[11px] sm:text-xs text-dark-400 break-words">
                  Real-time database ledger • {selectedOrg} • Balance: ₹{parseCleanBalance(balance).toFixed(2)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDetailedViewOpen(false)}
                className="text-dark-400 hover:text-dark-600 p-1.5 rounded-lg hover:bg-dark-100 dark:hover:bg-dark-700 cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Filter Tabs & Search */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3">
              <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 bg-dark-100 dark:bg-dark-900 p-1 rounded-xl w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setLedgerFilter('all')}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer truncate ${
                    ledgerFilter === 'all'
                      ? 'bg-white dark:bg-dark-800 text-blue-600 shadow-2xs'
                      : 'text-dark-500 hover:text-dark-800'
                  }`}
                >
                  All ({transactions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLedgerFilter('credit')}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer truncate ${
                    ledgerFilter === 'credit'
                      ? 'bg-white dark:bg-dark-800 text-emerald-600 shadow-2xs'
                      : 'text-dark-500 hover:text-dark-800'
                  }`}
                >
                  Credits ({transactions.filter((t) => t.type === 'credit').length})
                </button>
                <button
                  type="button"
                  onClick={() => setLedgerFilter('debit')}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer truncate ${
                    ledgerFilter === 'debit'
                      ? 'bg-white dark:bg-dark-800 text-rose-600 shadow-2xs'
                      : 'text-dark-500 hover:text-dark-800'
                  }`}
                >
                  Debits ({transactions.filter((t) => t.type === 'debit').length})
                </button>
              </div>

              {/* Search input */}
              <div className="relative w-full sm:w-auto sm:min-w-[220px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400" />
                <input
                  type="text"
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  placeholder="Search ref, desc or amount..."
                  className="w-full pl-8 pr-3 py-2 sm:py-1.5 text-xs rounded-xl bg-dark-50 dark:bg-dark-900 border border-dark-200 dark:border-dark-700 text-dark-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Mobile Card Ledger (<640px) */}
            <div className="sm:hidden space-y-2 max-h-80 overflow-y-auto pr-0.5">
              {filteredTransactions.length === 0 ? (
                <div className="py-10 text-center text-xs text-dark-400 border border-dark-200 dark:border-dark-700 rounded-2xl">
                  No transactions found matching your filter
                </div>
              ) : (
                filteredTransactions.map((tx, idx) => {
                  const isCredit = tx.type === 'credit';
                  return (
                    <div
                      key={tx._id || tx.id || idx}
                      className="p-3 rounded-xl border border-dark-200 dark:border-dark-700 bg-dark-50/70 dark:bg-dark-900/50 space-y-1.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-dark-900 dark:text-white leading-snug">
                          {tx.description}
                        </p>
                        <span
                          className={`font-black shrink-0 ${
                            isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isCredit ? '+' : '-'}₹{parseFloat(tx.amount || 0).toFixed(2)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-dark-500">
                        <span>{tx.date || new Date(tx.createdAt).toLocaleString()}</span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full font-extrabold uppercase ${
                            isCredit
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                          }`}
                        >
                          {isCredit ? 'Credit' : 'Debit'}
                        </span>
                      </div>
                      <p className="font-mono text-[10px] text-dark-400 truncate">
                        Ref: {tx.paymentId || '-'}
                      </p>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop & Tablet Ledger Table (>=640px) */}
            <div className="hidden sm:block border border-dark-200 dark:border-dark-700 rounded-2xl overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-left text-xs min-w-[640px]">
                <thead className="bg-dark-50 dark:bg-dark-900 text-dark-600 dark:text-dark-300 uppercase font-bold sticky top-0 border-b border-dark-200 dark:border-dark-700">
                  <tr>
                    <th className="py-2.5 px-3.5">Date &amp; Time</th>
                    <th className="py-2.5 px-3.5">Description</th>
                    <th className="py-2.5 px-3.5">Type</th>
                    <th className="py-2.5 px-3.5">Reference ID</th>
                    <th className="py-2.5 px-3.5 text-right">Amount</th>
                    <th className="py-2.5 px-3.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-dark-100 dark:divide-dark-700/60">
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-dark-400">
                        No transactions found matching your filter
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map((tx, idx) => {
                      const isCredit = tx.type === 'credit';
                      return (
                        <tr key={tx._id || tx.id || idx} className="hover:bg-dark-50/50 dark:hover:bg-dark-900/40 transition-colors">
                          <td className="py-2.5 px-3.5 text-dark-500 whitespace-nowrap">
                            {tx.date || new Date(tx.createdAt).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3.5 font-semibold text-dark-900 dark:text-white">
                            {tx.description}
                          </td>
                          <td className="py-2.5 px-3.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                                isCredit
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                  : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                              }`}
                            >
                              {isCredit ? 'Credit' : 'Debit'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3.5 font-mono text-[11px] text-dark-500 truncate max-w-[140px]">
                            {tx.paymentId || '-'}
                          </td>
                          <td className={`py-2.5 px-3.5 font-black text-right whitespace-nowrap ${
                            isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}>
                            {isCredit ? '+' : '-'}₹{parseFloat(tx.amount || 0).toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3.5 text-center">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 size={12} />
                              <span>Completed</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer with Real CSV Download */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-2 border-t border-dark-100 dark:border-dark-700">
              <button
                type="button"
                onClick={handleExportLedgerCSV}
                className="flex items-center justify-center sm:justify-start gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer py-1.5"
              >
                <Download size={14} />
                <span>Download CSV Statement</span>
              </button>
              <button
                type="button"
                onClick={() => setIsDetailedViewOpen(false)}
                className="w-full sm:w-auto px-4 py-2 rounded-xl text-xs font-semibold text-dark-600 dark:text-dark-300 hover:bg-dark-100 dark:hover:bg-dark-700 transition-colors cursor-pointer text-center"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 3: MANAGE AUTOPAY MODAL
          ========================================================================= */}
      {isManageAutoPayOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs">
          <form
            onSubmit={handleSaveAutoPay}
            className="bg-white dark:bg-dark-800 rounded-2xl sm:rounded-3xl max-w-md w-full max-h-[90dvh] overflow-y-auto border border-dark-200 dark:border-dark-700 p-4 sm:p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-dark-100 dark:border-dark-700">
              <h3 className="text-base font-bold text-dark-900 dark:text-white">
                Manage UPI AutoPay
              </h3>
              <button
                type="button"
                onClick={() => setIsManageAutoPayOpen(false)}
                className="text-dark-400 hover:text-dark-600 p-1 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-dark-50 dark:bg-dark-900 border border-dark-200 dark:border-dark-700">
              <div>
                <p className="text-xs font-bold text-dark-900 dark:text-white">Enable AutoPay</p>
                <p className="text-[11px] text-dark-400">Auto-recharge when balance runs low</p>
              </div>
              <button
                type="button"
                onClick={() => setAutoPayConfig({ ...autoPayConfig, active: !autoPayConfig.active })}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  autoPayConfig.active
                    ? 'bg-emerald-600 text-white'
                    : 'bg-dark-200 dark:bg-dark-700 text-dark-700 dark:text-dark-300'
                }`}
              >
                {autoPayConfig.active ? 'Active' : 'Paused'}
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-dark-700 dark:text-dark-300 mb-1">
                Auto-Recharge Amount (₹)
              </label>
              <input
                type="number"
                min={100}
                value={autoPayConfig.amount}
                onChange={(e) =>
                  setAutoPayConfig({ ...autoPayConfig, amount: Number(e.target.value) })
                }
                className="w-full px-3 py-2.5 sm:py-2 text-xs rounded-xl bg-dark-50 dark:bg-dark-900 border border-dark-200 dark:border-dark-700 text-dark-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-dark-700 dark:text-dark-300 mb-1">
                Trigger When Balance Falls Below (₹)
              </label>
              <input
                type="number"
                min={10}
                value={autoPayConfig.triggerBelow}
                onChange={(e) =>
                  setAutoPayConfig({ ...autoPayConfig, triggerBelow: Number(e.target.value) })
                }
                className="w-full px-3 py-2.5 sm:py-2 text-xs rounded-xl bg-dark-50 dark:bg-dark-900 border border-dark-200 dark:border-dark-700 text-dark-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsManageAutoPayOpen(false)}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl text-xs font-semibold text-dark-600 dark:text-dark-300 hover:bg-dark-100 cursor-pointer text-center"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="w-full sm:w-auto px-5 py-2.5 sm:py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-xs cursor-pointer text-center"
              >
                Save Settings
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =========================================================================
          MODAL 4: LEARN MORE ABOUT WALLET
          ========================================================================= */}
      {isLearnMoreOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-dark-800 rounded-2xl sm:rounded-3xl max-w-md w-full max-h-[90dvh] overflow-y-auto border border-dark-200 dark:border-dark-700 p-4 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-dark-100 dark:border-dark-700">
              <h3 className="text-base font-bold text-dark-900 dark:text-white">
                How Telephony Wallet Works
              </h3>
              <button
                type="button"
                onClick={() => setIsLearnMoreOpen(false)}
                className="text-dark-400 hover:text-dark-600 p-1 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs text-dark-600 dark:text-dark-300 leading-relaxed">
              <p>
                • <strong>Cloud Telephony Usage</strong>: Outgoing calls are placed through the In-CRM Web Dialer. All incoming calls to your verified business line are completely free.
              </p>
              <p>
                • <strong>WhatsApp Template Messages</strong>: Delivered campaign messages cost only ₹0.2 platform fee + official Meta rates billed directly.
              </p>
              <p>
                • <strong>AI Call Summaries</strong>: Summaries and meeting action points are billed at ₹0.5 per minute after exhausting your {freeAiMinutes} promotional free credits.
              </p>
              <p>
                • <strong>AutoPay Protection</strong>: {autoPayConfig.active ? `Keeps your line active by auto-recharging ₹${autoPayConfig.amount} when your balance dips below ₹${autoPayConfig.triggerBelow}.` : 'Currently paused — enable AutoPay anytime to prevent service interruptions.'}
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setIsLearnMoreOpen(false)}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 cursor-pointer text-center"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
