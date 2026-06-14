import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DASHBOARD_ROUTES } from '../routes/dashboard.routes';
import { DashboardService } from '../services/dashboard.service';
import { ok } from '../utils/response';
import type { AuthUser } from '../types/interfaces';
import type { Request } from 'express';

@ApiTags('dashboard')
@Controller(DASHBOARD_ROUTES.root)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get(DASHBOARD_ROUTES.stats)
  async getStats(@Req() req: Request & { user: AuthUser }) {
    return ok(await this.dashboardService.getStats(req.user.id));
  }

  @Get(DASHBOARD_ROUTES.downloadTrend)
  async getDownloadTrend(@Req() req: Request & { user: AuthUser }, @Query('days') days?: number) {
    return ok(await this.dashboardService.getDownloadTrend(req.user.id, days));
  }
}
