import express from 'express';
import { requireSuperAdmin, verifyToken } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { db } from '../config/firebase.js';
import { body, validationResult } from 'express-validator';

const router = express.Router();

// All routes require super admin authentication
router.use(verifyToken);
router.use(requireSuperAdmin);

/**
 * GET /api/super-admin/pricing-plans
 * Get all pricing plans
 */
router.get('/pricing-plans', asyncHandler(async (req, res) => {
  const snapshot = await db.collection('pricing_plans').get();
  const plans = [];
  
  snapshot.forEach(doc => {
    plans.push({
      id: doc.id,
      ...doc.data(),
    });
  });

  res.json({ plans });
}));

/**
 * POST /api/super-admin/pricing-plans
 * Create a new pricing plan
 */
router.post('/pricing-plans', [
  body('name').notEmpty().withMessage('Name is required'),
  body('storageLimitGB').isFloat({ min: 0 }).withMessage('Storage limit must be a positive number'),
  body('price').optional().isFloat({ min: 0 }).withMessage('Price must be a positive number'),
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { name, storageLimitGB, price, features, isActive = true } = req.body;

  const planData = {
    name,
    storageLimitGB: parseFloat(storageLimitGB),
    price: price ? parseFloat(price) : null,
    features: features || [],
    isActive,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const docRef = await db.collection('pricing_plans').add(planData);

  res.status(201).json({
    id: docRef.id,
    ...planData,
  });
}));

/**
 * PUT /api/super-admin/pricing-plans/:planId
 * Update a pricing plan
 */
router.put('/pricing-plans/:planId', [
  body('name').optional().notEmpty().withMessage('Name cannot be empty'),
  body('storageLimitGB').optional().isFloat({ min: 0 }).withMessage('Storage limit must be a positive number'),
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { planId } = req.params;
  const updateData = {
    ...req.body,
    updatedAt: new Date(),
  };

  // Remove undefined fields
  Object.keys(updateData).forEach(key => {
    if (updateData[key] === undefined) {
      delete updateData[key];
    }
  });

  await db.collection('pricing_plans').doc(planId).update(updateData);

  const updatedDoc = await db.collection('pricing_plans').doc(planId).get();

  res.json({
    id: updatedDoc.id,
    ...updatedDoc.data(),
  });
}));

/**
 * DELETE /api/super-admin/pricing-plans/:planId
 * Delete a pricing plan (soft delete by setting isActive to false)
 */
router.delete('/pricing-plans/:planId', asyncHandler(async (req, res) => {
  const { planId } = req.params;

  await db.collection('pricing_plans').doc(planId).update({
    isActive: false,
    updatedAt: new Date(),
  });

  res.json({ message: 'Pricing plan deactivated' });
}));

/**
 * GET /api/super-admin/users
 * Get all users with pagination
 */
router.get('/users', asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, role, isActive } = req.query;
  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);

  let query = db.collection('users');

  if (role) {
    query = query.where('role', '==', role);
  }

  if (isActive !== undefined) {
    query = query.where('isActive', '==', isActive === 'true');
  }

  const snapshot = await query
    .limit(limitNum)
    .offset((pageNum - 1) * limitNum)
    .get();

  const users = [];
  snapshot.forEach(doc => {
    users.push({
      id: doc.id,
      ...doc.data(),
    });
  });

  res.json({ users, page: pageNum, limit: limitNum });
}));

/**
 * GET /api/super-admin/users/:userId
 * Get a specific user by ID
 */
router.get('/users/:userId', asyncHandler(async (req, res) => {
  const { userId } = req.params;

  const userDoc = await db.collection('users').doc(userId).get();

  if (!userDoc.exists) {
    return res.status(404).json({ error: 'User not found' });
  }

  res.json({
    id: userDoc.id,
    ...userDoc.data(),
  });
}));

/**
 * PUT /api/super-admin/users/:userId/enable
 * Enable a user
 */
router.put('/users/:userId/enable', asyncHandler(async (req, res) => {
  const { userId } = req.params;

  await db.collection('users').doc(userId).update({
    isActive: true,
    updatedAt: new Date(),
  });

  res.json({ message: 'User enabled' });
}));

/**
 * PUT /api/super-admin/users/:userId/disable
 * Disable a user
 */
router.put('/users/:userId/disable', asyncHandler(async (req, res) => {
  const { userId } = req.params;

  await db.collection('users').doc(userId).update({
    isActive: false,
    updatedAt: new Date(),
  });

  res.json({ message: 'User disabled' });
}));

/**
 * GET /api/super-admin/platform-usage
 * Get platform usage statistics
 */
router.get('/platform-usage', asyncHandler(async (req, res) => {
  // Get total events
  const eventsSnapshot = await db.collection('events').get();
  const totalEvents = eventsSnapshot.size;

  // Get total users
  const usersSnapshot = await db.collection('users').get();
  const totalUsers = usersSnapshot.size;
  const activeUsers = usersSnapshot.docs.filter(doc => doc.data().isActive).length;

  // Get total media files
  const mediaSnapshot = await db.collection('media').get();
  const totalMedia = mediaSnapshot.size;

  // Calculate total storage used
  let totalStorageBytes = 0;
  mediaSnapshot.forEach(doc => {
    totalStorageBytes += doc.data().sizeBytes || 0;
  });
  const totalStorageGB = totalStorageBytes / (1024 * 1024 * 1024);

  // Get total QR codes
  const qrsSnapshot = await db.collection('qrs').get();
  const totalQRs = qrsSnapshot.size;
  const activeQRs = qrsSnapshot.docs.filter(doc => doc.data().isActive).length;

  res.json({
    events: {
      total: totalEvents,
    },
    users: {
      total: totalUsers,
      active: activeUsers,
    },
    media: {
      total: totalMedia,
      totalStorageGB: totalStorageGB.toFixed(2),
    },
    qrs: {
      total: totalQRs,
      active: activeQRs,
    },
  });
}));

export default router;
