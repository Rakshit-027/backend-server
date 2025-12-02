const mongoose = require('mongoose');
require('dotenv').config();

const OfflineCenter = require('../models/OfflineCenter');
const TimeSlot = require('../models/TimeSlot');

const seedData = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/physiophy', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('Connected to MongoDB');

    // Clear existing data
    await OfflineCenter.deleteMany({});
    await TimeSlot.deleteMany({});
    console.log('Cleared existing data');

    // Create centers
    const centers = await OfflineCenter.insertMany([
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
          sunday: { open: 'closed', close: 'closed' },
        },
        services: ['Physiotherapy', 'Orthopedic'],
        capacity: 15,
        status: 'active',
      },
      {
        name: 'Medical Square Center',
        address: 'Suite 201, Medical Square Building',
        city: 'Nagpur',
        state: 'Maharashtra',
        phone: '7777777777',
        email: 'medical@physiophy.com',
        latitude: 21.1450,
        longitude: 79.1000,
        operatingHours: {
          monday: { open: '10:00 AM', close: '08:00 PM' },
          tuesday: { open: '10:00 AM', close: '08:00 PM' },
          wednesday: { open: '10:00 AM', close: '08:00 PM' },
          thursday: { open: '10:00 AM', close: '08:00 PM' },
          friday: { open: '10:00 AM', close: '08:00 PM' },
          saturday: { open: '10:00 AM', close: '06:00 PM' },
          sunday: { open: '10:00 AM', close: '04:00 PM' },
        },
        services: ['Physiotherapy', 'Rehabilitation', 'Sports Medicine', 'Orthopedic'],
        capacity: 25,
        status: 'active',
      },
    ]);

    console.log(`Created ${centers.length} centers`);

    // Create time slots for next 14 days
    const slots = [];
    const today = new Date();

    for (let centerId of centers) {
      for (let dayOffset = 1; dayOffset <= 14; dayOffset++) {
        const date = new Date(today);
        date.setDate(date.getDate() + dayOffset);
        const dateString = date.toISOString().split('T')[0];

        const timeArray = ['09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM',
          '02:00 PM', '02:30 PM', '03:00 PM', '03:30 PM', '04:00 PM', '04:30 PM'];

        for (const time of timeArray) {
          slots.push({
            centerId: centerId._id,
            date: dateString,
            time: time,
            duration: 30,
            capacity: 2,
            booked: 0,
            status: 'available',
          });
        }
      }
    }

    await TimeSlot.insertMany(slots);
    console.log(`Created ${slots.length} time slots`);

    console.log('Seed data inserted successfully!');
    process.exit(0);
  } catch (error) {
    console.error('Error seeding data:', error);
    process.exit(1);
  }
};

seedData();
