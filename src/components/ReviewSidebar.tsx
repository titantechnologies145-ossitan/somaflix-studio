import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { BetaFeedback, BetaLink, Chapter, ChapterSnapshot, PublishMetadata, ReviewComment, ReviewPanel, StoryNote, StoryNoteCategory } from '../types/studio';
import type { BetaLinkInput } from '../lib/studioPersistence';
import { StyleChecksPanel } from './StyleChecksPanel';
import { PublishMetadataPanel } from './PublishMetadataPanel';
import { BetaLinksPanel } from './BetaLinksPanel';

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
  onDeleteComment: (commentId: string) => Promise<void>;
  onReportComment: (comment: ReviewComment, reason: string, details: string) => Promise<'admin' | 'queued' | 'local'>;
  snapshots: ChapterSnapshot[];
  onSaveSnapshot: (label: string) => Promise<void>;
  onRestoreSnapshot: (snapshot: ChapterSnapshot) => Promise<void>;
  onDeleteSnapshot: (snapshot: ChapterSnapshot) => Promise<void>;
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

export function ReviewSidebar({ chapter, chapters, bookTitle, bookAuthor, language, panel, comments, onPanelChange, onCollapse, onAddComment, onResolveComment, onDeleteComment, onReportComment, snapshots, onSaveSnapshot, onRestoreSnapshot, onDeleteSnapshot, notes, onCreateNote, onUpdateNote, onDeleteNote, onSelectChapter, publishMetadata, onPublishMetadataChange, betaLinks, betaFeedback, onCreateBetaLink, onDeactivateBetaLink, onDeleteBetaLink }: ReviewSidebarProps) {
  const [commentScope, setCommentScope] = useState<'chapter' | 'all'>('chapter');
  const [isAddingComment, setIsAddingComment] = useState(false);
  const [commentDraft, setCommentDraft] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [busyCommentId, setBusyCommentId] = useState<string | null>(null);
  const [commentMenuId, setCommentMenuId] = useState<string | null>(null);
  const [reportingCommentId, setReportingCommentId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('Spam or unrelated content');
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportStatus, setReportStatus] = useState<{ commentId: string; message: string } | null>(null);
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [snapshotBusy, setSnapshotBusy] = useState(false);
  const [restoringSnapshotId, setRestoringSnapshotId] = useState<string | null>(null);
  const [deletingSnapshotId, setDeletingSnapshotId] = useState<string | null>(null);
  const [snapshotError, setSnapshotError] = useState<string | null>(null);
  const [readerLinkMessage, setReaderLinkMessage] = useState('');
  const [noteCategory, setNoteCategory] = useState<StoryNoteCategory | 'all'>('all');
  const [noteSearch, setNoteSearch] = useState('');
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<{ category: StoryNoteCategory; title: string; body: string }>({ category: 'character', title: '', body: '' });
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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
  const readerLink = publishMetadata.readerSlug.trim()
    ? `https://somaflix.co.ke/books/${encodeURIComponent(publishMetadata.readerSlug.trim())}`
    : '';

  useEffect(() => {
    if (!commentMenuId) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && !target.closest(`[data-comment-menu="${commentMenuId}"]`)) setCommentMenuId(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setCommentMenuId(null);
    };
    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [commentMenuId]);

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

  const deleteComment = async (comment: ReviewComment) => {
    if (!window.confirm('Delete this comment permanently?')) return;
    setBusyCommentId(comment.id);
    setCommentError(null);
    setCommentMenuId(null);
    try {
      await onDeleteComment(comment.id);
      if (reportingCommentId === comment.id) setReportingCommentId(null);
    } catch (error) {
      setCommentError(error instanceof Error ? error.message : 'Could not delete this comment.');
    } finally {
      setBusyCommentId(null);
    }
  };

  const submitCommentReport = async (event: FormEvent<HTMLFormElement>, comment: ReviewComment) => {
    event.preventDefault();
    setReportBusy(true);
    setCommentError(null);
    try {
      const destination = await onReportComment(comment, reportReason, reportDetails);
      setReportStatus({
        commentId: comment.id,
        message: destination === 'admin'
          ? 'Report recorded for admin review.'
          : destination === 'queued'
            ? 'Report saved offline and will sync when you are online.'
            : 'Report saved in this browser. It has not been sent to an admin.',
      });
      setReportingCommentId(null);
      setReportDetails('');
    } catch (error) {
      setCommentError(error instanceof Error ? error.message : 'Could not report this comment.');
    } finally {
      setReportBusy(false);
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

  const deleteSnapshot = async (snapshot: ChapterSnapshot) => {
    if (!window.confirm(`Delete the snapshot “${snapshot.label}”? This cannot be undone.`)) return;
    setDeletingSnapshotId(snapshot.id);
    setSnapshotError(null);
    try {
      await onDeleteSnapshot(snapshot);
    } catch (error) {
      setSnapshotError(error instanceof Error ? error.message : 'Could not delete this snapshot.');
    } finally {
      setDeletingSnapshotId(null);
    }
  };

  const copyReaderLink = async () => {
    if (!readerLink) {
      setReaderLinkMessage('Add a reader slug in Publish first.');
      onPanelChange('publish');
      return;
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(readerLink);
      } else {
        const input = document.createElement('textarea');
        input.value = readerLink;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.append(input);
        input.select();
        const copied = document.execCommand('copy');
        input.remove();
        if (!copied) throw new Error('Clipboard access is unavailable.');
      }
      setReaderLinkMessage('Reader link copied.');
    } catch {
      setReaderLinkMessage('Could not copy the link. Check clipboard permissions.');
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
    <aside className="studio-review-sidebar" aria-label="Inspector">
      <div className="review-sidebar-heading">
        <h2 className="studio-overline">Inspector</h2>
        <button className="studio-icon-button review-collapse-button" onClick={onCollapse} type="button" aria-label="Collapse inspector" aria-expanded="true" title="Collapse Inspector"><svg aria-hidden="true" viewBox="0 0 20 20"><path d="M8.2 4.8 13.4 10l-5.2 5.2M13 10H5" /></svg></button>
        <button className="mobile-inspector-back" onClick={onCollapse} type="button" aria-label="Back to editor">← <span>Inspector</span></button>
        <div className="mobile-inspector-menu-wrap">
          <button className="mobile-inspector-more" onClick={() => setMobileMenuOpen((open) => !open)} type="button" aria-label="Inspector options" aria-expanded={mobileMenuOpen}>···</button>
          {mobileMenuOpen && <div className="mobile-inspector-menu" role="menu">
            <button role="menuitem" type="button" onClick={() => { onPanelChange('publish'); setMobileMenuOpen(false); }}>Publish settings</button>
            <button role="menuitem" type="button" onClick={() => { onPanelChange('beta'); setMobileMenuOpen(false); }}>Reader feedback</button>
          </div>}
        </div>
      </div>
      <div className="review-tabs" role="tablist" aria-label="Inspector sections">
        <button role="tab" aria-selected={panel === 'comments'} className={panel === 'comments' ? 'active' : ''} onClick={() => onPanelChange('comments')} type="button"><span className="review-tab-label">Comments</span><span className="review-tab-count">{visibleComments.filter((comment) => !comment.resolved).length}</span></button>
        <button role="tab" aria-selected={panel === 'story-bible'} className={panel === 'story-bible' ? 'active' : ''} onClick={() => onPanelChange('story-bible')} type="button"><span className="review-tab-label">Story Bible</span><span className="review-tab-count">{notes.length}</span></button>
        <button role="tab" aria-selected={panel === 'snapshots'} className={panel === 'snapshots' ? 'active' : ''} onClick={() => onPanelChange('snapshots')} type="button"><span className="review-tab-label">Snapshots</span><span className="review-tab-count">{snapshots.length}</span></button>
        <button role="tab" aria-selected={panel === 'checks'} className={panel === 'checks' ? 'active' : ''} onClick={() => onPanelChange('checks')} type="button"><span className="review-tab-label">Checks</span></button>
        <button role="tab" aria-selected={panel === 'publish'} className={panel === 'publish' ? 'active' : ''} onClick={() => onPanelChange('publish')} type="button"><span className="review-tab-label">Publish</span></button>
        <button role="tab" aria-selected={panel === 'beta'} className={panel === 'beta' ? 'active' : ''} onClick={() => onPanelChange('beta')} type="button"><span className="review-tab-label">Reader feedback</span><span className="review-tab-count">{betaFeedback.length}</span></button>
      </div>
      <div className="review-reader-link-row">
        <button className="review-reader-link-button" onClick={() => void copyReaderLink()} type="button" aria-label={readerLink ? 'Copy Somaflix reader link' : 'Add a reader link in Publish'} title={readerLink ? 'Copy Somaflix reader link' : 'Add a reader link in Publish'}>
          <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M8.3 11.7 11.7 8.3M6.4 13.6l-1.1 1.1a3 3 0 0 1-4.2-4.2l3.1-3.1a3 3 0 0 1 4.2 0m5.2 5.2a3 3 0 0 0 4.2 0l3.1-3.1a3 3 0 0 0-4.2-4.2l-1.1 1.1" transform="translate(1 1) scale(.9)" /></svg>
          <span>{readerLink ? 'Copy reader link' : 'Reader link'}</span>
          <span className="reader-link-arrow" aria-hidden="true">↗</span>
        </button>
        {readerLinkMessage && <span className="reader-link-message" role="status">{readerLinkMessage}</span>}
      </div>
      {panel === 'comments' ? (
        <div className="comment-list">
          <div className="review-filter-row"><span>Comments</span></div>
          <div className="comment-scope-toggle" role="group" aria-label="Comment scope">
            <button className={commentScope === 'chapter' ? 'active' : ''} onClick={() => setCommentScope('chapter')} type="button">This chapter</button>
            <button className={commentScope === 'all' ? 'active' : ''} onClick={() => setCommentScope('all')} type="button">All chapters</button>
          </div>
          {visibleComments.length ? visibleComments.map((comment) => (
            <article className={`review-comment ${comment.resolved ? 'resolved' : ''}`} key={comment.id}>
              <div className="comment-author"><span className="comment-avatar">{comment.initials}</span><div><strong>{comment.author}</strong><small>{comment.timestamp}</small></div><div className="comment-menu-wrap" data-comment-menu={comment.id}><button className="comment-more-button" aria-label={`More actions for comment by ${comment.author}`} aria-expanded={commentMenuId === comment.id} onClick={() => setCommentMenuId((current) => current === comment.id ? null : comment.id)} title="Comment actions" type="button"><svg aria-hidden="true" viewBox="0 0 20 20"><circle cx="10" cy="4" r="1.5" /><circle cx="10" cy="10" r="1.5" /><circle cx="10" cy="16" r="1.5" /></svg></button>{commentMenuId === comment.id && <div className="comment-actions-menu" role="menu"><button onClick={() => { setReportingCommentId(comment.id); setReportReason('Spam or unrelated content'); setReportDetails(''); setReportStatus(null); setCommentMenuId(null); }} role="menuitem" type="button">Report comment</button><button className="danger" disabled={busyCommentId === comment.id} onClick={() => void deleteComment(comment)} role="menuitem" type="button">Delete comment</button></div>}</div></div>
              <span className="comment-location">{comment.location}</span>
              <p>{comment.body}</p>
              <div className="comment-actions">{comment.resolved ? <span className="resolved-label">✓ Resolved</span> : <span /> }<button disabled={busyCommentId === comment.id} onClick={() => toggleResolved(comment.id, !comment.resolved)} type="button">{busyCommentId === comment.id ? 'Saving...' : comment.resolved ? 'Reopen' : 'Resolve'}</button></div>
              {reportingCommentId === comment.id && <form className="comment-report-form" onSubmit={(event) => void submitCommentReport(event, comment)}><label>Reason<select onChange={(event) => setReportReason(event.currentTarget.value)} value={reportReason}><option>Spam or unrelated content</option><option>Harassment or abuse</option><option>Privacy or safety concern</option><option>Other</option></select></label><label>Details (optional)<textarea onChange={(event) => setReportDetails(event.currentTarget.value)} placeholder="Add context for the admin review" value={reportDetails} /></label><div><button disabled={reportBusy} onClick={() => setReportingCommentId(null)} type="button">Cancel</button><button disabled={reportBusy} type="submit">{reportBusy ? 'Sending…' : 'Send report'}</button></div></form>}
              {reportStatus?.commentId === comment.id && <p className="comment-report-status" role="status">{reportStatus.message}</p>}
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
              <div className="snapshot-row-actions"><button disabled={restoringSnapshotId === snapshot.id || deletingSnapshotId === snapshot.id} onClick={() => void restoreSnapshot(snapshot)} type="button">{restoringSnapshotId === snapshot.id ? 'Restoring…' : 'Restore'}</button><button className="snapshot-delete-button" disabled={restoringSnapshotId === snapshot.id || deletingSnapshotId === snapshot.id} onClick={() => void deleteSnapshot(snapshot)} type="button" aria-label={`Delete snapshot ${snapshot.label}`} title="Delete snapshot">{deletingSnapshotId === snapshot.id ? 'Deleting…' : 'Delete'}</button></div>
            </article>
          )) : <p className="empty-comments">No snapshots for this chapter yet.</p>}
        </section>
      ) : panel === 'checks' ? (
        <StyleChecksPanel chapter={chapter} chapters={chapters} bookTitle={bookTitle} bookAuthor={bookAuthor} language={language} onSelectChapter={onSelectChapter} />
      ) : panel === 'publish' ? (
        <PublishMetadataPanel bookTitle={bookTitle} author={bookAuthor} metadata={publishMetadata} onChange={onPublishMetadataChange} />
      ) : panel === 'beta' ? (
        <BetaLinksPanel chapters={chapters} links={betaLinks} feedback={betaFeedback} onCreate={onCreateBetaLink} onDeactivate={onDeactivateBetaLink} onDelete={onDeleteBetaLink} />
      ) : (
        null
      )}
    </aside>
  );
}
