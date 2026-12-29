import { useMemo, useState, type FormEvent } from 'react';
import type { Chapter, ReviewComment, ReviewPanel } from '../types/studio';
import { DevicePreview } from './DevicePreview';

interface ReviewSidebarProps {
  chapter: Chapter;
  panel: ReviewPanel;
  comments: ReviewComment[];
  onPanelChange: (panel: ReviewPanel) => void;
  onCollapse: () => void;
  onAddComment: (chapterId: string, body: string) => Promise<void>;
  onResolveComment: (commentId: string, resolved: boolean) => Promise<void>;
}

export function ReviewSidebar({ chapter, panel, comments, onPanelChange, onCollapse, onAddComment, onResolveComment }: ReviewSidebarProps) {
  const [commentScope, setCommentScope] = useState<'chapter' | 'all'>('chapter');
  const [isAddingComment, setIsAddingComment] = useState(false);
  const [commentDraft, setCommentDraft] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [busyCommentId, setBusyCommentId] = useState<string | null>(null);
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
        </div>
      ) : (
        <DevicePreview chapter={chapter} compact />
      )}
    </aside>
  );
}
