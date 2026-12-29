import { useState, useEffect, useCallback } from 'react';
import {
  Gift,
  Tag,
  Star,
  Copy,
  Check,
  Loader2,
  Award,
  History,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { PageHeader } from '../components/Common';
import { useToast } from '../components/Toast';
import {
  getCoupons,
  validateCoupon,
  getReferralCode,
  claimReferral,
  getLoyaltyAccount,
  redeemLoyaltyReward,
  getRedemptionHistory,
} from '../api/rewards';

export default function Rewards() {
  const { addToast } = useToast();
  const [tab, setTab] = useState('coupons');
  const [loading, setLoading] = useState(true);

  const [coupons, setCoupons] = useState([]);
  const [referral, setReferral] = useState(null);
  const [loyaltyAccount, setLoyaltyAccount] = useState({ points: 0, tier: 'Bronze', history: [] });
  const [rewardsCatalog, setRewardsCatalog] = useState([]);
  const [history, setHistory] = useState([]);

  const [couponCode, setCouponCode] = useState('');
  const [orderAmount, setOrderAmount] = useState('1000');
  const [validationResult, setValidationResult] = useState(null);
  const [validating, setValidating] = useState(false);

  const [claimCode, setClaimCode] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [redeemingId, setRedeemingId] = useState(null);
  const [copiedRef, setCopiedRef] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, rRes, lRes, hRes] = await Promise.all([
        getCoupons().catch(() => ({ coupons: [] })),
        getReferralCode().catch(() => null),
        getLoyaltyAccount().catch(() => null),
        getRedemptionHistory().catch(() => ({ redemptions: [] })),
      ]);
      setCoupons(cRes?.coupons || []);
      setReferral(rRes);
      if (lRes?.account) {
        setLoyaltyAccount(lRes.account);
      } else if (lRes?.loyalty) {
        setLoyaltyAccount(lRes.loyalty);
      }
      setRewardsCatalog(lRes?.rewardsCatalog || []);
      setHistory(hRes?.redemptions || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleValidate = async (overrideCode) => {
    const code = String(overrideCode ?? couponCode).trim().toUpperCase();
    if (!code) {
      addToast('Enter a coupon code', 'error');
      return;
    }
    setValidating(true);
    try {
      const res = await validateCoupon({ code, amount: Number(orderAmount) || 1000 });
      setCouponCode(code);
      setValidationResult(res);
      addToast(`Coupon valid! Save ₹${res.discount}`, 'success');
    } catch (err) {
      setValidationResult(null);
      addToast(err?.response?.data?.message || 'Invalid coupon code', 'error');
    } finally {
      setValidating(false);
    }
  };

  const handleCopyReferral = async () => {
    if (!referral?.referralCode) return;
    try {
      await navigator.clipboard.writeText(referral.referralCode);
      setCopiedRef(true);
      addToast('Referral code copied!', 'success');
      setTimeout(() => setCopiedRef(false), 1800);
    } catch {
      addToast('Failed to copy referral code', 'error');
    }
  };

  const handleClaimReferral = async (e) => {
    e.preventDefault();
    if (!claimCode.trim()) return;
    setClaiming(true);
    try {
      const res = await claimReferral({ referralCode: claimCode.trim().toUpperCase() });
      addToast(res?.message || 'Referral bonus claimed!', 'success');
      setClaimCode('');
      loadData();
    } catch (err) {
      addToast(err?.response?.data?.message || 'Could not claim referral code', 'error');
    } finally {
      setClaiming(false);
    }
  };

  const handleRedeemReward = async (reward) => {
    setRedeemingId(reward.id);
    try {
      const res = await redeemLoyaltyReward({ rewardId: reward.id });
      addToast(res?.message || `Redeemed ${reward.name}!`, 'success');
      loadData();
    } catch (err) {
      addToast(err?.response?.data?.message || 'Redemption failed', 'error');
    } finally {
      setRedeemingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rewards, Coupons & Referrals"
        subtitle="Validate promo codes, share your referral code, and redeem loyalty points for CRM wallet credits."
        action={
          <button
            onClick={loadData}
            className="flex items-center gap-2 px-3.5 py-2 bg-white dark:bg-dark-800 border border-dark-200 dark:border-dark-700 rounded-lg text-sm font-medium text-dark-700 dark:text-dark-200 hover:bg-dark-50 dark:hover:bg-dark-700 cursor-pointer"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-dark-800 rounded-xl p-4 border border-dark-200 dark:border-dark-700">
          <p className="text-xs font-semibold text-dark-500 dark:text-dark-400">Active Coupons</p>
          <p className="text-2xl font-bold text-primary-600 dark:text-primary-400 mt-1">{coupons.length}</p>
        </div>
        <div className="bg-white dark:bg-dark-800 rounded-xl p-4 border border-dark-200 dark:border-dark-700">
          <p className="text-xs font-semibold text-dark-500 dark:text-dark-400">Referral Earnings</p>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            ₹{Number(referral?.referralEarnings || 0).toLocaleString()}
          </p>
        </div>
        <div className="bg-white dark:bg-dark-800 rounded-xl p-4 border border-dark-200 dark:border-dark-700">
          <p className="text-xs font-semibold text-dark-500 dark:text-dark-400">Loyalty Balance</p>
          <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
            {loyaltyAccount?.points ?? 0} pts <span className="text-xs font-semibold text-dark-500">({loyaltyAccount?.tier || 'Bronze'})</span>
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 bg-white dark:bg-dark-800 p-1.5 rounded-xl border border-dark-200 dark:border-dark-700 w-fit">
        {[
          { id: 'coupons', label: `Coupons (${coupons.length})`, icon: Tag },
          { id: 'referral', label: 'Referrals', icon: Gift },
          { id: 'loyalty', label: `Loyalty (${loyaltyAccount?.points ?? 0} pts)`, icon: Star },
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

      {loading ? (
        <div className="flex items-center justify-center py-16 text-dark-400">
          <Loader2 size={20} className="animate-spin mr-2" /> Loading rewards...
        </div>
      ) : tab === 'coupons' ? (
        <div className="space-y-5">
          <div className="bg-white dark:bg-dark-800 rounded-2xl border border-dark-200 dark:border-dark-700 p-5 space-y-3">
            <h3 className="text-base font-bold text-dark-900 dark:text-white">Validate Promo Code</h3>
            <div className="flex flex-wrap gap-3">
              <input
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="Enter coupon code"
                className="flex-1 min-w-[180px] px-3.5 py-2.5 rounded-lg border border-dark-200 dark:border-dark-600 bg-white dark:bg-dark-900 text-sm uppercase"
              />
              <input
                type="number"
                value={orderAmount}
                onChange={(e) => setOrderAmount(e.target.value)}
                placeholder="Order amount"
                className="w-36 px-3.5 py-2.5 rounded-lg border border-dark-200 dark:border-dark-600 bg-white dark:bg-dark-900 text-sm"
              />
              <button
                onClick={() => handleValidate()}
                disabled={validating}
                className="px-5 py-2.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                {validating ? 'Checking...' : 'Validate'}
              </button>
            </div>
            {validationResult && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-800 dark:text-emerald-200">
                <strong>{validationResult.coupon?.code}</strong> applied — Discount: <strong>₹{validationResult.discount}</strong> • Final Amount: <strong>₹{validationResult.finalAmount}</strong>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {coupons.length === 0 ? (
              <div className="col-span-full bg-white dark:bg-dark-800 rounded-xl p-8 text-center text-sm text-dark-500 border border-dark-200 dark:border-dark-700">
                No active promotional coupons available right now.
              </div>
            ) : (
              coupons.map((c) => (
                <div
                  key={c._id || c.code}
                  className="bg-white dark:bg-dark-800 rounded-xl p-5 border border-dark-200 dark:border-dark-700 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-primary-600 dark:text-primary-400 text-base">
                        {c.code}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        {c.discountType === 'percentage' ? `${c.discountValue}% OFF` : `₹${c.discountValue} OFF`}
                      </span>
                    </div>
                    {c.description && (
                      <p className="text-xs text-dark-600 dark:text-dark-300 mt-2">{c.description}</p>
                    )}
                    {c.minOrderAmount > 0 && (
                      <p className="text-[11px] text-dark-500 mt-1">Min order: ₹{c.minOrderAmount}</p>
                    )}
                  </div>
                  <button
                    onClick={() => handleValidate(c.code)}
                    className="w-full py-2 rounded-lg bg-dark-100 dark:bg-dark-700 hover:bg-primary-50 dark:hover:bg-primary-950/40 text-dark-800 dark:text-dark-100 text-xs font-semibold cursor-pointer"
                  >
                    Test Code
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      ) : tab === 'referral' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-dark-800 rounded-2xl border border-dark-200 dark:border-dark-700 p-6 space-y-4">
            <p className="text-xs font-bold uppercase tracking-wider text-dark-500">Your Referral Code</p>
            <div className="flex items-center gap-3">
              <span className="text-2xl font-mono font-extrabold text-primary-600 dark:text-primary-400 tracking-wider">
                {referral?.referralCode || 'N/A'}
              </span>
              <button
                onClick={handleCopyReferral}
                className="p-2 rounded-lg bg-dark-100 dark:bg-dark-700 hover:bg-dark-200 text-dark-700 dark:text-dark-200 cursor-pointer"
                title="Copy referral code"
              >
                {copiedRef ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />}
              </button>
            </div>
            <p className="text-sm text-dark-600 dark:text-dark-300">
              Successful Referrals: <strong>{referral?.successfulReferrals ?? 0}</strong> • Earned:{' '}
              <strong>₹{Number(referral?.referralEarnings || 0).toLocaleString()}</strong>
            </p>
            <p className="text-xs text-dark-500">
              Earn ₹{referral?.rewardPerReferral ?? 200} per referral while your friend gets a ₹{referral?.refereeBonus ?? 100} bonus.
            </p>
          </div>

          <form
            onSubmit={handleClaimReferral}
            className="bg-white dark:bg-dark-800 rounded-2xl border border-dark-200 dark:border-dark-700 p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-dark-900 dark:text-white">Claim a Partner Referral Code</h3>
            <input
              value={claimCode}
              onChange={(e) => setClaimCode(e.target.value.toUpperCase())}
              placeholder="Enter referral code (e.g. REF-ABCD-1234)"
              className="w-full px-3.5 py-2.5 rounded-lg border border-dark-200 dark:border-dark-600 bg-white dark:bg-dark-900 text-sm uppercase"
            />
            <button
              type="submit"
              disabled={claiming || !claimCode.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              {claiming ? <Loader2 size={16} className="animate-spin" /> : <Gift size={16} />}
              Claim Referral
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {rewardsCatalog.map((reward) => {
              const canRedeem = (loyaltyAccount?.points ?? 0) >= reward.points;
              return (
                <div
                  key={reward.id}
                  className="bg-white dark:bg-dark-800 rounded-2xl border border-dark-200 dark:border-dark-700 p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <Award size={20} className="text-amber-500" />
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                      {reward.points} pts
                    </span>
                  </div>
                  <h4 className="text-base font-bold text-dark-900 dark:text-white">{reward.name}</h4>
                  <button
                    disabled={!canRedeem || redeemingId === reward.id}
                    onClick={() => handleRedeemReward(reward)}
                    className="w-full py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
                  >
                    {redeemingId === reward.id ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Sparkles size={14} />
                    )}
                    {canRedeem ? 'Redeem Now' : `Need ${reward.points - (loyaltyAccount?.points ?? 0)} more pts`}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="bg-white dark:bg-dark-800 rounded-2xl border border-dark-200 dark:border-dark-700 p-5 space-y-3">
            <h3 className="text-sm font-bold text-dark-900 dark:text-white flex items-center gap-2">
              <History size={16} /> Redemption History ({history.length})
            </h3>
            {history.length === 0 ? (
              <p className="text-xs text-dark-500">No redemptions recorded yet.</p>
            ) : (
              <div className="divide-y divide-dark-200 dark:divide-dark-700">
                {history.map((h, i) => (
                  <div key={h._id || i} className="py-2.5 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-semibold text-dark-900 dark:text-white">
                        {h.description || h.type || 'Redemption'}
                      </p>
                      <p className="text-xs text-dark-500">
                        {h.redeemedAt || h.createdAt
                          ? new Date(h.redeemedAt || h.createdAt).toLocaleString()
                          : ''}
                      </p>
                    </div>
                    <span className="text-xs font-bold capitalize px-2.5 py-0.5 rounded-full bg-dark-100 dark:bg-dark-700 text-dark-700 dark:text-dark-200">
                      {h.status || 'completed'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
