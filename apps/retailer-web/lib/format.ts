const INR_INTEGER_FORMATTER = new Intl.NumberFormat('en-IN');

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

/**
 * Formats a paise string (serialized BigInt) as Indian Rupees (₹) without
 * floating-point precision loss, using Indian digit grouping (e.g. ₹1,23,456.78).
 */
export function formatPaiseToInr(amountInPaise: string): string {
  const trimmed = amountInPaise.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    return '—';
  }

  const value = BigInt(trimmed);
  const isNegative = value < 0n;
  const absValue = isNegative ? -value : value;
  const rupees = absValue / 100n;
  const paise = (absValue % 100n).toString().padStart(2, '0');
  const formattedRupees = INR_INTEGER_FORMATTER.format(rupees);

  return `${isNegative ? '-' : ''}₹${formattedRupees}.${paise}`;
}

export function formatTransactionDateTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return DATE_TIME_FORMATTER.format(date);
}

export function formatTransactionTypeLabel(type: string): string {
  switch (type) {
    case 'MOCK_CREDIT':
      return 'Mock Credit';
    case 'RECHARGE':
      return 'Recharge';
    case 'BBPS':
      return 'BBPS';
    case 'DMT':
      return 'DMT';
    case 'AEPS':
      return 'AEPS';
    default:
      return type.replace(/_/g, ' ');
  }
}

export function formatTransactionStatusLabel(status: string): string {
  switch (status) {
    case 'INITIATED':
      return 'Initiated';
    case 'PENDING':
      return 'Pending';
    case 'SUCCESS':
      return 'Success';
    case 'FAILED':
      return 'Failed';
    case 'REVERSED':
      return 'Reversed';
    default:
      return status;
  }
}
