import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Asset, AssetDocument } from '../models/asset.schema';
import { DownloadRecord, DownloadRecordDocument } from '../models/downloadRecord.schema';
import { Collection, CollectionDocument } from '../models/collection.schema';
import { AssetStatus } from '../types/enums';

export interface DashboardStats {
  publishedAssets: number;
  totalDownloads: number;
  totalFavorites: number;
}

export interface DailyDownload {
  date: string;
  count: number;
}

@Injectable()
export class DashboardService {
  constructor(
    @InjectModel(Asset.name) private readonly assetModel: Model<AssetDocument>,
    @InjectModel(DownloadRecord.name) private readonly downloadModel: Model<DownloadRecordDocument>,
    @InjectModel(Collection.name) private readonly collectionModel: Model<CollectionDocument>,
  ) {}

  async getStats(uploaderId: string): Promise<DashboardStats> {
    const assetIds = await this.getUploaderAssetIds(uploaderId);

    const [publishedAssets, totalDownloads, totalFavorites] = await Promise.all([
      this.countPublishedAssets(uploaderId),
      this.countTotalDownloads(assetIds),
      this.countTotalFavorites(assetIds),
    ]);

    return {
      publishedAssets,
      totalDownloads,
      totalFavorites,
    };
  }

  async getDownloadTrend(uploaderId: string, days: number = 7): Promise<DailyDownload[]> {
    const assetIds = await this.getUploaderAssetIds(uploaderId);
    if (assetIds.length === 0) {
      return this.generateEmptyDays(days);
    }

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days + 1);
    startDate.setHours(0, 0, 0, 0);

    const results = await this.downloadModel.aggregate([
      {
        $match: {
          assetId: { $in: assetIds },
          downloadedAt: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$downloadedAt' },
          },
          count: { $sum: 1 },
        },
      },
      {
        $sort: { _id: 1 },
      },
    ]).exec();

    const countMap = new Map<string, number>();
    for (const result of results) {
      countMap.set(result._id, result.count);
    }

    return this.generateDailyDownloads(days, countMap);
  }

  private async getUploaderAssetIds(uploaderId: string): Promise<Types.ObjectId[]> {
    const assets = await this.assetModel.find(
      { uploaderId },
      { _id: 1 },
    ).exec();
    return assets.map(a => a._id);
  }

  private countPublishedAssets(uploaderId: string): Promise<number> {
    return this.assetModel.countDocuments({
      uploaderId,
      status: AssetStatus.Published,
    }).exec();
  }

  private countTotalDownloads(assetIds: Types.ObjectId[]): Promise<number> {
    if (assetIds.length === 0) return Promise.resolve(0);
    return this.downloadModel.countDocuments({
      assetId: { $in: assetIds },
    }).exec();
  }

  private async countTotalFavorites(assetIds: Types.ObjectId[]): Promise<number> {
    if (assetIds.length === 0) return 0;
    const result = await this.collectionModel.aggregate([
      {
        $match: {
          assetIds: { $in: assetIds },
        },
      },
      {
        $unwind: '$assetIds',
      },
      {
        $match: {
          assetIds: { $in: assetIds },
        },
      },
      {
        $count: 'total',
      },
    ]).exec();

    return result.length > 0 ? result[0].total : 0;
  }

  private generateEmptyDays(days: number): DailyDownload[] {
    return this.generateDailyDownloads(days, new Map());
  }

  private generateDailyDownloads(days: number, countMap: Map<string, number>): DailyDownload[] {
    const result: DailyDownload[] = [];
    const today = new Date();

    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      result.push({
        date: dateStr,
        count: countMap.get(dateStr) ?? 0,
      });
    }

    return result;
  }
}
