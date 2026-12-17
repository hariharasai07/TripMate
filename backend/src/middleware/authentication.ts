import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Admin } from '../models/Admin.js';

export interface AuthenticatedRequest extends Request {
  adminId?: string;
  adminUsername?: string;
}

export class AppError extends Error {
  statusCode: number;
  code?: string;
  details?: unknown;

  constructor(message: string, statusCode = 400, code?: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export async function requireAdmin(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!token) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }

    const decoded = jwt.verify(token, env.jwtSecret) as { adminId: string; username: string };
    const admin = await Admin.findById(decoded.adminId);
    if (!admin || admin.status !== 'ACTIVE') {
      throw new AppError('Administrator account is not active', 401, 'UNAUTHORIZED');
    }

    req.adminId = admin._id.toString();
    req.adminUsername = admin.username;
    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
    } else {
      next(new AppError('Invalid or expired session', 401, 'UNAUTHORIZED'));
    }
  }
}
