// Fills the database with demo users and requests:  npm run seed
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const config = require('./config');
const User = require('./models/User');
const ServiceRequest = require('./models/ServiceRequest');

async function run() {
  await mongoose.connect(config.mongoUri);
  await Promise.all([User.deleteMany({}), ServiceRequest.deleteMany({})]);

  const hash = (pw) => bcrypt.hash(pw, 10);
  const [admin, ali, sara] = await User.create([
    { name: 'Campus Admin', email: 'admin@campus.edu', password: await hash('Admin@123'), role: 'admin' },
    { name: 'Ali Raza', email: 'ali@campus.edu', password: await hash('Student@123') },
    { name: 'Sara Khan', email: 'sara@campus.edu', password: await hash('Student@123') },
  ]);

  await ServiceRequest.insertMany([
    { createdBy: ali._id, category: 'IT Support', description: 'Wi-Fi is down in Block C', priority: 'High' },
    { createdBy: ali._id, category: 'Library', description: 'Need access to journal database', status: 'Assigned', assignedTo: 'Library desk' },
    { createdBy: ali._id, category: 'Maintenance', description: 'Broken chair in room 12', status: 'Resolved' },
    { createdBy: sara._id, category: 'Transport', description: 'Bus 4 skipped the Saddar stop', status: 'In Progress', assignedTo: 'Transport office' },
    { createdBy: sara._id, category: 'IT Support', description: 'Projector in lab 3 not working', status: 'Closed' },
    { createdBy: sara._id, category: 'Lost & Found', description: 'Lost a blue notebook near the cafe' },
  ]);

  console.log('Seeded. Accounts:');
  console.log(`  admin  ${admin.email} / Admin@123`);
  console.log('  student ali@campus.edu / Student@123');
  console.log('  student sara@campus.edu / Student@123');
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
