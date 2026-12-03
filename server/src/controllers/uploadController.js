import crypto from 'crypto';
import fs from 'fs';

/**
 * Upload Controller
 * Handles image file uploads for crop residue listings & verification.
 * Uses Cloudinary automatically when CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY,
 * and CLOUDINARY_API_SECRET are configured; otherwise serves from local /uploads.
 */

function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  );
}

async function uploadToCloudinary(file) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'agricycle';

  const sigPayload = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(sigPayload).digest('hex');

  const fileBuffer = fs.readFileSync(file.path);
  const form = new FormData();
  form.append('file', new Blob([fileBuffer], { type: file.mimetype }), file.originalname);
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('signature', signature);

  const resp = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
    method: 'POST',
    body: form,
  });
  if (!resp.ok) {
    throw new Error(`Cloudinary upload failed (${resp.status})`);
  }
  const data = await resp.json();
  return {
    url: data.secure_url,
    publicId: data.public_id,
    filename: file.filename,
    originalName: file.originalname,
    mimetype: file.mimetype,
    size: file.size,
    storage: 'cloudinary',
  };
}

export const uploadImages = async (req, res) => {
  try {
    let uploadedFiles = [];

    if (req.files && Array.isArray(req.files) && req.files.length > 0) {
      uploadedFiles = req.files;
    } else if (req.file) {
      uploadedFiles = [req.file];
    } else {
      return res.status(400).json({
        success: false,
        message: 'No image files provided for upload.',
      });
    }

    const useCloudinary = isCloudinaryConfigured();
    const fileDetails = await Promise.all(
      uploadedFiles.map(async (file) => {
        if (useCloudinary) {
          try {
            return await uploadToCloudinary(file);
          } catch (cloudErr) {
            console.warn('Cloudinary fallback to local storage:', cloudErr.message);
          }
        }
        return {
          url: `/uploads/${file.filename}`,
          publicId: file.filename,
          filename: file.filename,
          originalName: file.originalname,
          mimetype: file.mimetype,
          size: file.size,
          storage: 'local',
        };
      })
    );

    return res.status(200).json({
      success: true,
      message: `${fileDetails.length} image(s) uploaded successfully`,
      count: fileDetails.length,
      data: fileDetails,
    });
  } catch (error) {
    console.error('Image upload controller error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error processing file upload',
    });
  }
};
