/**
 * Pricing Service
 * Handles all pricing calculations based on physiotherapist designation, specialization, and package type
 */

const { physiotherapyPackages, getPackagePrice, getConsultationPrice, getPackageByDuration } = require('../models/PhysiotherapyPackages');
const { PackagePrice } = require('../models/PhysiotherapyPackages');
const PhysiotherapistPackage = require('../models/PhysiotherapistPackage');

// Flag to track if auto-seeding has been attempted
let autoSeedingAttempted = false;

/**
 * Auto-seed the PackagePrice collection if it's empty
 * This ensures the database always has default pricing data
 */
const autoSeedPackagePrices = async () => {
  if (autoSeedingAttempted) {
    return; // Prevent multiple seeding attempts
  }
  
  autoSeedingAttempted = true;
  
  try {
    const count = await PackagePrice.countDocuments({});
    
    if (count === 0) {
      console.log('📦 PackagePrice collection is empty, auto-seeding...');
      
      let seededCount = 0;
      
      // Iterate through all designations and specializations
      for (const [designation, specializations] of Object.entries(physiotherapyPackages)) {
        for (const [specialization, pricing] of Object.entries(specializations)) {
          await PackagePrice.create({
            designation,
            specialization,
            perConsultation: pricing.perConsultation,
            packages: {
              sevenDays: pricing.packages.sevenDays,
              fourteenDays: pricing.packages.fourteenDays,
              twentyFiveDays: pricing.packages.twentyFiveDays
            }
          });
          seededCount++;
        }
      }
      
      console.log(`✅ Auto-seeded ${seededCount} package prices to database`);
      return true;
    } else {
      console.log(`📦 Found ${count} existing package prices in database`);
      return false;
    }
  } catch (error) {
    console.error('❌ Error during auto-seeding:', error.message);
    return false;
  }
};

/**
 * Get pricing details for a specific physiotherapist
 * @param {Object} physio - Physiotherapist document
 * @param {String} packageType - Type of package: 'perConsultation', 'sevenDays', 'fourteenDays', 'twentyFiveDays'
 * @returns {Object} Pricing details or null if not found
 */
const getPricingForPhysio = (physio, packageType = 'perConsultation') => {
  try {
    // Check both specialization and specializations fields
    const specialization = physio?.specialization || physio?.specializations;
    
    if (!physio || !physio.designation || !specialization) {
      console.error('Invalid physiotherapist data:', { designation: physio?.designation, specialization: specialization });
      return null;
    }

    const designation = physio.designation;

    if (packageType === 'perConsultation') {
      const price = getConsultationPrice(designation, specialization);
      return {
        success: true,
        packageType: 'perConsultation',
        price: price,
        designation: designation,
        specialization: specialization,
        currency: 'INR'
      };
    }

    const price = getPackageByDuration(designation, specialization, packageType);
    return {
      success: true,
      packageType: packageType,
      price: price,
      designation: designation,
      specialization: specialization,
      currency: 'INR'
    };
  } catch (error) {
    console.error('Error calculating pricing:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Get all available packages and their prices for a physiotherapist
 * @param {Object} physio - Physiotherapist document
 * @returns {Object} All package options with prices
 */
const getAllPackagesForPhysio = async (physio) => {
  try {
    // Check both specialization and specializations fields
    const specialization = physio?.specialization || physio?.specializations;
    
    if (!physio || !physio.designation || !specialization) {
      console.warn('⚠️ Missing required fields:', { 
        designation: physio?.designation, 
        specialization: specialization,
        availableFields: Object.keys(physio || {})
      });
      return null;
    }

    const designation = physio.designation;

    // Priority 1: Check for custom per-physiotherapist packages
    if (physio.phoneNumber) {
      const customPackage = await PhysiotherapistPackage.findOne({ physioPhone: physio.phoneNumber });
      if (customPackage) {
        console.log(`✅ Using custom packages for ${physio.phoneNumber}`);
        return {
          success: true,
          designation: designation,
          specialization: specialization,
          perConsultation: customPackage.packages.perConsultation,
          packages: {
            sevenDays: customPackage.packages.sevenDays,
            fourteenDays: customPackage.packages.fourteenDays,
            twentyFiveDays: customPackage.packages.twentyFiveDays
          },
          sessionCounts: customPackage.sessionCounts,
          isCustom: true,
          source: 'custom',
          currency: 'INR'
        };
      }
    }

    // Priority 2: Check database for base package pricing (editable by admin)
    try {
      // First, check if database needs seeding
      await autoSeedPackagePrices();
      
      const dbPackage = await PackagePrice.findOne({ designation, specialization });
      if (dbPackage) {
        console.log(`📦 Using database package for ${designation} - ${specialization}`);
        return {
          success: true,
          designation: designation,
          specialization: specialization,
          perConsultation: dbPackage.perConsultation,
          packages: {
            sevenDays: dbPackage.packages.sevenDays,
            fourteenDays: dbPackage.packages.fourteenDays,
            twentyFiveDays: dbPackage.packages.twentyFiveDays
          },
          isCustom: false,
          source: 'database',
          currency: 'INR'
        };
      } else {
        console.log(`⚠️ Package not found in database for ${designation} - ${specialization}`);
      }
    } catch (dbError) {
      console.log('⚠️ Database query failed, falling back to hardcoded pricing:', dbError.message);
    }

    // Priority 3: Fall back to hardcoded default packages
    console.log(`⚠️ Using hardcoded fallback package for ${designation} - ${specialization} (database package not found)`);
    const packageData = getPackagePrice(designation, specialization);

    if (!packageData) {
      console.log(`❌ No package data found (hardcoded or database) for ${designation} - ${specialization}`);
      return null;
    }

    return {
      success: true,
      designation: designation,
      specialization: specialization,
      perConsultation: packageData.perConsultation,
      packages: {
        sevenDays: packageData.packages.sevenDays,
        fourteenDays: packageData.packages.fourteenDays,
        twentyFiveDays: packageData.packages.twentyFiveDays
      },
      isCustom: false,
      source: 'hardcoded',
      currency: 'INR'
    };
  } catch (error) {
    console.error('Error fetching all packages:', error);
    return null;
  }
};

/**
 * Calculate total charges for a booking
 * @param {Object} physio - Physiotherapist document
 * @param {String} packageType - Type of package selected
 * @param {Number} numberOfSessions - Number of sessions (for per consultation)
 * @returns {Object} Calculated charges
 */
const calculateBookingCharges = (physio, packageType, numberOfSessions = 1) => {
  try {
    let basePrice = 0;

    if (packageType === 'perConsultation') {
      const consultationPrice = getConsultationPrice(physio.designation, physio.specializations);
      basePrice = consultationPrice * numberOfSessions;
    } else {
      basePrice = getPackageByDuration(physio.designation, physio.specializations, packageType);
    }

    if (!basePrice) {
      return {
        success: false,
        error: 'Pricing not available for this specialization/designation combination'
      };
    }

    return {
      success: true,
      basePrice: basePrice,
      taxRate: 0, // No tax for medical services
      tax: 0,
      totalCharges: Math.round(basePrice * 1.05),
      packageType: packageType,
      numberOfSessions: numberOfSessions,
      currency: 'INR',
      breakdown: {
        basePrice: basePrice,
        tax: 0,
        total: Math.round(basePrice * 1.05)
      }
    };
  } catch (error) {
    console.error('Error calculating charges:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Validate pricing against physiotherapist designation and specialization
 * @param {Object} physio - Physiotherapist document
 * @param {Number} providedPrice - Price provided by client
 * @param {String} packageType - Type of package
 * @returns {Boolean} True if pricing is valid
 */
const validatePricing = (physio, providedPrice, packageType = 'perConsultation') => {
  try {
    const result = getPricingForPhysio(physio, packageType);
    if (!result || !result.success) {
      return false;
    }

    // Allow 1% tolerance for floating point differences and taxes
    const tolerance = result.price * 0.01;
    return Math.abs(providedPrice - result.price) <= tolerance;
  } catch (error) {
    console.error('Error validating pricing:', error);
    return false;
  }
};

/**
 * Get pricing information for UI display during booking
 * @param {String} designation - Physiotherapist designation (Senior/Junior)
 * @param {String} specialization - Specialization
 * @returns {Object} Pricing data suitable for UI
 */
const getPricingForUI = (designation, specialization) => {
  try {
    const packageData = getPackagePrice(designation, specialization);
    
    if (!packageData) {
      return {
        success: false,
        error: 'Pricing information not available'
      };
    }

    return {
      success: true,
      designation,
      specialization,
      perConsultation: packageData.perConsultation,
      packages: {
        sevenDays: {
          duration: '7 Days',
          price: packageData.packages.sevenDays,
          sessionsPerDay: 1,
          totalSessions: 7
        },
        fourteenDays: {
          duration: '14 Days',
          price: packageData.packages.fourteenDays,
          sessionsPerDay: 1,
          totalSessions: 14
        },
        twentyFiveDays: {
          duration: '25 Days',
          price: packageData.packages.twentyFiveDays,
          sessionsPerDay: 1,
          totalSessions: 25
        }
      },
      currency: 'INR'
    };
  } catch (error) {
    console.error('Error preparing pricing for UI:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

module.exports = {
  getPricingForPhysio,
  getAllPackagesForPhysio,
  calculateBookingCharges,
  validatePricing,
  getPricingForUI,
  autoSeedPackagePrices
};
