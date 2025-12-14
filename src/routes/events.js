import express from 'express';
import { verifyToken, requireEventAdmin, requirePlatformAdmin } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { db } from '../config/firebase.js';
import { PermissionResolver } from '../utils/permissions.js';
import { body, validationResult } from 'express-validator';

const router = express.Router();

// All routes require authentication
router.use(verifyToken);

/**
 * GET /api/events
 * Get all events (filtered by user role)
 */
router.get('/', asyncHandler(async (req, res) => {
  const { user } = req;

  let query = db.collection('events');

  // Event admins can only see their assigned events
  if (user.role === 'event_admin') {
    query = query.where('adminIds', 'array-contains', user.uid);
  }

  const snapshot = await query.get();
  const events = [];

  snapshot.forEach(doc => {
    events.push({
      id: doc.id,
      ...doc.data(),
    });
  });

  res.json({ events });
}));

/**
 * GET /api/events/:eventId
 * Get a specific event
 */
router.get('/:eventId', asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  const { user } = req;

  // Check permissions
  const canAccess = await PermissionResolver.canAccessEvent(user, eventId);
  if (!canAccess) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const eventDoc = await db.collection('events').doc(eventId).get();

  if (!eventDoc.exists) {
    return res.status(404).json({ error: 'Event not found' });
  }

  res.json({
    id: eventDoc.id,
    ...eventDoc.data(),
  });
}));

/**
 * POST /api/events
 * Create a new event (platform admin or super admin only)
 */
router.post('/', requirePlatformAdmin, [
  body('name').notEmpty().withMessage('Event name is required'),
  body('pricingPlanId').notEmpty().withMessage('Pricing plan ID is required'),
  body('expiresAt').optional().isISO8601().withMessage('Expiry date must be a valid ISO 8601 date'),
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { name, description, pricingPlanId, adminIds, expiresAt, metadata } = req.body;

  // Verify pricing plan exists
  const planDoc = await db.collection('pricing_plans').doc(pricingPlanId).get();
  if (!planDoc.exists) {
    return res.status(400).json({ error: 'Pricing plan not found' });
  }

  const eventData = {
    name,
    description: description || '',
    pricingPlanId,
    adminIds: adminIds || [],
    expiresAt: expiresAt ? new Date(expiresAt) : null,
    metadata: metadata || {},
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const docRef = await db.collection('events').add(eventData);

  res.status(201).json({
    id: docRef.id,
    ...eventData,
  });
}));

/**
 * PUT /api/events/:eventId
 * Update an event
 */
router.put('/:eventId', requireEventAdmin, [
  body('name').optional().notEmpty().withMessage('Event name cannot be empty'),
  body('expiresAt').optional().isISO8601().withMessage('Expiry date must be a valid ISO 8601 date'),
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { eventId } = req.params;
  const { user } = req;

  // Check permissions
  const canAccess = await PermissionResolver.canAccessEvent(user, eventId);
  if (!canAccess) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const updateData = {
    ...req.body,
    updatedAt: new Date(),
  };

  // Convert expiresAt to Date if provided
  if (updateData.expiresAt) {
    updateData.expiresAt = new Date(updateData.expiresAt);
  }

  // Remove undefined fields
  Object.keys(updateData).forEach(key => {
    if (updateData[key] === undefined) {
      delete updateData[key];
    }
  });

  await db.collection('events').doc(eventId).update(updateData);

  const updatedDoc = await db.collection('events').doc(eventId).get();

  res.json({
    id: updatedDoc.id,
    ...updatedDoc.data(),
  });
}));

/**
 * PUT /api/events/:eventId/admins
 * Assign admins to an event (platform admin or super admin only)
 */
router.put('/:eventId/admins', requirePlatformAdmin, [
  body('adminIds').isArray().withMessage('adminIds must be an array'),
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { eventId } = req.params;
  const { adminIds } = req.body;

  await db.collection('events').doc(eventId).update({
    adminIds,
    updatedAt: new Date(),
  });

  res.json({ message: 'Admins updated successfully' });
}));

/**
 * GET /api/events/:eventId/storage-usage
 * Get storage usage for an event
 */
router.get('/:eventId/storage-usage', requireEventAdmin, asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  const { user } = req;

  // Check permissions
  const canAccess = await PermissionResolver.canAccessEvent(user, eventId);
  if (!canAccess) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const storageInfo = await PermissionResolver.checkStorageLimit(eventId);

  res.json(storageInfo);
}));

export default router;
