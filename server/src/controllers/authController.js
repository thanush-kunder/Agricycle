import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { isDBConnected } from '../config/db.js';
import { memoryStore, persistMemoryStore } from '../utils/memoryStore.js';
import { sendWelcomeEmail, sendPasswordResetCodeEmail } from '../utils/emailService.js';
import { getJwtSecret } from '../config/auth.js';
import { isValidCoordinates } from '../utils/haversine.js';

const PUBLIC_REGISTRATION_ROLES = new Set(['generator', 'utilizer']);

/**
 * Generate JSON Web Token
 * @param {string} id User MongoDB _id
 * @returns {string} JWT Token
 */
const generateToken = (id) => {
  return jwt.sign(
    { id },
    getJwtSecret(),
    { expiresIn: '30d' }
  );
};

/**
 * @desc    Register a new user (generator / utilizer)
 * @route   POST /api/auth/register
 * @access  Public
 */
export const registerUser = async (req, res) => {
  try {
    let { name, email, password, role, organization, location } = req.body;

    // Validate required fields
    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide name, email, and password',
      });
    }

    const requestedRole = role ? String(role).trim().toLowerCase() : 'generator';
    if (requestedRole === 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Admin accounts cannot be created via public registration',
      });
    }
    if (!PUBLIC_REGISTRATION_ROLES.has(requestedRole)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role. Allowed roles are 'generator' or 'utilizer'",
      });
    }
    role = requestedRole;

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters',
      });
    }

    // Validate email address format for registration
    const trimmedEmail = (email || '').trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address',
      });
    }
    const normalizedEmail = trimmedEmail;

    if (isDBConnected()) {
      try {
        const userExists = await User.findOne({ email: normalizedEmail });

        if (userExists) {
          return res.status(400).json({
            success: false,
            message: 'A user with this email already exists',
          });
        }

        const parsedLat = location?.lat !== undefined && location?.lat !== null && location?.lat !== '' ? Number(location.lat) : null;
        const parsedLng = location?.lng !== undefined && location?.lng !== null && location?.lng !== '' ? Number(location.lng) : null;
        const hasValidLoc = Number.isFinite(parsedLat) && Number.isFinite(parsedLng) && !(parsedLat === 0 && parsedLng === 0);
        const normalizedLocation = {
          address: location?.address || '',
          lat: hasValidLoc ? parsedLat : null,
          lng: hasValidLoc ? parsedLng : null,
        };

        const user = await User.create({
          name,
          email: normalizedEmail,
          password,
          role: role || 'generator',
          phone: '',
          organization: organization || '',
          location: normalizedLocation,
          welcomeEmailSent: false,
        });

        const emailStatus = await sendWelcomeEmail(user);
        if (emailStatus && (emailStatus.delivered || emailStatus.simulated)) {
          user.welcomeEmailSent = true;
          await user.save();
        }

        const token = generateToken(user._id);

        return res.status(201).json({
          success: true,
          message: 'User registered successfully',
          token,
          emailStatus,
          user: {
            _id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            phone: user.phone || '',
            organization: user.organization,
            location: user.location,
            createdAt: user.createdAt,
          },
        });
      } catch (dbErr) {
        console.warn('Database registration failed, saving to memory store:', dbErr.message);
      }
    }

    // Resilient In-Memory Fallback
    const existing = memoryStore.users.find(
      u => u.email.toLowerCase() === normalizedEmail
    );
    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'A user with this email already exists',
      });
    }

    const parsedLat = location?.lat !== undefined && location?.lat !== null && location?.lat !== '' ? Number(location.lat) : null;
    const parsedLng = location?.lng !== undefined && location?.lng !== null && location?.lng !== '' ? Number(location.lng) : null;
    const hasValidLoc = Number.isFinite(parsedLat) && Number.isFinite(parsedLng) && !(parsedLat === 0 && parsedLng === 0);
    const normalizedLocation = {
      address: location?.address || '',
      lat: hasValidLoc ? parsedLat : null,
      lng: hasValidLoc ? parsedLng : null,
    };

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    const newUser = {
      _id: 'usr_' + Date.now(),
      name,
      email: normalizedEmail,
      password: hashedPassword,
      role: role || 'generator',
      phone: '',
      organization: organization || '',
      location: normalizedLocation,
      welcomeEmailSent: false,
      createdAt: new Date().toISOString(),
      matchPassword: async function (pwd) {
        return await bcrypt.compare(pwd, this.password);
      },
    };
    memoryStore.users.push(newUser);

    // Send welcome email on sign-up
    const emailStatus = await sendWelcomeEmail(newUser);
    if (emailStatus && (emailStatus.delivered || emailStatus.simulated)) {
      newUser.welcomeEmailSent = true;
    }
    persistMemoryStore();

    const token = generateToken(newUser._id);
    return res.status(201).json({
      success: true,
      message: 'User registered successfully',
      token,
      emailStatus,
      user: {
        _id: newUser._id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        phone: newUser.phone || '',
        organization: newUser.organization,
        location: newUser.location,
        createdAt: newUser.createdAt,
      },
    });
  } catch (error) {
    console.error('Registration Error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error during registration',
    });
  }
};

/**
 * @desc    Authenticate user & get JWT token
 * @route   POST /api/auth/login
 * @access  Public
 */
export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validate request
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide both email/phone and password',
      });
    }

    const trimmedInput = email.trim();
    const cleanDigits = trimmedInput.replace(/[^0-9]/g, '');
    const lookupQueries = [
      { email: trimmedInput.toLowerCase() },
      { email: `${cleanDigits}@agricycle.in` },
      { phone: trimmedInput }
    ];
    if (cleanDigits.length >= 10) {
      lookupQueries.push({ phone: cleanDigits });
      lookupQueries.push({ phone: `+91 ${cleanDigits}` });
    }

    let user = null;

    if (isDBConnected()) {
      try {
        user = await User.findOne({ $or: lookupQueries }).select('+password');
      } catch (dbErr) {
        console.warn('Database query failed, checking memory store:', dbErr.message);
      }
    }

    // Check memory store if DB is offline or user not found in DB
    if (!user) {
      user = memoryStore.users.find(u => {
        const uPhoneDigits = (u.phone || '').replace(/[^0-9]/g, '');
        return (
          u.email.toLowerCase() === trimmedInput.toLowerCase() ||
          (cleanDigits && (uPhoneDigits === cleanDigits || uPhoneDigits.endsWith(cleanDigits)))
        );
      });
    }

    // Strict authentication: users MUST create an account before signing in
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'No account found with that email. Please create an account first.',
      });
    }

    if (user.isSuspended) {
      return res.status(403).json({
        success: false,
        message: 'This account has been suspended by an administrator',
      });
    }

    // Verify password match
    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    // Generate JWT token
    const token = generateToken(user._id);

    // Deliver welcome email on first sign-in if not yet sent
    if (!user.welcomeEmailSent) {
      sendWelcomeEmail(user)
        .then(async (res) => {
          if (res && res.success) {
            user.welcomeEmailSent = true;
            if (typeof user.save === 'function') {
              await user.save();
            }
          }
        })
        .catch((err) => console.error('First-login email error:', err.message));
    }

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        organization: user.organization,
        location: user.location,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    console.error('Login Error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error during login',
    });
  }
};

/**
 * @desc    Get current logged in user profile
 * @route   GET /api/auth/me
 * @access  Private (Requires valid Bearer token)
 */
export const getMe = async (req, res) => {
  try {
    return res.status(200).json({
      success: true,
      user: req.user,
    });
  } catch (error) {
    console.error('Profile fetch error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error retrieving user profile',
    });
  }
};

const sanitizePublicUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  phone: user.phone || '',
  organization: user.organization || '',
  location: user.location || { address: '', lat: null, lng: null },
  isVerified: Boolean(user.isVerified),
  createdAt: user.createdAt,
});

/**
 * @desc    Update current user's profile details
 * @route   PUT /api/auth/profile
 * @access  Private
 */
export const updateProfile = async (req, res) => {
  try {
    const { name, phone, organization, location } = req.body;

    if (isDBConnected()) {
      try {
        const user = await User.findById(req.user._id);
        if (user) {
          if (name) user.name = String(name).trim();
          if (phone !== undefined) user.phone = String(phone).trim();
          if (organization !== undefined) user.organization = String(organization).trim();
          if (location && typeof location === 'object') {
            const rawLat = location.lat !== undefined ? location.lat : user.location?.lat;
            const rawLng = location.lng !== undefined ? location.lng : user.location?.lng;
            const nLat = rawLat !== null && rawLat !== undefined && rawLat !== '' ? Number(rawLat) : null;
            const nLng = rawLng !== null && rawLng !== undefined && rawLng !== '' ? Number(rawLng) : null;
            const hasValidLoc =
              Number.isFinite(nLat) &&
              Number.isFinite(nLng) &&
              isValidCoordinates(nLat, nLng) &&
              !(nLat === 0 && nLng === 0);
            user.location = {
              address: location.address ?? user.location?.address ?? '',
              lat: hasValidLoc ? nLat : null,
              lng: hasValidLoc ? nLng : null,
            };
          }
          await user.save();
          return res.status(200).json({
            success: true,
            message: 'Profile updated successfully',
            user: sanitizePublicUser(user),
          });
        }
      } catch (dbErr) {
        console.warn('DB profile update failed, checking memory store:', dbErr.message);
      }
    }

    const memUser = memoryStore.users.find(u => String(u._id) === String(req.user._id));
    if (!memUser) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    if (name) memUser.name = String(name).trim();
    if (phone !== undefined) memUser.phone = String(phone).trim();
    if (organization !== undefined) memUser.organization = String(organization).trim();
    if (location && typeof location === 'object') {
      const rawLat = location.lat !== undefined ? location.lat : memUser.location?.lat;
      const rawLng = location.lng !== undefined ? location.lng : memUser.location?.lng;
      const nLat = rawLat !== null && rawLat !== undefined && rawLat !== '' ? Number(rawLat) : null;
      const nLng = rawLng !== null && rawLng !== undefined && rawLng !== '' ? Number(rawLng) : null;
      const hasValidLoc =
        Number.isFinite(nLat) &&
        Number.isFinite(nLng) &&
        isValidCoordinates(nLat, nLng) &&
        !(nLat === 0 && nLng === 0);
      memUser.location = {
        address: location.address ?? memUser.location?.address ?? '',
        lat: hasValidLoc ? nLat : null,
        lng: hasValidLoc ? nLng : null,
      };
    }
    persistMemoryStore();

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      user: sanitizePublicUser(memUser),
    });
  } catch (error) {
    console.error('Update profile error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error updating profile',
    });
  }
};

/**
 * @desc    Send a 6-digit password reset verification code to the user's email
 * @route   POST /api/auth/forgot-password
 * @access  Public
 */
export const forgotPassword = async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ success: false, message: 'Please provide your registered email address' });
    }

    let user = null;
    let isMongoUser = false;
    if (isDBConnected()) {
      try {
        user = await User.findOne({ email }).select('+resetCode +resetCodeExpires');
        if (user) isMongoUser = true;
      } catch (_) {}
    }
    if (!user) {
      user = memoryStore.users.find(u => u.email.toLowerCase() === email);
    }

    if (!user) {
      return res.status(404).json({ success: false, message: 'No account found with that email address' });
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    user.resetCode = code;
    user.resetCodeExpires = expiresAt.toISOString();

    if (isMongoUser && typeof user.save === 'function') {
      await user.save();
    } else {
      persistMemoryStore();
    }

    const emailStatus = await sendPasswordResetCodeEmail(user, code);

    return res.status(200).json({
      success: true,
      message: emailStatus.delivered
        ? `6-digit verification code sent to ${user.email}`
        : emailStatus.error
          ? `Could not send verification email (${emailStatus.error}).`
          : `Verification code generated for ${user.email}.`,
      emailStatus,
      ...(emailStatus.delivered || process.env.NODE_ENV === 'production' ? {} : { devCode: code }),
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    return res.status(500).json({ success: false, message: 'Server error initiating password reset' });
  }
};

/**
 * @desc    Verify 6-digit code and reset user's password
 * @route   POST /api/auth/reset-password
 * @access  Public
 */
export const resetPassword = async (req, res) => {
  try {
    const { email, code, token, newPassword } = req.body;
    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters long',
      });
    }

    // Legacy JWT token support if provided
    if (token && !code) {
      const decoded = jwt.verify(
        String(token).trim(),
        getJwtSecret()
      );
      if (decoded.purpose !== 'password_reset') {
        return res.status(400).json({ success: false, message: 'Invalid reset token' });
      }
      if (isDBConnected()) {
        const dbUser = await User.findById(decoded.id).select('+password');
        if (dbUser) {
          dbUser.password = String(newPassword);
          await dbUser.save();
          return res.status(200).json({ success: true, message: 'Password updated successfully' });
        }
      }
      const memUser = memoryStore.users.find(u => String(u._id) === String(decoded.id));
      if (!memUser) return res.status(404).json({ success: false, message: 'User not found' });
      const salt = await bcrypt.genSalt(10);
      memUser.password = await bcrypt.hash(String(newPassword), salt);
      memUser.matchPassword = async function (pwd) {
        return await bcrypt.compare(pwd, this.password);
      };
      persistMemoryStore();
      return res.status(200).json({ success: true, message: 'Password updated successfully' });
    }

    const normalizedEmail = String(email || '').trim().toLowerCase();
    const cleanCode = String(code || '').trim();
    if (!normalizedEmail || !cleanCode) {
      return res.status(400).json({
        success: false,
        message: 'Please provide your email and 6-digit verification code',
      });
    }

    let user = null;
    let isMongoUser = false;
    if (isDBConnected()) {
      try {
        user = await User.findOne({ email: normalizedEmail }).select('+password +resetCode +resetCodeExpires');
        if (user) isMongoUser = true;
      } catch (_) {}
    }
    if (!user) {
      user = memoryStore.users.find(u => u.email.toLowerCase() === normalizedEmail);
    }

    if (!user) {
      return res.status(404).json({ success: false, message: 'No account found with that email' });
    }
    if (!user.resetCode || user.resetCode !== cleanCode) {
      return res.status(400).json({ success: false, message: 'Invalid verification code' });
    }
    if (!user.resetCodeExpires || new Date(user.resetCodeExpires) <= new Date()) {
      return res.status(400).json({ success: false, message: 'Verification code has expired. Please request a new one.' });
    }

    if (isMongoUser && typeof user.save === 'function') {
      user.password = String(newPassword);
      user.resetCode = undefined;
      user.resetCodeExpires = undefined;
      await user.save();
    } else {
      const salt = await bcrypt.genSalt(10);
      user.password = await bcrypt.hash(String(newPassword), salt);
      user.resetCode = undefined;
      user.resetCodeExpires = undefined;
      user.matchPassword = async function (pwd) {
        return await bcrypt.compare(pwd, this.password);
      };
      persistMemoryStore();
    }

    return res.status(200).json({ success: true, message: 'Password updated successfully! You can now sign in.' });
  } catch (error) {
    return res.status(400).json({ success: false, message: 'Could not verify code or reset password' });
  }
};

/**
 * @desc    Reverse geocode latitude/longitude to a general place name via Nominatim
 * @route   GET /api/auth/reverse-geocode?lat=...&lng=...
 * @access  Public
 */
export const reverseGeocodeLocation = async (req, res) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);

    if (
      req.query.lat === undefined ||
      req.query.lng === undefined ||
      req.query.lat === '' ||
      req.query.lng === '' ||
      !isValidCoordinates(lat, lng) ||
      (lat === 0 && lng === 0)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Valid lat and lng query parameters are required',
      });
    }

    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&addressdetails=1`;
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'AgriCycle-Marketplace/1.0',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(4000),
      });

      if (!response.ok) {
        return res.status(200).json({ success: true, placeName: '', fallback: true });
      }

      const data = await response.json();
      const addr = data?.address || {};
      const locality =
        addr.village ||
        addr.town ||
        addr.suburb ||
        addr.city ||
        addr.municipality ||
        addr.county ||
        addr.state_district;
      const state = addr.state;
      const country = addr.country;

      const rawParts = [locality, state, country].filter(Boolean);
      const uniqueParts = [];
      for (const part of rawParts) {
        if (!uniqueParts.some(p => p.toLowerCase() === String(part).toLowerCase())) {
          uniqueParts.push(part);
        }
      }

      const placeName = uniqueParts.slice(0, 2).join(', ') || data?.display_name || '';
      return res.status(200).json({
        success: true,
        placeName,
        address: addr,
      });
    } catch (_) {
      return res.status(200).json({
        success: true,
        placeName: '',
        fallback: true,
      });
    }
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Reverse geocoding error',
    });
  }
};

