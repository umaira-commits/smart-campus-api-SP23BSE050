const mongoose = require('mongoose');
const { CATEGORIES, PRIORITIES } = require('../utils/constants');
const { STATUSES } = require('../utils/workflow');

const serviceRequestSchema = new mongoose.Schema(
  {
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    category: { type: String, enum: CATEGORIES, required: true },
    description: { type: String, required: true, trim: true, minlength: 5, maxlength: 1000 },
    priority: { type: String, enum: PRIORITIES, default: 'Medium' },
    status: { type: String, enum: STATUSES, default: 'Submitted' },
    assignedTo: { type: String, trim: true, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ServiceRequest', serviceRequestSchema);
