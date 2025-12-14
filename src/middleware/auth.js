import { auth } from '../config/firebase.js';

/**
 * Middleware to verify Firebase Auth token
 * Supports both admin users (Firebase Auth) and guest sessions (custom tokens)
 */
export const verifyToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.split('Bearer ')[1];
    
    // Verify the token
    const decodedToken = await auth.verifyIdToken(token);
    
    // Get user data from Firestore to get role
    const { db } = await import('../config/firebase.js');
    const userDoc = await db.collection('users').doc(decodedToken.uid).get();
    
    if (!userDoc.exists) {
      return res.status(403).json({ 
        error: 'User not found in database',
        message: 'Please register your account first',
        registerEndpoint: '/api/users/self-register',
        help: 'Call POST /api/users/self-register with your Firebase token to create your user document'
      });
    }

    const userData = userDoc.data();
    
    // Check if user is active
    if (!userData.isActive) {
      return res.status(403).json({ error: 'User account is disabled' });
    }
    
    // Attach user info to request
    req.user = {
      uid: decodedToken.uid,
      email: decodedToken.email || userData.email,
      role: userData.role || 'event_admin', // Get role from Firestore
      isActive: userData.isActive,
      displayName: userData.displayName,
    };

    next();
  } catch (error) {
    console.error('Token verification error:', error);
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

/**
 * Middleware to verify Firebase Auth token only (without requiring user in Firestore)
 * Used for self-registration endpoint
 */
export const verifyTokenOnly = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.split('Bearer ')[1];
    
    // Verify the token
    const decodedToken = await auth.verifyIdToken(token);
    
    // Attach basic user info to request (from Firebase Auth only)
    req.user = {
      uid: decodedToken.uid,
      email: decodedToken.email,
    };

    next();
  } catch (error) {
    console.error('Token verification error:', error);
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

/**
 * Middleware to verify guest session token
 * Guest tokens are stored in Firestore and validated separately
 */
export const verifyGuestToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.split('Bearer ')[1];
    const { db } = await import('../config/firebase.js');
    
    // Check if token exists in guest_sessions collection
    const sessionDoc = await db.collection('guest_sessions').doc(token).get();
    
    if (!sessionDoc.exists) {
      return res.status(401).json({ error: 'Invalid guest session token' });
    }

    const sessionData = sessionDoc.data();
    
    // Check if session is expired
    if (sessionData.expiresAt && sessionData.expiresAt.toDate() < new Date()) {
      return res.status(401).json({ error: 'Guest session expired' });
    }

    // Check if session is active
    if (!sessionData.isActive) {
      return res.status(401).json({ error: 'Guest session is inactive' });
    }

    // Attach guest info to request
    req.guest = {
      sessionId: token,
      qrId: sessionData.qrId,
      eventId: sessionData.eventId,
      name: sessionData.name,
      phone: sessionData.phone,
      permissions: sessionData.permissions || {},
    };

    next();
  } catch (error) {
    console.error('Guest token verification error:', error);
    return res.status(401).json({ error: 'Invalid guest session token' });
  }
};

/**
 * Role-based access control middleware
 */
export const requireRole = (...allowedRoles) => {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Super admin can access everything
    if (req.user.role === 'super_admin') {
      return next();
    }

    // Check if user has one of the allowed roles
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    next();
  };
};

/**
 * Middleware to check if user is super admin
 */
export const requireSuperAdmin = requireRole('super_admin');

/**
 * Middleware to check if user is platform admin or super admin
 */
export const requirePlatformAdmin = requireRole('super_admin', 'platform_admin');

/**
 * Middleware to check if user is event admin, platform admin, or super admin
 */
export const requireEventAdmin = requireRole('super_admin', 'platform_admin', 'event_admin');
