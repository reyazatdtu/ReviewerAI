import mongoose from 'mongoose';

const ProcessedWebhookSchema = new mongoose.Schema({
  eventId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  processedAt: {
    type: Date,
    default: Date.now,
    expires: 3600 // TTL index: automatically deletes document 1 hour after creation
  }
});

export default mongoose.models.ProcessedWebhook || mongoose.model('ProcessedWebhook', ProcessedWebhookSchema);
