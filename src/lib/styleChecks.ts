import type { JSONContent } from '@tiptap/core';
import type { Chapter } from '../types/studio';
import { countDocumentWords } from '../editor/document';

export type StyleFlagKind = 'sentence' | 'repetition' | 'passive' | 'adverb';

export interface StyleFlag {
  kind: StyleFlagKind;
  message: string;
  detail?: string;
}

export interface WordFrequency {
  word: string;
  count: number;
}

export interface StyleCheckResult {
  wordCount: number;
  readingTimeMinutes: number;
  sentenceCount: number;
  averageSentenceLength: number;
  dialogueRatio: number;
  longSentenceCount: number;
  passiveVoiceCount: number;
  adverbCount: number;
  topWords: WordFrequency[];
  flags: StyleFlag[];
}

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'but', 'by', 'for', 'from',
  'had', 'has', 'have', 'he', 'her', 'his', 'i', 'if', 'in', 'into', 'is', 'it',
  'its', 'me', 'my', 'of', 'on', 'or', 'our', 'she', 'so', 'that', 'the', 'their',
  'them', 'then', 'there', 'they', 'this', 'to', 'was', 'we', 'were', 'what',
  'when', 'which', 'who', 'will', 'with', 'you', 'your',
]);

const WORD_PATTERN = /[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu;
const PASSIVE_PATTERN = /\b(?:am|is|are|was|were|be|been|being|get|gets|got|has been|have been|had been)\s+\w+(?:ed|en)\b/gi;

function textFromNode(node: JSONContent): string {
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  if (node.type === 'imageFigure') {
    const caption = typeof node.attrs?.caption === 'string' ? node.attrs.caption : '';
    return caption ? `${caption}\n` : '';
  }
  const text = (node.content ?? []).map(textFromNode).join('');
  return node.type === 'doc' || node.type === 'paragraph' || node.type === 'heading'
    || node.type === 'blockquote' || node.type === 'listItem' ? `${text}\n` : text;
}

function wordsIn(value: string) {
  return value.match(WORD_PATTERN) ?? [];
}

function sentencesIn(value: string) {
  return value
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function dialogueWordCount(value: string) {
  return Array.from(value.matchAll(/["“][^"”\n]+["”]/g))
    .reduce((total, match) => total + wordsIn(match[0]).length, 0);
}

function frequencyTable(words: string[]) {
  const counts = new Map<string, number>();
  words.forEach((word) => {
    const normalized = word.toLocaleLowerCase();
    if (!STOPWORDS.has(normalized) && normalized.length > 2) counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
  });
  return [...counts.entries()]
    .map(([word, count]) => ({ word, count }))
    .filter((entry) => entry.count > 1)
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
    .slice(0, 8);
}

function repeatedWordFlags(words: string[]): StyleFlag[] {
  const flags: StyleFlag[] = [];
  const lastSeen = new Map<string, number>();
  words.forEach((rawWord, index) => {
    const word = rawWord.toLocaleLowerCase();
    const previousIndex = lastSeen.get(word);
    if (previousIndex !== undefined) {
      const distance = index - previousIndex;
      if (distance <= 3) {
        flags.push({ kind: 'repetition', message: `“${rawWord}” repeats within a few words.`, detail: 'Consider removing one instance or varying the phrasing.' });
      } else if (distance <= 8 && flags.filter((flag) => flag.kind === 'repetition').length < 6) {
        flags.push({ kind: 'repetition', message: `“${rawWord}” appears twice in a short span.`, detail: 'Check whether the repetition is intentional.' });
      }
    }
    lastSeen.set(word, index);
  });
  return flags.slice(0, 8);
}

export function runStyleChecks(chapters: Chapter[]): StyleCheckResult {
  const documents = chapters.map((chapter) => chapter.content);
  const text = documents.map(textFromNode).join('\n');
  const words = wordsIn(text);
  const sentences = sentencesIn(text);
  const sentenceLengths = sentences.map((sentence) => wordsIn(sentence).length).filter((count) => count > 0);
  const longSentenceCount = sentenceLengths.filter((count) => count > 35).length;
  const averageSentenceLength = sentenceLengths.length
    ? Number((sentenceLengths.reduce((total, count) => total + count, 0) / sentenceLengths.length).toFixed(1))
    : 0;
  const dialogueWords = dialogueWordCount(text);
  const dialogueRatio = words.length ? Number(((dialogueWords / words.length) * 100).toFixed(1)) : 0;
  const passiveVoiceCount = (text.match(PASSIVE_PATTERN) ?? []).length;
  const adverbCount = words.filter((word) => /ly$/i.test(word)).length;
  const flags: StyleFlag[] = [
    ...repeatedWordFlags(words),
    ...(longSentenceCount ? [{ kind: 'sentence' as const, message: `${longSentenceCount} sentence${longSentenceCount === 1 ? '' : 's'} exceed 35 words.`, detail: 'Long sentences can be harder to follow; consider a natural break.' }] : []),
    ...(passiveVoiceCount ? [{ kind: 'passive' as const, message: `${passiveVoiceCount} possible passive-voice phrase${passiveVoiceCount === 1 ? '' : 's'} found.`, detail: 'Review these phrases and use active voice where it improves clarity.' }] : []),
    ...(words.length >= 20 && adverbCount / words.length > 0.05 ? [{ kind: 'adverb' as const, message: `${adverbCount} adverb${adverbCount === 1 ? '' : 's'} ending in “-ly” found.`, detail: 'Check whether each adverb adds meaning or can be replaced by a stronger verb.' }] : []),
  ];

  return {
    wordCount: documents.reduce((total, document) => total + countDocumentWords(document), 0),
    readingTimeMinutes: Math.max(1, Math.ceil(words.length / 200)),
    sentenceCount: sentenceLengths.length,
    averageSentenceLength,
    dialogueRatio,
    longSentenceCount,
    passiveVoiceCount,
    adverbCount,
    topWords: frequencyTable(words),
    flags,
  };
}
