import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { TranslationParams } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { CopyButton } from '../../shared/copy-button/copy-button';
import { LanguageSelector } from '../../shared/language-selector/language-selector';

export type SegmentKind = 'equal' | 'del' | 'add';
export type DiffRowKind = 'equal' | 'delete' | 'add' | 'change';
export type EditKind = 'equal' | 'delete' | 'insert';

export interface DiffSegment {
  text: string;
  kind: SegmentKind;
}

export interface DiffCell {
  lineNo: number;
  segments: DiffSegment[];
}

export interface DiffRow {
  left: DiffCell | null;
  right: DiffCell | null;
  kind: DiffRowKind;
}

export interface DiffResult {
  rows: DiffRow[];
  added: number;
  removed: number;
  unchanged: number;
  identical: boolean;
  unified: string;
}

interface EditOp<T> {
  type: EditKind;
  a?: T;
  b?: T;
}

/** Client-side limits keep the diff predictable and prevent browser lockups. */
const MAX_INPUT_BYTES = 512 * 1024; // 512 KB UTF-8 per side
const MAX_LINES = 1000;
const MAX_LINE_CELLS = 1_000_000;
const MAX_INLINE_CELLS = 250_000;

/**
 * Longest-common-subsequence edit script.
 * Common prefix/suffix are trimmed first and the remaining DP uses a rolling
 * Int32Array plus a byte trace table, so 1000 x 1000 lines needs ~1 MB of RAM.
 */
export function lcsOps<T>(a: readonly T[], b: readonly T[], maxCells = MAX_LINE_CELLS): EditOp<T>[] {
  const ops: EditOp<T>[] = [];

  // Trim the common suffix before the prefix so insertions/deletions attach to
  // the start of a shared trailing context (e.g. AA -> A highlights the first A).
  let endA = a.length;
  let endB = b.length;
  while (endA > 0 && endB > 0 && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  let start = 0;
  while (start < endA && start < endB && a[start] === b[start]) {
    ops.push({ type: 'equal', a: a[start], b: b[start] });
    start++;
  }

  const ma = a.slice(start, endA);
  const mb = b.slice(start, endB);

  if (ma.length === 0) {
    for (const item of mb) ops.push({ type: 'insert', b: item });
  } else if (mb.length === 0) {
    for (const item of ma) ops.push({ type: 'delete', a: item });
  } else if (ma.length * mb.length > maxCells) {
    // Too large for exact LCS within the safety budget: show the middle as a full replacement.
    for (const item of ma) ops.push({ type: 'delete', a: item });
    for (const item of mb) ops.push({ type: 'insert', b: item });
  } else {
    const n = ma.length;
    const m = mb.length;
    const stride = m + 1;
    const trace = new Uint8Array((n + 1) * stride);
    let next = new Int32Array(stride);

    for (let i = n - 1; i >= 0; i--) {
      const row = new Int32Array(stride);
      const base = i * stride;
      trace[base + m] = 1; // delete
      for (let j = m - 1; j >= 0; j--) {
        const pos = base + j;
        if (ma[i] === mb[j]) {
          row[j] = next[j + 1] + 1;
          trace[pos] = 0; // equal
        } else if (next[j] >= row[j + 1]) {
          row[j] = next[j];
          trace[pos] = 1; // delete
        } else {
          row[j] = row[j + 1];
          trace[pos] = 2; // insert
        }
      }
      next = row;
    }

    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      const dir = trace[i * stride + j];
      if (dir === 0) {
        ops.push({ type: 'equal', a: ma[i], b: mb[j] });
        i++;
        j++;
      } else if (dir === 1) {
        ops.push({ type: 'delete', a: ma[i] });
        i++;
      } else {
        ops.push({ type: 'insert', b: mb[j] });
        j++;
      }
    }
    while (i < n) ops.push({ type: 'delete', a: ma[i++] });
    while (j < m) ops.push({ type: 'insert', b: mb[j++] });
  }

  const suffixLength = a.length - endA;
  for (let k = 0; k < suffixLength; k++) {
    ops.push({ type: 'equal', a: a[endA + k], b: b[endB + k] });
  }
  return ops;
}

function pushSegment(target: DiffSegment[], text: string, kind: SegmentKind): void {
  if (!text) return;
  const last = target[target.length - 1];
  if (last && last.kind === kind) {
    last.text += text;
  } else {
    target.push({ text, kind });
  }
}

/** Character-level highlight for a pair of changed lines. */
export function inlineDiff(left: string, right: string): { left: DiffSegment[]; right: DiffSegment[] } {
  const charsA = Array.from(left);
  const charsB = Array.from(right);
  if (charsA.length * charsB.length > MAX_INLINE_CELLS) {
    return {
      left: left ? [{ text: left, kind: 'del' }] : [],
      right: right ? [{ text: right, kind: 'add' }] : []
    };
  }

  const leftSegments: DiffSegment[] = [];
  const rightSegments: DiffSegment[] = [];
  for (const op of lcsOps(charsA, charsB, MAX_INLINE_CELLS)) {
    if (op.type === 'equal') {
      pushSegment(leftSegments, op.a!, 'equal');
      pushSegment(rightSegments, op.b!, 'equal');
    } else if (op.type === 'delete') {
      pushSegment(leftSegments, op.a!, 'del');
    } else {
      pushSegment(rightSegments, op.b!, 'add');
    }
  }
  return { left: leftSegments, right: rightSegments };
}

function splitLines(text: string): string[] {
  const normalized = text.replace(/\r\n?/g, '\n');
  return normalized === '' ? [] : normalized.split('\n');
}

/** Build side-by-side rows, inline highlights, summary counts and copyable unified diff. */
export function computeDiff(before: string, after: string): DiffResult {
  const beforeLines = splitLines(before);
  const afterLines = splitLines(after);
  const ops = lcsOps(beforeLines, afterLines, MAX_LINE_CELLS);

  const rows: DiffRow[] = [];
  const unified: string[] = [];
  let leftNo = 0;
  let rightNo = 0;
  let added = 0;
  let removed = 0;
  let unchanged = 0;

  const addRow = (row: DiffRow, unifiedLines: string[]) => {
    rows.push(row);
    unified.push(...unifiedLines);
    if (row.kind === 'equal') unchanged++;
    else {
      if (row.left) removed++;
      if (row.right) added++;
    }
  };

  let i = 0;
  while (i < ops.length) {
    const op = ops[i];
    if (op.type === 'equal') {
      leftNo++;
      rightNo++;
      const text = op.a!;
      addRow(
        {
          left: { lineNo: leftNo, segments: text ? [{ text, kind: 'equal' }] : [] },
          right: { lineNo: rightNo, segments: text ? [{ text, kind: 'equal' }] : [] },
          kind: 'equal'
        },
        [`  ${text}`]
      );
      i++;
      continue;
    }

    // Pair consecutive deletions and insertions so the two panes stay aligned.
    const deleted: string[] = [];
    const inserted: string[] = [];
    while (i < ops.length && ops[i].type !== 'equal') {
      const current = ops[i];
      if (current.type === 'delete') deleted.push(current.a!);
      else inserted.push(current.b!);
      i++;
    }

    const pairs = Math.max(deleted.length, inserted.length);
    for (let k = 0; k < pairs; k++) {
      const oldText = deleted[k];
      const newText = inserted[k];
      const hasOld = oldText !== undefined;
      const hasNew = newText !== undefined;
      const segments = inlineDiff(hasOld ? oldText : '', hasNew ? newText : '');

      let left: DiffCell | null = null;
      let right: DiffCell | null = null;
      if (hasOld) left = { lineNo: ++leftNo, segments: segments.left };
      if (hasNew) right = { lineNo: ++rightNo, segments: segments.right };

      addRow(
        { left, right, kind: hasOld && hasNew ? 'change' : hasOld ? 'delete' : 'add' },
        [...(hasOld ? [`- ${oldText}`] : []), ...(hasNew ? [`+ ${newText}`] : [])]
      );
    }
  }

  return {
    rows,
    added,
    removed,
    unchanged,
    identical: added === 0 && removed === 0,
    unified: unified.join('\n')
  };
}

@Component({
  selector: 'app-diff',
  imports: [FormsModule, RouterLink, TranslatePipe, CopyButton, LanguageSelector],
  templateUrl: './diff.html',
  styleUrl: './diff.scss'
})
export class DiffTool {
  protected readonly before = signal('');
  protected readonly after = signal('');
  protected readonly result = signal<DiffResult | null>(null);
  protected readonly error = signal<{ key: string; params?: TranslationParams } | null>(null);

  protected updateBefore(value: string): void {
    this.before.set(value);
    this.clearResult();
  }

  protected updateAfter(value: string): void {
    this.after.set(value);
    this.clearResult();
  }

  /** Load a short example so the user can try the comparison immediately. */
  protected loadSample(): void {
    this.before.set(
      [
        'AA',
        'ชื่อ: Shiro Sekai',
        'เครื่องมือ: JSON Formatter',
        'สถานะ: พร้อมใช้งาน'
      ].join('\n')
    );
    this.after.set(
      [
        'A',
        'ชื่อ: Shiro Sekai',
        'เครื่องมือ: Text Diff',
        'สถานะ: พร้อมใช้งาน',
        'ฟีเจอร์: เปรียบเทียบข้อความ'
      ].join('\n')
    );
    this.run();
  }

  /** Clear both inputs and the result. */
  protected reset(): void {
    this.before.set('');
    this.after.set('');
    this.clearResult();
  }

  protected run(): void {
    const before = this.before();
    const after = this.after();
    const encoder = new TextEncoder();

    if (!before && !after) {
      this.error.set({ key: 'tools.diff.emptyInput' });
      this.result.set(null);
      return;
    }

    for (const text of [before, after]) {
      if (encoder.encode(text).length > MAX_INPUT_BYTES) {
        this.error.set({
          key: 'tools.diff.limitError',
          params: { size: Math.round(MAX_INPUT_BYTES / 1024), lines: MAX_LINES }
        });
        this.result.set(null);
        return;
      }
      if (splitLines(text).length > MAX_LINES) {
        this.error.set({
          key: 'tools.diff.limitError',
          params: { size: Math.round(MAX_INPUT_BYTES / 1024), lines: MAX_LINES }
        });
        this.result.set(null);
        return;
      }
    }

    this.error.set(null);
    this.result.set(computeDiff(before, after));
  }

  private clearResult(): void {
    this.result.set(null);
    this.error.set(null);
  }
}
