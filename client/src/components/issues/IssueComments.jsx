import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pencil, Send, Trash2, X } from 'lucide-react';
import { Button, ErrorState, Spinner } from '../common/Primitives.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../common/Toast.jsx';
import { getApiErrorMessage } from '../../services/api.js';
import {
  addIssueComment,
  deleteIssueComment,
  getIssueComments,
  updateIssueComment,
} from '../../services/commentService.js';
import { initials } from '../../utils/format.js';

function CommentItem({ comment, currentUserId, onEdit, onDelete, deleting }) {
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState(comment.message);
  const isAuthor = (comment.author?._id || comment.author?.id) === currentUserId;

  function submitEdit(event) {
    event.preventDefault();
    const trimmed = message.trim();
    if (!trimmed || trimmed.length > 5000) return;
    onEdit(comment._id, trimmed, () => setEditing(false));
  }

  return (
    <article className="flex gap-3 border-b border-slate-100 py-4 last:border-0">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-800">
        {initials(comment.author?.name)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-medium">{comment.author?.name || 'Team member'}</span>
          <time className="text-xs text-muted">{new Date(comment.createdAt).toLocaleString()}</time>
          {comment.updatedAt !== comment.createdAt && <span className="text-xs text-muted">(edited)</span>}
        </div>
        {editing ? (
          <form className="mt-2 space-y-2" onSubmit={submitEdit}>
            <textarea
              className="field-control min-h-20 resize-y"
              maxLength={5000}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              aria-label="Edit comment"
            />
            <div className="flex gap-2">
              <Button type="submit" disabled={!message.trim()}><Send size={14} /> Save</Button>
              <Button type="button" variant="secondary" onClick={() => { setMessage(comment.message); setEditing(false); }}><X size={14} /> Cancel</Button>
            </div>
          </form>
        ) : (
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">{comment.message}</p>
        )}
      </div>
      {isAuthor && !editing && (
        <div className="flex shrink-0 items-start gap-1">
          <button type="button" aria-label="Edit comment" className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-ink" onClick={() => setEditing(true)}>
            <Pencil size={14} />
          </button>
          <button
            type="button"
            aria-label="Delete comment"
            className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
            disabled={deleting}
            onClick={() => {
              if (window.confirm('Delete this comment?')) onDelete(comment._id);
            }}
          >
            <Trash2 size={14} />
          </button>
        </div>
      )}
    </article>
  );
}

export default function IssueComments({ issueId }) {
  const { user } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState('');
  const queryKey = ['issue-comments', issueId, page];
  const commentsQuery = useQuery({
    queryKey,
    queryFn: () => getIssueComments(issueId, { page, limit: 20 }),
  });
  const refreshComments = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['issue-comments', issueId] }),
      queryClient.invalidateQueries({ queryKey: ['issue', issueId] }),
    ]);
  };
  const mutationOptions = {
    onError: (error) => notify(getApiErrorMessage(error, 'Could not save your comment.'), 'error'),
  };
  const addMutation = useMutation({
    mutationFn: (text) => addIssueComment(issueId, text),
    onSuccess: async () => {
      setMessage('');
      await refreshComments();
      notify('Comment added.');
    },
    ...mutationOptions,
  });
  const editMutation = useMutation({
    mutationFn: ({ commentId, text }) => updateIssueComment(commentId, text),
    onSuccess: async (_comment, variables) => {
      await refreshComments();
      variables.onSaved();
      notify('Comment updated.');
    },
    ...mutationOptions,
  });
  const deleteMutation = useMutation({
    mutationFn: deleteIssueComment,
    onSuccess: async () => {
      await refreshComments();
      notify('Comment deleted.');
    },
    ...mutationOptions,
  });
  const comments = commentsQuery.data?.data ?? [];
  const pagination = commentsQuery.data?.pagination;

  function submitComment(event) {
    event.preventDefault();
    const trimmed = message.trim();
    if (trimmed && trimmed.length <= 5000) addMutation.mutate(trimmed);
  }

  return (
    <section className="rounded-xl border border-line bg-white p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Comments</h2>
        {pagination && <span className="text-xs text-muted">{pagination.total} total</span>}
      </div>
      <form className="mt-4" onSubmit={submitComment}>
        <label className="sr-only" htmlFor={`comment-${issueId}`}>Add a comment</label>
        <textarea
          id={`comment-${issueId}`}
          className="field-control min-h-24 resize-y"
          placeholder="Share an update or ask a question…"
          maxLength={5000}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-xs text-muted">{message.length}/5000</span>
          <Button type="submit" disabled={!message.trim() || addMutation.isPending}>
            <Send size={14} /> {addMutation.isPending ? 'Sending…' : 'Add comment'}
          </Button>
        </div>
      </form>
      <div className="mt-3">
        {commentsQuery.isLoading ? <Spinner label="Loading comments" /> : null}
        {commentsQuery.isError ? <ErrorState message={getApiErrorMessage(commentsQuery.error, 'Could not load comments.')} /> : null}
        {!commentsQuery.isLoading && !commentsQuery.isError && comments.length === 0 && (
          <p className="py-6 text-center text-sm text-muted">No comments yet. Start the conversation.</p>
        )}
        {comments.map((comment) => (
          <CommentItem
            key={comment._id}
            comment={comment}
            currentUserId={user?.id}
            deleting={deleteMutation.isPending}
            onEdit={(commentId, text, onSaved) => editMutation.mutate({ commentId, text, onSaved })}
            onDelete={(commentId) => deleteMutation.mutate(commentId)}
          />
        ))}
      </div>
      {pagination && pagination.pages > 1 && (
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
          <Button type="button" variant="secondary" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</Button>
          <span className="text-xs text-muted">Page {page} of {pagination.pages}</span>
          <Button type="button" variant="secondary" disabled={page >= pagination.pages} onClick={() => setPage((current) => current + 1)}>Next</Button>
        </div>
      )}
    </section>
  );
}
