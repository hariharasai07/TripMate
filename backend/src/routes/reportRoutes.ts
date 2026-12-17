import { Router } from 'express';
import { requireAdmin, type AuthenticatedRequest } from '../middleware/authentication.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { buildTripReportData, generateTripExcelBuffer } from '../services/reportService.js';

export const reportRoutes = Router();
reportRoutes.use(requireAdmin);

reportRoutes.get(
  '/trips/:id/reports',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;
    const data = await buildTripReportData(String(req.params.id), req.adminId!, from, to);
    res.json(data);
  })
);

reportRoutes.get(
  '/trips/:id/reports/excel',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;
    const buffer = await generateTripExcelBuffer(String(req.params.id), req.adminId!, from, to);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="tripmate-report-${req.params.id}.xlsx"`);
    res.send(buffer);
  })
);
