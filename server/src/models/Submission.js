import mongoose from 'mongoose';

const submissionSchema = new mongoose.Schema(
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
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    attemptNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    implementationSummary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },
    testingInstructions: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },
    prUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    testingAppUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    completionConfirmed: {
      type: Boolean,
      required: true,
      default: true,
    },
    submittedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  { timestamps: true },
);

submissionSchema.index({ issue: 1, attemptNumber: -1 });
submissionSchema.index({ project: 1, submittedAt: -1 });

export const Submission = mongoose.model('Submission', submissionSchema);
