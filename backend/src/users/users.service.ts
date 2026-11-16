import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { User } from '@prisma/client';
import { HOME_SCREENS, HomeScreen } from './dto/update-preferences.dto';

const SALT_ROUNDS = 10;
const HOME_SCREEN_KEY = 'homeScreen';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: number): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  /** Records when someone last used the app — at most one write per 5 minutes, never fails the request. */
  touchLastActive(user: User): void {
    if (user.lastActiveAt && Date.now() - user.lastActiveAt.getTime() < 5 * 60_000) return;
    this.prisma.user
      .update({ where: { id: user.id }, data: { lastActiveAt: new Date(), updatedAt: user.updatedAt } })
      .catch(() => undefined);
  }

  async updateProfile(id: number, data: { name?: string }): Promise<Omit<User, 'passwordHash'>> {
    const user = await this.prisma.user.update({
      where: { id },
      data: { ...(data.name !== undefined && { name: data.name }) },
    });
    return this.sanitize(user);
  }

  async changePassword(id: number, currentPassword: string, newPassword: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) throw new BadRequestException('Current password is incorrect');

    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await this.prisma.user.update({ where: { id }, data: { passwordHash } });
  }

  async changeEmail(id: number, newEmail: string, password: string): Promise<Omit<User, 'passwordHash'>> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) throw new BadRequestException('Password is incorrect');

    const existing = await this.prisma.user.findUnique({ where: { email: newEmail } });
    if (existing) throw new BadRequestException('Email is already in use');

    const updated = await this.prisma.user.update({ where: { id }, data: { email: newEmail } });
    return this.sanitize(updated);
  }

  /** Per-user choices kept in the settings table, so they follow the user to every device. */
  async getPreferences(userId: number): Promise<{ homeScreen: HomeScreen }> {
    const row = await this.prisma.setting.findUnique({ where: { userId_key: { userId, key: HOME_SCREEN_KEY } } });
    const homeScreen = HOME_SCREENS.find((h) => h === row?.value) ?? 'overview';
    return { homeScreen };
  }

  async updatePreferences(userId: number, prefs: { homeScreen: HomeScreen }): Promise<{ homeScreen: HomeScreen }> {
    await this.prisma.setting.upsert({
      where: { userId_key: { userId, key: HOME_SCREEN_KEY } },
      create: { userId, key: HOME_SCREEN_KEY, value: prefs.homeScreen },
      update: { value: prefs.homeScreen },
    });
    return { homeScreen: prefs.homeScreen };
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async create(data: {
    name: string;
    email: string;
    passwordHash: string;
    defaultCurrency?: string;
  }): Promise<User> {
    return this.prisma.user.create({ data });
  }

  sanitize(user: User): Omit<User, 'passwordHash'> {
    const { passwordHash: _pw, ...safe } = user;
    return safe;
  }
}
