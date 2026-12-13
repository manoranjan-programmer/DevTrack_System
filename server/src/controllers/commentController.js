import {
  addIssueComment,
  deleteIssueComment,
  editIssueComment,
  listIssueComments,
} from '../services/commentService.js';

export async function listComments(request, response) {
  const result = await listIssueComments(
    request.user.id,
    request.params.issueId,
    request.validatedQuery,
  );
  response.status(200).json({
    success: true,
    data: result.comments,
    pagination: result.pagination,
  });
}

export async function createComment(request, response) {
  const comment = await addIssueComment(
    request.user.id,
    request.params.issueId,
    request.validatedBody.message,
  );
  await comment.populate('author', 'name email');
  response.status(201).json({
    success: true,
    message: 'Comment added',
    data: { comment },
  });
}

export async function updateComment(request, response) {
  const comment = await editIssueComment(
    request.user.id,
    request.params.commentId,
    request.validatedBody.message,
  );
  await comment.populate('author', 'name email');
  response.status(200).json({
    success: true,
    message: 'Comment updated',
    data: { comment },
  });
}

export async function deleteComment(request, response) {
  await deleteIssueComment(request.user.id, request.params.commentId);
  response.status(200).json({
    success: true,
    message: 'Comment deleted',
    data: null,
  });
}
