export function mdTable(headers: string[], rows: (string | number)[][]): string {
  const sep = headers.map(() => '---');
  const fmtRow = (cells: (string | number)[]) =>
    `| ${cells.map((c) => String(c).replace(/\|/g, '\\|')).join(' | ')} |`;
  const lines = [fmtRow(headers), `| ${sep.join(' | ')} |`, ...rows.map(fmtRow)];
  return lines.join('\n');
}

export function fmtNum(v: number | null, digits = 1, suffix = ''): string {
  if (v === null || !Number.isFinite(v)) return '—';
  return `${v.toFixed(digits)}${suffix}`;
}

export function fmtInt(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '—';
  return String(Math.round(v));
}

export function fmtPct(v: number | null, digits = 1): string {
  return fmtNum(v, digits, '%');
}
