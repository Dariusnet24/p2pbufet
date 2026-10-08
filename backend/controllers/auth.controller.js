// backend/controllers/auth.controller.js
const { body, validationResult } = require('express-validator');
const auth = require('../services/auth.service');
const { pool } = require('../config/db');
const logger = require('../utils/logger');

const loginValidators = [
  body('email').isEmail().normalizeEmail(),
  body('password').isString().isLength({ min: 8, max: 200 })
];

async function login(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password, totp } = req.body;
    const user = await auth.login(email, password);
    if (!user) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    // Si el usuario tiene TOTP habilitado, validar segundo factor
    if (user.totp_enabled) {
      if (!totp) {
        return res.status(401).json({ error: 'Código 2FA requerido',
          code: 'TOTP_REQUIRED' });
      }
      const [rows] = await pool.execute(
        `SELECT totp_secret FROM users WHERE id = ?`, [user.id]
      );
      const ok = auth.verifyTOTP(rows[0].totp_secret, totp);
      if (!ok) {
        return res.status(401).json({ error: 'Código 2FA inválido' });
      }
    }

    const accessToken = auth.signAccessToken(user);
    const refreshToken = auth.signRefreshToken(user);

    // Refresh token en cookie httpOnly
    res.cookie('refresh_token', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 30 * 24 * 3600 * 1000
    });

    logger.info({ userId: user.id, role: user.role }, 'Login OK');

    res.json({
      success: true,
      access_token: accessToken,
      user: { id: user.id, email: user.email, role: user.role }
    });
  } catch (err) { next(err); }
}

async function me(req, res) {
  res.json({ user: req.user });
}

async function setupTOTPHandler(req, res, next) {
  try {
    const result = await auth.setupTOTP(req.user.id, req.user.email);
    res.json(result);
  } catch (err) { next(err); }
}

async function enableTOTPHandler(req, res, next) {
  try {
    const { token } = req.body;
    if (!token) return res.status(400).json({ error: 'Token requerido' });
    const result = await auth.enableTOTP(req.user.id, token);
    res.json(result);
  } catch (err) { next(err); }
}

module.exports = {
  login, me, setupTOTPHandler, enableTOTPHandler, loginValidators
};