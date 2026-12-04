import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from 'src/common/guards/auth.guard';
import { RoleGuard } from 'src/common/guards/role.guard';
import { Roles } from 'src/common/roles/roles.docorator';
import { Role, Staff, User, Vendor } from '@prisma/client';
import { CurrentUser } from 'src/common/decorator/currentuser.decorator';
import { extractVendorIdFromRequest } from 'src/common/functions/extractVendorid';
import { FetchUserGuard } from 'src/common/guards/fetch-user.guard';
import {
  extractUserFromRequest,
  extractUserIdFromRequest,
} from 'src/common/functions/extractUserId';
import { UnifiedService } from './unified.service';
import { GetUnifiedStorefrontQueryDto } from './dto/get-unified-storefront-query.dto';
import { GetUnifiedCustomerHomeDto } from './dto/get-unified-customer-home.dto';
import { GetUnifiedCustomerBootstrapDto } from './dto/get-unified-customer-bootstrap.dto';
import { GetUnifiedVendorOverviewDto } from './dto/get-unified-vendor-overview.dto';

@ApiTags('Unified')
@Controller('unified')
export class UnifiedController {
  constructor(private readonly unifiedService: UnifiedService) {}

  // =========================================================================
  // Dynamic Storefront Endpoint (PRODUCT, SERVICE & BANNER)
  // Dynamically inspects vendor.vendorType.type and returns the tailored storefront.
  // =========================================================================
  @Get('storefront/:vendorId')
  @ApiOperation({
    summary:
      'Retrieve unified vendor storefront (Dynamic: PRODUCT, SERVICE, BANNER)',
    description:
      'Dynamically resolves the vendor category from vendorType. For PRODUCT vendors, returns active categories, menu items, and last delivered order. For SERVICE vendors, returns active service options, services/sub-services with pricing, and last completed service booking. For BANNER vendors, returns active valid banners and last completed banner booking. All categories receive common profile info, operating timings, Redis-cached rating summary, and customer rating.',
  })
  @ApiParam({
    name: 'vendorId',
    type: String,
    description: 'Vendor UUID',
  })
  @UseGuards(FetchUserGuard)
  async getStorefront(
    @Param('vendorId', new ParseUUIDPipe()) vendorId: string,
    @Query() query: GetUnifiedStorefrontQueryDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = extractUserFromRequest(req);
    return await this.unifiedService.getStorefront({
      vendorId,
      query,
      userId: user?.id,
      res,
    });
  }

  // =========================================================================
  // Unified 1: Customer Account (Auth Required)
  // Combines: /notification/unread-count + /user/getUserById + /wallet
  // =========================================================================
  @Get('customer/account')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({
    summary: 'Get customer account bundle (unreadCount, user profile, wallet)',
  })
  async getCustomerAccount(@Req() req: Request, @Res() res: Response) {
    const userId = extractUserIdFromRequest(req);
    return await this.unifiedService.getCustomerAccount({ userId, res });
  }

  // =========================================================================
  // Unified 2: Customer Home Feed (Optional Auth)
  // Combines: /vendor/popular + /banner/product + /item/popular
  //         + /category/popular + /banner/popular/product
  // =========================================================================
  @Get('customer/home')
  @UseGuards(FetchUserGuard)
  @ApiOperation({
    summary:
      'Get customer home feed (popularVendors, productBanners, popularItems, popularCategories, popularProductBanners)',
  })
  async getCustomerHome(
    @Query() query: GetUnifiedCustomerHomeDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = extractUserFromRequest(req);
    return await this.unifiedService.getCustomerHome({
      query,
      userId: user?.id,
      userRole: user?.role,
      res,
    });
  }

  // =========================================================================
  // Unified 3: Customer Bootstrap (Public - No Auth)
  // Combines: /city + /poster?userType=CUSTOMER&status=ACTIVE
  // =========================================================================
  @Get('customer/bootstrap')
  @ApiOperation({
    summary: 'Get public customer bootstrap data (active cities and posters)',
  })
  async getCustomerBootstrap(
    @Query() query: GetUnifiedCustomerBootstrapDto,
    @Res() res: Response,
  ) {
    return await this.unifiedService.getCustomerBootstrap({ query, res });
  }

  // =========================================================================
  // Unified Vendor Overview (Auth Required: VENDOR / STAFF)
  // Always: vendor, currentSubscription, shopTimings, rating
  // PRODUCT (Street Food) only: coinImages, wallet, walletTransactions
  // =========================================================================
  @Get('vendor/overview')
  @ApiBearerAuth()
  @Roles(Role.VENDOR, Role.STAFF)
  @UseGuards(AuthGuard, RoleGuard)
  @ApiOperation({
    summary:
      'Get unified vendor overview (profile, subscription, timings, rating; plus coinImages & wallet for PRODUCT vendors)',
  })
  async getVendorOverview(
    @Query() query: GetUnifiedVendorOverviewDto,
    @Req() req: Request,
    @Res() res: Response,
    @CurrentUser()
    currentUser: User & { vendor?: Vendor; staff?: Staff & { vendor: Vendor } },
  ) {
    const vendorId = extractVendorIdFromRequest(req);
    const walletOwnerUserId = currentUser.staff?.vendor?.userId ?? currentUser.id;
    return await this.unifiedService.getVendorOverview({
      vendorId,
      walletOwnerUserId,
      query,
      res,
    });
  }
}
