import express from 'express';
import { verifyGuestToken } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { db } from '../config/firebase.js';
import { PermissionResolver } from '../utils/permissions.js';
import { StorageService } from '../services/storageService.js';
import { body, validationResult } from 'express-validator';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

/**
 * POST /api/guests/session
 * Generate a guest session token from QR code
 */
router.post('/session', [
  body('qrId').notEmpty().withMessage('QR ID is required'),
  body('name').optional().isString(),
  body('phone').optional().isString(),
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { qrId, name, phone } = req.body;

  // Get QR configuration
  const qrDoc = await db.collection('qrs').doc(qrId).get();
  if (!qrDoc.exists) {
    return res.status(404).json({ error: 'QR code not found' });
  }

  const qrData = qrDoc.data();

  // Check if QR is active
  if (!qrData.isActive) {
    return res.status(403).json({ error: 'QR code is inactive' });
  }

  // Check event expiry
  const eventDoc = await db.collection('events').doc(qrData.eventId).get();
  if (!eventDoc.exists) {
    return res.status(404).json({ error: 'Event not found' });
  }

  const eventData = eventDoc.data();
  if (eventData.expiresAt && eventData.expiresAt.toDate() < new Date()) {
    return res.status(403).json({ error: 'Event has expired' });
  }

  // Validate required fields
  if (qrData.nameRequired && !name) {
    return res.status(400).json({ error: 'Name is required for this QR code' });
  }

  if (qrData.phoneRequired && !phone) {
    return res.status(400).json({ error: 'Phone is required for this QR code' });
  }

  // Generate session token
  const sessionToken = uuidv4();

  // Determine permissions based on QR configuration
  const permissions = {
    canView: qrData.canView || false,
    canUpload: qrData.canUpload || false,
    canDownload: qrData.canDownload || false,
    uploadRequiresApproval: qrData.uploadRequiresApproval || false,
  };

  // Create guest session
  const sessionData = {
    qrId,
    eventId: qrData.eventId,
    name: name || null,
    phone: phone || null,
    permissions,
    isActive: true,
    createdAt: new Date(),
    expiresAt: eventData.expiresAt || null, // Session expires when event expires
  };

  await db.collection('guest_sessions').doc(sessionToken).set(sessionData);

  res.status(201).json({
    sessionToken,
    permissions,
    expiresAt: sessionData.expiresAt,
  });
}));

/**
 * GET /api/guests/session/me
 * Get current guest session info
 */
router.get('/session/me', verifyGuestToken, asyncHandler(async (req, res) => {
  const { guest } = req;

  res.json({
    sessionId: guest.sessionId,
    name: guest.name,
    phone: guest.phone,
    permissions: guest.permissions,
  });
}));

/**
 * GET /api/guests/media
 * Get media accessible to guest (based on QR permissions)
 */
router.get('/media', verifyGuestToken, asyncHandler(async (req, res) => {
  const { guest } = req;

  // Check if guest can view
  const canView = await PermissionResolver.canGuestView(guest);
  if (!canView) {
    return res.status(403).json({ error: 'You do not have permission to view media' });
  }

  // Get media for this event
  let query = db.collection('media')
    .where('eventId', '==', guest.eventId);

  // If upload requires approval, only show approved media
  if (guest.permissions.uploadRequiresApproval) {
    query = query.where('isApproved', '==', true);
  }

  const snapshot = await query.get();
  const media = [];

  snapshot.forEach(doc => {
    const mediaData = doc.data();
    media.push({
      id: doc.id,
      fileType: mediaData.fileType,
      type: mediaData.type,
      uploadedAt: mediaData.uploadedAt,
      uploadedBy: mediaData.uploadedBy,
      // Base64 data will be returned via the individual media endpoint
    });
  });

  res.json({ media });
}));

/**
 * POST /api/guests/media/upload-request
 * Request permission to upload media and get a signed URL
 */
router.post('/media/upload-request', verifyGuestToken, [
  body('fileName').notEmpty().withMessage('File name is required'),
  body('fileType').notEmpty().withMessage('File type is required'),
  body('fileSize').isInt({ min: 1 }).withMessage('File size in bytes is required'),
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { guest } = req;
  const { fileName, fileType, fileSize } = req.body;

  // Check if guest can upload
  const canUpload = await PermissionResolver.canGuestUpload(guest);
  if (!canUpload) {
    return res.status(403).json({ error: 'You do not have permission to upload media' });
  }

  // Check storage limits
  const storageInfo = await PermissionResolver.checkStorageLimit(guest.eventId);
  if (!storageInfo.allowed) {
    return res.status(403).json({ 
      error: 'Storage limit exceeded',
      details: storageInfo,
    });
  }

  // Check if file size would exceed limit
  const fileSizeGB = fileSize / (1024 * 1024 * 1024);
  if (storageInfo.remainingGB < fileSizeGB) {
    return res.status(403).json({ 
      error: 'File size exceeds remaining storage',
      remainingGB: storageInfo.remainingGB,
    });
  }

  // Generate signed URL for upload
  try {
    const { uploadUrl, filePath, fileName: storageFileName } = await StorageService.getUploadUrl(
      guest.eventId,
      fileType,
      fileName
    );

    res.json({
      uploadUrl,
      filePath,
      storageFileName,
      requestId: uuidv4() // Can be used for tracking
    });
  } catch (error) {
    console.error('Error generating upload URL:', error);
    res.status(500).json({ error: 'Failed to generate upload URL' });
  }
}));

/**
 * POST /api/guests/media/upload-complete
 * Notify backend that upload is complete and create media record
 */
router.post('/media/upload-complete', verifyGuestToken, [
  body('fileName').notEmpty().withMessage('File name is required'),
  body('fileType').notEmpty().withMessage('File type is required'),
  body('fileSize').isInt({ min: 1 }).withMessage('File size in bytes is required'),
  body('filePath').notEmpty().withMessage('Storage file path is required'),
  body('storageFileName').notEmpty().withMessage('Storage file name is required'),
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { guest } = req;
  const { fileName, fileType, fileSize, filePath, storageFileName } = req.body;

  // Verify guest permissions again
  const canUpload = await PermissionResolver.canGuestUpload(guest);
  if (!canUpload) {
    return res.status(403).json({ error: 'You do not have permission to upload media' });
  }

  // Determine media type
  const isImage = fileType.startsWith('image/');
  const isVideo = fileType.startsWith('video/');
  const type = isImage ? 'photo' : isVideo ? 'video' : 'other';

  // Create media record
  const mediaData = {
    eventId: guest.eventId,
    qrId: guest.qrId,
    sessionId: guest.sessionId,
    fileName: storageFileName,
    originalFileName: fileName,
    filePath, // Store the path in Firebase Storage
    fileType,
    sizeBytes: fileSize,
    type,
    isApproved: !guest.permissions.uploadRequiresApproval,
    uploadedBy: guest.name || 'Guest',
    uploadedAt: new Date(),
    metadata: {},
  };

  const mediaRef = await db.collection('media').add(mediaData);

  res.status(201).json({
    message: 'Upload recorded successfully',
    mediaId: mediaRef.id,
    requiresApproval: guest.permissions.uploadRequiresApproval,
  });
}));

export default router;
