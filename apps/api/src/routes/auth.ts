import { Hono } from 'hono';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import {
  createOrUpdateUser,
  getUserByEmail,
  getUserById,
  createUserWithPassword,
  getUserByEmailWithPassword,
  updateLastLogin,
  verifyUserEmail,
  updateUserPassword,
} from '../services/user';
import { authMiddleware } from '../middleware/auth';
import { generateOTP, storeOTP, verifyOTP, sendOTPEmail } from '../services/otp';

const auth = new Hono();

const signupSchema = z.object({
  email: z.string().email('Invalid email address'),
  name: z.string().min(1, 'Name is required').max(255),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

// Signup with email/password — sends verification OTP
auth.post('/api/auth/signup', async (c) => {
  try {
    const body = await c.req.json();
    const parsed = signupSchema.safeParse(body);

    if (!parsed.success) {
      return c.json({ error: parsed.error.errors[0].message }, 400);
    }

    const { email, name, password } = parsed.data;

    const existingUser = await getUserByEmail(email);
    if (existingUser) {
      return c.json({ error: 'An account with this email already exists' }, 409);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await createUserWithPassword({ email, name, passwordHash });

    // Generate and send verification OTP
    const code = generateOTP();
    storeOTP(email, 'verify-email', code);
    const emailResult = await sendOTPEmail(email, code, 'verify-email');

    return c.json({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      approvalStatus: user.approval_status,
      requiresVerification: true,
      ...(emailResult.devCode ? { devOTP: emailResult.devCode } : {}),
    }, 201);
  } catch (error) {
    console.error('Signup error:', error);
    return c.json({ error: 'Signup failed' }, 500);
  }
});

// Verify email with OTP
auth.post('/api/auth/verify-email', async (c) => {
  try {
    const body = await c.req.json();
    const { email, code } = body;

    if (!email || !code) {
      return c.json({ error: 'Email and code are required' }, 400);
    }

    const result = verifyOTP(email, 'verify-email', code);
    if (!result.valid) {
      return c.json({ error: result.error }, 400);
    }

    await verifyUserEmail(email);

    return c.json({ message: 'Email verified successfully', verified: true });
  } catch (error) {
    console.error('Verify email error:', error);
    return c.json({ error: 'Verification failed' }, 500);
  }
});

// Resend OTP
auth.post('/api/auth/resend-otp', async (c) => {
  try {
    const body = await c.req.json();
    const { email, purpose } = body;

    if (!email || !purpose) {
      return c.json({ error: 'Email and purpose are required' }, 400);
    }

    if (purpose !== 'verify-email' && purpose !== 'reset-password') {
      return c.json({ error: 'Invalid purpose' }, 400);
    }

    const user = await getUserByEmail(email);
    if (!user) {
      return c.json({ message: 'If an account exists, an OTP has been sent.' });
    }

    const code = generateOTP();
    storeOTP(email, purpose, code);
    const emailResult = await sendOTPEmail(email, code, purpose);

    return c.json({
      message: 'OTP sent successfully',
      ...(emailResult.devCode ? { devOTP: emailResult.devCode } : {}),
    });
  } catch (error) {
    console.error('Resend OTP error:', error);
    return c.json({ error: 'Failed to resend OTP' }, 500);
  }
});

// Forgot password — sends reset OTP
auth.post('/api/auth/forgot-password', async (c) => {
  try {
    const body = await c.req.json();
    const { email } = body;

    if (!email) {
      return c.json({ error: 'Email is required' }, 400);
    }

    const user = await getUserByEmail(email);
    if (!user) {
      return c.json({ message: 'If an account exists with this email, a reset code has been sent.' });
    }

    const code = generateOTP();
    storeOTP(email, 'reset-password', code);
    const emailResult = await sendOTPEmail(email, code, 'reset-password');

    return c.json({
      message: 'If an account exists with this email, a reset code has been sent.',
      ...(emailResult.devCode ? { devOTP: emailResult.devCode } : {}),
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    return c.json({ error: 'Failed to process request' }, 500);
  }
});

// Reset password with OTP
auth.post('/api/auth/reset-password', async (c) => {
  try {
    const body = await c.req.json();
    const { email, code, newPassword } = body;

    if (!email || !code || !newPassword) {
      return c.json({ error: 'Email, code, and new password are required' }, 400);
    }

    if (newPassword.length < 8) {
      return c.json({ error: 'Password must be at least 8 characters' }, 400);
    }

    const result = verifyOTP(email, 'reset-password', code);
    if (!result.valid) {
      return c.json({ error: result.error }, 400);
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await updateUserPassword(email, passwordHash);

    return c.json({ message: 'Password reset successfully', success: true });
  } catch (error) {
    console.error('Reset password error:', error);
    return c.json({ error: 'Password reset failed' }, 500);
  }
});

// Login with email/password
auth.post('/api/auth/login', async (c) => {
  try {
    const body = await c.req.json();
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return c.json({ error: parsed.error.errors[0].message }, 400);
    }

    const { email, password } = parsed.data;

    const user = await getUserByEmailWithPassword(email);
    if (!user || !user.password_hash) {
      return c.json({ error: 'Invalid email or password' }, 401);
    }

    const isValid = await bcrypt.compare(password, user.password_hash);
    if (!isValid) {
      return c.json({ error: 'Invalid email or password' }, 401);
    }

    if (!user.is_active) {
      return c.json({ error: 'Account is deactivated' }, 403);
    }

    // Check if email is verified (skip for demo user)
    if (!user.email_verified && user.email !== 'demo@gruve.ai') {
      const code = generateOTP();
      storeOTP(email, 'verify-email', code);
      const emailResult = await sendOTPEmail(email, code, 'verify-email');

      return c.json({
        error: 'Email not verified',
        requiresVerification: true,
        email: user.email,
        ...(emailResult.devCode ? { devOTP: emailResult.devCode } : {}),
      }, 403);
    }

    await updateLastLogin(user.id);

    return c.json({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      approvalStatus: user.approval_status,
    });
  } catch (error) {
    console.error('Login error:', error);
    return c.json({ error: 'Login failed' }, 500);
  }
});

// Register/update user from NextAuth callback (legacy - kept for compatibility)
auth.post('/api/auth/register', async (c) => {
  try {
    const body = await c.req.json();
    const { email, name, avatarUrl, googleId } = body;

    if (!email) {
      return c.json({ error: 'Email is required' }, 400);
    }

    const user = await createOrUpdateUser({ email, name, avatarUrl, googleId: googleId || '' });
    return c.json(user);
  } catch (error) {
    console.error('Register error:', error);
    return c.json({ error: 'Registration failed' }, 500);
  }
});

// Get user by email (for NextAuth JWT callback)
auth.get('/api/auth/user-by-email', async (c) => {
  try {
    const email = c.req.query('email');
    if (!email) {
      return c.json({ error: 'Email is required' }, 400);
    }

    const user = await getUserByEmail(email);
    if (!user) {
      return c.json({ error: 'User not found' }, 404);
    }

    return c.json(user);
  } catch (error) {
    console.error('User lookup error:', error);
    return c.json({ error: 'Lookup failed' }, 500);
  }
});

// Token exchange: NextAuth session -> API JWT
auth.post('/api/auth/token', async (c) => {
  try {
    const body = await c.req.json();
    const { email } = body;

    if (!email) {
      return c.json({ error: 'Email is required' }, 400);
    }

    const user = await getUserByEmail(email);
    if (!user) {
      return c.json({ error: 'User not found' }, 404);
    }

    if (!user.is_active) {
      return c.json({ error: 'Account is inactive' }, 403);
    }

    const token = jwt.sign(
      {
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
      process.env.JWT_SECRET!,
      { expiresIn: '7d' }
    );

    return c.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    });
  } catch (error) {
    console.error('Token exchange error:', error);
    return c.json({ error: 'Token exchange failed' }, 500);
  }
});

// Get current user (requires auth)
auth.get('/api/auth/me', authMiddleware, async (c) => {
  const authUser = c.get('user');
  const user = await getUserById(authUser.id);
  if (!user) {
    return c.json({ error: 'User not found' }, 404);
  }
  return c.json(user);
});

export default auth;
