const mongoose = require('mongoose');

/**
 * Physiotherapy Packages Model
 * Stores pricing information for different specializations and designations
 * Used during booking to display prices based on physiotherapist's specialization and designation
 */

const physiotherapyPackages = {
  Senior: {
    Orthopedic: { perConsultation: 900, packages: { sevenDays: 5600, fourteenDays: 9800, twentyFiveDays: 16000 } },
    Sports: { perConsultation: 1000, packages: { sevenDays: 6300, fourteenDays: 11000, twentyFiveDays: 18000 } },
    Neurological: { perConsultation: 1200, packages: { sevenDays: 7000, fourteenDays: 12000, twentyFiveDays: 20000 } },
    CardiovascularPulmonary: { perConsultation: 1100, packages: { sevenDays: 6500, fourteenDays: 11500, twentyFiveDays: 18500 } },
    Pediatric: { perConsultation: 1000, packages: { sevenDays: 6000, fourteenDays: 10500, twentyFiveDays: 17000 } },
    Geriatric: { perConsultation: 950, packages: { sevenDays: 5800, fourteenDays: 10000, twentyFiveDays: 16500 } },
    WomensHealth: { perConsultation: 1000, packages: { sevenDays: 6000, fourteenDays: 10500, twentyFiveDays: 17000 } },
    Oncology: { perConsultation: 1050, packages: { sevenDays: 6200, fourteenDays: 10800, twentyFiveDays: 17500 } },
    WoundManagement: { perConsultation: 900, packages: { sevenDays: 5500, fourteenDays: 9700, twentyFiveDays: 16000 } },
    ClinicalElectrophysiology: { perConsultation: 1300, packages: { sevenDays: 7500, fourteenDays: 13000, twentyFiveDays: 21000 } },
    Aquatic: { perConsultation: 1150, packages: { sevenDays: 6800, fourteenDays: 11800, twentyFiveDays: 19500 } },
    Vestibular: { perConsultation: 1050, packages: { sevenDays: 6200, fourteenDays: 10800, twentyFiveDays: 17500 } },
    Obstetrics: { perConsultation: 1000, packages: { sevenDays: 6000, fourteenDays: 10500, twentyFiveDays: 17000 } }
  },
  Junior: {
    Orthopedic: { perConsultation: 600, packages: { sevenDays: 4200, fourteenDays: 7500, twentyFiveDays: 12500 } },
    Sports: { perConsultation: 700, packages: { sevenDays: 4700, fourteenDays: 8300, twentyFiveDays: 13800 } },
    Neurological: { perConsultation: 800, packages: { sevenDays: 4900, fourteenDays: 8400, twentyFiveDays: 13750 } },
    CardiovascularPulmonary: { perConsultation: 750, packages: { sevenDays: 4600, fourteenDays: 8100, twentyFiveDays: 13300 } },
    Pediatric: { perConsultation: 700, packages: { sevenDays: 4400, fourteenDays: 7800, twentyFiveDays: 12700 } },
    Geriatric: { perConsultation: 650, packages: { sevenDays: 4100, fourteenDays: 7200, twentyFiveDays: 12000 } },
    WomensHealth: { perConsultation: 700, packages: { sevenDays: 4400, fourteenDays: 7800, twentyFiveDays: 12700 } },
    Oncology: { perConsultation: 720, packages: { sevenDays: 4500, fourteenDays: 8000, twentyFiveDays: 13000 } },
    WoundManagement: { perConsultation: 600, packages: { sevenDays: 4100, fourteenDays: 7400, twentyFiveDays: 12200 } },
    ClinicalElectrophysiology: { perConsultation: 900, packages: { sevenDays: 5200, fourteenDays: 9000, twentyFiveDays: 14500 } },
    Aquatic: { perConsultation: 770, packages: { sevenDays: 4700, fourteenDays: 8200, twentyFiveDays: 13500 } },
    Vestibular: { perConsultation: 720, packages: { sevenDays: 4500, fourteenDays: 8000, twentyFiveDays: 13000 } },
    Obstetrics: { perConsultation: 700, packages: { sevenDays: 4400, fourteenDays: 7800, twentyFiveDays: 12700 } }
  }
};

// Mongoose Schema for storing packages in database (optional, for future use)
const PackagePriceSchema = new mongoose.Schema({
  designation: {
    type: String,
    enum: ['Senior', 'Junior'],
    required: true,
    index: true
  },
  specialization: {
    type: String,
    required: true,
    index: true
  },
  perConsultation: {
    type: Number,
    required: true,
    min: 0
  },
  packages: {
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
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, { collection: 'packagePrices' });

// Helper function to get price for a specific designation and specialization
const getPackagePrice = (designation, specialization) => {
  if (physiotherapyPackages[designation] && physiotherapyPackages[designation][specialization]) {
    return physiotherapyPackages[designation][specialization];
  }
  return null;
};

// Helper function to get per-consultation price
const getConsultationPrice = (designation, specialization) => {
  const price = getPackagePrice(designation, specialization);
  return price ? price.perConsultation : null;
};

// Helper function to get package price by duration
const getPackageByDuration = (designation, specialization, duration) => {
  const price = getPackagePrice(designation, specialization);
  if (price && price.packages[duration]) {
    return price.packages[duration];
  }
  return null;
};

// Helper function to get all specializations for a designation
const getSpecializationsByDesignation = (designation) => {
  return physiotherapyPackages[designation] ? Object.keys(physiotherapyPackages[designation]) : [];
};

// Helper function to get all designations
const getDesignations = () => {
  return Object.keys(physiotherapyPackages);
};

const PackagePrice = mongoose.model('PackagePrice', PackagePriceSchema);

module.exports = {
  physiotherapyPackages,
  PackagePrice,
  getPackagePrice,
  getConsultationPrice,
  getPackageByDuration,
  getSpecializationsByDesignation,
  getDesignations
};
