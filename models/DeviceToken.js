const mongoose = require('mongoose');

const deviceTokenSchema = new mongoose.Schema({
  userId: {
    type: String,
    required: true,
    index: true,
  },
  userType: {
    type: String,
    enum: ['patient', 'physiotherapist', 'doctor', 'admin'],
    required: true,
  },
  fcmToken: {
    type: String,
    required: true,
  },
  platform: {
    type: String,
    enum: ['ios', 'android', 'web'],
    default: 'android',
  },
  deviceInfo: {
    os: String,
    version: String,
    model: String,
    appVersion: String,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  lastUsed: {
    type: Date,
    default: Date.now,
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

// Compound index to ensure unique token per user-device combination
deviceTokenSchema.index({ userId: 1, fcmToken: 1 }, { unique: true });

// Index for querying all tokens for a user
deviceTokenSchema.index({ userId: 1, userType: 1, isActive: 1 });

// Update timestamps on save
deviceTokenSchema.pre('save', function (next) {
  this.updatedAt = new Date();
  next();
});

// Static method to upsert a token
deviceTokenSchema.statics.upsertToken = async function (userId, userType, fcmToken, platform, deviceInfo) {
  const result = await this.findOneAndUpdate(
    { userId, fcmToken },
    {
      userId,
      userType,
      fcmToken,
      platform,
      deviceInfo,
      isActive: true,
      lastUsed: new Date(),
      updatedAt: new Date(),
    },
    {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    }
  );
  return result;
};

// Static method to get all active tokens for a user
deviceTokenSchema.statics.getActiveTokens = async function (userId) {
  return this.find({ userId, isActive: true }).sort({ lastUsed: -1 });
};

// Static method to deactivate all tokens for a user
deviceTokenSchema.statics.deactivateAllTokens = async function (userId) {
  return this.updateMany({ userId }, { isActive: false });
};

// Static method to deactivate a specific token
deviceTokenSchema.statics.deactivateToken = async function (userId, fcmToken) {
  return this.findOneAndUpdate(
    { userId, fcmToken },
    { isActive: false, updatedAt: new Date() },
    { new: true }
  );
};

// Static method to remove invalid tokens
deviceTokenSchema.statics.removeInvalidToken = async function (fcmToken) {
  return this.deleteOne({ fcmToken });
};

const DeviceToken = mongoose.model('DeviceToken', deviceTokenSchema);

module.exports = DeviceToken;
