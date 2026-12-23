const mongoose = require('mongoose');
const app = require('./app');
const config = require('./config');

mongoose
  .connect(config.mongoUri)
  .then(() => {
    app.listen(config.port, () => {
      console.log(`Smart Campus API listening on http://localhost:${config.port}`);
    });
  })
  .catch((err) => {
    console.error('Could not connect to MongoDB:', err.message);
    process.exit(1);
  });
