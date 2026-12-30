/**
 * Shared validation, card-checking, error-parsing, and tenant/session helpers.
 */

export function extractErrorInfo(errOrRes) {
  const resData = errOrRes?.response?.data ?? errOrRes ?? {};
  const detail = resData?.detail;
  const status = errOrRes?.response?.status ?? resData?.statusCode ?? null;

  const errorCode =
    resData?.errorCode ||
    (typeof detail === 'object' && detail !== null ? detail.errorCode : null) ||
    resData?.code ||
    null;

  let message =
    resData?.message ||
    (typeof detail === 'object' && detail !== null ? detail.message : null) ||
    (typeof detail === 'string' ? detail : null) ||
    (Array.isArray(detail) ? detail.map(d => d.msg || d.message || String(d)).join(', ') : null) ||
    errOrRes?.message ||
    'Something went wrong. Please try again.';

  return {
    status,
    errorCode,
    message,
    detail: typeof detail === 'object' && detail !== null ? detail : resData,
    raw: resData,
  };
}

/**
 * Strong password policy (for registration, change-password, reset-password):
 * Min 8 chars, 1 uppercase, 1 lowercase, 1 digit, 1 special char.
 */
export function validateStrongPassword(password) {
  const pwd = String(password || '');
  const errors = [];

  if (pwd.length < 8) errors.push('at least 8 characters');
  if (!/[A-Z]/.test(pwd)) errors.push('1 uppercase letter');
  if (!/[a-z]/.test(pwd)) errors.push('1 lowercase letter');
  if (!/[0-9]/.test(pwd)) errors.push('1 number');
  if (!/[^A-Za-z0-9]/.test(pwd)) errors.push('1 special character');

  return {
    valid: errors.length === 0,
    errors,
    message:
      errors.length === 0
        ? ''
        : `Password must contain ${errors.join(', ')}.`,
  };
}

const BRAND_ALIASES = {
  visa: ['visa', 'vi'],
  mastercard: ['mastercard', 'master card', 'mc', 'master'],
  amex: ['amex', 'american express', 'americanexpress', 'ax'],
  discover: ['discover', 'disc', 'ds'],
  jcb: ['jcb'],
  diners: ['diners', 'diners club', 'dc'],
};

export function normalizeBrandKey(brand) {
  const lower = String(brand || '').trim().toLowerCase();
  if (!lower) return '';
  for (const [key, aliases] of Object.entries(BRAND_ALIASES)) {
    if (aliases.includes(lower)) return key;
  }
  return lower;
}

export function detectCardBrand(cardNumber) {
  const clean = String(cardNumber || '').replace(/\D/g, '');
  if (!clean) return { key: '', label: '' };
  if (/^4/.test(clean)) return { key: 'visa', label: 'Visa' };
  if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)/.test(clean)) {
    return { key: 'mastercard', label: 'Mastercard' };
  }
  if (/^3[47]/.test(clean)) return { key: 'amex', label: 'Amex' };
  if (/^(6011|65|64[4-9])/.test(clean)) return { key: 'discover', label: 'Discover' };
  if (/^35(2[89]|[3-8]\d)/.test(clean)) return { key: 'jcb', label: 'JCB' };
  if (/^3(?:0[0-5]|[68])/.test(clean)) return { key: 'diners', label: 'Diners Club' };
  return { key: '', label: '' };
}

export function formatAcceptedCardTypes(acceptedCardTypes) {
  if (!Array.isArray(acceptedCardTypes) || acceptedCardTypes.length === 0) return '';
  return acceptedCardTypes
    .map((b) => {
      const key = normalizeBrandKey(b);
      if (key === 'visa') return 'Visa';
      if (key === 'mastercard') return 'Mastercard';
      if (key === 'amex') return 'Amex';
      if (key === 'discover') return 'Discover';
      if (key === 'jcb') return 'JCB';
      if (key === 'diners') return 'Diners Club';
      return String(b);
    })
    .join(', ');
}

/**
 * Validates credit/debit card details according to backend rules:
 * - Expiry cannot be in the past
 * - Amex = 15 digits + 4-digit CVV
 * - Other brands = 13-19 digits + 3-digit CVV
 * - Must match gateway's acceptedCardTypes (when provided and non-empty)
 */
export function validateCardInput({
  cardNumber,
  expMonth,
  expYear,
  cvv,
  nameOnCard,
  billingZip,
  acceptedCardTypes = null,
  requireName = true,
  requireZip = false,
}) {
  if (requireName && !String(nameOnCard || '').trim()) {
    return { valid: false, message: 'Please enter the cardholder name.' };
  }

  const cleanCard = String(cardNumber || '').replace(/\D/g, '');
  if (!cleanCard) {
    return { valid: false, message: 'Please enter a valid card number.' };
  }

  const brand = detectCardBrand(cleanCard);
  const isAmex = brand.key === 'amex';

  if (isAmex) {
    if (cleanCard.length !== 15) {
      return { valid: false, message: 'American Express card numbers must be 15 digits.' };
    }
  } else if (cleanCard.length < 13 || cleanCard.length > 19) {
    return { valid: false, message: 'Please enter a valid card number (13-19 digits).' };
  }

  // Accepted card types enforcement
  if (Array.isArray(acceptedCardTypes) && acceptedCardTypes.length > 0) {
    const allowedKeys = acceptedCardTypes.map(normalizeBrandKey).filter(Boolean);
    if (allowedKeys.length > 0 && (!brand.key || !allowedKeys.includes(brand.key))) {
      return {
        valid: false,
        message: `${brand.label || 'This card brand'} is not accepted by this gateway. Accepted cards: ${formatAcceptedCardTypes(acceptedCardTypes)}.`,
      };
    }
  }

  // Expiration validation (cannot be in the past)
  const monthNum = parseInt(String(expMonth || '').trim(), 10);
  const rawYear = String(expYear || '').trim();
  if (!monthNum || isNaN(monthNum) || monthNum < 1 || monthNum > 12) {
    return { valid: false, message: 'Please select a valid expiration month (01-12).' };
  }
  if (!rawYear || rawYear.length < 2 || isNaN(parseInt(rawYear, 10))) {
    return { valid: false, message: 'Please select a valid expiration year.' };
  }
  const fullYear = rawYear.length === 2 ? 2000 + parseInt(rawYear, 10) : parseInt(rawYear, 10);
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  if (fullYear < currentYear || (fullYear === currentYear && monthNum < currentMonth)) {
    return { valid: false, message: 'Card expiration date cannot be in the past.' };
  }

  // CVV validation: Amex = 4 digits, others = 3 digits
  const cleanCvv = String(cvv || '').replace(/\D/g, '');
  if (isAmex) {
    if (cleanCvv.length !== 4) {
      return { valid: false, message: 'American Express requires a 4-digit CVV.' };
    }
  } else if (cleanCvv.length !== 3) {
    return { valid: false, message: 'Please enter a valid 3-digit CVV.' };
  }

  if (requireZip && !String(billingZip || '').trim()) {
    return { valid: false, message: 'Please enter your billing ZIP code.' };
  }

  return {
    valid: true,
    cleanCard,
    expMonth: String(monthNum).padStart(2, '0'),
    expYear: String(fullYear),
    cvv: cleanCvv,
    brand,
  };
}

export function getStoredTenant() {
  try {
    const raw = localStorage.getItem('tenant_config');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function setStoredTenant(tenant) {
  try {
    if (tenant && typeof tenant === 'object') {
      localStorage.setItem('tenant_config', JSON.stringify(tenant));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function isMasterLoginSession() {
  try {
    return localStorage.getItem('is_master_login') === 'true';
  } catch {
    return false;
  }
}

export function setMasterLoginSession(flag) {
  try {
    localStorage.setItem('is_master_login', flag ? 'true' : 'false');
  } catch {
    // ignore
  }
}
