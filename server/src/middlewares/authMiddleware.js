import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { isDBConnected } from '../config/db.js';
import { memoryStore } from '../utils/memoryStore.js';

/**
 * Middleware to protect routes and verify JWT token
 */
export const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      // Get token from header (Format: "Bearer <token>")
      token = req.headers.authorization.split(' ')[1];

      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'agricycle_default_secret_dev');

      // Attach user object to request (excluding password)
      if (isDBConnected()) {
        try {
          req.user = await User.findById(decoded.id).select('-password');
        } catch (dbErr) {
          console.warn('DB user lookup failed, checking memory store:', dbErr.message);
        }
      }

      if (!req.user) {
        req.user = memoryStore.users.find(u => String(u._id) === String(decoded.id));
      }

      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: 'User belonging to this token no longer exists',
        });
      }

      next();
    } catch (error) {
      console.error('JWT Verification Error:', error.message);
      return res.status(401).json({
        success: false,
        message: 'Not authorized, token failed or expired',
      });
    }
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized, no Bearer token provided',
    });
  }
};

/**
 * Middleware to restrict access to specific user roles
 * Example usage: authorize('admin') or authorize('generator', 'admin')
 */
export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Role '${req.user ? req.user.role : 'guest'}' is not authorized to access this resource`,
      });
    }
    next();
  };
};

/**
 * Optional authentication middleware: attaches req.user when a valid Bearer token is provided,
 * and allows guest access when no token or an invalid token is supplied.
 */
export const optionalAuth = async (req, res, next) => {
  const authHeader = req.headers?.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer')) {
    return next();
  }

  try {
    const token = authHeader.split(' ')[1];
    if (!token) return next();

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'agricycle_default_secret_dev');

    if (isDBConnected()) {
      try {
        req.user = await User.findById(decoded.id).select('-password');
      } catch (_) {}
    }

    if (!req.user) {
      req.user = memoryStore.users.find(u => String(u._id) === String(decoded.id));
    }
  } catch (_) {
    // Guest fallback when optional token is invalid or expired
  }

  return next();
};
