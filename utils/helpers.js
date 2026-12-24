let txSequence = 0;

function generateTransactionId() {
  const now = new Date();
  const pad = (n, len = 2) => String(n).padStart(len, '0');
  const yy = String(now.getFullYear()).slice(-2);
  const stamp = [
    yy,
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join('');
  txSequence = (txSequence + 1) % 1000;
  const seq = pad(txSequence, 3);
  const rand = String(Math.floor(100 + Math.random() * 900));
  return `ONE${stamp}${seq}${rand}`;
}

function generateId(prefix = 'id') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function formatOnPayDate(date = new Date()) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const hours = date.getHours();
  const hour12 = hours % 12 == 0 ? 12 : hours % 12;
  const amPm = hours >= 12 ? 'PM' : 'AM';
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${date.getDate()} ${months[date.getMonth()]}, ${String(hour12).padStart(2, '0')}:${min} ${amPm}`;
}

function getInitials(fullName = '') {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function roundAmount(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function paginate(items = [], page = 1, limit = 20) {
  const currentPage = Math.max(1, Number(page) || 1);
  const perPage = Math.min(100, Math.max(1, Number(limit) || 20));
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / perPage));
  const start = (currentPage - 1) * perPage;
  return {
    items: items.slice(start, start + perPage),
    pagination: {
      page: currentPage,
      limit: perPage,
      totalItems,
      totalPages,
      hasNextPage: currentPage < totalPages,
      hasPrevPage: currentPage > 1,
    },
  };
}

function maskDocumentNumber(value = '', visibleDigits = 4) {
  const clean = String(value).trim();
  if (clean.length <= visibleDigits) return clean;
  return `${'*'.repeat(clean.length - visibleDigits)}${clean.slice(-visibleDigits)}`;
}

module.exports = {
  generateTransactionId,
  generateId,
  formatOnPayDate,
  getInitials,
  roundAmount,
  paginate,
  maskDocumentNumber,
};
