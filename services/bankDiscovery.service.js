const { SUPPORTED_BANKS } = require('./catalog.service');

function normalizePhone10(phone = '') {
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits.padEnd(10, '0');
}

function discoverBanksForPhone(phone = '') {
  const phone10 = normalizePhone10(phone);

  if (phone10 === '9876543210') {
    return [
      {
        bankName: 'HDFC Bank',
        accountLast4: '4821',
        ifsc: 'HDFC0001245',
        accountType: 'Savings Account',
        balance: 12480.0,
        accentColorHex: '#004C8F',
      },
      {
        bankName: 'State Bank of India',
        accountLast4: '1094',
        ifsc: 'SBIN0004120',
        accountType: 'Savings Account',
        balance: 28640.5,
        accentColorHex: '#1A6AC9',
      },
      {
        bankName: 'ICICI Bank',
        accountLast4: '6532',
        ifsc: 'ICIC0000412',
        accountType: 'Savings Account',
        balance: 9420.0,
        accentColorHex: '#B02A30',
      },
    ];
  }

  if (phone10 === '9845012345') {
    return [
      {
        bankName: 'ICICI Bank',
        accountLast4: '7742',
        ifsc: 'ICIC0000412',
        accountType: 'Savings Account',
        balance: 19500.0,
        accentColorHex: '#B02A30',
      },
      {
        bankName: 'Axis Bank',
        accountLast4: '3189',
        ifsc: 'UTIB0000284',
        accountType: 'Savings Account',
        balance: 14250.0,
        accentColorHex: '#97144D',
      },
    ];
  }

  // Deterministic multi-bank discovery for any 10-digit mobile number
  const seed = phone10.split('').reduce((acc, ch, i) => acc + ch.charCodeAt(0) * (i + 1), 0);
  const count = 2 + (seed % 2); // 2 or 3 linked bank accounts per mobile number
  const picked = [];

  for (let i = 0; i < count; i++) {
    const bankMeta = SUPPORTED_BANKS[(seed + i * 2) % SUPPORTED_BANKS.length];
    const last4Num = 1000 + ((seed * (i + 3) + Number(phone10.slice(-4))) % 9000);
    const branchCode = String(1001 + ((seed + i * 17) % 8900)).padStart(4, '0');
    const balance = Math.round((8500 + ((seed * (i + 2)) % 42000)) * 100) / 100;

    picked.push({
      bankName: bankMeta.name,
      accountLast4: String(last4Num),
      ifsc: `${bankMeta.ifscPrefix}000${branchCode}`,
      accountType: i === 2 ? 'Salary Account' : 'Savings Account',
      balance,
      accentColorHex: bankMeta.accentColorHex,
    });
  }

  return picked;
}

module.exports = {
  normalizePhone10,
  discoverBanksForPhone,
};
