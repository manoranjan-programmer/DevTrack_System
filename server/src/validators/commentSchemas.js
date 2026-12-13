import mongoose from 'mongoose';
import { z } from 'zod';

const objectIdSchema = z.string().refine((value) => mongoose.isValidObjectId(value), {
  message: 'Invalid identifier',
});

export const createCommentSchema = z
  .object({ message: z.string().trim().min(1).max(5000) })
  .strict();

export const updateCommentSchema = createCommentSchema;

export const commentIssueParamsSchema = z.object({ issueId: objectIdSchema }).strict();
export const commentParamsSchema = z.object({ commentId: objectIdSchema }).strict();

export const commentListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
