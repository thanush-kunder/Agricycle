import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { isDBConnected } from '../config/db.js';
import { memoryStore, persistMemoryStore } from '../utils/memoryStore.js';
import { sendWelcomeEmail, isEmailConfigured } from '../utils/emailService.js';
import nodemailer from 'nodemailer';

/**
 * Generate JSON Web Token
 * @param {string} id User MongoDB _id
 * @returns {string} JWT Token
 */
const generateToken = (id) => {
  return jwt.sign(
    { id },
    process.env.JWT_SECRET || 'agricycle_default_secret_dev',
    { expiresIn: '30d' }
  );
};

/**
 * @desc    Register a new user (generator / utilizer / admin)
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

        const user = await User.create({
          name,
          email: normalizedEmail,
          password,
          role: role || 'generator',
          phone: '',
          organization: organization || '',
          location: location || { address: '', lat: 0, lng: 0 },
          welcomeEmailSent: false,
        });

        // Send welcome email on first sign-up (async, non-blocking)
        sendWelcomeEmail(user)
          .then(async (res) => {
            if (res && res.success) {
              user.welcomeEmailSent = true;
              await user.save();
            }
          })
          .catch((err) => {
            console.error('Welcome email dispatch error:', err.message);
          });

        const token = generateToken(user._id);

        return res.status(201).json({
          success: true,
          message: 'User registered successfully',
          token,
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
      location: location || { address: '', lat: 0, lng: 0 },
      welcomeEmailSent: false,
      createdAt: new Date().toISOString(),
      matchPassword: async function (pwd) {
        return await bcrypt.compare(pwd, this.password);
      },
    };
    memoryStore.users.push(newUser);
    persistMemoryStore();

    // Send welcome email on first sign-up (memory store fallback)
    sendWelcomeEmail(newUser)
      .then((res) => {
        if (res && res.success) {
          newUser.welcomeEmailSent = true;
        }
      })
      .catch((err) => {
        console.error('Welcome email dispatch error (memory):', err.message);
      });

    const token = generateToken(newUser._id);
    return res.status(201).json({
      success: true,
      message: 'User registered successfully',
      token,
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
          u.email.toLowerCase() === `${cleanDigits}@agricycle.in` ||
          (cleanDigits && (uPhoneDigits === cleanDigits || uPhoneDigits.endsWith(cleanDigits))) ||
          (u.name && u.name.toLowerCase() === trimmedInput.toLowerCase())
        );
      });
    }

    // Dynamic auto-provisioning for testing if MongoDB is offline
    if (!user && !isDBConnected()) {
      const isCustomer = trimmedInput.toLowerCase().includes('customer') || trimmedInput.toLowerCase().includes('utilizer');
      const isFarmer = !isCustomer;
      user = {
        _id: 'usr_' + Date.now(),
        name: trimmedInput.includes('@') ? trimmedInput.split('@')[0] : (cleanDigits ? `User (${cleanDigits})` : trimmedInput),
        email: trimmedInput.includes('@') ? trimmedInput.toLowerCase() : `${cleanDigits || 'user'}@agricycle.in`,
        phone: cleanDigits || trimmedInput,
        role: isFarmer ? 'generator' : 'utilizer',
        organization: isFarmer ? 'AgriCycle Farmer Network' : 'AgriCycle Agro Utilizer',
        location: {
          address: isFarmer ? 'Mandya, Karnataka' : 'Mysore, Karnataka',
          lat: isFarmer ? 12.5242 : 12.2958,
          lng: isFarmer ? 76.8958 : 76.6394,
        },
        createdAt: new Date().toISOString(),
        matchPassword: async () => true,
      };
      memoryStore.users.push(user);
      persistMemoryStore();
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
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
  location: user.location || { address: '', lat: 0, lng: 0 },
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
            user.location = {
              address: location.address ?? user.location?.address ?? '',
              lat: location.lat !== undefined ? Number(location.lat) : (user.location?.lat ?? 0),
              lng: location.lng !== undefined ? Number(location.lng) : (user.location?.lng ?? 0),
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
      memUser.location = {
        address: location.address ?? memUser.location?.address ?? '',
        lat: location.lat !== undefined ? Number(location.lat) : (memUser.location?.lat ?? 0),
        lng: location.lng !== undefined ? Number(location.lng) : (memUser.location?.lng ?? 0),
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
 * @desc    Request password reset token (sends email if SMTP configured, else returns dev token)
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
    if (isDBConnected()) {
      try {
        user = await User.findOne({ email });
      } catch (_) {}
    }
    if (!user) {
      user = memoryStore.users.find(u => u.email.toLowerCase() === email);
    }

    if (!user) {
      return res.status(404).json({ success: false, message: 'No account found with that email address' });
    }

    const resetToken = jwt.sign(
      { id: user._id, purpose: 'password_reset' },
      process.env.JWT_SECRET || 'agricycle_default_secret_dev',
      { expiresIn: '15m' }
    );

    if (isEmailConfigured()) {
      try {
        const transporter = nodemailer.createTransport({
          host: process.env.EMAIL_HOST || 'smtp.gmail.com',
          port: parseInt(process.env.EMAIL_PORT || '587', 10),
          secure: parseInt(process.env.EMAIL_PORT || '587', 10) === 465,
          auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
          tls: { rejectUnauthorized: false },
        });
        await transporter.sendMail({
          from: `"AgriCycle" <${process.env.EMAIL_USER}>`,
          to: user.email,
          subject: 'AgriCycle Password Reset Code',
          text: `Use this reset token within 15 minutes to set a new password: ${resetToken}`,
        });
        return res.status(200).json({
          success: true,
          message: `Password reset instructions sent to ${user.email}`,
        });
      } catch (mailErr) {
        console.warn('Reset email failed, providing dev reset token:', mailErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      message: `Reset token generated for ${user.email} (SMTP not configured — use the token below to complete reset).`,
      resetToken,
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    return res.status(500).json({ success: false, message: 'Server error initiating password reset' });
  }
};

/**
 * @desc    Reset password using valid reset token
 * @route   POST /api/auth/reset-password
 * @access  Public
 */
export const resetPassword = async (req, res) => {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword || String(newPassword).length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid reset token and a new password (min 6 characters)',
      });
    }

    const decoded = jwt.verify(
      String(token).trim(),
      process.env.JWT_SECRET || 'agricycle_default_secret_dev'
    );
    if (decoded.purpose !== 'password_reset') {
      return res.status(400).json({ success: false, message: 'Invalid reset token' });
    }

    if (isDBConnected()) {
      try {
        const dbUser = await User.findById(decoded.id).select('+password');
        if (dbUser) {
          dbUser.password = String(newPassword);
          await dbUser.save();
          return res.status(200).json({ success: true, message: 'Password updated successfully' });
        }
      } catch (_) {}
    }

    const memUser = memoryStore.users.find(u => String(u._id) === String(decoded.id));
    if (!memUser) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    const salt = await bcrypt.genSalt(10);
    memUser.password = await bcrypt.hash(String(newPassword), salt);
    memUser.matchPassword = async function (pwd) {
      return await bcrypt.compare(pwd, this.password);
    };
    persistMemoryStore();

    return res.status(200).json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    return res.status(400).json({ success: false, message: 'Reset token is invalid or expired' });
  }
};

