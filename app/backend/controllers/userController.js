import jwt from 'jsonwebtoken';
import asyncHandler from '../middleware/asyncHandler.js';
import generateToken from '../utils/generateToken.js';
import User from '../models/userModel.js';
import RevokedToken from '../models/revokedTokenModel.js';
import {
  CASE_INSENSITIVE,
  isNonEmptyString,
  isValidEmail,
  isValidPassword,
  normaliseEmail,
  rejectInput,
} from '../utils/validation.js';

const findByEmail = (email) => User.findOne({ email: normaliseEmail(email) }).collation(CASE_INSENSITIVE);

/** Checks name/email/password fields that are present in an update; throws 400 if one is invalid. */
async function validateAccountChanges(res, body, currentUserId) {
  if (body.name !== undefined && body.name !== '' && !isNonEmptyString(body.name, 50)) {
    rejectInput(res, 'Name must be 1 to 50 characters');
  }
  if (body.email !== undefined && body.email !== '') {
    if (!isValidEmail(body.email)) rejectInput(res, 'Please enter a valid email address');
    const owner = await findByEmail(body.email);
    // FIX (BUG-26): used to fail with a 500 "E11000 duplicate key" error.
    if (owner && owner._id.toString() !== currentUserId.toString()) {
      rejectInput(res, 'This email address is already in use');
    }
  }
  if (body.password !== undefined && body.password !== '' && !isValidPassword(body.password)) {
    rejectInput(res, 'Password must be 6 to 128 characters');
  }
}

// @desc    Auth user & get token
// @route   POST /api/users/auth
// @access  Public
const authUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  // FIX (BUG-21): objects such as {"$gt": ""} used to reach the database query and bcrypt.
  if (!isNonEmptyString(email, 254) || typeof password !== 'string' || !password) {
    rejectInput(res, 'Email and password are required');
  }

  // FIX (BUG-16): email addresses are compared case-insensitively.
  const user = await findByEmail(email);

  if (user && (await user.matchPassword(password))) {
    generateToken(res, user._id);

    res.json({
      _id: user._id,
      name: user.name,
      email: user.email,
      isAdmin: user.isAdmin,
    });
  } else {
    res.status(401);
    throw new Error('Invalid email or password');
  }
});

// @desc    Register a new user
// @route   POST /api/users
// @access  Public
const registerUser = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  // FIX (BUG-15): validate on the server, not only in the browser.
  if (!isNonEmptyString(name, 50)) rejectInput(res, 'Name is required (up to 50 characters)');
  if (!isValidEmail(email)) rejectInput(res, 'Please enter a valid email address');
  if (!isValidPassword(password)) rejectInput(res, 'Password must be 6 to 128 characters');

  const userExists = await findByEmail(email);

  if (userExists) {
    res.status(400);
    throw new Error('User already exists');
  }

  const user = await User.create({
    name: name.trim(),
    email: normaliseEmail(email),
    password,
  });

  if (user) {
    generateToken(res, user._id);

    res.status(201).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      isAdmin: user.isAdmin,
    });
  } else {
    res.status(400);
    throw new Error('Invalid user data');
  }
});

// @desc    Logout user / clear cookie
// @route   POST /api/users/logout
// @access  Public
const logoutUser = asyncHandler(async (req, res) => {
  // FIX (BUG-08): end the session on the server too, so a copied cookie stops working.
  const token = req.cookies.jwt;
  if (token) {
    try {
      const { jti, exp } = jwt.verify(token, process.env.JWT_SECRET);
      if (jti) {
        await RevokedToken.updateOne(
          { jti },
          { $setOnInsert: { jti, expiresAt: new Date(exp * 1000) } },
          { upsert: true }
        );
      }
    } catch (error) {
      // Invalid or already expired token: there is nothing left to revoke.
    }
  }
  res.clearCookie('jwt');
  res.status(200).json({ message: 'Logged out successfully' });
});

// @desc    Get user profile
// @route   GET /api/users/profile
// @access  Private
const getUserProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);

  if (user) {
    res.json({
      _id: user._id,
      name: user.name,
      email: user.email,
      isAdmin: user.isAdmin,
    });
  } else {
    res.status(404);
    throw new Error('User not found');
  }
});

// @desc    Update user profile
// @route   PUT /api/users/profile
// @access  Private
const updateUserProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);

  if (user) {
    await validateAccountChanges(res, req.body, user._id);

    user.name = req.body.name ? req.body.name.trim() : user.name;
    user.email = req.body.email ? normaliseEmail(req.body.email) : user.email;

    if (req.body.password) {
      user.password = req.body.password;
    }

    const updatedUser = await user.save();

    res.json({
      _id: updatedUser._id,
      name: updatedUser.name,
      email: updatedUser.email,
      isAdmin: updatedUser.isAdmin,
    });
  } else {
    res.status(404);
    throw new Error('User not found');
  }
});

// @desc    Get all users
// @route   GET /api/users
// @access  Private/Admin
const getUsers = asyncHandler(async (req, res) => {
  // FIX (BUG-29): password hashes were included in this response.
  const users = await User.find({}).select('-password');
  res.json(users);
});

// @desc    Delete user
// @route   DELETE /api/users/:id
// @access  Private/Admin
const deleteUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);

  if (user) {
    if (user.isAdmin) {
      res.status(400);
      throw new Error('Can not delete admin user');
    }
    await User.deleteOne({ _id: user._id });
    res.json({ message: 'User removed' });
  } else {
    res.status(404);
    throw new Error('User not found');
  }
});

// @desc    Get user by ID
// @route   GET /api/users/:id
// @access  Private/Admin
const getUserById = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('-password');

  if (user) {
    res.json(user);
  } else {
    res.status(404);
    throw new Error('User not found');
  }
});
// @desc    Update user
// @route   PUT /api/users/:id
// @access  Private/Admin
const updateUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);

  if (user) {
    await validateAccountChanges(res, { name: req.body.name, email: req.body.email }, user._id);

    user.name = req.body.name ? req.body.name.trim() : user.name;
    user.email = req.body.email ? normaliseEmail(req.body.email) : user.email;
    // FIX (BUG-24): only change the admin flag when the request actually sets it. Omitting it
    // used to demote the user, because Boolean(undefined) is false.
    if (typeof req.body.isAdmin === 'boolean') {
      user.isAdmin = req.body.isAdmin;
    }

    const updatedUser = await user.save();

    res.json({
      _id: updatedUser._id,
      name: updatedUser.name,
      email: updatedUser.email,
      isAdmin: updatedUser.isAdmin,
    });
  } else {
    res.status(404);
    throw new Error('User not found');
  }
});

export {
  authUser,
  registerUser,
  logoutUser,
  getUserProfile,
  updateUserProfile,
  getUsers,
  deleteUser,
  getUserById,
  updateUser,
};
