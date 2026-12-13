import mongoose from 'mongoose';
import { z } from 'zod';
import { ISSUE_STATUSES } from '../constants/rolesAndStatuses.js';

const objectIdSchema = z.string().refine((value) => mongoose.isValidObjectId(value), {
  message: 'Invalid identifier',
});

const dateSchema = z
  .string()
  .datetime({ offset: true })
  .transform((value) => new Date(value));

const prUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (value) => !value || /^https?:\/\/.+/i.test(value),
    'URL must start with http:// or https://',
  );

const issueFields = {
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(10000),
  acceptanceCriteria: z.string().trim().max(5000).optional(),
  type: z.enum(['Bug', 'Feature Request', 'Improvement', 'Task']),
  priority: z.enum(['Low', 'Medium', 'High', 'Critical']).optional(),
  affectedModule: z.string().trim().max(160).optional(),
  severity: z.enum(['Blocker', 'Critical', 'Major', 'Minor', 'Trivial']).nullable().optional(),
  reproducibility: z.enum(['Always', 'Sometimes', 'Rarely']).nullable().optional(),
  suggestedPriority: z.enum(['Low', 'Medium', 'High', 'Critical']).nullable().optional(),
  relatedTask: objectIdSchema.nullable().optional(),
  environment: z.string().trim().max(300).optional(),
  appVersion: z.string().trim().max(80).optional(),
  preconditions: z.string().trim().max(3000).optional(),
  reproductionSteps: z.string().trim().max(10000).optional(),
  expectedBehavior: z.string().trim().max(5000).optional(),
  actualBehavior: z.string().trim().max(5000).optional(),
  deadline: dateSchema.nullable().optional(),
};

export const createIssueSchema = z
  .object({
    projectId: objectIdSchema,
    assignedDeveloper: objectIdSchema.nullable().optional(),
    assignedTester: objectIdSchema.nullable().optional(),
    ...issueFields,
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.type !== 'Bug') return;
    const requiredBugFields = [
      ['affectedModule', 'Affected module is required for bug reports'],
      ['severity', 'Severity is required for bug reports'],
      ['reproducibility', 'Reproducibility is required for bug reports'],
      ['reproductionSteps', 'Steps to reproduce are required for bug reports'],
      ['expectedBehavior', 'Expected result is required for bug reports'],
      ['actualBehavior', 'Actual result is required for bug reports'],
    ];
    for (const [field, message] of requiredBugFields) {
      const value = data[field];
      if (!value || (typeof value === 'string' && !value.trim())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [field],
          message,
        });
      }
    }
  });

export const updateIssueSchema = z
  .object({
    title: issueFields.title.optional(),
    description: issueFields.description.optional(),
    acceptanceCriteria: issueFields.acceptanceCriteria,
    type: issueFields.type.optional(),
    priority: issueFields.priority,
    affectedModule: issueFields.affectedModule,
    severity: issueFields.severity,
    reproducibility: issueFields.reproducibility,
    environment: issueFields.environment,
    appVersion: issueFields.appVersion,
    preconditions: issueFields.preconditions,
    reproductionSteps: issueFields.reproductionSteps,
    expectedBehavior: issueFields.expectedBehavior,
    actualBehavior: issueFields.actualBehavior,
    deadline: issueFields.deadline,
    implementationNotes: z.string().trim().max(5000).optional(),
    resolutionNotes: z.string().trim().max(5000).optional(),
    prUrl: prUrlSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one issue field is required');

export const assignIssueSchema = z
  .object({
    assignedDeveloper: objectIdSchema.nullable().optional(),
    assignedTester: objectIdSchema.nullable().optional(),
    assignedTo: objectIdSchema.nullable().optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.assignedDeveloper !== undefined ||
      value.assignedTester !== undefined ||
      value.assignedTo !== undefined,
    'At least one assignee field is required',
  );

export const assignDeveloperSchema = z
  .object({ assignedDeveloper: objectIdSchema.nullable() })
  .strict();

export const assignTesterSchema = z
  .object({ assignedTester: objectIdSchema.nullable() })
  .strict();

export const updateIssueStatusSchema = z
  .object({
    status: z.enum(ISSUE_STATUSES),
    implementationNotes: z.string().trim().max(5000).optional(),
    resolutionNotes: z.string().trim().max(5000).optional(),
    testingInstructions: z.string().trim().max(5000).optional(),
    testingAppUrl: prUrlSchema.optional(),
    completionConfirmed: z.boolean().optional(),
    prUrl: prUrlSchema.optional(),
    testingFeedback: z.string().trim().max(5000).optional(),
  })
  .strict();

export const issueParamsSchema = z.object({ issueId: objectIdSchema }).strict();

export const issueListQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    projectId: objectIdSchema.optional(),
    status: z.enum(ISSUE_STATUSES).optional(),
    priority: z.enum(['Low', 'Medium', 'High', 'Critical']).optional(),
    severity: z.enum(['Blocker', 'Critical', 'Major', 'Minor', 'Trivial']).optional(),
    type: z.enum(['Bug', 'Feature Request', 'Improvement', 'Task']).optional(),
    assignedTo: objectIdSchema.optional(),
    assignedDeveloper: objectIdSchema.optional(),
    assignedTester: objectIdSchema.optional(),
    reportedBy: z.union([z.literal('me'), objectIdSchema]).optional(),
    relatedTask: objectIdSchema.optional(),
    overdue: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
    sortBy: z.enum(['createdAt', 'priority', 'deadline']).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const myIssuesQuerySchema = z
  .object({
    status: z.enum(ISSUE_STATUSES).optional(),
    role: z.enum(['developer', 'tester']).optional(),
    category: z.enum(['tasks', 'bugs', 'all']).optional(),
    projectId: objectIdSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const testingQueueQuerySchema = z
  .object({
    tab: z.enum(['ready', 'testing', 'verified', 'reopened', 'all']).default('all'),
    category: z.enum(['tasks', 'bugs', 'all']).optional(),
    projectId: objectIdSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const approvalsQuerySchema = z
  .object({
    projectId: objectIdSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const submissionsQuerySchema = z
  .object({
    status: z
      .enum(['Ready for Testing', 'Testing', 'Verified', 'Reopened', 'Closed'])
      .optional(),
    projectId: objectIdSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const mySubmissionsQuerySchema = z
  .object({
    projectId: objectIdSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
