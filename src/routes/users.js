import express from 'express';
import { verifyToken, verifyTokenOnly, requireSuperAdmin } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { db, auth } from '../config/firebase.js';
import { body, validationResult } from 'express-validator';

const router = express.Router();

/**
 * POST /api/users/register
 * Register a new user (creates Firestore document)
 * Can be called by super admin or by the user themselves on first login
 */
router.post('/register', verifyToken, [
  body('uid').optional().isString(),
  body('email').isEmail().withMessage('Valid email is required'),
  body('role').isIn(['super_admin', 'platform_admin', 'event_admin']).withMessage('Invalid role'),
  body('displayName').optional().isString(),
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { uid, email, role, displayName } = req.body;
  const requestingUser = req.user;

  // Determine the target user ID
  const targetUid = uid || requestingUser.uid;

  // Check permissions
  // Super admin can create any user
  // Regular users can only create their own document (if it doesn't exist)
  if (requestingUser.role !== 'super_admin') {
    if (targetUid !== requestingUser.uid) {
      return res.status(403).json({ error: 'You can only create your own user document' });
    }
    
    // Regular users can only set themselves as event_admin
    if (role && role !== 'event_admin') {
      return res.status(403).json({ error: 'You can only register as event_admin' });
    }
  }

  // Check if user document already exists
  const existingUser = await db.collection('users').doc(targetUid).get();
  
  if (existingUser.exists) {
    return res.status(400).json({ error: 'User document already exists' });
  }

  // Verify the user exists in Firebase Auth (if super admin is creating)
  if (requestingUser.role === 'super_admin' && uid) {
    try {
      await auth.getUser(uid);
    } catch (error) {
      return res.status(404).json({ error: 'User not found in Firebase Authentication' });
    }
  }

  // Create user document
  const userData = {
    uid: targetUid,
    email: email || requestingUser.email,
    role: role || 'event_admin',
    displayName: displayName || null,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  await db.collection('users').doc(targetUid).set(userData);

  res.status(201).json({
    message: 'User registered successfully',
    user: {
      id: targetUid,
      ...userData,
    },
  });
}));

/**
 * GET /api/users/me
 * Get current user's information
 */
router.get('/me', verifyToken, asyncHandler(async (req, res) => {
  const userDoc = await db.collection('users').doc(req.user.uid).get();

  if (!userDoc.exists) {
    return res.status(404).json({ error: 'User document not found. Please register first.' });
  }

  res.json({
    id: userDoc.id,
    ...userDoc.data(),
  });
}));

/**
 * GET /api/users/:id
 * Get user by ID (users can get their own data, super admins can get any user's data)
 */
router.get('/:id', verifyToken, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const requestingUser = req.user;

  // Users can only get their own data unless they're super admin
  if (requestingUser.role !== 'super_admin' && id !== requestingUser.uid) {
    return res.status(403).json({ error: 'You can only access your own user data' });
  }

  const userDoc = await db.collection('users').doc(id).get();

  if (!userDoc.exists) {
    return res.status(404).json({ error: 'User not found' });
  }

  res.json({
    id: userDoc.id,
    ...userDoc.data(),
  });
}));

/**
 * POST /api/users/self-register
 * Self-registration endpoint (requires valid Firebase token, but user doesn't need to exist in Firestore)
 * This allows a user to create their own document on first login
 */
router.post('/self-register', verifyTokenOnly, [
  body('role').optional().isIn(['event_admin']).withMessage('You can only register as event_admin'),
  body('displayName').optional().isString(),
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { role, displayName } = req.body;
  const { uid, email } = req.user;

  // Check if user document already exists
  const existingUser = await db.collection('users').doc(uid).get();
  
  if (existingUser.exists) {
    return res.status(400).json({ error: 'User document already exists' });
  }

  // Create user document with event_admin role by default
  const userData = {
    uid,
    email,
    role: role || 'event_admin',
    displayName: displayName || null,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  await db.collection('users').doc(uid).set(userData);

  res.status(201).json({
    message: 'User registered successfully',
    user: {
      id: uid,
      ...userData,
    },
  });
}));

export default router;

