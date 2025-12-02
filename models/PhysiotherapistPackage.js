const mongoose = require('mongoose');

const PhysiotherapistPackageSchema = new mongoose.Schema({
  physioPhone: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  physioName: {
    type: String
  },
  specialization: {
    type: String
  },
  designation: {
    type: String
  },
  packages: {
    perConsultation: {
      type: Number,
      required: true,
      min: 0
    },
    sevenDays: {
      type: Number,
      required: true,
      min: 0
    },
    fourteenDays: {
      type: Number,
      required: true,
      min: 0
    },
    twentyFiveDays: {
      type: Number,
      required: true,
      min: 0
    }
  },
  sessionCounts: {
    sevenDays: {
      type: Number,
      default: 7,
      min: 1
    },
    fourteenDays: {
      type: Number,
      default: 14,
      min: 1
    },
    twentyFiveDays: {
      type: Number,
      default: 25,
      min: 1
    }
  },
  isCustom: {
    type: Boolean,
    default: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, { collection: 'physiotherapistPackages' });

// Update the updatedAt timestamp before saving
PhysiotherapistPackageSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

const PhysiotherapistPackage = mongoose.model('PhysiotherapistPackage', PhysiotherapistPackageSchema);

module.exports = PhysiotherapistPackage;
