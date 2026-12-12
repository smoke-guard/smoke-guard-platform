import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { UserRepository } from '../repositories/UserRepository.js';
import { RefreshTokenRepository } from '../repositories/RefreshTokenRepository.js';
import { hashApiKey as hashToken } from '../utils/apiKey.js';

export class AuthService {
  constructor() {
    this.userRepo = new UserRepository();
    this.refreshTokenRepo = new RefreshTokenRepository();
  }

  async login({ email, password }) {
    const authRecord = await this.userRepo.findAuthByEmail(email);
    if (!authRecord) throw this._createError('Email hoặc mật khẩu không đúng', 401);

    const isMatch = await bcrypt.compare(password, authRecord.passwordHash);
    if (!isMatch) throw this._createError('Email hoặc mật khẩu không đúng', 401);

    const tokenPayload = this._buildTokenPayload(authRecord.user);
    const accessToken = this._signAccessToken(tokenPayload);
    // jwtid keeps two logins in the same second from getting the same token.
    const refreshToken = jwt.sign(tokenPayload, process.env.REFRESH_TOKEN_SECRET, { jwtid: crypto.randomUUID() });

    await this.refreshTokenRepo.insert(hashToken(refreshToken), authRecord.user.id);

    return { user: authRecord.user, accessToken, refreshToken };
  }

  async refreshAccessToken(refreshToken) {
    if (!(await this.refreshTokenRepo.exists(hashToken(refreshToken)))) {
      throw this._createError('Refresh token không hợp lệ hoặc đã bị thu hồi', 403);
    }

    return new Promise((resolve, reject) => {
      jwt.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET, (err, decoded) => {
        if (err) return reject(this._createError('Refresh token không hợp lệ', 403));

        const accessToken = this._signAccessToken({
          id: decoded.id,
          email: decoded.email,
          role: decoded.role,
          universityId: decoded.universityId,
        });
        resolve({ accessToken });
      });
    });
  }

  async logout(refreshToken) {
    await this.refreshTokenRepo.delete(hashToken(refreshToken));
  }

  _buildTokenPayload(user) {
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      universityId: user.universityId,
    };
  }

  _signAccessToken(payload) {
    return jwt.sign(payload, process.env.ACCESS_TOKEN_SECRET, { expiresIn: '15m' });
  }

  _createError(message, statusCode) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
  }
}
