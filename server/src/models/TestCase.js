import mongoose from 'mongoose';
import { TEST_CASE_STATUSES } from '../constants/rolesAndStatuses.js';

const testCaseSchema = new mongoose.Schema(
  {
    testCaseNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    testCaseId: {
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
    issue: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Issue',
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
      trim: true,
      maxlength: 5000,
      default: '',
    },
    testScenario: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: '',
    },
    preconditions: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: '',
    },
    testSteps: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 10000,
    },
    testInput: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: '',
    },
    expectedResult: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 5000,
    },
    actualResult: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: '',
    },
    status: {
      type: String,
      enum: TEST_CASE_STATUSES,
      default: 'Not Executed',
      required: true,
    },
    required: {
      type: Boolean,
      default: true,
      required: true,
    },
    assignedTester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    executedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    executedAt: {
      type: Date,
      default: null,
    },
    testAttempt: {
      type: Number,
      min: 0,
      default: 1,
      required: true,
    },
    remarks: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: '',
    },
  },
  { timestamps: true },
);

testCaseSchema.index({ issue: 1, testCaseNumber: 1 }, { unique: true });
testCaseSchema.index({ issue: 1, testAttempt: 1 });
testCaseSchema.index({ assignedTester: 1, status: 1 });

export const TestCase = mongoose.model('TestCase', testCaseSchema);

const testExecutionSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    issue: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Issue',
      required: true,
      index: true,
    },
    testCase: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TestCase',
      required: true,
      index: true,
    },
    testCaseId: {
      type: String,
      required: true,
      trim: true,
    },
    testCaseTitle: {
      type: String,
      required: true,
      trim: true,
    },
    testAttempt: {
      type: Number,
      min: 0,
      required: true,
    },
    status: {
      type: String,
      enum: ['Passed', 'Failed', 'Blocked'],
      required: true,
    },
    actualResult: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: '',
    },
    remarks: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: '',
    },
    executedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    executedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

testExecutionSchema.index({ issue: 1, executedAt: -1 });
testExecutionSchema.index({ executedBy: 1, executedAt: -1 });

export const TestExecution = mongoose.model('TestExecution', testExecutionSchema);
