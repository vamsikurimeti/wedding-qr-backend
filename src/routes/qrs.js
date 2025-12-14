import express from 'express';
import { verifyToken, requireEventAdmin } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { db } from '../config/firebase.js';
import { PermissionResolver } from '../utils/permissions.js';
import { body, validationResult } from 'express-validator';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// All routes require authentication
router.use(verifyToken);

/**
 * GET /api/qrs
 * Get all QR codes for events the user has access to
 */
router.get('/', asyncHandler(async (req, res) => {
  const { user } = req;
  const { eventId } = req.query;

  let query = db.collection('qrs');

  if (eventId) {
    // Check if user can access this event
    const canAccess = await PermissionResolver.canAccessEvent(user, eventId);
    if (!canAccess) {
      return res.status(403).json({ error: 'Access denied' });
    }
    query = query.where('eventId', '==', eventId);
  } else {
    // Get all events user can access
    const eventsSnapshot = await db.collection('events').get();
    const accessibleEventIds = [];

    for (const doc of eventsSnapshot.docs) {
      const canAccess = await PermissionResolver.canAccessEvent(user, doc.id);
      if (canAccess) {
        accessibleEventIds.push(doc.id);
      }
    }

    if (accessibleEventIds.length === 0) {
      return res.json({ qrs: [] });
    }

    query = query.where('eventId', 'in', accessibleEventIds);
  }

  const snapshot = await query.get();
  const qrs = [];

  snapshot.forEach(doc => {
    qrs.push({
      id: doc.id,
      ...doc.data(),
    });
  });

  res.json({ qrs });
}));

/**
 * GET /api/qrs/:qrId
 * Get a specific QR code
 */
router.get('/:qrId', asyncHandler(async (req, res) => {
  const { qrId } = req.params;
  const { user } = req;

  const qrDoc = await db.collection('qrs').doc(qrId).get();

  if (!qrDoc.exists) {
    return res.status(404).json({ error: 'QR code not found' });
  }

  const qrData = qrDoc.data();

  // Check if user can access the event
  const canAccess = await PermissionResolver.canAccessEvent(user, qrData.eventId);
  if (!canAccess) {
    return res.status(403).json({ error: 'Access denied' });
  }

  res.json({
    id: qrDoc.id,
    ...qrData,
  });
}));

/**
 * POST /api/qrs
 * Create a new QR code (event admin or higher)
 */
router.post('/', requireEventAdmin, [
  body('eventId').notEmpty().withMessage('Event ID is required'),
  body('name').notEmpty().withMessage('QR name is required'),
  body('canView').optional().isBoolean().withMessage('canView must be a boolean'),
  body('canUpload').optional().isBoolean().withMessage('canUpload must be a boolean'),
  body('uploadRequiresApproval').optional().isBoolean().withMessage('uploadRequiresApproval must be a boolean'),
  body('nameRequired').optional().isBoolean().withMessage('nameRequired must be a boolean'),
  body('phoneRequired').optional().isBoolean().withMessage('phoneRequired must be a boolean'),
  body('canDownload').optional().isBoolean().withMessage('canDownload must be a boolean'),
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { eventId, name, canView, canUpload, uploadRequiresApproval, nameRequired, phoneRequired, canDownload, metadata } = req.body;
  const { user } = req;

  // Check if user can access the event
  const canAccess = await PermissionResolver.canAccessEvent(user, eventId);
  if (!canAccess) {
    return res.status(403).json({ error: 'Access denied' });
  }

  // Verify event exists
  const eventDoc = await db.collection('events').doc(eventId).get();
  if (!eventDoc.exists) {
    return res.status(400).json({ error: 'Event not found' });
  }

  const qrData = {
    eventId,
    name,
    canView: canView !== undefined ? canView : true,
    canUpload: canUpload !== undefined ? canUpload : true,
    uploadRequiresApproval: uploadRequiresApproval !== undefined ? uploadRequiresApproval : false,
    nameRequired: nameRequired !== undefined ? nameRequired : false,
    phoneRequired: phoneRequired !== undefined ? phoneRequired : false,
    canDownload: canDownload !== undefined ? canDownload : false,
    isActive: true,
    metadata: metadata || {},
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: user.uid,
  };

  const docRef = await db.collection('qrs').add(qrData);

  res.status(201).json({
    id: docRef.id,
    ...qrData,
  });
}));

/**
 * PUT /api/qrs/:qrId
 * Update a QR code
 */
router.put('/:qrId', requireEventAdmin, [
  body('name').optional().notEmpty().withMessage('QR name cannot be empty'),
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { qrId } = req.params;
  const { user } = req;

  const qrDoc = await db.collection('qrs').doc(qrId).get();

  if (!qrDoc.exists) {
    return res.status(404).json({ error: 'QR code not found' });
  }

  const qrData = qrDoc.data();

  // Check if user can access the event
  const canAccess = await PermissionResolver.canAccessEvent(user, qrData.eventId);
  if (!canAccess) {
    return res.status(403).json({ error: 'Access denied' });
  }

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

  await db.collection('qrs').doc(qrId).update(updateData);

  const updatedDoc = await db.collection('qrs').doc(qrId).get();

  res.json({
    id: updatedDoc.id,
    ...updatedDoc.data(),
  });
}));

/**
 * PUT /api/qrs/:qrId/activate
 * Activate a QR code
 */
router.put('/:qrId/activate', requireEventAdmin, asyncHandler(async (req, res) => {
  const { qrId } = req.params;
  const { user } = req;

  const qrDoc = await db.collection('qrs').doc(qrId).get();

  if (!qrDoc.exists) {
    return res.status(404).json({ error: 'QR code not found' });
  }

  const qrData = qrDoc.data();

  // Check if user can access the event
  const canAccess = await PermissionResolver.canAccessEvent(user, qrData.eventId);
  if (!canAccess) {
    return res.status(403).json({ error: 'Access denied' });
  }

  await db.collection('qrs').doc(qrId).update({
    isActive: true,
    updatedAt: new Date(),
  });

  res.json({ message: 'QR code activated' });
}));

/**
 * PUT /api/qrs/:qrId/deactivate
 * Deactivate a QR code
 */
router.put('/:qrId/deactivate', requireEventAdmin, asyncHandler(async (req, res) => {
  const { qrId } = req.params;
  const { user } = req;

  const qrDoc = await db.collection('qrs').doc(qrId).get();

  if (!qrDoc.exists) {
    return res.status(404).json({ error: 'QR code not found' });
  }

  const qrData = qrDoc.data();

  // Check if user can access the event
  const canAccess = await PermissionResolver.canAccessEvent(user, qrData.eventId);
  if (!canAccess) {
    return res.status(403).json({ error: 'Access denied' });
  }

  await db.collection('qrs').doc(qrId).update({
    isActive: false,
    updatedAt: new Date(),
  });

  res.json({ message: 'QR code deactivated' });
}));

export default router;
