import api from './client';

export const getCoupons = () =>
  api.get('/rewards/coupons', { skipCache: true }).then((res) => res.data);

export const validateCoupon = (payload) =>
  api.post('/rewards/coupons/validate', payload).then((res) => res.data);

export const redeemCoupon = (payload) =>
  api.post('/rewards/coupons/redeem', payload).then((res) => res.data);

export const getReferralCode = () =>
  api.get('/rewards/referral/code', { skipCache: true }).then((res) => res.data);

export const claimReferral = (payload) =>
  api.post('/rewards/referral/claim', payload).then((res) => res.data);

export const getLoyaltyAccount = () =>
  api.get('/rewards/loyalty', { skipCache: true }).then((res) => res.data);

export const redeemLoyaltyReward = (payload) =>
  api.post('/rewards/loyalty/redeem', payload).then((res) => res.data);

export const getRedemptionHistory = () =>
  api.get('/rewards/history', { skipCache: true }).then((res) => res.data);
