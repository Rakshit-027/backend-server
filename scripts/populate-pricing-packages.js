/**
 * Script to populate PhysiotherapyPackages collection with pricing data
 * Run with: node scripts/populate-pricing-packages.js
 */

require('dotenv').config();
const mongoose = require('mongoose');

async function populatePricingPackages() {
  try {
    console.log('🔧 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Get or create the collection
    const db = mongoose.connection.db;
    const packagesCollection = db.collection('physiotherapypackages');

    // Check if data already exists
    const existingCount = await packagesCollection.countDocuments();
    console.log(`📊 Existing documents in collection: ${existingCount}`);

    if (existingCount > 0) {
      console.log('\n⚠️  Data already exists. Clearing old data...');
      await packagesCollection.deleteMany({});
      console.log('✅ Old data cleared');
    }

    // Pricing matrix
    const pricingMatrix = {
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

    // Create documents for each designation + specialization combination
    const documentsToInsert = [];
    let count = 0;

    for (const [designation, specializations] of Object.entries(pricingMatrix)) {
      for (const [specialization, pricing] of Object.entries(specializations)) {
        const doc = {
          designation,
          specialization,
          perConsultation: pricing.perConsultation,
          sevenDaysPackage: pricing.packages.sevenDays,
          fourteenDaysPackage: pricing.packages.fourteenDays,
          twentyFiveDaysPackage: pricing.packages.twentyFiveDays,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        documentsToInsert.push(doc);
        count++;
      }
    }

    console.log(`\n📝 Inserting ${count} pricing documents...`);
    const result = await packagesCollection.insertMany(documentsToInsert);
    console.log(`✅ Inserted ${result.insertedCount} documents\n`);

    // Display inserted data summary
    console.log('📊 Sample Data Inserted:');
    console.log('─'.repeat(80));
    
    // Show Senior Orthopedic
    const seniorOrtho = documentsToInsert.find(d => d.designation === 'Senior' && d.specialization === 'Orthopedic');
    if (seniorOrtho) {
      console.log('Senior Orthopedic:');
      console.log(`  Per Consultation: ₹${seniorOrtho.perConsultation}`);
      console.log(`  7-Day Package: ₹${seniorOrtho.sevenDaysPackage}`);
      console.log(`  14-Day Package: ₹${seniorOrtho.fourteenDaysPackage}`);
      console.log(`  25-Day Package: ₹${seniorOrtho.twentyFiveDaysPackage}`);
    }

    console.log('');
    
    // Show Junior Orthopedic
    const juniorOrtho = documentsToInsert.find(d => d.designation === 'Junior' && d.specialization === 'Orthopedic');
    if (juniorOrtho) {
      console.log('Junior Orthopedic:');
      console.log(`  Per Consultation: ₹${juniorOrtho.perConsultation}`);
      console.log(`  7-Day Package: ₹${juniorOrtho.sevenDaysPackage}`);
      console.log(`  14-Day Package: ₹${juniorOrtho.fourteenDaysPackage}`);
      console.log(`  25-Day Package: ₹${juniorOrtho.twentyFiveDaysPackage}`);
    }

    console.log('\n─'.repeat(80));
    console.log('✨ Pricing packages populated successfully!');
    console.log('\n📌 Next Steps:');
    console.log('1. Restart backend server: npm start');
    console.log('2. Test pricing endpoint: GET /api/appointments/pricing/+919876543210');
    console.log('3. Expected response: pricing data for Senior Orthopedic physiotherapist');

    process.exit(0);
  } catch (error) {
    console.error('❌ Error populating packages:', error.message);
    console.error(error);
    process.exit(1);
  }
}

populatePricingPackages();
