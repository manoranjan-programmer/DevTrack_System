import mongoose from 'mongoose';

const activitySchema = new mongoose.Schema(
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
      default: null,
      index: true,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    action: {
      type: String,
      enum: [
        'created',
        'developer_assigned',
        'tester_assigned',
        'assignment_changed',
        'role_changed',
        'priority_changed',
        'status_changed',
        'fix_submitted',
        'test_executed',
        'test_approved',
        'test_rejected',
        'resolution_approved',
        'issue_reopened',
        'issue_closed',
      ],
      required: true,
    },
    previousValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    newValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

activitySchema.index({ issue: 1, createdAt: -1 });
export const Activity = mongoose.model('Activity', activitySchema);
