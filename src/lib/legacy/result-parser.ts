import { createHash } from 'node:crypto';
import type {
  CriterionScore,
  InlineAnnotation,
  SubmissionContent,
} from '@/db/schema/lms';
import { USERNAME_REGEX } from '@/lib/auth-helpers';
import {
  CLASS_CODE_REGEX,
  normalizeClassCode,
  normalizeStudentCodeInClass,
  STUDENT_CODE_IN_CLASS_REGEX,
} from '@/lib/classes/validation';
import { isValidCourseSlug, type CourseSlug } from '@/lib/courses/catalog';
import {
  roundScore,
  validateCriteriaScores,
  validateInlineAnnotations,
  type RubricDefinition,
} from '@/lib/grading/rubric';
import {
  getCanonicalRubricByCode,
  isValidRubricCode,
  type RubricCode,
} from '@/lib/grading/rubrics-catalog';

export const MAX_LEGACY_HTML_BYTES = 5 * 1024 * 1024;
export const LEGACY_EMAIL_DOMAIN = 'legacy.englishmaterials.local';

export type LegacyModuleType = RubricCode;

export interface LegacyParseIssue {
  code: string;
  path: string;
  message: string;
}

export interface ParsedLegacyStudentEntry {
  studentCode: string;
  fullName: string;
  username: string;
  email: string;
  content: SubmissionContent;
  wordCount: number;
  criteriaScores: CriterionScore[];
  totalScore: number;
  maxScore: number;
  inlineAnnotations: InlineAnnotation[];
  modelRewrite: string;
  overallFeedback: string;
}

export interface ParsedLegacyBatch {
  legacyRef: string;
  classCode: string;
  className: string;
  courseSlug: CourseSlug;
  rubricCode: RubricCode;
  moduleType: LegacyModuleType;
  title: string;
  prompt: string;
  term: string;
  status: 'open' | 'closed';
  batchDate: string | null;
  students: ParsedLegacyStudentEntry[];
}

export interface LegacyParseOptions {
  fileName?: string;
  legacyRef?: string;
  classCode?: string;
  className?: string;
  courseSlug?: CourseSlug;
  rubricCode?: RubricCode;
  moduleType?: LegacyModuleType;
  title?: string;
  term?: string;
  status?: 'open' | 'closed';
  batchDate?: string;
}

export type LegacyParseResult =
  | { ok: true; batch: ParsedLegacyBatch }
  | { ok: false; errors: LegacyParseIssue[] };

interface HtmlTextNode {
  kind: 'text';
  value: string;
}

interface HtmlElementNode {
  kind: 'element';
  tag: string;
  attrs: Record<string, string>;
  children: HtmlNode[];
}

type HtmlNode = HtmlTextNode | HtmlElementNode;

const VOID_ELEMENTS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

const DROPPED_RAW_ELEMENTS = new Set([
  'script',
  'style',
  'noscript',
  'template',
  'iframe',
  'object',
  'embed',
  'svg',
]);

const BLOCK_ELEMENTS = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'dd',
  'div',
  'dl',
  'dt',
  'fieldset',
  'figcaption',
  'figure',
  'footer',
  'form',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'li',
  'main',
  'nav',
  'ol',
  'p',
  'pre',
  'section',
  'table',
  'tbody',
  'tfoot',
  'thead',
  'tr',
  'ul',
]);

const MAX_DOM_DEPTH = 256;

const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  bull: '•',
  middot: '·',
  copy: '©',
  times: '×',
  divide: '÷',
};

const ERROR_CODE_ALIASES: Record<string, string> = {
  GR: 'GR',
  GRAMMAR: 'GR',
  GRAM: 'GR',
  SYNTAX: 'GR',
  TENSE: 'GR',
  SVA: 'GR',
  VOC: 'VOC',
  VOCAB: 'VOC',
  VOCABULARY: 'VOC',
  LEX: 'VOC',
  LEXICAL: 'VOC',
  WORD_CHOICE: 'VOC',
  WC: 'VOC',
  COH: 'COH',
  COHESION: 'COH',
  COHERENCE: 'COH',
  LINK: 'COH',
  LINKING: 'COH',
  SP: 'SP',
  SPELLING: 'SP',
  SPELL: 'SP',
  TYPO: 'SP',
  TR: 'TR',
  TASK: 'TR',
  TASK_RESPONSE: 'TR',
  CONTENT: 'TR',
  IDEA: 'TR',
  PUNC: 'PUNC',
  PUNCT: 'PUNC',
  PUNCTUATION: 'PUNC',
  CAP: 'PUNC',
  CAPITALIZATION: 'PUNC',
  REG: 'REG',
  REGISTER: 'REG',
  TONE: 'REG',
  STYLE: 'REG',
  FORMALITY: 'REG',
  ORG: 'ORG',
  ORGANIZATION: 'ORG',
  ORGANISATION: 'ORG',
  STRUCTURE: 'ORG',
  FORMAT: 'ORG',
};

const CRITERION_ALIASES: Record<RubricCode, Record<string, string>> = {
  paragraph: {
    task_response: 'task_response',
    task: 'task_response',
    taskresponse: 'task_response',
    content: 'task_response',
    ideas: 'task_response',
    idea_development: 'task_response',
    tr: 'task_response',
    dap_ung_de: 'task_response',
    coherence_cohesion: 'coherence_cohesion',
    coherence: 'coherence_cohesion',
    cohesion: 'coherence_cohesion',
    organization: 'coherence_cohesion',
    unity: 'coherence_cohesion',
    cc: 'coherence_cohesion',
    coh: 'coherence_cohesion',
    bo_cuc: 'coherence_cohesion',
    mach_lac: 'coherence_cohesion',
    lexical_resource: 'lexical_resource',
    lexical: 'lexical_resource',
    vocabulary: 'lexical_resource',
    vocab: 'lexical_resource',
    lr: 'lexical_resource',
    voc: 'lexical_resource',
    tu_vung: 'lexical_resource',
    grammar_accuracy: 'grammar_accuracy',
    grammar: 'grammar_accuracy',
    grammatical: 'grammar_accuracy',
    mechanics: 'grammar_accuracy',
    gra: 'grammar_accuracy',
    gr: 'grammar_accuracy',
    ngu_phap: 'grammar_accuracy',
  },
  paragraph_analytic_5: {
    task_fulfilment: 'task_fulfilment',
    task: 'task_fulfilment',
    paragraph_structure: 'paragraph_structure',
    organisation_cohesion: 'organisation_cohesion',
    lexical_resource: 'lexical_resource',
    grammatical_accuracy: 'grammatical_accuracy',
  },
  sentence: {
    task_accuracy: 'task_accuracy',
    task_meaning: 'task_accuracy',
    task: 'task_accuracy',
    meaning: 'task_accuracy',
    accuracy: 'task_accuracy',
    tr: 'task_accuracy',
    y_nghia: 'task_accuracy',
    sentence_structure: 'sentence_structure',
    structure: 'sentence_structure',
    complexity: 'sentence_structure',
    subordination: 'sentence_structure',
    syntax: 'sentence_structure',
    cau_truc: 'sentence_structure',
    lexical_precision: 'lexical_precision',
    lexical: 'lexical_precision',
    vocabulary: 'lexical_precision',
    vocab: 'lexical_precision',
    collocation: 'lexical_precision',
    voc: 'lexical_precision',
    tu_vung: 'lexical_precision',
    grammar_mechanics: 'grammar_mechanics',
    grammar_accuracy: 'grammar_mechanics',
    grammatical_accuracy: 'grammar_mechanics',
    grammatical: 'grammar_mechanics',
    grammar: 'grammar_mechanics',
    mechanics: 'grammar_mechanics',
    spelling: 'grammar_mechanics',
    punctuation: 'grammar_mechanics',
    gr: 'grammar_mechanics',
    ngu_phap: 'grammar_mechanics',
  },
  vstep_task1: {
    task_fulfillment: 'task_fulfillment',
    task: 'task_fulfillment',
    fulfillment: 'task_fulfillment',
    task_response: 'task_fulfillment',
    register: 'task_fulfillment',
    tone: 'task_fulfillment',
    tr: 'task_fulfillment',
    hoan_thanh: 'task_fulfillment',
    organization: 'organization',
    organisation: 'organization',
    cohesion: 'organization',
    coherence: 'organization',
    coherence_cohesion: 'organization',
    structure: 'organization',
    format: 'organization',
    org: 'organization',
    coh: 'organization',
    bo_cuc: 'organization',
    vocabulary: 'vocabulary',
    lexical: 'vocabulary',
    lexical_resource: 'vocabulary',
    expression: 'vocabulary',
    vocab: 'vocabulary',
    voc: 'vocabulary',
    tu_vung: 'vocabulary',
    grammar: 'grammar',
    grammatical: 'grammar',
    grammar_accuracy: 'grammar',
    mechanics: 'grammar',
    gr: 'grammar',
    ngu_phap: 'grammar',
  },
  essay: {
    task_response: 'task_response',
    task: 'task_response',
    argumentation: 'task_response',
    content: 'task_response',
    tr: 'task_response',
    dap_ung_de: 'task_response',
    coherence_cohesion: 'coherence_cohesion',
    coherence: 'coherence_cohesion',
    cohesion: 'coherence_cohesion',
    organization: 'coherence_cohesion',
    cc: 'coherence_cohesion',
    coh: 'coherence_cohesion',
    bo_cuc: 'coherence_cohesion',
    mach_lac: 'coherence_cohesion',
    lexical_resource: 'lexical_resource',
    lexical: 'lexical_resource',
    vocabulary: 'lexical_resource',
    vocab: 'lexical_resource',
    lr: 'lexical_resource',
    voc: 'lexical_resource',
    tu_vung: 'lexical_resource',
    grammar_accuracy: 'grammar_accuracy',
    grammar: 'grammar_accuracy',
    grammatical: 'grammar_accuracy',
    gra: 'grammar_accuracy',
    gr: 'grammar_accuracy',
    ngu_phap: 'grammar_accuracy',
  },
};

function isAsciiWhitespace(ch: string): boolean {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f';
}

function isTagNameChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (
    (code >= 97 && code <= 122) ||
    (code >= 65 && code <= 90) ||
    (code >= 48 && code <= 57) ||
    ch === '-' ||
    ch === ':'
  );
}

function isAttrNameChar(ch: string): boolean {
  return (
    !isAsciiWhitespace(ch) &&
    ch !== '=' &&
    ch !== '>' &&
    ch !== '/' &&
    ch !== '"' &&
    ch !== "'"
  );
}

function stripNullAndControlChars(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (
      code === 0 ||
      (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) ||
      code === 0x7f
    ) {
      continue;
    }
    // Preserve well-formed UTF-16 surrogate pairs, drop lone surrogates
    if (code >= 0xd800 && code <= 0xdbff) {
      if (i + 1 < value.length) {
        const next = value.charCodeAt(i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          out += value[i] + value[i + 1];
          i += 1;
          continue;
        }
      }
      continue;
    }
    if (code >= 0xdc00 && code <= 0xdfff) {
      continue;
    }
    out += value[i];
  }
  return out;
}

/**
 * Single-pass O(n) HTML entity decoder supporting named, decimal, and hex references.
 * Rejects lone surrogates and invalid Unicode scalar values.
 */
export function decodeHtmlEntities(input: string): string {
  if (!input.includes('&')) {
    return stripNullAndControlChars(input);
  }

  let out = '';
  let i = 0;
  const len = input.length;

  while (i < len) {
    const ch = input[i];
    if (ch !== '&') {
      out += ch;
      i += 1;
      continue;
    }

    const maxSemi = Math.min(len, i + 12);
    let semi = -1;
    for (let j = i + 1; j < maxSemi; j += 1) {
      if (input[j] === ';') {
        semi = j;
        break;
      }
      if (input[j] === '&' || isAsciiWhitespace(input[j])) {
        break;
      }
    }

    if (semi === -1) {
      out += ch;
      i += 1;
      continue;
    }

    const body = input.slice(i + 1, semi);
    let decoded: string | null = null;

    if (body.startsWith('#x') || body.startsWith('#X')) {
      const hex = body.slice(2);
      if (hex.length > 0 && /^[0-9a-fA-F]+$/.test(hex)) {
        const cp = Number.parseInt(hex, 16);
        decoded = safeCodePoint(cp);
      }
    } else if (body.startsWith('#')) {
      const dec = body.slice(1);
      if (dec.length > 0 && /^[0-9]+$/.test(dec)) {
        const cp = Number.parseInt(dec, 10);
        decoded = safeCodePoint(cp);
      }
    } else {
      const named = NAMED_HTML_ENTITIES[body.toLowerCase()];
      if (named !== undefined) {
        decoded = named;
      }
    }

    if (decoded !== null) {
      out += decoded;
      i = semi + 1;
    } else {
      out += ch;
      i += 1;
    }
  }

  return stripNullAndControlChars(out);
}

function safeCodePoint(cp: number): string {
  if (
    !Number.isInteger(cp) ||
    cp <= 0 ||
    cp > 0x10ffff ||
    (cp >= 0xd800 && cp <= 0xdfff) ||
    (cp < 0x20 && cp !== 0x09 && cp !== 0x0a && cp !== 0x0d) ||
    cp === 0x7f
  ) {
    return '';
  }
  return String.fromCodePoint(cp);
}

/**
 * Linear-time O(n) safe HTML parser that strips active/dangerous elements (<script>, <style>, <iframe>, etc.)
 * and drops all inline event-handler attributes (on*). Preserves <script type="application/json"> raw payloads
 * separately for strict JSON.parse extraction.
 */
function parseHtmlSafe(html: string): {
  root: HtmlElementNode;
  jsonScripts: { id: string; raw: string; attrs: Record<string, string> }[];
} {
  const root: HtmlElementNode = {
    kind: 'element',
    tag: '#root',
    attrs: {},
    children: [],
  };
  const jsonScripts: {
    id: string;
    raw: string;
    attrs: Record<string, string>;
  }[] = [];
  const stack: HtmlElementNode[] = [root];

  const len = html.length;
  let i = 0;
  let textStart = 0;

  const flushText = (endIdx: number) => {
    if (endIdx <= textStart) {
      return;
    }
    const raw = html.slice(textStart, endIdx);
    const decoded = decodeHtmlEntities(raw);
    if (decoded.length > 0) {
      stack[stack.length - 1].children.push({ kind: 'text', value: decoded });
    }
  };

  const findClosingRawTag = (fromIdx: number, tagName: string): number => {
    const lowerTag = tagName.toLowerCase();
    let pos = fromIdx;
    while (pos < len) {
      const lt = html.indexOf('<', pos);
      if (lt === -1) {
        return -1;
      }
      if (
        lt + 2 + lowerTag.length <= len &&
        html[lt + 1] === '/' &&
        html.slice(lt + 2, lt + 2 + lowerTag.length).toLowerCase() === lowerTag
      ) {
        const after = html[lt + 2 + lowerTag.length];
        if (!after || after === '>' || isAsciiWhitespace(after)) {
          return lt;
        }
      }
      pos = lt + 1;
    }
    return -1;
  };

  while (i < len) {
    const lt = html.indexOf('<', i);
    if (lt === -1) {
      flushText(len);
      break;
    }

    flushText(lt);

    // Comment <!-- ... -->
    if (html.startsWith('<!--', lt)) {
      const endComment = html.indexOf('-->', lt + 4);
      i = endComment === -1 ? len : endComment + 3;
      textStart = i;
      continue;
    }

    // CDATA <![CDATA[ ... ]]>
    if (html.startsWith('<![CDATA[', lt)) {
      const endCdata = html.indexOf(']]>', lt + 9);
      i = endCdata === -1 ? len : endCdata + 3;
      textStart = i;
      continue;
    }

    // Declaration / DOCTYPE <! ... > or processing instruction <? ... >
    if (lt + 1 < len && (html[lt + 1] === '!' || html[lt + 1] === '?')) {
      const gt = html.indexOf('>', lt + 2);
      i = gt === -1 ? len : gt + 1;
      textStart = i;
      continue;
    }

    // Closing tag </tag>
    if (lt + 1 < len && html[lt + 1] === '/') {
      let j = lt + 2;
      while (j < len && isAsciiWhitespace(html[j])) j += 1;
      const nameStart = j;
      while (j < len && isTagNameChar(html[j])) j += 1;
      const closeTag = html.slice(nameStart, j).toLowerCase();
      const gt = html.indexOf('>', j);
      i = gt === -1 ? len : gt + 1;
      textStart = i;

      if (closeTag) {
        for (let s = stack.length - 1; s >= 1; s -= 1) {
          if (stack[s].tag === closeTag) {
            stack.length = s;
            break;
          }
        }
      }
      continue;
    }

    // Opening tag <tag ...>
    let j = lt + 1;
    if (
      j >= len ||
      !isTagNameChar(html[j]) ||
      (html[j] >= '0' && html[j] <= '9')
    ) {
      // Stray '<' treated as literal text
      stack[stack.length - 1].children.push({ kind: 'text', value: '<' });
      i = lt + 1;
      textStart = i;
      continue;
    }

    const nameStart = j;
    while (j < len && isTagNameChar(html[j])) j += 1;
    const tag = html.slice(nameStart, j).toLowerCase();

    const attrs: Record<string, string> = {};
    let selfClosing = false;
    let foundGt = false;

    while (j < len) {
      while (j < len && isAsciiWhitespace(html[j])) j += 1;
      if (j >= len) break;

      if (html[j] === '>') {
        foundGt = true;
        j += 1;
        break;
      }
      if (html[j] === '/') {
        if (j + 1 < len && html[j + 1] === '>') {
          selfClosing = true;
          foundGt = true;
          j += 2;
          break;
        }
        j += 1;
        continue;
      }

      const attrStart = j;
      while (j < len && isAttrNameChar(html[j])) j += 1;
      const attrName = html.slice(attrStart, j).toLowerCase();
      if (!attrName) {
        j += 1;
        continue;
      }

      while (j < len && isAsciiWhitespace(html[j])) j += 1;
      let attrValue = '';

      if (j < len && html[j] === '=') {
        j += 1;
        while (j < len && isAsciiWhitespace(html[j])) j += 1;
        if (j < len && (html[j] === '"' || html[j] === "'")) {
          const quote = html[j];
          j += 1;
          const valStart = j;
          const endQuote = html.indexOf(quote, j);
          if (endQuote === -1) {
            attrValue = html.slice(valStart);
            j = len;
          } else {
            attrValue = html.slice(valStart, endQuote);
            j = endQuote + 1;
          }
        } else {
          const valStart = j;
          while (
            j < len &&
            !isAsciiWhitespace(html[j]) &&
            html[j] !== '>' &&
            !(html[j] === '/' && html[j + 1] === '>')
          ) {
            j += 1;
          }
          attrValue = html.slice(valStart, j);
        }
      }

      // Drop inline event handlers and javascript: URLs unconditionally
      if (!attrName.startsWith('on')) {
        const decodedVal = decodeHtmlEntities(attrValue);
        if (
          (attrName === 'href' ||
            attrName === 'src' ||
            attrName === 'action') &&
          /^\s*javascript:/i.test(decodedVal)
        ) {
          continue;
        }
        attrs[attrName] = decodedVal;
      }
    }

    if (!foundGt) {
      // Unclosed tag at EOF: stop scanning without backtracking
      i = len;
      textStart = len;
      break;
    }

    i = j;
    textStart = i;

    if (DROPPED_RAW_ELEMENTS.has(tag)) {
      if (selfClosing || VOID_ELEMENTS.has(tag)) {
        continue;
      }
      const closeStart = findClosingRawTag(i, tag);
      const rawInner =
        closeStart === -1 ? html.slice(i) : html.slice(i, closeStart);

      const scriptMime = (attrs.type ?? '')
        .split(';', 1)[0]
        .trim()
        .toLowerCase();
      if (tag === 'script' && scriptMime === 'application/json') {
        jsonScripts.push({
          id: attrs.id ?? '',
          raw: stripNullAndControlChars(rawInner),
          attrs,
        });
      }

      if (closeStart === -1) {
        i = len;
      } else {
        const closeGt = html.indexOf('>', closeStart + 2);
        i = closeGt === -1 ? len : closeGt + 1;
      }
      textStart = i;
      continue;
    }

    const node: HtmlElementNode = {
      kind: 'element',
      tag,
      attrs,
      children: [],
    };
    stack[stack.length - 1].children.push(node);

    if (
      !selfClosing &&
      !VOID_ELEMENTS.has(tag) &&
      stack.length < MAX_DOM_DEPTH
    ) {
      stack.push(node);
    }
  }

  return { root, jsonScripts };
}

function getClasses(node: HtmlElementNode): Set<string> {
  const raw = node.attrs.class ?? '';
  if (!raw.trim()) {
    return new Set();
  }
  return new Set(raw.trim().split(/\s+/));
}

function hasClass(node: HtmlElementNode, className: string): boolean {
  return getClasses(node).has(className);
}

function hasAnyClass(
  node: HtmlElementNode,
  classNames: readonly string[],
): boolean {
  const classes = getClasses(node);
  return classNames.some((name) => classes.has(name));
}

function findElements(
  root: HtmlElementNode,
  predicate: (el: HtmlElementNode) => boolean,
): HtmlElementNode[] {
  const results: HtmlElementNode[] = [];
  const visit = (node: HtmlElementNode) => {
    for (const child of node.children) {
      if (child.kind !== 'element') continue;
      if (predicate(child)) {
        results.push(child);
      }
      visit(child);
    }
  };
  visit(root);
  return results;
}

function findFirstElement(
  root: HtmlElementNode,
  predicate: (el: HtmlElementNode) => boolean,
): HtmlElementNode | null {
  const stack: HtmlElementNode[] = [
    ...root.children
      .filter((c): c is HtmlElementNode => c.kind === 'element')
      .reverse(),
  ];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (predicate(current)) {
      return current;
    }
    for (let idx = current.children.length - 1; idx >= 0; idx -= 1) {
      const child = current.children[idx];
      if (child.kind === 'element') {
        stack.push(child);
      }
    }
  }
  return null;
}

function isAnnotationElement(el: HtmlElementNode): boolean {
  if (el.tag === 'mark') {
    return true;
  }
  if (el.tag === 'span') {
    if (
      el.attrs['data-error-code'] !== undefined ||
      el.attrs['data-code'] !== undefined ||
      el.attrs['data-error'] !== undefined
    ) {
      return true;
    }
    return hasAnyClass(el, [
      'err',
      'error',
      'annotation',
      'inline-annotation',
      'mistake',
    ]);
  }
  return false;
}

interface RawExtractedAnnotation {
  id: string;
  start: number;
  end: number;
  errorCodeRaw: string;
  comment: string;
  suggestion: string;
}

function extractTextAndAnnotationsFromNode(node: HtmlElementNode): {
  text: string;
  rawAnnotations: RawExtractedAnnotation[];
} {
  let output = '';
  let pendingSpace = false;
  let pendingNewlines = 0;
  const rawAnnotations: RawExtractedAnnotation[] = [];
  let annotationCounter = 0;

  interface ActiveSpan {
    id: string;
    errorCodeRaw: string;
    comment: string;
    suggestion: string;
    start: number | null;
    end: number;
  }

  const activeSpans: ActiveSpan[] = [];

  const emitTextChunk = (chunk: string, preserveNewlines: boolean) => {
    for (let idx = 0; idx < chunk.length; idx += 1) {
      const ch = chunk[idx];
      if (ch === '\n' && preserveNewlines) {
        pendingSpace = false;
        if (output.length > 0) {
          pendingNewlines = Math.min(2, pendingNewlines + 1);
        }
        continue;
      }
      if (ch === '\r') {
        continue;
      }
      if (
        ch === ' ' ||
        ch === '\t' ||
        ch === '\f' ||
        ch === '\n' ||
        ch === '\u00a0'
      ) {
        if (output.length > 0 && pendingNewlines === 0) {
          pendingSpace = true;
        }
        continue;
      }

      if (output.length > 0) {
        if (pendingNewlines > 0) {
          output += '\n'.repeat(pendingNewlines);
        } else if (pendingSpace) {
          output += ' ';
        }
      }
      pendingNewlines = 0;
      pendingSpace = false;

      const charStart = output.length;
      output += ch;
      const charEnd = output.length;

      for (const span of activeSpans) {
        if (span.start === null) {
          span.start = charStart;
        }
        span.end = charEnd;
      }
    }
  };

  const requestNewline = (count: number) => {
    if (output.length > 0) {
      pendingSpace = false;
      pendingNewlines = Math.min(2, Math.max(pendingNewlines, count));
    }
  };

  const walk = (
    current: HtmlElementNode,
    isRootContainer: boolean,
    inPre: boolean,
  ) => {
    const nextInPre = inPre || current.tag === 'pre';
    const isBlock = !isRootContainer && BLOCK_ELEMENTS.has(current.tag);
    if (isBlock) {
      requestNewline(current.tag === 'p' ? 2 : 1);
    }

    if (current.tag === 'br') {
      requestNewline(1);
      return;
    }

    let pushedSpan: ActiveSpan | null = null;
    if (!isRootContainer && isAnnotationElement(current)) {
      annotationCounter += 1;
      const rawId =
        current.attrs['data-annotation-id'] ||
        current.attrs['data-id'] ||
        current.attrs.id ||
        `ann-${annotationCounter}`;
      const errorCodeRaw =
        current.attrs['data-error-code'] ||
        current.attrs['data-code'] ||
        current.attrs['data-error'] ||
        current.attrs['data-type'] ||
        '';
      const commentRaw =
        current.attrs['data-comment'] ||
        current.attrs['data-note'] ||
        current.attrs['data-explanation'] ||
        current.attrs.title ||
        '';
      const suggestionRaw =
        current.attrs['data-suggestion'] ||
        current.attrs['data-fix'] ||
        current.attrs['data-correction'] ||
        '';

      pushedSpan = {
        id: sanitizeInlineField(rawId) || `ann-${annotationCounter}`,
        errorCodeRaw: sanitizeInlineField(errorCodeRaw),
        comment: sanitizeInlineField(commentRaw),
        suggestion: sanitizeInlineField(suggestionRaw),
        start: null,
        end: 0,
      };
      activeSpans.push(pushedSpan);
    }

    for (const child of current.children) {
      if (child.kind === 'text') {
        emitTextChunk(child.value, nextInPre);
      } else {
        walk(child, false, nextInPre);
      }
    }

    if (pushedSpan) {
      activeSpans.pop();
      if (pushedSpan.start !== null && pushedSpan.end > pushedSpan.start) {
        rawAnnotations.push({
          id: pushedSpan.id,
          start: pushedSpan.start,
          end: pushedSpan.end,
          errorCodeRaw: pushedSpan.errorCodeRaw,
          comment: pushedSpan.comment,
          suggestion: pushedSpan.suggestion,
        });
      }
    }

    if (isBlock) {
      requestNewline(current.tag === 'p' ? 2 : 1);
    }
  };

  walk(node, true, false);

  return { text: output, rawAnnotations };
}

/**
 * Strips all HTML tags, scripts, styles, and event handlers from arbitrary text/HTML input
 * and normalizes whitespace safely.
 */
export function stripHtmlToPlainText(input: string): string {
  if (!input) {
    return '';
  }
  const { root } = parseHtmlSafe(input);
  return extractTextAndAnnotationsFromNode(root).text.trim();
}

function sanitizeInlineField(input: string): string {
  if (!input) {
    return '';
  }
  return stripHtmlToPlainText(input).replace(/\s+/g, ' ').trim();
}

function removeDiacritics(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

function slugifyAscii(value: string): string {
  return removeDiacritics(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Canonicalizes legacy class codes (`CK1-51`, `CH35`/`CH-35`, `DH58A`, etc.).
 */
export function normalizeLegacyClassCode(raw: string): string {
  const cleaned = normalizeClassCode(raw).replace(/\s+/g, '-');
  if (/^CK1[-_]?51$/.test(cleaned)) {
    return 'CK1-51';
  }
  if (/^CH[-_]?35$/.test(cleaned)) {
    return 'CH-35';
  }
  if (/^DH[-_]?58A$/.test(cleaned)) {
    return 'DH58A';
  }
  return cleaned;
}

/**
 * Infers the canonical course slug from a class code.
 */
export function inferCourseSlugForClass(classCode: string): CourseSlug {
  const normalized = normalizeLegacyClassCode(classCode);
  if (normalized.startsWith('CK1')) {
    return 'ck1';
  }
  if (normalized.startsWith('CH') || normalized.startsWith('CK2')) {
    return 'ch';
  }
  if (
    normalized.startsWith('DH') ||
    normalized.startsWith('K84') ||
    normalized.startsWith('DUOC') ||
    normalized.startsWith('LIFE')
  ) {
    return 'life-pre';
  }
  if (normalized.startsWith('IELTS')) {
    return 'ielts';
  }
  return 'writing';
}

export function defaultClassNameForCode(classCode: string): string {
  const normalized = normalizeLegacyClassCode(classCode);
  switch (normalized) {
    case 'CK1-51':
      return 'CK1-51 · Tiếng Anh B1';
    case 'CH-35':
      return 'CH-35 · Tiếng Anh B2';
    case 'DH58A':
      return 'DH58A · Life Pre-Intermediate';
    default:
      return normalized;
  }
}

/**
 * Derives a deterministic, Better-Auth-valid username (e.g. `ck1_51_hv07`) from class code + student code.
 */
export function deriveLegacyUsername(
  classCode: string,
  studentCode: string,
): string {
  const normalizedClass = normalizeLegacyClassCode(classCode);
  const normalizedStudent = normalizeStudentCodeInClass(studentCode);

  const classPart = removeDiacritics(normalizedClass)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const studentPart = removeDiacritics(normalizedStudent)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  let combined = [classPart, studentPart].filter(Boolean).join('_');
  if (combined.length < 3) {
    combined = `stu_${combined || '001'}`;
  }
  if (combined.length > 30) {
    const hash = createHash('sha256')
      .update(combined)
      .digest('hex')
      .slice(0, 6);
    combined = `${combined.slice(0, 23).replace(/_+$/, '')}_${hash}`;
  }
  return combined;
}

export function deriveLegacyEmail(username: string): string {
  return `${username.trim().toLowerCase()}@${LEGACY_EMAIL_DOMAIN}`;
}

/**
 * Counts words cleanly across Unicode and Vietnamese diacritics.
 */
export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(/\s+/).filter(Boolean).length;
}

function normalizeErrorCode(raw: string): string {
  const key = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!key) {
    return '';
  }
  return ERROR_CODE_ALIASES[key] ?? key;
}

function resolveCriterionKey(
  rubric: RubricDefinition,
  rawKeyOrLabel: string,
): string | null {
  const normalized = removeDiacritics(rawKeyOrLabel)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (!normalized) {
    return null;
  }

  for (const criterion of rubric.criteria) {
    if (criterion.key === normalized) {
      return criterion.key;
    }
  }

  const rubricCode = rubric.code as RubricCode;
  const aliasMap = CRITERION_ALIASES[rubricCode];
  if (aliasMap && aliasMap[normalized]) {
    return aliasMap[normalized];
  }

  if (aliasMap) {
    const sortedAliases = Object.entries(aliasMap).sort(
      ([a], [b]) => b.length - a.length,
    );
    for (const [alias, canonicalKey] of sortedAliases) {
      if (alias.length >= 4 && normalized.includes(alias)) {
        return canonicalKey;
      }
    }
  }

  return null;
}

function parseLocaleNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) {
    return null;
  }
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) {
    return null;
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseScoreFraction(
  raw: string,
  allowEmbedded = false,
): { score: number | null; max: number | null } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { score: null, max: null };
  }
  const slashIdx = trimmed.indexOf('/');
  if (slashIdx !== -1 && !allowEmbedded) {
    return {
      score: parseLocaleNumber(trimmed.slice(0, slashIdx)),
      max: parseLocaleNumber(trimmed.slice(slashIdx + 1)),
    };
  }
  const direct = parseLocaleNumber(trimmed);
  if (direct !== null) {
    return { score: direct, max: null };
  }
  if (allowEmbedded) {
    const fractionMatch = trimmed.match(
      /(-?\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)/,
    );
    if (fractionMatch) {
      return {
        score: parseLocaleNumber(fractionMatch[1]),
        max: parseLocaleNumber(fractionMatch[2]),
      };
    }
    const numberMatch = trimmed.match(/(-?\d+(?:[.,]\d+)?)(?!\S)/);
    if (numberMatch) {
      return { score: parseLocaleNumber(numberMatch[1]), max: null };
    }
  }
  return { score: null, max: null };
}

function detectRubricCodeFromHints(
  hints: readonly string[],
): RubricCode | null {
  const joined = removeDiacritics(hints.join(' ')).toLowerCase();
  if (!joined.trim()) {
    return null;
  }

  if (
    joined.includes('vstep_task1') ||
    joined.includes('vstep-task1') ||
    joined.includes('vstep task 1') ||
    joined.includes('task 1') ||
    joined.includes('task1') ||
    joined.includes('letter') ||
    joined.includes('email') ||
    joined.includes('viet thu')
  ) {
    return 'vstep_task1';
  }
  if (
    joined.includes('sentence_upgrade') ||
    joined.includes('sentence-upgrade') ||
    joined.includes('sentence upgrade') ||
    joined.includes('nang cap cau') ||
    /\bsentence\b/.test(joined)
  ) {
    return 'sentence';
  }
  if (
    joined.includes('paragraph') ||
    joined.includes('doan van') ||
    joined.includes('8-slot')
  ) {
    return 'paragraph';
  }
  if (
    joined.includes('essay') ||
    joined.includes('task 2') ||
    joined.includes('bai luan')
  ) {
    return 'essay';
  }
  return null;
}

function detectClassCodeFromHints(hints: readonly string[]): string | null {
  const joined = hints.join(' ').toUpperCase();
  const ck1Match = joined.match(/\bCK1[-_\s]?51\b/);
  if (ck1Match) {
    return 'CK1-51';
  }
  const chMatch = joined.match(/\bCH[-_\s]?35\b/);
  if (chMatch) {
    return 'CH-35';
  }
  const dhMatch = joined.match(/\bDH[-_\s]?58A\b/);
  if (dhMatch) {
    return 'DH58A';
  }
  return null;
}

const ISO_DATE_PREFIX_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

export function parseOptionalIsoDate(raw: string | undefined): string | null {
  if (!raw || !raw.trim()) {
    return null;
  }
  const trimmed = raw.trim();
  const match = trimmed.match(ISO_DATE_PREFIX_REGEX);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  // Verify calendar validity (reject e.g. 2025-02-31 silent rollover)
  const calendarCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day
  ) {
    return null;
  }

  const normalizedIso =
    match[4] === undefined
      ? `${match[1]}-${match[2]}-${match[3]}T00:00:00.000Z`
      : trimmed.includes(' ')
        ? trimmed.replace(' ', 'T')
        : trimmed;
  const parsed = new Date(normalizedIso);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toISOString();
}

function buildFinalAnnotations(
  rawAnnotations: readonly RawExtractedAnnotation[],
  plainText: string,
  rubric: RubricDefinition,
  studentPath: string,
  errors: LegacyParseIssue[],
): InlineAnnotation[] {
  const seenIds = new Set<string>();
  const errorCodeMap = new Map(rubric.errorCodes.map((ec) => [ec.code, ec]));
  const built: InlineAnnotation[] = [];

  rawAnnotations.forEach((raw, idx) => {
    const code = normalizeErrorCode(raw.errorCodeRaw);
    if (!code) {
      errors.push({
        code: 'MISSING_ANNOTATION_ERROR_CODE',
        path: `${studentPath}.inlineAnnotations.${idx}.errorCode`,
        message: 'Inline annotation is missing an error code.',
      });
      return;
    }

    const rubricError = errorCodeMap.get(code);
    let id = raw.id || `ann-${idx + 1}`;
    while (seenIds.has(id)) {
      id = `${id}-${idx + 1}`;
    }
    seenIds.add(id);

    const quote = plainText.slice(raw.start, raw.end);
    if (!quote) {
      return;
    }

    const comment =
      raw.comment ||
      (raw.suggestion
        ? `Gợi ý sửa: ${raw.suggestion}`
        : rubricError?.labelVi || rubricError?.label || code);

    built.push({
      id,
      start: raw.start,
      end: raw.end,
      quote,
      errorCode: code,
      comment,
      suggestion: raw.suggestion,
    });
  });

  const validated = validateInlineAnnotations(built, {
    text: plainText,
    rubric,
  });

  if (!validated.ok) {
    for (const err of validated.errors) {
      errors.push({
        code: err.code,
        path: `${studentPath}.${err.path}`,
        message: err.message,
      });
    }
    return [];
  }

  return validated.inlineAnnotations;
}

const FORBIDDEN_RECORD_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

function readStringField(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function sanitizePlainTextPreservingNewlines(input: string): string {
  if (!input) {
    return '';
  }
  // If string looks like it contains HTML tags, strip them safely; otherwise preserve exact plain-text newlines
  if (/<[a-zA-Z!/]/.test(input)) {
    return stripHtmlToPlainText(input);
  }
  return stripNullAndControlChars(input).replace(/\r\n?/g, '\n').trim();
}

function parseJsonBatchStudents(
  payload: Record<string, unknown>,
  rubric: RubricDefinition,
  classCode: string,
  errors: LegacyParseIssue[],
): ParsedLegacyStudentEntry[] {
  const list = Array.isArray(payload.students)
    ? payload.students
    : Array.isArray(payload.results)
      ? payload.results
      : null;

  if (!list) {
    return [];
  }

  const entries: ParsedLegacyStudentEntry[] = [];
  const seenStudentCodes = new Set<string>();
  const seenUsernames = new Set<string>();

  list.forEach((item, index) => {
    const studentPath = `students.${index}`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push({
        code: 'INVALID_STUDENT_RECORD',
        path: studentPath,
        message: 'Student entry must be an object.',
      });
      return;
    }

    const record = item as Record<string, unknown>;
    const rawStudentCode =
      readStringField(record.studentCode) ||
      readStringField(record.student_code) ||
      readStringField(record.code);
    const studentCode = normalizeStudentCodeInClass(
      sanitizeInlineField(rawStudentCode),
    );

    if (!studentCode || !STUDENT_CODE_IN_CLASS_REGEX.test(studentCode)) {
      errors.push({
        code: 'INVALID_STUDENT_CODE',
        path: `${studentPath}.studentCode`,
        message: `Invalid or missing studentCode "${rawStudentCode}".`,
      });
      return;
    }

    if (seenStudentCodes.has(studentCode)) {
      errors.push({
        code: 'DUPLICATE_STUDENT_CODE',
        path: `${studentPath}.studentCode`,
        message: `Duplicate studentCode "${studentCode}" in legacy batch.`,
      });
      return;
    }
    seenStudentCodes.add(studentCode);

    const rawName =
      readStringField(record.fullName) ||
      readStringField(record.full_name) ||
      readStringField(record.name);
    const fullName = sanitizeInlineField(rawName);
    if (!fullName) {
      errors.push({
        code: 'MISSING_STUDENT_NAME',
        path: `${studentPath}.fullName`,
        message: `Missing student fullName for "${studentCode}".`,
      });
      return;
    }

    const username = deriveLegacyUsername(classCode, studentCode);
    if (!USERNAME_REGEX.test(username)) {
      errors.push({
        code: 'INVALID_USERNAME',
        path: `${studentPath}.username`,
        message: `Derived username "${username}" does not match username policy.`,
      });
      return;
    }
    if (seenUsernames.has(username)) {
      errors.push({
        code: 'DUPLICATE_USERNAME',
        path: `${studentPath}.username`,
        message: `Duplicate derived username "${username}" in legacy batch.`,
      });
      return;
    }
    seenUsernames.add(username);

    let plainText = '';
    let rawAnnotations: RawExtractedAnnotation[] = [];
    const sections: Record<string, string> = {};

    const addSection = (rawKey: string, rawVal: string) => {
      const cleanKey = sanitizeInlineField(rawKey);
      if (!cleanKey || FORBIDDEN_RECORD_KEYS.has(cleanKey)) {
        return;
      }
      const cleanVal = sanitizePlainTextPreservingNewlines(rawVal);
      if (cleanVal) {
        sections[cleanKey] = cleanVal;
      }
    };

    const htmlCandidate =
      typeof record.essayHtml === 'string'
        ? record.essayHtml
        : typeof record.annotatedHtml === 'string'
          ? record.annotatedHtml
          : typeof record.contentHtml === 'string'
            ? record.contentHtml
            : null;

    if (htmlCandidate !== null) {
      const { root } = parseHtmlSafe(htmlCandidate);
      const extracted = extractTextAndAnnotationsFromNode(root);
      plainText = extracted.text;
      rawAnnotations = extracted.rawAnnotations;
    } else if (typeof record.content === 'string') {
      plainText = sanitizePlainTextPreservingNewlines(record.content);
    } else if (
      record.content &&
      typeof record.content === 'object' &&
      !Array.isArray(record.content)
    ) {
      const contentObj = record.content as Record<string, unknown>;
      if (typeof contentObj.text === 'string') {
        plainText = sanitizePlainTextPreservingNewlines(contentObj.text);
      }
      if (
        contentObj.sections &&
        typeof contentObj.sections === 'object' &&
        !Array.isArray(contentObj.sections)
      ) {
        for (const [k, v] of Object.entries(
          contentObj.sections as Record<string, unknown>,
        )) {
          if (typeof v === 'string') {
            addSection(k, v);
          }
        }
      }
    }

    if (
      record.sections &&
      typeof record.sections === 'object' &&
      !Array.isArray(record.sections)
    ) {
      for (const [k, v] of Object.entries(
        record.sections as Record<string, unknown>,
      )) {
        if (typeof v === 'string') {
          addSection(k, v);
        }
      }
    }

    if (!plainText && Object.keys(sections).length > 0) {
      plainText = Object.values(sections).filter(Boolean).join('\n');
    }

    if (!plainText) {
      errors.push({
        code: 'MISSING_SUBMISSION_CONTENT',
        path: `${studentPath}.content`,
        message: `Missing submission text for "${studentCode}".`,
      });
      return;
    }

    let inlineAnnotations: InlineAnnotation[] = [];
    if (rawAnnotations.length > 0) {
      inlineAnnotations = buildFinalAnnotations(
        rawAnnotations,
        plainText,
        rubric,
        studentPath,
        errors,
      );
    } else if (
      Array.isArray(record.inlineAnnotations) ||
      Array.isArray(record.inline_annotations)
    ) {
      const rawList = Array.isArray(record.inlineAnnotations)
        ? record.inlineAnnotations
        : (record.inline_annotations as unknown[]);
      const sanitizedAnns = rawList.map((ann, annIdx) => {
        if (!ann || typeof ann !== 'object' || Array.isArray(ann)) {
          return ann;
        }
        const a = ann as Record<string, unknown>;
        return {
          id: sanitizeInlineField(readStringField(a.id) || `ann-${annIdx + 1}`),
          start: a.start,
          end: a.end,
          quote: typeof a.quote === 'string' ? a.quote : '',
          errorCode: normalizeErrorCode(
            readStringField(a.errorCode) || readStringField(a.error_code),
          ),
          comment: sanitizeInlineField(readStringField(a.comment)),
          suggestion: sanitizeInlineField(readStringField(a.suggestion)),
        };
      });
      const validated = validateInlineAnnotations(sanitizedAnns, {
        text: plainText,
        rubric,
      });
      if (!validated.ok) {
        for (const err of validated.errors) {
          errors.push({
            code: err.code,
            path: `${studentPath}.${err.path}`,
            message: err.message,
          });
        }
      } else {
        inlineAnnotations = validated.inlineAnnotations;
      }
    }

    const criteriaRaw =
      record.criteriaScores ?? record.criteria_scores ?? record.scores;
    const mappedCriteria: CriterionScore[] = [];

    if (Array.isArray(criteriaRaw)) {
      for (const c of criteriaRaw) {
        if (!c || typeof c !== 'object' || Array.isArray(c)) continue;
        const cr = c as Record<string, unknown>;
        const keyCandidate =
          readStringField(cr.key) || readStringField(cr.label);
        const resolvedKey = resolveCriterionKey(rubric, keyCandidate);
        const rubricCriterion = rubric.criteria.find(
          (rc) => rc.key === resolvedKey,
        );
        const scoreVal =
          typeof cr.score === 'number'
            ? cr.score
            : parseLocaleNumber(readStringField(cr.score));
        const maxVal =
          typeof cr.max === 'number'
            ? cr.max
            : typeof cr.max === 'string'
              ? parseLocaleNumber(cr.max)
              : (rubricCriterion?.max ?? null);

        mappedCriteria.push({
          key: resolvedKey ?? sanitizeInlineField(keyCandidate),
          label:
            sanitizeInlineField(readStringField(cr.label)) ||
            rubricCriterion?.label ||
            keyCandidate,
          score: scoreVal ?? Number.NaN,
          max: maxVal ?? Number.NaN,
          comment: sanitizeInlineField(readStringField(cr.comment)),
        });
      }
    } else if (criteriaRaw && typeof criteriaRaw === 'object') {
      for (const [k, v] of Object.entries(
        criteriaRaw as Record<string, unknown>,
      )) {
        const resolvedKey = resolveCriterionKey(rubric, k);
        const rubricCriterion = rubric.criteria.find(
          (rc) => rc.key === resolvedKey,
        );
        const scoreVal =
          typeof v === 'number' ? v : parseLocaleNumber(readStringField(v));
        mappedCriteria.push({
          key: resolvedKey ?? sanitizeInlineField(k),
          label: rubricCriterion?.label ?? sanitizeInlineField(k),
          score: scoreVal ?? Number.NaN,
          max: rubricCriterion?.max ?? Number.NaN,
          comment: '',
        });
      }
    }

    const criteriaCheck = validateCriteriaScores(rubric, mappedCriteria);
    if (!criteriaCheck.ok) {
      for (const err of criteriaCheck.errors) {
        errors.push({
          code: err.code,
          path: `${studentPath}.${err.path}`,
          message: err.message,
        });
      }
      return;
    }

    const content: SubmissionContent = {
      text: plainText,
      ...(Object.keys(sections).length > 0 ? { sections } : {}),
    };

    const modelRewrite = sanitizePlainTextPreservingNewlines(
      readStringField(record.modelRewrite) ||
        readStringField(record.model_rewrite),
    );
    const overallFeedback = sanitizePlainTextPreservingNewlines(
      readStringField(record.overallFeedback) ||
        readStringField(record.overall_feedback) ||
        readStringField(record.feedback),
    );

    entries.push({
      studentCode,
      fullName,
      username,
      email: deriveLegacyEmail(username),
      content,
      wordCount: countWords(plainText),
      criteriaScores: criteriaCheck.criteriaScores,
      totalScore: criteriaCheck.totalScore,
      maxScore: criteriaCheck.maxScore,
      inlineAnnotations,
      modelRewrite,
      overallFeedback,
    });
  });

  return entries;
}

function extractHtmlStudentContent(card: HtmlElementNode): {
  text: string;
  rawAnnotations: RawExtractedAnnotation[];
  sections: Record<string, string>;
} {
  const sections: Record<string, string> = {};

  // Check for explicit Sentence Upgrade stages or VSTEP Task 1 parts (top-level only to avoid nested duplication)
  const allStageNodes = findElements(
    card,
    (el) =>
      el.attrs['data-stage'] !== undefined ||
      el.attrs['data-part'] !== undefined ||
      hasClass(el, 'sentence-stage'),
  );
  const stageNodes = allStageNodes.filter(
    (node) =>
      !allStageNodes.some(
        (other) => other !== node && containsNode(other, node),
      ),
  );

  for (const stageNode of stageNodes) {
    const stageKey = sanitizeInlineField(
      stageNode.attrs['data-stage'] ||
        stageNode.attrs['data-part'] ||
        stageNode.attrs['data-label'] ||
        '',
    );
    if (stageKey && !FORBIDDEN_RECORD_KEYS.has(stageKey)) {
      const stageText =
        extractTextAndAnnotationsFromNode(stageNode).text.trim();
      if (stageText) {
        sections[stageKey] = stageText;
      }
    }
  }

  // Primary essay/submission container (carries inline annotations)
  const essayContainer = findFirstElement(
    card,
    (el) =>
      el.attrs['data-field'] === 'essay' ||
      el.attrs['data-field'] === 'content' ||
      el.attrs['data-field'] === 'submission' ||
      hasAnyClass(el, [
        'essay-content',
        'student-essay',
        'submission-content',
        'letter-content',
        'upgraded-sentence',
      ]),
  );

  if (essayContainer) {
    const extracted = extractTextAndAnnotationsFromNode(essayContainer);
    return {
      text: extracted.text,
      rawAnnotations: extracted.rawAnnotations,
      sections,
    };
  }

  // Fallback for multi-stage Sentence Upgrade or VSTEP letter without single wrapper
  if (stageNodes.length > 0) {
    let combinedText = '';
    const combinedAnnotations: RawExtractedAnnotation[] = [];
    for (const stageNode of stageNodes) {
      const extracted = extractTextAndAnnotationsFromNode(stageNode);
      if (!extracted.text) continue;
      const offset = combinedText.length > 0 ? combinedText.length + 1 : 0;
      if (combinedText.length > 0) {
        combinedText += '\n';
      }
      combinedText += extracted.text;
      for (const ann of extracted.rawAnnotations) {
        combinedAnnotations.push({
          ...ann,
          start: ann.start + offset,
          end: ann.end + offset,
        });
      }
    }
    return {
      text: combinedText,
      rawAnnotations: combinedAnnotations,
      sections,
    };
  }

  return { text: '', rawAnnotations: [], sections };
}

function extractHtmlCriteriaScores(
  card: HtmlElementNode,
  rubric: RubricDefinition,
): CriterionScore[] {
  const criterionNodes = findElements(
    card,
    (el) =>
      el.attrs['data-criterion'] !== undefined ||
      el.attrs['data-criterion-key'] !== undefined ||
      hasClass(el, 'criterion-row'),
  );

  const mapped: CriterionScore[] = [];

  for (const node of criterionNodes) {
    const rawKey =
      node.attrs['data-criterion'] ||
      node.attrs['data-criterion-key'] ||
      extractTextFromFirstMatching(node, (el) =>
        hasAnyClass(el, ['criterion-label', 'criterion-name']),
      );

    const resolvedKey = resolveCriterionKey(rubric, rawKey);
    const rubricCriterion = rubric.criteria.find(
      (rc) => rc.key === resolvedKey,
    );

    let score: number | null = null;
    let max: number | null = null;

    if (node.attrs['data-score'] !== undefined) {
      score = parseLocaleNumber(node.attrs['data-score']);
    }
    if (node.attrs['data-max'] !== undefined) {
      max = parseLocaleNumber(node.attrs['data-max']);
    }

    if (score === null) {
      const scoreText = extractTextFromFirstMatching(node, (el) =>
        hasAnyClass(el, ['criterion-score', 'score-value']),
      );
      const parsed = scoreText
        ? parseScoreFraction(scoreText, false)
        : parseScoreFraction(
            extractTextAndAnnotationsFromNode(node).text,
            true,
          );
      score = parsed.score;
      if (max === null && parsed.max !== null) {
        max = parsed.max;
      }
    }

    const comment =
      sanitizeInlineField(node.attrs['data-comment'] ?? '') ||
      extractTextFromFirstMatching(node, (el) =>
        hasAnyClass(el, ['criterion-comment', 'criterion-note']),
      );

    const label =
      sanitizeInlineField(node.attrs['data-label'] ?? '') ||
      extractTextFromFirstMatching(node, (el) =>
        hasAnyClass(el, ['criterion-label', 'criterion-name']),
      ) ||
      rubricCriterion?.label ||
      sanitizeInlineField(rawKey);

    mapped.push({
      key: resolvedKey ?? sanitizeInlineField(rawKey),
      label,
      score: score ?? Number.NaN,
      max: max ?? rubricCriterion?.max ?? Number.NaN,
      comment,
    });
  }

  return mapped;
}

function extractTextFromFirstMatching(
  root: HtmlElementNode,
  predicate: (el: HtmlElementNode) => boolean,
): string {
  const found = findFirstElement(root, predicate);
  if (!found) {
    return '';
  }
  return extractTextAndAnnotationsFromNode(found).text.trim();
}

function parseHtmlCardStudents(
  root: HtmlElementNode,
  rubric: RubricDefinition,
  classCode: string,
  errors: LegacyParseIssue[],
): ParsedLegacyStudentEntry[] {
  const cards = findElements(
    root,
    (el) =>
      el.attrs['data-student-code'] !== undefined ||
      hasAnyClass(el, ['student-result', 'student-card', 'result-card']),
  );

  // Filter out nested containers if an outer element matched and inner elements also matched
  const topLevelCards = cards.filter(
    (card) =>
      !cards.some((other) => other !== card && containsNode(other, card)),
  );

  const entries: ParsedLegacyStudentEntry[] = [];
  const seenStudentCodes = new Set<string>();
  const seenUsernames = new Set<string>();

  topLevelCards.forEach((card, index) => {
    const studentPath = `students.${index}`;

    const rawStudentCode =
      card.attrs['data-student-code'] ||
      extractTextFromFirstMatching(
        card,
        (el) =>
          el.attrs['data-field'] === 'student-code' ||
          hasClass(el, 'student-code'),
      );

    const studentCode = normalizeStudentCodeInClass(
      sanitizeInlineField(rawStudentCode),
    );

    if (!studentCode || !STUDENT_CODE_IN_CLASS_REGEX.test(studentCode)) {
      errors.push({
        code: 'INVALID_STUDENT_CODE',
        path: `${studentPath}.studentCode`,
        message: `Invalid or missing studentCode "${rawStudentCode}".`,
      });
      return;
    }

    if (seenStudentCodes.has(studentCode)) {
      errors.push({
        code: 'DUPLICATE_STUDENT_CODE',
        path: `${studentPath}.studentCode`,
        message: `Duplicate studentCode "${studentCode}" in legacy batch.`,
      });
      return;
    }
    seenStudentCodes.add(studentCode);

    const rawFullName =
      sanitizeInlineField(card.attrs['data-student-name'] ?? '') ||
      sanitizeInlineField(
        extractTextFromFirstMatching(
          card,
          (el) =>
            el.attrs['data-field'] === 'student-name' ||
            hasClass(el, 'student-name'),
        ),
      ) ||
      sanitizeInlineField(
        extractTextFromFirstMatching(
          card,
          (el) => el.tag === 'h2' || el.tag === 'h3',
        ),
      );

    const fullName = rawFullName;
    if (!fullName) {
      errors.push({
        code: 'MISSING_STUDENT_NAME',
        path: `${studentPath}.fullName`,
        message: `Missing student fullName for "${studentCode}".`,
      });
      return;
    }

    const username = deriveLegacyUsername(classCode, studentCode);
    if (!USERNAME_REGEX.test(username)) {
      errors.push({
        code: 'INVALID_USERNAME',
        path: `${studentPath}.username`,
        message: `Derived username "${username}" does not match username policy.`,
      });
      return;
    }
    if (seenUsernames.has(username)) {
      errors.push({
        code: 'DUPLICATE_USERNAME',
        path: `${studentPath}.username`,
        message: `Duplicate derived username "${username}" in legacy batch.`,
      });
      return;
    }
    seenUsernames.add(username);

    const extractedContent = extractHtmlStudentContent(card);
    if (!extractedContent.text) {
      errors.push({
        code: 'MISSING_SUBMISSION_CONTENT',
        path: `${studentPath}.content`,
        message: `Missing submission text for "${studentCode}".`,
      });
      return;
    }

    const inlineAnnotations = buildFinalAnnotations(
      extractedContent.rawAnnotations,
      extractedContent.text,
      rubric,
      studentPath,
      errors,
    );

    const mappedCriteria = extractHtmlCriteriaScores(card, rubric);
    const criteriaCheck = validateCriteriaScores(rubric, mappedCriteria);
    if (!criteriaCheck.ok) {
      for (const err of criteriaCheck.errors) {
        errors.push({
          code: err.code,
          path: `${studentPath}.${err.path}`,
          message: err.message,
        });
      }
      return;
    }

    const modelRewrite = extractTextFromFirstMatching(
      card,
      (el) =>
        el.attrs['data-field'] === 'model-rewrite' ||
        hasAnyClass(el, ['model-rewrite', 'rewrite-content']),
    );

    const overallFeedback = extractTextFromFirstMatching(
      card,
      (el) =>
        el.attrs['data-field'] === 'overall-feedback' ||
        hasAnyClass(el, ['overall-feedback', 'teacher-feedback']),
    );

    const content: SubmissionContent = {
      text: extractedContent.text,
      ...(Object.keys(extractedContent.sections).length > 0
        ? { sections: extractedContent.sections }
        : {}),
    };

    entries.push({
      studentCode,
      fullName,
      username,
      email: deriveLegacyEmail(username),
      content,
      wordCount: countWords(extractedContent.text),
      criteriaScores: criteriaCheck.criteriaScores,
      totalScore: roundScore(criteriaCheck.totalScore, 2),
      maxScore: roundScore(criteriaCheck.maxScore, 2),
      inlineAnnotations,
      modelRewrite,
      overallFeedback,
    });
  });

  return entries;
}

function containsNode(
  ancestor: HtmlElementNode,
  target: HtmlElementNode,
): boolean {
  for (const child of ancestor.children) {
    if (child.kind !== 'element') continue;
    if (child === target || containsNode(child, target)) {
      return true;
    }
  }
  return false;
}

function getMetaMap(root: HtmlElementNode): Record<string, string> {
  const metas: Record<string, string> = {};
  const metaNodes = findElements(root, (el) => el.tag === 'meta');
  for (const meta of metaNodes) {
    const name = (meta.attrs.name ?? '').trim().toLowerCase();
    const content = (meta.attrs.content ?? '').trim();
    if (name && content) {
      metas[name] = sanitizeInlineField(content);
    }
  }
  return metas;
}

/**
 * Safely parses a legacy static HTML marking result portal (`Paragraph`, `Sentence Upgrade`, or `VSTEP Task 1`)
 * into normalized, rubric-validated batch + student records.
 */
export function parseLegacyResultHtml(
  html: string,
  options: LegacyParseOptions = {},
): LegacyParseResult {
  if (typeof html !== 'string' || !html.trim()) {
    return {
      ok: false,
      errors: [
        {
          code: 'EMPTY_HTML',
          path: 'html',
          message: 'Legacy HTML input must be a non-empty string.',
        },
      ],
    };
  }

  const byteLength = Buffer.byteLength(html, 'utf8');
  if (byteLength > MAX_LEGACY_HTML_BYTES) {
    return {
      ok: false,
      errors: [
        {
          code: 'HTML_TOO_LARGE',
          path: 'html',
          message: `Legacy HTML input exceeds maximum size of ${MAX_LEGACY_HTML_BYTES} bytes.`,
        },
      ],
    };
  }

  const { root, jsonScripts } = parseHtmlSafe(html);
  const errors: LegacyParseIssue[] = [];
  const meta = getMetaMap(root);

  // Check for embedded structured JSON payload
  let jsonPayload: Record<string, unknown> | null = null;
  for (const script of jsonScripts) {
    const trimmed = script.raw.replace(/^\uFEFF/, '').trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (
        parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        (Array.isArray((parsed as Record<string, unknown>).students) ||
          Array.isArray((parsed as Record<string, unknown>).results))
      ) {
        jsonPayload = parsed as Record<string, unknown>;
        break;
      }
    } catch {
      errors.push({
        code: 'INVALID_EMBEDDED_JSON',
        path: 'script.application/json',
        message:
          'Embedded <script type="application/json"> payload is not valid JSON.',
      });
      return { ok: false, errors };
    }
  }

  const rootContainer =
    findFirstElement(
      root,
      (el) =>
        el.attrs['data-legacy-ref'] !== undefined ||
        el.attrs['data-class-code'] !== undefined ||
        el.attrs['data-rubric-code'] !== undefined,
    ) ??
    findFirstElement(root, (el) => el.tag === 'main') ??
    findFirstElement(root, (el) => el.tag === 'body') ??
    root;

  const titleFromDom =
    extractTextFromFirstMatching(root, (el) => el.tag === 'h1') ||
    extractTextFromFirstMatching(root, (el) => el.tag === 'title');

  const rawTitle =
    options.title ||
    (typeof jsonPayload?.title === 'string'
      ? sanitizeInlineField(jsonPayload.title)
      : '') ||
    meta['batch-title'] ||
    titleFromDom;
  const title = sanitizeInlineField(rawTitle);

  const fileStem = options.fileName
    ? options.fileName.replace(/\.[^.]+$/, '')
    : '';

  const rawLegacyRef =
    options.legacyRef ||
    (typeof jsonPayload?.legacyRef === 'string'
      ? jsonPayload.legacyRef
      : typeof jsonPayload?.legacy_ref === 'string'
        ? jsonPayload.legacy_ref
        : '') ||
    meta['legacy-ref'] ||
    rootContainer.attrs['data-legacy-ref'] ||
    fileStem ||
    title;

  const legacyRef = slugifyAscii(sanitizeInlineField(rawLegacyRef));
  if (!legacyRef) {
    errors.push({
      code: 'MISSING_LEGACY_REF',
      path: 'legacyRef',
      message: 'Could not determine a valid legacyRef slug for this batch.',
    });
  }

  const rawClassCode =
    options.classCode ||
    (typeof jsonPayload?.classCode === 'string'
      ? jsonPayload.classCode
      : typeof jsonPayload?.class_code === 'string'
        ? jsonPayload.class_code
        : '') ||
    meta['class-code'] ||
    rootContainer.attrs['data-class-code'] ||
    detectClassCodeFromHints([title, fileStem, legacyRef]) ||
    '';

  const classCode = rawClassCode
    ? normalizeLegacyClassCode(sanitizeInlineField(rawClassCode))
    : '';
  if (!classCode || !CLASS_CODE_REGEX.test(classCode)) {
    errors.push({
      code: 'INVALID_CLASS_CODE',
      path: 'classCode',
      message: `Invalid or missing classCode "${rawClassCode}".`,
    });
  }

  const rawCourseSlug =
    options.courseSlug ||
    (typeof jsonPayload?.courseSlug === 'string'
      ? jsonPayload.courseSlug
      : typeof jsonPayload?.course_slug === 'string'
        ? jsonPayload.course_slug
        : '') ||
    meta['course-slug'] ||
    rootContainer.attrs['data-course-slug'] ||
    (classCode ? inferCourseSlugForClass(classCode) : '');

  const normalizedCourseSlug = sanitizeInlineField(rawCourseSlug).toLowerCase();
  if (!isValidCourseSlug(normalizedCourseSlug)) {
    errors.push({
      code: 'INVALID_COURSE_SLUG',
      path: 'courseSlug',
      message: `Invalid courseSlug "${rawCourseSlug}".`,
    });
  }

  const rawRubricHint =
    options.rubricCode ||
    (typeof jsonPayload?.rubricCode === 'string'
      ? jsonPayload.rubricCode
      : typeof jsonPayload?.rubric_code === 'string'
        ? jsonPayload.rubric_code
        : '') ||
    meta['rubric-code'] ||
    rootContainer.attrs['data-rubric-code'] ||
    rootContainer.attrs['data-result-type'] ||
    '';

  const normalizedRubricHint = sanitizeInlineField(rawRubricHint)
    .toLowerCase()
    .replace(/-/g, '_');

  const rubricCode: RubricCode | null = isValidRubricCode(normalizedRubricHint)
    ? normalizedRubricHint
    : detectRubricCodeFromHints([
        rawRubricHint,
        options.moduleType ?? '',
        title,
        fileStem,
        legacyRef,
      ]);

  const rubric = rubricCode ? getCanonicalRubricByCode(rubricCode) : undefined;
  if (!rubricCode || !rubric) {
    errors.push({
      code: 'UNKNOWN_RUBRIC_CODE',
      path: 'rubricCode',
      message: `Could not resolve a canonical rubricCode from "${rawRubricHint || title || fileStem}".`,
    });
  }

  if (!title) {
    errors.push({
      code: 'MISSING_TITLE',
      path: 'title',
      message: 'Could not determine assignment title from HTML or options.',
    });
  }

  if (
    errors.length > 0 ||
    !rubric ||
    !rubricCode ||
    !isValidCourseSlug(normalizedCourseSlug)
  ) {
    return { ok: false, errors };
  }

  const moduleType: LegacyModuleType =
    options.moduleType && isValidRubricCode(options.moduleType)
      ? options.moduleType
      : rubricCode;

  const prompt = sanitizeInlineField(
    (typeof jsonPayload?.prompt === 'string' ? jsonPayload.prompt : '') ||
      meta['assignment-prompt'] ||
      extractTextFromFirstMatching(
        root,
        (el) =>
          el.attrs['data-prompt'] !== undefined ||
          el.attrs['data-field'] === 'prompt' ||
          hasClass(el, 'prompt-text'),
      ),
  );

  const term = sanitizeInlineField(
    options.term ||
      (typeof jsonPayload?.term === 'string' ? jsonPayload.term : '') ||
      meta.term ||
      rootContainer.attrs['data-term'] ||
      '',
  );

  const className =
    sanitizeInlineField(options.className ?? '') ||
    sanitizeInlineField(
      readStringField(jsonPayload?.className) ||
        readStringField(jsonPayload?.class_name),
    ) ||
    sanitizeInlineField(meta['class-name'] ?? '') ||
    defaultClassNameForCode(classCode);

  const timeEl = findFirstElement(
    root,
    (el) => el.tag === 'time' && Boolean(el.attrs.datetime),
  );
  const rawBatchDate =
    options.batchDate ||
    (typeof jsonPayload?.batchDate === 'string'
      ? jsonPayload.batchDate
      : typeof jsonPayload?.batch_date === 'string'
        ? jsonPayload.batch_date
        : '') ||
    meta['batch-date'] ||
    rootContainer.attrs['data-batch-date'] ||
    timeEl?.attrs.datetime;

  const batchDate = parseOptionalIsoDate(rawBatchDate);
  if (rawBatchDate && !batchDate) {
    errors.push({
      code: 'INVALID_BATCH_DATE',
      path: 'batchDate',
      message: `Invalid batchDate "${rawBatchDate}".`,
    });
  }

  const status = options.status ?? 'closed';

  const students = jsonPayload
    ? parseJsonBatchStudents(jsonPayload, rubric, classCode, errors)
    : parseHtmlCardStudents(root, rubric, classCode, errors);

  if (students.length === 0 && errors.length === 0) {
    errors.push({
      code: 'NO_STUDENTS_FOUND',
      path: 'students',
      message: 'No student result entries found in legacy HTML.',
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    batch: {
      legacyRef,
      classCode,
      className,
      courseSlug: normalizedCourseSlug,
      rubricCode,
      moduleType,
      title,
      prompt,
      term,
      status,
      batchDate,
      students,
    },
  };
}
