import type { Chapter, ReviewComment } from '../types/studio';

export const mockChapters: Chapter[] = [
  { id: 'copyright', title: 'Copyright & dedication', section: 'front-matter', wordCount: 184, status: 'Ready' },
  { id: 'chapter-1', title: 'The first spark', section: 'body', wordCount: 1248, status: 'In review' },
  { id: 'chapter-2', title: 'A different direction', section: 'body', wordCount: 986, status: 'Draft' },
  { id: 'chapter-3', title: 'What remains', section: 'body', wordCount: 1102, status: 'Draft' },
  { id: 'about-author', title: 'About the author', section: 'back-matter', wordCount: 312, status: 'Draft' },
];

export const mockComments: ReviewComment[] = [
  {
    id: 'comment-1',
    author: 'Maya Okafor',
    initials: 'MO',
    location: 'The first spark · paragraph 3',
    body: 'Could we make this transition a little more concrete for the reader?',
    timestamp: '12 min ago',
    resolved: false,
  },
  {
    id: 'comment-2',
    author: 'You',
    initials: 'YO',
    location: 'The first spark · paragraph 1',
    body: 'Keep this opening line—it gives the chapter the right sense of momentum.',
    timestamp: 'Yesterday',
    resolved: true,
  },
];
