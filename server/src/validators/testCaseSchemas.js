import mongoose from 'mongoose';
import { z } from 'zod';

const objectIdSchema = z.string().refine((value) => mongoose.isValidObjectId(value), {
  message: 'Invalid identifier',
});

export const testCaseParamsSchema = z.object({ testCaseId: objectIdSchema }).strict();

export const createTestCaseSchema = z
  .object({
    title: z.string().trim().min(1).max(160),
    description: z.string().trim().max(5000).optional().default(''),
    testScenario: z.string().trim().max(3000).optional().default(''),
    preconditions: z.string().trim().max(3000).optional().default(''),
    testSteps: z.string().trim().min(1).max(10000),
    testInput: z.string().trim().max(3000).optional().default(''),
    expectedResult: z.string().trim().min(1).max(5000),
    required: z.boolean().optional().default(true),
  })
  .strict();

export const updateTestCaseSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    description: z.string().trim().max(5000).optional(),
    testScenario: z.string().trim().max(3000).optional(),
    preconditions: z.string().trim().max(3000).optional(),
    testSteps: z.string().trim().min(1).max(10000).optional(),
    testInput: z.string().trim().max(3000).optional(),
    expectedResult: z.string().trim().min(1).max(5000).optional(),
    required: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one test case field is required');

export const executeTestCaseSchema = z
  .object({
    status: z.enum(['Passed', 'Failed', 'Blocked']),
    actualResult: z.string().trim().min(1, 'Actual result is required').max(5000),
    remarks: z.string().trim().max(3000).optional().default(''),
  })
  .strict();

export const testCaseListQuerySchema = z
  .object({
    projectId: objectIdSchema.optional(),
    status: z.enum(['Not Executed', 'Passed', 'Failed', 'Blocked']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
