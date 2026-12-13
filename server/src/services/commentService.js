import { Comment } from '../models/Comment.js';
import { Issue } from '../models/Issue.js';
import { ApiError } from '../utils/ApiError.js';

async function getIssueForMember(issueId, userId) {
  const issue = await Issue.findById(issueId).populate('project', 'owner members');
  if (!issue?.project) throw new ApiError(404, 'Issue not found');
  const isMember =
    issue.project.owner.equals(userId) ||
    issue.project.members.some((member) => member.user.equals(userId));
  if (!isMember) throw new ApiError(404, 'Issue not found');
  return issue;
}

async function getCommentForMember(commentId, userId) {
  const comment = await Comment.findById(commentId).populate({
    path: 'issue',
    populate: { path: 'project', select: 'owner members' },
  });
  if (!comment?.issue?.project) throw new ApiError(404, 'Comment not found');
  const isMember =
    comment.issue.project.owner.equals(userId) ||
    comment.issue.project.members.some((member) => member.user.equals(userId));
  if (!isMember) throw new ApiError(404, 'Comment not found');
  if (!comment.author.equals(userId)) throw new ApiError(403, 'You can only change your own comments');
  return comment;
}

export async function listIssueComments(userId, issueId, { page, limit }) {
  const issue = await getIssueForMember(issueId, userId);
  const [comments, total] = await Promise.all([
    Comment.find({ issue: issue._id })
      .sort({ createdAt: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('author', 'name email')
      .lean(),
    Comment.countDocuments({ issue: issue._id }),
  ]);
  return {
    comments,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}

export async function addIssueComment(authorId, issueId, message) {
  const issue = await getIssueForMember(issueId, authorId);
  return Comment.create({ issue: issue._id, author: authorId, message });
}

export async function editIssueComment(authorId, commentId, message) {
  const comment = await getCommentForMember(commentId, authorId);
  comment.message = message;
  return comment.save();
}

export async function deleteIssueComment(authorId, commentId) {
  const comment = await getCommentForMember(commentId, authorId);
  await comment.deleteOne();
}
