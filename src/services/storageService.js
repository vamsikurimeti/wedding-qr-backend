import { storage } from '../config/firebase.js';
import { v4 as uuidv4 } from 'uuid';

/**
 * Service to handle Firebase Storage operations
 */
export class StorageService {
  /**
   * Generate a signed URL for uploading a file
   * @param {string} eventId - The event ID
   * @param {string} fileType - The MIME type of the file
   * @param {string} originalFileName - The original file name
   * @returns {Promise<{uploadUrl: string, filePath: string, fileName: string}>}
   */
  static async getUploadUrl(eventId, fileType, originalFileName) {
    const bucket = storage.bucket();
    const fileExtension = originalFileName.split('.').pop();
    const fileName = `${uuidv4()}.${fileExtension}`;
    const filePath = `events/${eventId}/media/${fileName}`;
    const file = bucket.file(filePath);

    // Set expiration for 15 minutes
    const expires = Date.now() + 15 * 60 * 1000;

    const [uploadUrl] = await file.getSignedUrl({
      action: 'write',
      expires,
      contentType: fileType,
    });

    return {
      uploadUrl,
      filePath,
      fileName,
    };
  }

  /**
   * Generate a signed URL for downloading/viewing a file
   * @param {string} filePath - The path to the file in storage
   * @returns {Promise<string>}
   */
  static async getDownloadUrl(filePath) {
    const bucket = storage.bucket();
    const file = bucket.file(filePath);

    // Set expiration for 1 hour
    const expires = Date.now() + 60 * 60 * 1000;

    const [downloadUrl] = await file.getSignedUrl({
      action: 'read',
      expires,
    });

    return downloadUrl;
  }

  /**
   * Delete a file from storage
   * @param {string} filePath - The path to the file in storage
   */
  static async deleteFile(filePath) {
    const bucket = storage.bucket();
    const file = bucket.file(filePath);
    await file.delete();
  }
}
