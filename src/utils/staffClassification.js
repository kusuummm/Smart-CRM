import { getLeads } from '../api/leads';
import { getCustomers } from '../api/customers';

export const normalizeText = (value) =>
  String(value || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');

export const normalizePhone10 = (value) => {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length < 10) return '';
  return digits.slice(-10);
};

export const isLeadRole = (role) => normalizeText(role) === 'lead';

export const isAdminRole = (role) => {
  const r = normalizeText(role);
  return r === 'admin' || r === 'owner';
};

export const EMPTY_LEAD_IDENTITY = {
  names: new Set(),
  emails: new Set(),
  phones: new Set(),
};

/**
 * Builds normalized lookup sets of CRM Lead & Customer identities from fetched
 * API arrays so every page uses the exact same separation rules.
 */
export function buildLeadIdentity(leads = [], customers = []) {
  const names = new Set();
  const emails = new Set();
  const phones = new Set();

  const register = ({ name, email, phone }) => {
    const n = normalizeText(name);
    const e = normalizeText(email);
    const p = normalizePhone10(phone);
    if (n) names.add(n);
    if (e) emails.add(e);
    if (p) phones.add(p);
  };

  (leads || []).forEach((l) => {
    const cust = l?.customerId && typeof l.customerId === 'object' ? l.customerId : {};
    register({
      name: l?.customerName || l?.name || cust.name,
      email: l?.email || cust.email,
      phone: l?.phone || l?.mobile || cust.mobile || cust.phone,
    });
  });

  (customers || []).forEach((c) => {
    register({
      name: c?.name,
      email: c?.email,
      phone: c?.mobile || c?.phone,
    });
  });

  return { names, emails, phones };
}

/**
 * Fetches CRM leads and customers and builds the shared identity lookup sets.
 */
export async function fetchLeadIdentity() {
  const [leadsRes, customersRes] = await Promise.all([
    getLeads({ limit: 500 }).catch(() => ({ leads: [] })),
    getCustomers({ limit: 500 }).catch(() => ({ customers: [] })),
  ]);
  const leads = leadsRes?.leads || [];
  const customers = customersRes?.customers || [];
  return {
    leads,
    customers,
    identity: buildLeadIdentity(leads, customers),
  };
}

/**
 * Returns true if a User-like record represents a CRM Lead/Customer rather
 * than a staff employee User.
 */
export function isLeadUserRecord(user, identity, { protectAdmin = true, protectUserId = null } = {}) {
  if (!user) return false;
  if (user.isLeadRecord === true) return true;
  if (isLeadRole(user.role)) return true;
  if (protectAdmin && isAdminRole(user.role)) return false;
  if (protectUserId && String(user._id || user.id) === String(protectUserId)) {
    return false;
  }
  if (!identity) return false;

  const email = normalizeText(user.email);
  const name = normalizeText(user.name);
  const phone = normalizePhone10(user.phone || user.mobile);

  if (email && identity.emails?.has(email)) return true;
  if (name && identity.names?.has(name)) return true;
  if (phone && identity.phones?.has(phone)) return true;

  return false;
}

/**
 * Splits a list of users into `{ staffUsers, leadUsers }`.
 */
export function partitionUsersAndLeads(users = [], identity, options = {}) {
  const staffUsers = [];
  const leadUsers = [];
  (users || []).forEach((u) => {
    if (isLeadUserRecord(u, identity, options)) {
      leadUsers.push(u);
    } else {
      staffUsers.push(u);
    }
  });
  return { staffUsers, leadUsers };
}

/**
 * Convenience helper to return only CRM staff users (excluding leads).
 */
export function filterStaffUsers(users = [], identity, options = {}) {
  return (users || []).filter((u) => !isLeadUserRecord(u, identity, options));
}
