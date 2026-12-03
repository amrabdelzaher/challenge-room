import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class BillingService {
  constructor(private readonly prisma: PrismaService) {}

  getStoreCatalog() {
    return [
      { id: 'vip_pass_monthly', nameAr: 'تذكرة البقاء الذهبية (شهري)', nameEn: 'Survivor VIP Pass (Monthly)', priceUsd: 4.99, perks: ['2x XP', 'Exclusive Neon Frames', 'Priority AI Evaluation'] },
      { id: 'xp_boost_pack', nameAr: 'حزمة مضاعفة الخبرة 1000 XP', nameEn: '1000 XP Boost Pack', priceUsd: 1.99, perks: ['Instant +1000 XP'] },
    ];
  }

  async grantEntitlement(userId: string, sku: string) {
    if (sku === 'xp_boost_pack') {
      return this.prisma.user.update({ where: { id: userId }, data: { xp: { increment: 1000 } } });
    }
    return this.prisma.user.update({ where: { id: userId }, data: { title: 'VIP SURVIVOR', xp: { increment: 500 } } });
  }
}
