import { db } from '../config/firebase.js';

/**
 * Resolve permissions for a user/guest based on their role and context
 * This is the central permission resolution logic - all permission checks go through here
 */
export class PermissionResolver {
  /**
   * Check if user can perform an action
   * @param {Object} context - { user, guest, eventId, qrId, action }
   * @returns {Promise<boolean>}
   */
  static async canPerformAction(context) {
    const { user, guest, eventId, qrId, action } = context;

    // Super admin can do everything
    if (user && user.role === 'super_admin') {
      return true;
    }

    // If guest, check QR permissions
    if (guest) {
      return await this.checkGuestPermissions(guest, action);
    }

    // If admin user, check role-based permissions
    if (user) {
      return await this.checkAdminPermissions(user, eventId, action);
    }

    return false;
  }

  /**
   * Check guest permissions based on QR configuration
   */
  static async checkGuestPermissions(guest, action) {
    const { db } = await import('../config/firebase.js');
    
    // Get QR configuration
    const qrDoc = await db.collection('qrs').doc(guest.qrId).get();
    if (!qrDoc.exists) {
      return false;
    }

    const qrData = qrDoc.data();
    
    // Check if QR is active
    if (!qrData.isActive) {
      return false;
    }

    // Check event expiry
    const eventDoc = await db.collection('events').doc(guest.eventId).get();
    if (!eventDoc.exists) {
      return false;
    }

    const eventData = eventDoc.data();
    if (eventData.expiresAt && eventData.expiresAt.toDate() < new Date()) {
      return false;
    }

    // Map actions to QR permission fields
    const permissionMap = {
      view: 'canView',
      upload: 'canUpload',
      download: 'canDownload',
    };

    const permissionField = permissionMap[action];
    if (!permissionField) {
      return false;
    }

    // Check if action requires approval
    if (action === 'upload' && qrData.uploadRequiresApproval) {
      // Check if guest has pending approval or is already approved
      // This would be checked separately in the upload endpoint
      return qrData.canUpload;
    }

    return qrData[permissionField] || false;
  }

  /**
   * Check admin permissions based on role
   */
  static async checkAdminPermissions(user, eventId, action) {
    const { db } = await import('../config/firebase.js');

    // Platform admin and super admin can access all events
    if (user.role === 'platform_admin' || user.role === 'super_admin') {
      return true;
    }

    // Event admin can only access their assigned events
    if (user.role === 'event_admin') {
      if (!eventId) {
        return false;
      }

      const eventDoc = await db.collection('events').doc(eventId).get();
      if (!eventDoc.exists) {
        return false;
      }

      const eventData = eventDoc.data();
      return eventData.adminIds && eventData.adminIds.includes(user.uid);
    }

    return false;
  }

  /**
   * Check if user can access an event
   */
  static async canAccessEvent(user, eventId) {
    return await this.canPerformAction({ user, eventId, action: 'access' });
  }

  /**
   * Check if guest can view media
   */
  static async canGuestView(guest) {
    return await this.canPerformAction({ guest, action: 'view' });
  }

  /**
   * Check if guest can upload media
   */
  static async canGuestUpload(guest) {
    return await this.canPerformAction({ guest, action: 'upload' });
  }

  /**
   * Check if guest can download media
   */
  static async canGuestDownload(guest) {
    return await this.canPerformAction({ guest, action: 'download' });
  }

  /**
   * Check storage limits for an event
   */
  static async checkStorageLimit(eventId) {
    const { db } = await import('../config/firebase.js');
    
    const eventDoc = await db.collection('events').doc(eventId).get();
    if (!eventDoc.exists) {
      return { allowed: false, reason: 'Event not found' };
    }

    const eventData = eventDoc.data();
    
    // Get pricing plan
    const planDoc = await db.collection('pricing_plans').doc(eventData.pricingPlanId).get();
    if (!planDoc.exists) {
      return { allowed: false, reason: 'Pricing plan not found' };
    }

    const planData = planDoc.data();
    const storageLimit = planData.storageLimitGB || 0;
    
    // Calculate current storage usage
    const mediaSnapshot = await db.collection('media')
      .where('eventId', '==', eventId)
      .get();

    let totalSizeBytes = 0;
    mediaSnapshot.forEach(doc => {
      const mediaData = doc.data();
      totalSizeBytes += mediaData.sizeBytes || 0;
    });

    const totalSizeGB = totalSizeBytes / (1024 * 1024 * 1024);
    const remainingGB = storageLimit - totalSizeGB;

    return {
      allowed: remainingGB > 0,
      limitGB: storageLimit,
      usedGB: totalSizeGB,
      remainingGB: Math.max(0, remainingGB),
    };
  }
}
