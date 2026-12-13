import mongoose from 'mongoose';
import { ISSUE_STATUSES } from '../constants/rolesAndStatuses.js';

const issueSchema = new mongoose.Schema(
  {
    issueNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    issueId: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 160,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 10000,
    },
    type: {
      type: String,
      enum: ['Bug', 'Feature Request', 'Improvement', 'Task'],
      required: true,
    },
    affectedModule: {
      type: String,
      trim: true,
      maxlength: 160,
      default: '',
    },
    severity: {
      type: String,
      enum: ['Blocker', 'Critical', 'Major', 'Minor', 'Trivial', null],
      default: null,
    },
    reproducibility: {
      type: String,
      enum: ['Always', 'Sometimes', 'Rarely', null],
      default: null,
    },
    suggestedPriority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical', null],
      default: null,
    },
    relatedTask: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Issue',
      default: null,
      index: true,
    },
    environment: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    appVersion: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    preconditions: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: '',
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical'],
      default: 'Medium',
      required: true,
    },
    status: {
      type: String,
      enum: ISSUE_STATUSES,
      default: 'Open',
      required: true,
    },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    assignedDeveloper: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    assignedTester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    // Legacy compatibility field; kept synced with assignedDeveloper when read/migrated.
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reproductionSteps: {
      type: String,
      trim: true,
      maxlength: 10000,
      default: '',
    },
    expectedBehavior: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: '',
    },
    actualBehavior: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: '',
    },
    deadline: {
      type: Date,
      default: null,
    },
    acceptanceCriteria: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: '',
    },
    implementationNotes: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: '',
    },
    testingInstructions: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: '',
    },
    testingAppUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    prUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    resolutionNotes: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: '',
    },
    testingFeedback: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: '',
    },
    testAttempt: {
      type: Number,
      min: 0,
      default: 0,
      required: true,
    },
    submittedForTestingAt: {
      type: Date,
      default: null,
    },
    testingStartedAt: {
      type: Date,
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    closedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reopenCount: {
      type: Number,
      min: 0,
      default: 0,
      required: true,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    legacyResolution: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

issueSchema.index({ project: 1, issueNumber: 1 }, { unique: true });
issueSchema.index({ issueId: 1 }, { unique: true });
issueSchema.index({ project: 1, status: 1 });
issueSchema.index({ project: 1, assignedDeveloper: 1 });
issueSchema.index({ project: 1, assignedTester: 1 });
issueSchema.index({ project: 1, assignedTo: 1 });
issueSchema.index({ project: 1, priority: 1 });
issueSchema.index({ deadline: 1, status: 1 });
issueSchema.index({ createdAt: -1 });

export const Issue = mongoose.model('Issue', issueSchema);
