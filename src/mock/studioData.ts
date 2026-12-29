import type { Chapter, ReviewComment } from '../types/studio';
import { countDocumentWords, createChapterDocument } from '../editor/document';

const chapterDocuments = {
  copyright: createChapterDocument(
    'Copyright & dedication',
    [
      'For the curious minds who keep asking better questions.',
      'May every page make room for a new beginning.',
    ],
    'FRONT MATTER',
  ),
  chapter1: createChapterDocument(
    'The first spark',
    [
      'Every meaningful story starts quietly. Before the world notices, there is only an idea and the courage to follow it.',
      'That first spark is easy to dismiss. It is also where everything begins.',
    ],
  ),
  chapter2: createChapterDocument(
    'A different direction',
    [
      'The plan changed on an ordinary afternoon, when a small observation opened a door no one had noticed before.',
      'Changing direction did not mean abandoning the journey. It meant listening closely enough to find the route that fit.',
    ],
    'CHAPTER TWO',
  ),
  chapter3: createChapterDocument(
    'What remains',
    [
      'After the noise fades, the important things are usually quieter than expected.',
      'What remains is not a perfect record of the past, but the meaning we choose to carry forward.',
    ],
    'CHAPTER THREE',
  ),
  aboutAuthor: createChapterDocument(
    'About the author',
    [
      'SomaFlix authors write to make complex ideas feel close, human, and worth returning to.',
      'This short note will become the author biography when the manuscript is ready to publish.',
    ],
    'BACK MATTER',
  ),
};

export const mockChapters: Chapter[] = [
  { id: 'copyright', title: 'Copyright & dedication', section: 'front-matter', content: chapterDocuments.copyright, wordCount: countDocumentWords(chapterDocuments.copyright), status: 'under_review' },
  { id: 'chapter-1', title: 'The first spark', section: 'body', content: chapterDocuments.chapter1, wordCount: countDocumentWords(chapterDocuments.chapter1), status: 'under_review' },
  { id: 'chapter-2', title: 'A different direction', section: 'body', content: chapterDocuments.chapter2, wordCount: countDocumentWords(chapterDocuments.chapter2), status: 'draft' },
  { id: 'chapter-3', title: 'What remains', section: 'body', content: chapterDocuments.chapter3, wordCount: countDocumentWords(chapterDocuments.chapter3), status: 'draft' },
  { id: 'about-author', title: 'About the author', section: 'back-matter', content: chapterDocuments.aboutAuthor, wordCount: countDocumentWords(chapterDocuments.aboutAuthor), status: 'draft' },
];

export const mockComments: ReviewComment[] = [
  {
    id: 'comment-1',
    chapterId: 'chapter-1',
    author: 'Maya Okafor',
    initials: 'MO',
    location: 'The first spark · paragraph 3',
    body: 'Could we make this transition a little more concrete for the reader?',
    timestamp: '12 min ago',
    resolved: false,
  },
  {
    id: 'comment-2',
    chapterId: 'chapter-1',
    author: 'You',
    initials: 'YO',
    location: 'The first spark · paragraph 1',
    body: 'Keep this opening line—it gives the chapter the right sense of momentum.',
    timestamp: 'Yesterday',
    resolved: true,
  },
];
