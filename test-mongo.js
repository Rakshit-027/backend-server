require('dotenv').config();
const mongoose = require('mongoose');

(async () => {
  try {
    console.log('Trying to connect to:', process.env.MONGODB_URI);
    const conn = await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    console.log('Connected OK');
    await mongoose.disconnect();
  } catch (err) {
    console.error('Connect error:');
    console.error(err);
  } finally {
    process.exit(0);
  }
})();
