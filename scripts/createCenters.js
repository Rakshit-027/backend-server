const mongoose = require('mongoose');
require('dotenv').config();

const OfflineCenter = require('../models/OfflineCenter');

const createCenters = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/appointment_booking', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('✅ Connected to MongoDB');

    // Delete existing centers (optional, comment out if you want to keep them)
    await OfflineCenter.deleteMany({});
    console.log('✅ Cleared existing centers');

    // Create two centers
    const centers = [
      {
        name: 'Dhantoli Center',
        address: 'Plot No. 100, Dhantoli Road',
        city: 'Nagpur',
        state: 'Maharashtra',
        phone: '9999999999',
        email: 'dhantoli@physiophy.com',
        latitude: 21.1344,
        longitude: 79.0881,
        operatingHours: {
          monday: { open: '09:00 AM', close: '06:00 PM' },
          tuesday: { open: '09:00 AM', close: '06:00 PM' },
          wednesday: { open: '09:00 AM', close: '06:00 PM' },
          thursday: { open: '09:00 AM', close: '06:00 PM' },
          friday: { open: '09:00 AM', close: '06:00 PM' },
          saturday: { open: '10:00 AM', close: '04:00 PM' },
          sunday: { open: '10:00 AM', close: '02:00 PM' },
        },
        services: ['Physiotherapy', 'Rehabilitation', 'Sports Medicine'],
        capacity: 20,
        status: 'active',
      },
      {
        name: 'Srikrishna Nagar Center',
        address: 'Building A, Srikrishna Nagar Complex',
        city: 'Nagpur',
        state: 'Maharashtra',
        phone: '8888888888',
        email: 'srikrishna@physiophy.com',
        latitude: 21.1505,
        longitude: 79.0957,
        operatingHours: {
          monday: { open: '08:00 AM', close: '07:00 PM' },
          tuesday: { open: '08:00 AM', close: '07:00 PM' },
          wednesday: { open: '08:00 AM', close: '07:00 PM' },
          thursday: { open: '08:00 AM', close: '07:00 PM' },
          friday: { open: '08:00 AM', close: '07:00 PM' },
          saturday: { open: '09:00 AM', close: '05:00 PM' },
          sunday: { open: '09:00 AM', close: '03:00 PM' },
        },
        services: ['Physiotherapy', 'Orthopedic', 'Rehabilitation'],
        capacity: 25,
        status: 'active',
      },
    ];

    const createdCenters = await OfflineCenter.insertMany(centers);
    console.log(`✅ Created ${createdCenters.length} centers:`);
    
    createdCenters.forEach((center, index) => {
      console.log(`\n📍 Center ${index + 1}:`);
      console.log(`   Name: ${center.name}`);
      console.log(`   Address: ${center.address}`);
      console.log(`   City: ${center.city}`);
      console.log(`   Phone: ${center.phone}`);
      console.log(`   Capacity: ${center.capacity}`);
      console.log(`   ID: ${center._id}`);
    });

    console.log('\n✅ Centers created successfully!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error creating centers:', error.message);
    process.exit(1);
  }
};

createCenters();
