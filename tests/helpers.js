const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../src/config');
const User = require('../src/models/User');

let memoryServer;

// Uses TEST_MONGODB_URI if set, otherwise starts a temporary in-memory MongoDB
// (the first run downloads a MongoDB binary, so it needs internet once).
async function connectTestDb() {
  let uri = process.env.TEST_MONGODB_URI;
  if (!uri) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri();
  }
  await mongoose.connect(uri, { dbName: `smart_campus_test_${process.pid}` });
}

async function clearDb() {
  for (const collection of Object.values(mongoose.connection.collections)) {
    await collection.deleteMany({});
  }
}

async function disconnectTestDb() {
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
}

async function createUser({ name = 'Test User', email, password = 'Passw0rd!', role = 'student' }) {
  return User.create({ name, email, password: await bcrypt.hash(password, 10), role });
}

// Builds a valid token directly, without calling the login endpoint.
function tokenFor(user) {
  return jwt.sign({ sub: String(user._id), role: user.role, email: user.email }, config.jwtSecret, {
    expiresIn: '1h',
  });
}

module.exports = { connectTestDb, clearDb, disconnectTestDb, createUser, tokenFor };
