const cloudinary = require('cloudinary').v2;
const { Readable } = require('stream');

const configured = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET
);

if (configured) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
  });
}

/**
 * Upload a buffer to Cloudinary (or simulate in dev mode).
 * Returns { url, publicId, filename, mimetype, size }
 */
async function uploadFile(buffer, originalname, mimetype) {
  if (!configured) {
    // Dev fallback — return a fake URL so the app still works without credentials
    const fakeId = `dev/${Date.now()}_${originalname}`;
    console.log('[uploadService] Cloudinary not configured — using dev fallback for', originalname);
    return {
      url: `https://placehold.co/400x300?text=${encodeURIComponent(originalname)}`,
      publicId: fakeId,
      filename: originalname,
      mimetype,
      size: buffer.length
    };
  }

  return new Promise((resolve, reject) => {
    const folder = 'taskboard-attachments';
    const upload = cloudinary.uploader.upload_stream(
      { folder, resource_type: 'auto', original_filename: originalname },
      (err, result) => {
        if (err) return reject(err);
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          filename: originalname,
          mimetype,
          size: result.bytes
        });
      }
    );
    const readable = new Readable();
    readable.push(buffer);
    readable.push(null);
    readable.pipe(upload);
  });
}

async function deleteFile(publicId) {
  if (!configured || !publicId || publicId.startsWith('dev/')) return;
  await cloudinary.uploader.destroy(publicId, { resource_type: 'auto' }).catch(() => {});
}

module.exports = { uploadFile, deleteFile, configured };
