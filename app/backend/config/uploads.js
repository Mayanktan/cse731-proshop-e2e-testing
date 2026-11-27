import path from 'path';

// Folder where product images are stored and served from. Defaults to ./uploads; set UPLOADS_DIR to
// a persistent disk path when deploying (e.g. /var/data/uploads on Render).
// FIX (BUG-25): the upload route and the static file server now use the same folder.
export const UPLOADS_DIR = path.resolve(process.env.UPLOADS_DIR || 'uploads');
