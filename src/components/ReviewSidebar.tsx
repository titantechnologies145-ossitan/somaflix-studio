import { useMemo, useState, type FormEvent } from 'react';
import type { BetaFeedback, BetaLink, Chapter, ChapterSnapshot, PublishMetadata, ReviewComment, ReviewPanel, StoryNote, StoryNoteCategory } from '../types/studio';
import type { BetaLinkInput } from '../lib/studioPersistence';
import { DevicePreview } from './DevicePreview';
import { StyleChecksPanel } from './StyleChecksPanel';
import { PublishMetadataPanel } from './PublishMetadataPanel';

interface ReviewSidebarProps {
  chapter: Chapter;
  chapters: Chapter[];
  bookTitle: string;
  bookAuthor: string;
  language: string;
  panel: ReviewPanel;
  comments: ReviewComment[];
  onPanelChange: (panel: ReviewPanel) => void;
  onCollapse: () => void;
  onAddComment: (chapterId: string, body: string) => Promise<void>;
  onResolveComment: (commentId: string, resolved: boolean) => Promise<void>;
  snapshots: ChapterSnapshot[];
  onSaveSnapshot: (label: string) => Promise<void>;
  onRestoreSnapshot: (snapshot: ChapterSnapshot) => Promise<void>;
  notes: StoryNote[];
  onCreateNote: (input: Pick<StoryNote, 'category' | 'title' | 'body'>) => Promise<void>;
  onUpdateNote: (note: StoryNote) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onSelectChapter: (chapterId: string) => void;
  publishMetadata: PublishMetadata;
  onPublishMetadataChange: (metadata: PublishMetadata) => void;
  betaLinks: BetaLink[];
  betaFeedback: BetaFeedback[];
  onCreateBetaLink: (input: BetaLinkInput) => Promise<void>;
  onDeactivateBetaLink: (link: BetaLink) => Promise<void>;
  onDeleteBetaLink: (link: BetaLink) => Promise<void>;
}

const NOTE_CATEGORIES: Array<{ value: StoryNoteCategory | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'character', label: 'Characters' },
  { value: 'location', label: 'Locations' },
  { value: 'timeline', label: 'Timeline' },
  { value: 'research', label: 'Research' },
];

const NOTE_CATEGORY_LABELS: Record<StoryNoteCategory, string> = {
  character: 'Character',
  location: 'Location',
  timeline: 'Timeline',
  research: 'Research',
};

export function ReviewSidebar({ chapter, chapters, bookTitle, bookAuthor, language, panel, comments, onPanelChange, onCollapse, onAddComment, onResolveComment, snapshots, onSaveSnapshot, onRestoreSnapshot, notes, onCreateNote, onUpdateNote, onDeleteNote, onSelectChapter, publishMetadata, onPublishMetadataChange, betaLinks, betaFeedback, onCreateBetaLink, onDeactivateBetaLink, onDeleteBetaLink }: ReviewSidebarProps) {
  const [commentScope, setCommentScope] = useState<'chapter' | 'all'>('chapter');
  const [isAddingComment, setIsAddingComment] = useState(false);
  const [commentDraft, setCommentDraft] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [busyCommentId, setBusyCommentId] = useState<string | null>(null);
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [snapshotBusy, setSnapshotBusy] = useState(false);
  const [restoringSnapshotId, setRestoringSnapshotId] = useState<string | null>(null);
  const [snapshotError, setSnapshotError] = useState<string | null>(null);
  const [noteCategory, setNoteCategory] = useState<StoryNoteCategory | 'all'>('all');
  const [noteSearch, setNoteSearch] = useState('');
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<{ category: StoryNoteCategory; title: string; body: string }>({ category: 'character', title: '', body: '' });
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const visibleComments = useMemo(
    () => commentScope === 'all' ? comments : comments.filter((comment) => comment.chapterId === chapter.id),
    [chapter.id, commentScope, comments],
  );
  const visibleNotes = useMemo(() => {
    const query = noteSearch.trim().toLowerCase();
    return notes.filter((note) => {
      const matchesCategory = noteCategory === 'all' || note.category === noteCategory;
      const matchesSearch = !query || `${note.title} ${note.body}`.toLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [noteCategory, noteSearch, notes]);

  const submitComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = commentDraft.trim();
    if (!body) return;
    setCommentBusy(true);
    setCommentError(null);
    try {
      await onAddComment(chapter.id, body);
      setCommentDraft('');
      setIsAddingComment(false);
    } catch (error) {
      setCommentError(error instanceof Error ? error.message : 'Could not add this comment.');
    } finally {
      setCommentBusy(false);
    }
  };

  const toggleResolved = async (commentId: string, resolved: boolean) => {
    setBusyCommentId(commentId);
    setCommentError(null);
    try {
      await onResolveComment(commentId, resolved);
    } catch (error) {
      setCommentError(error instanceof Error ? error.message : 'Could not update this comment.');
    } finally {
      setBusyCommentId(null);
    }
  };

  const saveSnapshot = async () => {
    setSnapshotBusy(true);
    setSnapshotError(null);
    try {
      await onSaveSnapshot(snapshotLabel);
      setSnapshotLabel('');
    } catch (error) {
      setSnapshotError(error instanceof Error ? error.message : 'Could not save this snapshot.');
    } finally {
      setSnapshotBusy(false);
    }
  };

  const restoreSnapshot = async (snapshot: ChapterSnapshot) => {
    setRestoringSnapshotId(snapshot.id);
    setSnapshotError(null);
    try {
      await onRestoreSnapshot(snapshot);
    } catch (error) {
      setSnapshotError(error instanceof Error ? error.message : 'Could not restore this snapshot.');
    } finally {
      setRestoringSnapshotId(null);
    }
  };

  const openNewNote = () => {
    setEditingNoteId(null);
    setNoteDraft({ category: noteCategory === 'all' ? 'character' : noteCategory, title: '', body: '' });
    setNoteError(null);
    setIsEditingNote(true);
  };

  const openNote = (note: StoryNote) => {
    setEditingNoteId(note.id);
    setNoteDraft({ category: note.category, title: note.title, body: note.body });
    setNoteError(null);
    setIsEditingNote(true);
  };

  const submitNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!noteDraft.title.trim()) {
      setNoteError('Add a title before saving this note.');
      return;
    }
    setNoteBusy(true);
    setNoteError(null);
    try {
      const input = { category: noteDraft.category, title: noteDraft.title.trim(), body: noteDraft.body };
      if (editingNoteId) {
        const existing = notes.find((note) => note.id === editingNoteId);
        if (existing) await onUpdateNote({ ...existing, ...input });
      } else {
        await onCreateNote(input);
      }
      setIsEditingNote(false);
      setEditingNoteId(null);
      setNoteDraft({ category: 'character', title: '', body: '' });
    } catch (error) {
      setNoteError(error instanceof Error ? error.message : 'Could not save this note.');
    } finally {
      setNoteBusy(false);
    }
  };

  const deleteNote = async (noteId: string) => {
    setNoteBusy(true);
    setNoteError(null);
    try {
      await onDeleteNote(noteId);
      if (editingNoteId === noteId) setIsEditingNote(false);
    } catch (error) {
      setNoteError(error instanceof Error ? error.message : 'Could not delete this note.');
    } finally {
      setNoteBusy(false);
    }
  };

  return (
    <aside className="studio-review-sidebar" aria-label="Review and preview">
      <div className="review-sidebar-heading">
        <div><span className="studio-overline">Workspace</span><h2>Review &amp; preview</h2></div>
        <button className="studio-icon-button" onClick={onCollapse} type="button" aria-label="Collapse sidebar">→</button>
      </div>
      <div className="review-tabs" role="tablist">
        <button className={panel === 'comments' ? 'active' : ''} onClick={() => onPanelChange('comments')} type="button">Comments <span>{visibleComments.filter((comment) => !comment.resolved).length}</span></button>
        <button className={panel === 'story-bible' ? 'active' : ''} onClick={() => onPanelChange('story-bible')} type="button">Story Bible <span>{notes.length}</span></button>
        <button className={panel === 'snapshots' ? 'active' : ''} onClick={() => onPanelChange('snapshots')} type="button">Snapshots <span>{snapshots.length}</span></button>
        <button className={panel === 'checks' ? 'active' : ''} onClick={() => onPanelChange('checks')} type="button">Checks</button>
        <button className={panel === 'publish' ? 'active' : ''} onClick={() => onPanelChange('publish')} type="button">Publish</button>
        <button className={panel === 'preview' ? 'active' : ''} onClick={() => onPanelChange('preview')} type="button">Device preview</button>
      </div>
      {panel === 'comments' ? (
        <div className="comment-list">
          <div className="review-filter-row"><span>Open comments</span><button type="button">Filter⌄</button></div>
          <div className="comment-scope-toggle" role="group" aria-label="Comment scope">
            <button className={commentScope === 'chapter' ? 'active' : ''} onClick={() => setCommentScope('chapter')} type="button">This chapter</button>
            <button className={commentScope === 'all' ? 'active' : ''} onClick={() => setCommentScope('all')} type="button">All chapters</button>
          </div>
          {visibleComments.length ? visibleComments.map((comment) => (
            <article className={`review-comment ${comment.resolved ? 'resolved' : ''}`} key={comment.id}>
              <div className="comment-author"><span className="comment-avatar">{comment.initials}</span><div><strong>{comment.author}</strong><small>{comment.timestamp}</small></div><button type="button">•••</button></div>
              <span className="comment-location">{comment.location}</span>
              <p>{comment.body}</p>
              <div className="comment-actions">{comment.resolved ? <span className="resolved-label">✓ Resolved</span> : <button type="button">Reply</button>}<button disabled={busyCommentId === comment.id} onClick={() => toggleResolved(comment.id, !comment.resolved)} type="button">{busyCommentId === comment.id ? 'Saving...' : comment.resolved ? 'Reopen' : 'Resolve'}</button></div>
            </article>
          )) : <p className="empty-comments">No comments in this chapter yet.</p>}
          {commentError && <p className="comment-error" role="alert">{commentError}</p>}
          {isAddingComment ? (
            <form className="comment-composer" onSubmit={submitComment}>
              <textarea aria-label="New comment" autoFocus onChange={(event) => setCommentDraft(event.currentTarget.value)} placeholder="Leave a note for this chapter..." value={commentDraft} />
              <div><button onClick={() => { setIsAddingComment(false); setCommentDraft(''); }} type="button">Cancel</button><button disabled={commentBusy || !commentDraft.trim()} type="submit">{commentBusy ? 'Saving...' : 'Add comment'}</button></div>
            </form>
          ) : (
            <button className="add-comment-button" onClick={() => { setCommentError(null); setIsAddingComment(true); }} type="button">＋ Add comment</button>
          )}
        </div>
      ) : panel === 'story-bible' ? (
        <div className="story-bible-panel">
          <div className="story-note-toolbar">
            <div><span className="studio-overline">World building</span><strong>Story Bible</strong></div>
            <button className="story-note-add" onClick={openNewNote} type="button">＋ Note</button>
          </div>
          <input className="story-note-search" aria-label="Search story notes" onChange={(event) => setNoteSearch(event.currentTarget.value)} placeholder="Search notes..." value={noteSearch} />
          <div className="story-note-filters" role="group" aria-label="Story note category">
            {NOTE_CATEGORIES.map((category) => <button className={noteCategory === category.value ? 'active' : ''} key={category.value} onClick={() => setNoteCategory(category.value)} type="button">{category.label}</button>)}
          </div>
          {isEditingNote && (
            <form className="story-note-editor" onSubmit={submitNote}>
              <select aria-label="Note category" onChange={(event) => setNoteDraft((current) => ({ ...current, category: event.currentTarget.value as StoryNoteCategory }))} value={noteDraft.category}>
                {NOTE_CATEGORIES.filter((category) => category.value !== 'all').map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
              </select>
              <input aria-label="Note title" autoFocus onChange={(event) => setNoteDraft((current) => ({ ...current, title: event.currentTarget.value }))} placeholder="Note title" value={noteDraft.title} />
              <textarea aria-label="Note details" onChange={(event) => setNoteDraft((current) => ({ ...current, body: event.currentTarget.value }))} placeholder="Characters, places, timelines, research..." value={noteDraft.body} />
              {noteError && <p className="comment-error" role="alert">{noteError}</p>}
              <div className="story-note-editor-actions"><button onClick={() => setIsEditingNote(false)} type="button">Cancel</button><button disabled={noteBusy || !noteDraft.title.trim()} type="submit">{noteBusy ? 'Saving...' : 'Save note'}</button></div>
            </form>
          )}
          {visibleNotes.length ? visibleNotes.map((note) => (
            <article className="story-note-card" key={note.id}>
              <div className="story-note-card-heading"><span className="story-note-category">{NOTE_CATEGORY_LABELS[note.category]}</span><div className="story-note-actions"><button onClick={() => openNote(note)} type="button">Edit</button><button disabled={noteBusy} onClick={() => void deleteNote(note.id)} type="button">Delete</button></div></div>
              <strong>{note.title}</strong>
              {note.body && <p>{note.body}</p>}
              <small>Updated {new Date(note.updatedAt).toLocaleDateString()}</small>
            </article>
          )) : <p className="empty-comments">No story notes match this filter.</p>}
        </div>
      ) : panel === 'snapshots' ? (
        <section className="snapshot-panel snapshot-panel-page" aria-label="Chapter snapshots">
          <div className="snapshot-heading"><div><span className="studio-overline">Version history</span><strong>Snapshots</strong></div><span>{snapshots.length}</span></div>
          <div className="snapshot-composer">
            <input aria-label="Snapshot label" onChange={(event) => setSnapshotLabel(event.currentTarget.value)} placeholder="Optional label" value={snapshotLabel} />
            <button disabled={snapshotBusy} onClick={() => void saveSnapshot()} type="button">{snapshotBusy ? 'Saving...' : 'Save snapshot'}</button>
          </div>
          {snapshotError && <p className="comment-error" role="alert">{snapshotError}</p>}
          {snapshots.length ? snapshots.map((snapshot) => (
            <article className="snapshot-row" key={snapshot.id}>
              <div><strong>{snapshot.label}</strong><small>{new Date(snapshot.createdAt).toLocaleString()} · {snapshot.wordCount.toLocaleString()} words</small></div>
              <button disabled={restoringSnapshotId === snapshot.id} onClick={() => void restoreSnapshot(snapshot)} type="button">{restoringSnapshotId === snapshot.id ? 'Restoring...' : 'Restore'}</button>
            </article>
          )) : <p className="empty-comments">No snapshots for this chapter yet.</p>}
        </section>
      ) : panel === 'checks' ? (
        <StyleChecksPanel chapter={chapter} chapters={chapters} bookTitle={bookTitle} bookAuthor={bookAuthor} language={language} onSelectChapter={onSelectChapter} />
      ) : panel === 'publish' ? (
        <PublishMetadataPanel bookTitle={bookTitle} author={bookAuthor} metadata={publishMetadata} onChange={onPublishMetadataChange} chapters={chapters} betaLinks={betaLinks} betaFeedback={betaFeedback} onCreateBetaLink={onCreateBetaLink} onDeactivateBetaLink={onDeactivateBetaLink} onDeleteBetaLink={onDeleteBetaLink} />
      ) : (
        <DevicePreview chapter={chapter} compact />
      )}
    </aside>
  );
}
