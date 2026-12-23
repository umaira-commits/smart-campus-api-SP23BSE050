const express = require('express');
const ServiceRequest = require('../models/ServiceRequest');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { CATEGORIES, PRIORITIES } = require('../utils/constants');
const { STATUSES, canTransition } = require('../utils/workflow');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.use(authenticate);

function isOwnerOrAdmin(user, doc) {
  return user.role === 'admin' || String(doc.createdBy) === user.id;
}

function validateFields({ category, description, priority }, { partial = false } = {}) {
  if (!partial || category !== undefined) {
    if (!CATEGORIES.includes(category)) return `category must be one of: ${CATEGORIES.join(', ')}`;
  }
  if (!partial || description !== undefined) {
    if (typeof description !== 'string' || description.trim().length < 5) {
      return 'description must be a string of at least 5 characters';
    }
  }
  if (priority !== undefined && !PRIORITIES.includes(priority)) {
    return `priority must be one of: ${PRIORITIES.join(', ')}`;
  }
  return null;
}

// POST /api/requests - create a request
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const problem = validateFields(body);
    if (problem) return res.status(400).json({ message: problem });

    const request = await ServiceRequest.create({
      createdBy: req.user.id,
      category: body.category,
      description: body.description,
      priority: body.priority,
    });
    res.status(201).json({ request });
  })
);

// GET /api/requests?status=&category=&page=&limit=
// Students see their own requests, administrators see all of them.
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);

    const filter = {};
    if (req.user.role !== 'admin') filter.createdBy = req.user.id;

    if (req.query.status !== undefined) {
      if (!STATUSES.includes(req.query.status)) {
        return res.status(400).json({ message: 'Unknown status filter' });
      }
      filter.status = req.query.status;
    }
    if (req.query.category !== undefined) {
      if (!CATEGORIES.includes(req.query.category)) {
        return res.status(400).json({ message: 'Unknown category filter' });
      }
      filter.category = req.query.category;
    }

    const [data, total] = await Promise.all([
      ServiceRequest.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      ServiceRequest.countDocuments(filter),
    ]);

    res.json({ data, page, limit, total });
  })
);

// GET /api/requests/stats/unresolved-by-category  (administrators only)
router.get(
  '/stats/unresolved-by-category',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const data = await ServiceRequest.aggregate([
      { $match: { status: { $in: ['Submitted', 'Assigned', 'In Progress'] } } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $project: { _id: 0, category: '$_id', count: 1 } },
      { $sort: { category: 1 } },
    ]);
    res.json({ data });
  })
);

// GET /api/requests/:id
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const request = await ServiceRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ message: 'Request not found' });

    if (!isOwnerOrAdmin(req.user, request)) {
      return res.status(403).json({ message: 'You can only view your own requests' });
    }

    res.json({ request });
  })
);

// PUT /api/requests/:id - edit category / description / priority
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const request = await ServiceRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ message: 'Request not found' });

    if (!isOwnerOrAdmin(req.user, request)) {
      return res.status(403).json({ message: 'You can only edit your own requests' });
    }
    if (req.user.role !== 'admin' && request.status !== 'Submitted') {
      return res.status(409).json({ message: 'Only requests that are still Submitted can be edited' });
    }

    const body = req.body || {};
    const problem = validateFields(body, { partial: true });
    if (problem) return res.status(400).json({ message: problem });

    for (const field of ['category', 'description', 'priority']) {
      if (body[field] !== undefined) request[field] = body[field];
    }
    await request.save();
    res.json({ request });
  })
);

// PATCH /api/requests/:id/status  (administrators only)
router.patch(
  '/:id/status',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { status } = req.body || {};
    if (!STATUSES.includes(status)) {
      return res.status(400).json({ message: `status must be one of: ${STATUSES.join(', ')}` });
    }

    const request = await ServiceRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ message: 'Request not found' });

    if (!canTransition(request.status, status)) {
      return res
        .status(400)
        .json({ message: `Cannot change status from "${request.status}" to "${status}"` });
    }

    request.status = status;
    await request.save();
    res.json({ request });
  })
);

// PATCH /api/requests/:id/assign  (administrators only)
router.patch(
  '/:id/assign',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { assignedTo } = req.body || {};
    if (typeof assignedTo !== 'string' || !assignedTo.trim()) {
      return res.status(400).json({ message: 'assignedTo is required' });
    }

    const request = await ServiceRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ message: 'Request not found' });

    if (!canTransition(request.status, 'Assigned')) {
      return res.status(400).json({ message: `A "${request.status}" request cannot be assigned` });
    }

    request.assignedTo = assignedTo;
    request.status = 'Assigned';
    await request.save();
    res.json({ request });
  })
);

// DELETE /api/requests/:id
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const request = await ServiceRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ message: 'Request not found' });

    if (!isOwnerOrAdmin(req.user, request)) {
      return res.status(403).json({ message: 'You can only delete your own requests' });
    }
    if (req.user.role !== 'admin' && request.status !== 'Submitted') {
      return res.status(409).json({ message: 'Only requests that are still Submitted can be deleted' });
    }

    await request.deleteOne();
    res.status(204).send();
  })
);

module.exports = router;
