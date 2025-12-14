import express from 'express';
import { verifyToken, requireEventAdmin } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { db } from '../config/firebase.js';
import { PermissionResolver } from '../utils/permissions.js';
import { StorageService } from '../services/storageService.js';

const router = express.Router();

// All routes require authentication
router.use(verifyToken);

/**
 * GET /api/media
 * Get media for events the user has access to
 */
router.get('/', asyncHandler(async (req, res) => {
  const { user } = req;
  const { eventId, qrId, isApproved, page = 1, limit = 50 } = req.query;

  let query = db.collection('media');

  if (eventId) {
    // Check if user can access this event
    const canAccess = await PermissionResolver.canAccessEvent(user, eventId);
    if (!canAccess) {
      return res.status(403).json({ error: 'Access denied' });
    }
    query = query.where('eventId', '==', eventId);
  }

  if (qrId) {
    query = query.where('qrId', '==', qrId);
  }

  if (isApproved !== undefined) {
    query = query.where('isApproved', '==', isApproved === 'true');
  }

  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);

  const snapshot = await query
    .orderBy('uploadedAt', 'desc')
    .limit(limitNum)
    .offset((pageNum - 1) * limitNum)
    .get();

  const media = [];
  snapshot.forEach(doc => {
    const mediaData = doc.data();
    // Don't include base64Data in list view for performance
    const { base64Data, ...mediaWithoutData } = mediaData;
    media.push({
      id: doc.id,
      ...mediaWithoutData,
    });
  });

  res.json({ media, page: pageNum, limit: limitNum });
}));

/**
 * GET /api/media/:mediaId
 * Get a specific media item
 */
router.get('/:mediaId', asyncHandler(async (req, res) => {
  const { mediaId } = req.params;
  const { user } = req;

  const mediaDoc = await db.collection('media').doc(mediaId).get();

  if (!mediaDoc.exists) {
    return res.status(404).json({ error: 'Media not found' });
  }

  const mediaData = mediaDoc.data();

  // Check if user can access the event
  const canAccess = await PermissionResolver.canAccessEvent(user, mediaData.eventId);
  if (!canAccess) {
    return res.status(403).json({ error: 'Access denied' });
  }

  // Return media with download URL
  let downloadUrl = null;
  if (mediaData.filePath) {
    try {
      downloadUrl = await StorageService.getDownloadUrl(mediaData.filePath);
    } catch (error) {
      console.error('Error generating download URL:', error);
    }
  }

  res.json({
    id: mediaDoc.id,
    ...mediaData,
    downloadUrl,
    // Deprecated but kept for backward compatibility if data exists
    dataUri: mediaData.base64Data 
      ? `data:${mediaData.fileType};base64,${mediaData.base64Data}`
      : null,
  });
}));

/**
 * PUT /api/media/:mediaId/approve
 * Approve a media item (event admin or higher)
 */
router.put('/:mediaId/approve', requireEventAdmin, asyncHandler(async (req, res) => {
  const { mediaId } = req.params;
  const { user } = req;

  const mediaDoc = await db.collection('media').doc(mediaId).get();

  if (!mediaDoc.exists) {
    return res.status(404).json({ error: 'Media not found' });
  }

  const mediaData = mediaDoc.data();

  // Check if user can access the event
  const canAccess = await PermissionResolver.canAccessEvent(user, mediaData.eventId);
  if (!canAccess) {
    return res.status(403).json({ error: 'Access denied' });
  }

  await db.collection('media').doc(mediaId).update({
    isApproved: true,
    approvedAt: new Date(),
    approvedBy: user.uid,
  });

  res.json({ message: 'Media approved' });
}));

/**
 * PUT /api/media/:mediaId/reject
 * Reject a media item (event admin or higher)
 */
router.put('/:mediaId/reject', requireEventAdmin, asyncHandler(async (req, res) => {
  const { mediaId } = req.params;
  const { user } = req;
  const { reason } = req.body;

  const mediaDoc = await db.collection('media').doc(mediaId).get();

  if (!mediaDoc.exists) {
    return res.status(404).json({ error: 'Media not found' });
  }

  const mediaData = mediaDoc.data();

  // Check if user can access the event
  const canAccess = await PermissionResolver.canAccessEvent(user, mediaData.eventId);
  if (!canAccess) {
    return res.status(403).json({ error: 'Access denied' });
  }

  await db.collection('media').doc(mediaId).update({
    isApproved: false,
    rejectedAt: new Date(),
    rejectedBy: user.uid,
    rejectionReason: reason || null,
  });

  res.json({ message: 'Media rejected' });
}));

/**
 * DELETE /api/media/:mediaId
 * Delete a media item (event admin or higher)
 */
router.delete('/:mediaId', requireEventAdmin, asyncHandler(async (req, res) => {
  const { mediaId } = req.params;
  const { user } = req;

  const mediaDoc = await db.collection('media').doc(mediaId).get();

  if (!mediaDoc.exists) {
    return res.status(404).json({ error: 'Media not found' });
  }

  const mediaData = mediaDoc.data();

  // Check if user can access the event
  const canAccess = await PermissionResolver.canAccessEvent(user, mediaData.eventId);
  if (!canAccess) {
    return res.status(403).json({ error: 'Access denied' });
  }

  // Delete from Firestore (base64 data is stored in the document, so deleting the document removes it)
  await db.collection('media').doc(mediaId).delete();

  res.json({ message: 'Media deleted' });
}));

/**
 * GET /api/media/:mediaId/download
 * Get secure download URL (if user has download permission)
 */
router.get('/:mediaId/download', asyncHandler(async (req, res) => {
  const { mediaId } = req.params;
  const { user, guest } = req;

  const mediaDoc = await db.collection('media').doc(mediaId).get();

  if (!mediaDoc.exists) {
    return res.status(404).json({ error: 'Media not found' });
  }

  const mediaData = mediaDoc.data();

  // If guest, check download permission
  if (guest) {
    const canDownload = await PermissionResolver.canGuestDownload(guest);
    if (!canDownload) {
      return res.status(403).json({ error: 'Download permission denied' });
    }

    // Verify media belongs to guest's event
    if (mediaData.eventId !== guest.eventId) {
      return res.status(403).json({ error: 'Access denied' });
    }
  } else if (user) {
    // If admin, check event access
    const canAccess = await PermissionResolver.canAccessEvent(user, mediaData.eventId);
    if (!canAccess) {
      return res.status(403).json({ error: 'Access denied' });
    }
  } else {
    return res.status(401).json({ error: 'Authentication required' });
  }

  // Handle legacy base64 data
  if (mediaData.base64Data) {
    return res.json({
      dataUri: `data:${mediaData.fileType};base64,${mediaData.base64Data}`,
      fileName: mediaData.originalFileName || mediaData.fileName,
      fileType: mediaData.fileType,
      isLegacy: true
    });
  }

  if (!mediaData.filePath) {
    return res.status(404).json({ error: 'Media file path not found' });
  }

  try {
    const downloadUrl = await StorageService.getDownloadUrl(mediaData.filePath);

    res.json({
      downloadUrl,
      fileName: mediaData.originalFileName || mediaData.fileName,
      fileType: mediaData.fileType,
    });
  } catch (error) {
    console.error('Error generating download URL:', error);
    res.status(500).json({ error: 'Failed to generate download URL' });
  }
}));

export default router;
