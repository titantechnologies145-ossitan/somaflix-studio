import { useMemo, useState, type FormEvent } from 'react';
import type { Chapter, ChapterSnapshot, ReviewComment, ReviewPanel } from '../types/studio';
import { DevicePreview } from './DevicePreview';

interface ReviewSidebarProps {
  chapter: Chapter;
  panel: ReviewPanel;
  comments: ReviewComment[];
  onPanelChange: (panel: ReviewPanel) => void;
  onCollapse: () => void;
  onAddComment: (chapterId: string, body: string) => Promise<void>;
  onResolveComment: (commentId: string, resolved: boolean) => Promise<void>;
  snapshots: ChapterSnapshot[];
  onSaveSnapshot: (label: string) => Promise<void>;
  onRestoreSnapshot: (snapshot: ChapterSnapshot) => Promise<void>;
}

export function ReviewSidebar({ chapter, panel, comments, onPanelChange, onCollapse, onAddComment, onResolveComment, snapshots, onSaveSnapshot, onRestoreSnapshot }: ReviewSidebarProps) {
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
  const visibleComments = useMemo(
    () => commentScope === 'all' ? comments : comments.filter((comment) => comment.chapterId === chapter.id),
    [chapter.id, commentScope, comments],
  );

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

  return (
    <aside className="studio-review-sidebar" aria-label="Review and preview">
      <div className="review-sidebar-heading">
        <div><span className="studio-overline">Workspace</span><h2>Review &amp; preview</h2></div>
        <button className="studio-icon-button" onClick={onCollapse} type="button" aria-label="Collapse sidebar">→</button>
      </div>
      <div className="review-tabs" role="tablist">
        <button className={panel === 'comments' ? 'active' : ''} onClick={() => onPanelChange('comments')} type="button">Comments <span>{visibleComments.filter((comment) => !comment.resolved).length}</span></button>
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
          <section className="snapshot-panel" aria-label="Chapter snapshots">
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
        </div>
      ) : (
        <DevicePreview chapter={chapter} compact />
      )}
    </aside>
  );
}
