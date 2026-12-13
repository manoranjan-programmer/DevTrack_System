import mongoose from 'mongoose';
import { z } from 'zod';

const objectIdSchema = z.string().refine((value) => mongoose.isValidObjectId(value), {
  message: 'Invalid identifier',
});

const dateSchema = z
  .string()
  .datetime({ offset: true })
  .transform((value) => new Date(value));

const testingUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (value) => !value || /^https?:\/\/.+/i.test(value),
    'Testing URL must start with http:// or https://',
  );

export const createProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    key: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z][A-Z0-9]{1,9}$/, 'Key must be 2–10 letters or digits and start with a letter'),
    description: z.string().trim().max(2000).optional().default(''),
    testingUrl: testingUrlSchema.optional().default(''),
    startDate: dateSchema.optional(),
    deadline: dateSchema.optional(),
  })
  .strict()
  .refine((value) => !value.deadline || !value.startDate || value.deadline >= value.startDate, {
    message: 'Deadline must not be before the start date',
    path: ['deadline'],
  });

export const updateProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    key: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z][A-Z0-9]{1,9}$/)
      .optional(),
    description: z.string().trim().max(2000).optional(),
    testingUrl: testingUrlSchema.optional(),
    startDate: dateSchema.optional(),
    deadline: dateSchema.nullable().optional(),
    status: z.enum(['active', 'archived', 'completed']).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one project field is required');

export const projectParamsSchema = z.object({ projectId: objectIdSchema }).strict();
export const memberParamsSchema = z
  .object({ projectId: objectIdSchema, userId: objectIdSchema })
  .strict();

export const addMemberSchema = z
  .object({
    email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
    role: z.enum(['developer', 'tester']).optional().default('developer'),
  })
  .strict();

export const updateMemberRoleSchema = z
  .object({
    role: z.enum(['developer', 'tester']),
  })
  .strict();

export const projectListQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    status: z.enum(['active', 'archived']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
