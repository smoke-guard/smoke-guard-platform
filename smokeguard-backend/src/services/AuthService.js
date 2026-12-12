import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { UserRepository } from '../repositories/UserRepository.js';
import { UniversityRepository } from '../repositories/UniversityRepository.js';

export class AuthService {
  constructor() {
    this.userRepo = new UserRepository();
    this.universityRepo = new UniversityRepository();
    this.refreshTokens = new Set();
  }

  async register(payload) {
    await this._ensureUniqueUser(payload.email, payload.username);
    if (payload.universityId) {
      await this._ensureUniversityExists(payload.universityId);
    }

    const passwordHash = await bcrypt.hash(payload.password, 10);
    return this.userRepo.insert({
      universityId: payload.universityId,
      username: payload.username,
      email: payload.email,
      fullName: payload.fullName,
      passwordHash,
      role: payload.role,
    });
  }

  async login({ email, password }) {
    const authRecord = await this.userRepo.findAuthByEmail(email);
    if (!authRecord) throw this._createError('Email hoặc mật khẩu không đúng', 401);

    const isMatch = await bcrypt.compare(password, authRecord.passwordHash);
    if (!isMatch) throw this._createError('Email hoặc mật khẩu không đúng', 401);

    const tokenPayload = this._buildTokenPayload(authRecord.user);
    const accessToken = this._signAccessToken(tokenPayload);
    const refreshToken = jwt.sign(tokenPayload, process.env.REFRESH_TOKEN_SECRET);

    this.refreshTokens.add(refreshToken);

    return { user: authRecord.user, accessToken, refreshToken };
  }

  refreshAccessToken(refreshToken) {
    if (!this.refreshTokens.has(refreshToken)) {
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

  logout(refreshToken) {
    this.refreshTokens.delete(refreshToken);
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

  async _ensureUniqueUser(email, username) {
    const existing = await this.userRepo.findByEmailOrUsername(email, username);
    if (existing) throw this._createError('Email hoặc username đã được sử dụng', 409);
  }

  async _ensureUniversityExists(universityId) {
    const uni = await this.universityRepo.findById(universityId);
    if (!uni) throw this._createError('Trường đại học không tồn tại', 404);
  }

  _createError(message, statusCode) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
  }
}