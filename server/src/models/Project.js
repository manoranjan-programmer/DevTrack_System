import mongoose from 'mongoose';

const memberSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      enum: ['manager', 'developer', 'tester'],
      default: 'developer',
      required: true,
    },
    joinedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  { _id: false },
);

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 100,
    },
    key: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      minlength: 2,
      maxlength: 10,
      match: /^[A-Z][A-Z0-9]*$/,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    members: {
      type: [memberSchema],
      default: [],
      validate: {
        validator(members) {
          const userIds = members.map((member) => member.user.toString());
          return new Set(userIds).size === userIds.length;
        },
        message: 'Project members must be unique',
      },
    },
    startDate: {
      type: Date,
      default: Date.now,
    },
    deadline: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['active', 'archived', 'completed'],
      default: 'active',
      required: true,
    },
    testingUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    issueCounter: {
      type: Number,
      min: 0,
      default: 0,
      required: true,
    },
  },
  { timestamps: true },
);

projectSchema.index({ key: 1 }, { unique: true });
projectSchema.index({ 'members.user': 1 });
projectSchema.index({ owner: 1, updatedAt: -1 });

export const Project = mongoose.model('Project', projectSchema);
