import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { compare, hash } from "bcryptjs";
import { randomUUID } from "crypto";
import { PrismaService } from "../../prisma/prisma.service";
import { ACCESS_TOKEN_TTL, REFRESH_TOKEN_TTL_DAYS } from "./auth.constants";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";
import { JwtPayload } from "./interfaces/jwt-payload.interface";

type SessionContext = {
  userAgent?: string;
  ipAddress?: string;
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(dto: RegisterDto, context: SessionContext) {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (existingUser) {
      throw new BadRequestException("Email already exists");
    }

    const passwordHash = await hash(dto.password, 10);

    const user = await this.prisma.user.create({
      data: {
        email: dto.email.toLowerCase(),
        passwordHash,
        name: dto.name,
        timezone: dto.timezone,
        settings: {
          create: {},
        },
      },
      include: {
        settings: true,
      },
    });

    const tokens = await this.createSession(user.id, context);

    return {
      user: this.serializeUser(user),
      ...tokens,
    };
  }

  async login(dto: LoginDto, context: SessionContext) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
      include: { settings: true },
    });

    if (!user || !(await compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException("Invalid email or password");
    }

    const tokens = await this.createSession(user.id, context);

    return {
      user: this.serializeUser(user),
      ...tokens,
    };
  }

  async refresh(refreshToken: string) {
    const session = await this.findValidSessionByToken(refreshToken);

    if (!session) {
      throw new UnauthorizedException("Invalid refresh token");
    }

    const tokens = await this.rotateSession(session.id, session.userId, {
      userAgent: session.userAgent ?? undefined,
      ipAddress: session.ipAddress ?? undefined,
    });

    return tokens;
  }

  async logout(userId: string, refreshToken: string) {
    const session = await this.findValidSessionByToken(refreshToken);

    if (!session || session.userId !== userId) {
      throw new UnauthorizedException("Invalid refresh token");
    }

    await this.prisma.authSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    return {
      message: "Logged out successfully",
    };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { settings: true },
    });

    if (!user) {
      throw new UnauthorizedException("User not found");
    }

    return this.serializeUser(user);
  }

  private async createSession(userId: string, context: SessionContext) {
    const sessionId = randomUUID();
    const refreshToken = randomUUID();
    const refreshTokenHash = await hash(refreshToken, 10);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
    const accessToken = await this.signAccessToken({ sub: userId, email: undefined });

    await this.prisma.authSession.create({
      data: {
        id: sessionId,
        userId,
        refreshTokenHash,
        expiresAt,
        userAgent: context.userAgent,
        ipAddress: context.ipAddress,
      },
    });

    return {
      accessToken,
      refreshToken,
      expiresAt,
    };
  }

  private async rotateSession(sessionId: string, userId: string, context: SessionContext) {
    const refreshToken = randomUUID();
    const refreshTokenHash = await hash(refreshToken, 10);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
    const accessToken = await this.signAccessToken({ sub: userId, email: undefined });

    await this.prisma.authSession.update({
      where: { id: sessionId },
      data: {
        refreshTokenHash,
        expiresAt,
        revokedAt: null,
        userAgent: context.userAgent,
        ipAddress: context.ipAddress,
      },
    });

    return {
      accessToken,
      refreshToken,
      expiresAt,
    };
  }

  private async findValidSessionByToken(refreshToken: string) {
    const sessions = await this.prisma.authSession.findMany({
      where: {
        revokedAt: null,
        expiresAt: {
          gt: new Date(),
        },
      },
      orderBy: {
        updatedAt: "desc",
      },
    });

    for (const session of sessions) {
      if (await compare(refreshToken, session.refreshTokenHash)) {
        return session;
      }
    }

    return null;
  }

  private async signAccessToken(payload: Omit<JwtPayload, "email"> & { email?: string }) {
    return this.jwtService.signAsync(
      { sub: payload.sub, email: payload.email },
      {
        secret: this.configService.get<string>("JWT_ACCESS_SECRET") ?? "time-os-access-secret",
        expiresIn: ACCESS_TOKEN_TTL,
      },
    );
  }

  private serializeUser(user: {
    id: string;
    email: string;
    name: string;
    timezone: string;
    settings: unknown;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      timezone: user.timezone,
      settings: user.settings,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
