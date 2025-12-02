const mongoose = require('mongoose');

const CallSchema = new mongoose.Schema({
  caller: {
    type: String, // Phone number
    required: true,
    index: true
  },
  callerName: {
    type: String,
    default: 'Unknown'
  },
  callerRole: {
    type: String,
    enum: ['patient', 'physiotherapist'],
    required: true
  },
  receiver: {
    type: String, // Phone number
    required: true,
    index: true
  },
  receiverName: {
    type: String,
    default: 'Unknown'
  },
  receiverRole: {
    type: String,
    enum: ['patient', 'physiotherapist'],
    required: true
  },
  status: {
    type: String,
    enum: ['initiated', 'ringing', 'accepted', 'rejected', 'ended', 'missed'],
    default: 'initiated',
    index: true
  },
  startTime: {
    type: Date,
    default: null
  },
  endTime: {
    type: Date,
    default: null
  },
  duration: {
    type: Number, // in seconds
    default: 0
  },
  callType: {
    type: String,
    enum: ['audio', 'video'],
    default: 'audio'
  },
  rejectionReason: {
    type: String,
    default: null
  },
  initiatedAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  expiresAt: {
    type: Date,
    default: () => new Date(+new Date() + 5 * 60 * 1000) // 5 minutes from now
  }
}, { timestamps: true });

// Index for finding active calls
CallSchema.index({ caller: 1, status: 1 });
CallSchema.index({ receiver: 1, status: 1 });
CallSchema.index({ initiatedAt: -1 });

// Remove calls after 5 minutes if not answered
CallSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('Call', CallSchema);
