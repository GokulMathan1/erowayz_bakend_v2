import { Prisma } from '@prisma/client';

export function buildCustomerOrderWhereFilter({
  userId,
  id,
  orderId,
  startDate,
  endDate,
}: {
  userId: string;
  id?: string;
  orderId?: string;
  startDate?: string;
  endDate?: string;
}) {
  const where: Prisma.OrderWhereInput = {};

  where.userId = userId;

  if (id) {
    where.id = id;
  }

  if (orderId) {
    where.orderId = {
      contains: orderId,
      mode: 'insensitive',
    };
  }

  if (startDate && endDate) {
    where.createdAt = {
      gte: new Date(startDate),
      lte: new Date(endDate),
    };
  } else if (startDate) {
    where.createdAt = new Date(startDate);
  }

  return where;
}
