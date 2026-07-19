import mongoose from 'mongoose';

const FindingSchema = new mongoose.Schema({
  file: {
    type: String,
    required: true
  },
  line: {
    type: Number,
    required: true
  },
  severity: {
    type: String,
    enum: ['critical', 'warning', 'info'],
    default: 'info'
  },
  title: {
    type: String,
    required: true
  },
  description: {
    type: String,
    required: true
  },
  suggestedFix: {
    type: String
  },
  exampleCode: {
    type: String
  }
});

const ReviewSchema = new mongoose.Schema({
  owner: {
    type: String,
    required: true,
    index: true
  },
  repo: {
    type: String,
    required: true,
    index: true
  },
  pullNumber: {
    type: Number,
    required: true,
    index: true
  },
  qualityScore: {
    type: Number,
    min: 0,
    max: 100,
    required: true
  },
  summary: {
    type: String,
    required: true
  },
  reviews: [FindingSchema],
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Ensure a single PR only keeps the latest review, or multiple reviews over time can be listed.
// To keep it simple, we index on owner, repo, pullNumber.
ReviewSchema.index({ owner: 1, repo: 1, pullNumber: 1 });

export default mongoose.models.Review || mongoose.model('Review', ReviewSchema);
