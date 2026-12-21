/** Pure Indian currency, number, and date formatting helpers (runtime-agnostic). */

export function inr(n: number | null | undefined, digits = 0): string {
  const num = Number(n ?? 0);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatRupees(n: number | null | undefined, digits = 0): string {
  const num = Number(n ?? 0);
  const sign = num < 0 ? '−' : '';
  return `${sign}₹${inr(Math.abs(num), digits)}`;
}

export function formatLakhCrore(n: number | null | undefined): string {
  const num = Number(n ?? 0);
  if (!Number.isFinite(num)) return '—';
  const abs = Math.abs(num);
  const sign = num < 0 ? '−' : '';
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)} L`;
  return `${sign}₹${inr(abs)}`;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDMY(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const s = String(isoDate).slice(0, 10);
  const parts = s.split('-');
  if (parts.length !== 3) return s;
  const [y, m, d] = parts;
  const mi = Math.max(0, Math.min(11, Number(m) - 1));
  return `${d.padStart(2, '0')}-${MONTHS_SHORT[mi]}-${y}`;
}

export function formatDM(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const s = String(isoDate).slice(0, 10);
  const parts = s.split('-');
  if (parts.length !== 3) return s;
  const mi = Math.max(0, Math.min(11, Number(parts[1]) - 1));
  return `${Number(parts[2])} ${MONTHS_SHORT[mi]}`;
}

export function formatTime12(hm: string | null | undefined): string {
  if (!hm) return '';
  const [hStr, mStr] = hm.split(':');
  const h = Number(hStr);
  const m = Number(mStr || 0);
  if (!Number.isFinite(h)) return hm;
  const suf = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${suf}`;
}
