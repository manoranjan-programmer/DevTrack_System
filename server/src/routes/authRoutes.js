import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { config } from '../config/env.js';
import {
  getCurrentUser,
  login,
  logout,
  register,
  updateProfile,
} from '../controllers/authController.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validateBody } from '../middleware/validate.js';
import { loginSchema, profileSchema, registerSchema } from '../validators/authSchemas.js';

const router = Router();
const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.nodeEnv === 'test' ? 200 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts; try again later',
  },
});

router.post('/register', loginRateLimit, validateBody(registerSchema), asyncHandler(register));
router.post('/login', loginRateLimit, validateBody(loginSchema), asyncHandler(login));
router.post('/logout', asyncHandler(logout));
router.get('/me', requireAuth, getCurrentUser);
router.patch('/profile', requireAuth, validateBody(profileSchema), asyncHandler(updateProfile));

export default router;
