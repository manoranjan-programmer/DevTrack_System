import mongoose from 'mongoose';
import { z } from 'zod';

const objectIdSchema = z.string().refine((value) => mongoose.isValidObjectId(value), {
  message: 'Invalid identifier',
});

export const notificationParamsSchema = z.object({ notificationId: objectIdSchema }).strict();

export const notificationListQuerySchema = z
  .object({
    unreadOnly: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
