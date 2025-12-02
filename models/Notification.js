const mongoose = require('mongoose');

const NotificationSchema = new mongoose.Schema({
  recipientPhone: {
    type: String,
    required: true,
  },
  recipientType: {
    type: String,
    enum: ['patient', 'physiotherapist', 'doctor', 'admin'],
    required: true,
  },
  type: {
    type: String,
    enum: ['appointment_reminder', 'appointment_confirmed', 'appointment_cancelled', 'appointment_rescheduled', 'appointment_completed', 'appointment_completed_with_payment', 'payment_reminder', 'payment_received', 'chat_message', 'general', 'test'],
    required: true,
  },
  title: {
    type: String,
    required: true,
  },
  message: {
    type: String,
    required: true,
  },
  relatedId: {
    type: String, // Could be booking ID, chat ID, etc.
    default: null,
  },
  relatedType: {
    type: String,
    enum: ['booking', 'chat', 'payment', 'general'],
    default: 'general',
  },
  isRead: {
    type: Boolean,
    default: false,
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium',
  },
  scheduledFor: {
    type: Date,
    default: null, // For scheduled notifications like reminders
  },
  sent: {
    type: Boolean,
    default: false,
  },
  sentAt: {
    type: Date,
    default: null,
  },
  channels: {
    push: { type: Boolean, default: true },
    sms: { type: Boolean, default: false },
    email: { type: Boolean, default: false },
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

// Update the updatedAt field before saving
NotificationSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Index for efficient queries
NotificationSchema.index({ recipientPhone: 1, createdAt: -1 });
NotificationSchema.index({ scheduledFor: 1, sent: 1 });
NotificationSchema.index({ type: 1, recipientType: 1 });

module.exports = mongoose.model('Notification', NotificationSchema);
