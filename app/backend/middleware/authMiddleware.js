import jwt from 'jsonwebtoken';
import asyncHandler from './asyncHandler.js';
import User from '../models/userModel.js';
import RevokedToken from '../models/revokedTokenModel.js';

// User must be authenticated
const protect = asyncHandler(async (req, res, next) => {
  // Read JWT from the 'jwt' cookie
  const token = req.cookies.jwt;

  if (!token) {
    res.status(401);
    throw new Error('Not authorized, no token');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    res.status(401);
    throw new Error('Not authorized, token failed');
  }

  // FIX (BUG-08): tokens without an id cannot be revoked, and revoked tokens must not work.
  if (!decoded.jti || (await RevokedToken.exists({ jti: decoded.jti }))) {
    res.status(401);
    throw new Error('Not authorized, session has ended');
  }

  req.user = await User.findById(decoded.userId).select('-password');

  // FIX (BUG-09): the account may have been deleted after the token was issued.
  if (!req.user) {
    res.status(401);
    throw new Error('Not authorized, account no longer exists');
  }

  next();
});

// User must be an admin
const admin = (req, res, next) => {
  if (req.user && req.user.isAdmin) {
    next();
  } else {
    // FIX (BUG-23): the user is known but not allowed -> 403 Forbidden (401 means "not logged in"
    // and made the frontend log the customer out).
    res.status(403);
    throw new Error('Not authorized as an admin');
  }
};

export { protect, admin };
