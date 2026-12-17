import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { Admin } from '../models/Admin.js';
import { env } from '../config/env.js';
import { AppError, requireAdmin, type AuthenticatedRequest } from '../middleware/authentication.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const authRoutes = Router();

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Please enter your username.'),
  password: z.string().min(1, 'Please enter your password.'),
});

authRoutes.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { username, password } = loginSchema.parse(req.body);
    const admin = await Admin.findOne({ username: username.toLowerCase() });
    if (!admin || admin.status !== 'ACTIVE') {
      throw new AppError('Invalid username or password.', 401, 'INVALID_CREDENTIALS');
    }

    const ok = await bcrypt.compare(password, admin.passwordHash);
    if (!ok) {
      throw new AppError('Invalid username or password.', 401, 'INVALID_CREDENTIALS');
    }

    const token = jwt.sign(
      { adminId: admin._id.toString(), username: admin.username },
      env.jwtSecret,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      admin: {
        id: admin._id.toString(),
        username: admin.username,
      },
    });
  })
);

authRoutes.post(
  '/logout',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    res.json({ message: 'Logged out successfully' });
  })
);

authRoutes.get(
  '/me',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    res.json({
      admin: {
        id: req.adminId,
        username: req.adminUsername,
      },
    });
  })
);

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters'),
});

authRoutes.post(
  '/change-password',
  requireAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    const admin = await Admin.findById(req.adminId);
    if (!admin) {
      throw new AppError('Admin not found', 404, 'NOT_FOUND');
    }
    const ok = await bcrypt.compare(currentPassword, admin.passwordHash);
    if (!ok) {
      throw new AppError('Current password is incorrect', 400, 'INVALID_PASSWORD');
    }
    admin.passwordHash = await bcrypt.hash(newPassword, 10);
    await admin.save();
    res.json({ message: 'Password updated successfully' });
  })
);
