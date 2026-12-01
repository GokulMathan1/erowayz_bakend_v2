import { Processor, Process } from '@nestjs/bull';
import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bull';
import { PrismaService } from 'src/prisma/prisma.service';

export interface RecordBannerViewsJobData {
  bannerIds: string[];
  userId: string;
}

@Processor('bannerViews')
@Injectable()
export class BannerViewProcessor {
  private readonly logger = new Logger(BannerViewProcessor.name);

  constructor(private readonly prisma: PrismaService) {}

  @Process({ name: 'record-banner-views', concurrency: 5 })
  async handleRecordBannerViews(job: Job<RecordBannerViewsJobData>): Promise<void> {
    const { bannerIds, userId } = job.data;
    if (!bannerIds || bannerIds.length === 0 || !userId) {
      return;
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        // Record unique view audit records (skip duplicates if already viewed by user)
        await tx.bannerView.createMany({
          data: bannerIds.map((bannerId) => ({
            bannerId,
            userId,
          })),
          skipDuplicates: true,
        });

        // Increment views count on Banner table for each banner
        await tx.banner.updateMany({
          where: {
            id: { in: bannerIds },
          },
          data: {
            viewsCount: {
              increment: 1,
            },
          },
        });
      });
    } catch (error) {
      this.logger.error(
        `Failed to persist banner views for user ${userId}: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }
}
