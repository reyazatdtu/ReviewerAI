import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema({
  githubId: {
    type: Number,
    required: true,
    unique: true,
    index: true
  },
  login: {
    type: String,
    required: true
  },
  name: {
    type: String
  },
  avatarUrl: {
    type: String
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  lastLogin: {
    type: Date,
    default: Date.now
  }
});

export default mongoose.models.User || mongoose.model('User', UserSchema);
