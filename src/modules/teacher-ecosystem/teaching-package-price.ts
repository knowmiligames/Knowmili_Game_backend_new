export type TeachingPackageDiscountType = 'PERCENT' | 'AMOUNT';

export type TeachingPackageQuote = {
  listPrice: number;
  salePrice: number;
  hasDiscount: boolean;
  discountEnabled: boolean;
  discountType: TeachingPackageDiscountType;
  discountValue: number;
};

function roundMoney(amount: number, currency?: unknown) {
  const code = String(currency ?? '').toUpperCase();
  if (code === 'JPY' || code === 'KRW') return Math.round(amount);
  return Math.round(amount * 100) / 100;
}

export function teachingPackageQuote(pkg: Record<string, unknown>): TeachingPackageQuote {
  const listPrice = Math.max(0, Number(pkg.price ?? 0));
  const discountType: TeachingPackageDiscountType =
    String(pkg.discountType ?? 'PERCENT').toUpperCase() === 'AMOUNT' ? 'AMOUNT' : 'PERCENT';
  const rawValue = Math.max(0, Number(pkg.discountValue ?? 0));
  const discountValue = discountType === 'PERCENT' ? Math.min(100, rawValue) : rawValue;
  const wantsDiscount = pkg.discountEnabled === true && discountValue > 0 && listPrice > 0;

  let salePrice = listPrice;
  if (wantsDiscount) {
    salePrice =
      discountType === 'PERCENT'
        ? listPrice * (1 - discountValue / 100)
        : Math.max(0, listPrice - discountValue);
  }
  salePrice = roundMoney(salePrice, pkg.currency);
  const hasDiscount = wantsDiscount && salePrice < listPrice;

  return {
    listPrice,
    salePrice: hasDiscount ? salePrice : listPrice,
    hasDiscount,
    discountEnabled: hasDiscount,
    discountType,
    discountValue: hasDiscount ? discountValue : 0,
  };
}

export function publicPackagePriceFields(pkg: Record<string, unknown>) {
  const quote = teachingPackageQuote(pkg);
  return {
    price: quote.salePrice,
    listPrice: quote.listPrice,
    salePrice: quote.salePrice,
    discountEnabled: quote.hasDiscount,
    discountType: quote.discountType,
    discountValue: quote.discountValue,
    hourlyRate: Math.max(0, Number(pkg.hourlyRate ?? 0)),
    hoursPerDay: Math.max(0, Number(pkg.hoursPerDay ?? 0)),
    daysPerWeek: Math.max(0, Number(pkg.daysPerWeek ?? 0)),
    weeksPerMonth: Math.max(0, Number(pkg.weeksPerMonth ?? 0)),
    teachingDaysCount: Math.max(0, Number(pkg.teachingDaysCount ?? 0)),
    totalHours: Math.max(0, Number(pkg.totalHours ?? 0)),
  };
}

export function isCustomSlotBookingAllowed(packageType: unknown): boolean {
  const normalized = String(packageType ?? '');
  return normalized === 'DAY_HIRE' || normalized === 'LEVEL_HIRE';
}

export function getWeekBoundsForDateKey(dateKey: string): {
  weekStartKey: string;
  weekEndKey: string;
} {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  const dow = dt.getUTCDay();
  const start = new Date(dt.getTime() - dow * 86400000);
  const end = new Date(start.getTime() + 6 * 86400000);
  return {
    weekStartKey: start.toISOString().slice(0, 10),
    weekEndKey: end.toISOString().slice(0, 10),
  };
}

export interface BookingSlotForPricing {
  bookedDate?: string;
  dateKey?: string;
  bookedStartTime?: string;
  startTime?: string;
  bookedEndTime?: string;
  endTime?: string;
  startTimeUtc?: string;
  endTimeUtc?: string;
}

function slotDurationHours(slot: BookingSlotForPricing): number {
  if (slot.startTimeUtc && slot.endTimeUtc) {
    const s = new Date(slot.startTimeUtc).getTime();
    const e = new Date(slot.endTimeUtc).getTime();
    if (!Number.isNaN(s) && !Number.isNaN(e) && e > s) {
      return Math.max(0.25, Math.round(((e - s) / 3600000) * 100) / 100);
    }
  }
  const st = slot.bookedStartTime ?? slot.startTime ?? '';
  const et = slot.bookedEndTime ?? slot.endTime ?? '';
  if (/^\d{2}:\d{2}$/.test(st) && /^\d{2}:\d{2}$/.test(et)) {
    const [sh, sm] = st.split(':').map(Number);
    const [eh, em] = et.split(':').map(Number);
    const mins = (eh || 0) * 60 + (em || 0) - ((sh || 0) * 60 + (sm || 0));
    if (mins > 0) return Math.max(0.25, Math.round((mins / 60) * 100) / 100);
  }
  return 1;
}

export function calculateMultiSlotPackagePricing(
  pkg: Record<string, unknown>,
  slots: BookingSlotForPricing[],
) {
  const quote = teachingPackageQuote(pkg);
  const currency = String(pkg.currency ?? 'JPY');
  const packageType = String(pkg.packageType ?? '');
  const customSlotsAllowed = isCustomSlotBookingAllowed(packageType);
  const slotCount = customSlotsAllowed ? slots.length : 0;

  if (slotCount === 0) {
    return {
      slotCount: 0,
      uniqueDaysCount: 0,
      totalBookedHours: 0,
      billingUnits: 1,
      unitListPrice: quote.listPrice,
      unitSalePrice: quote.salePrice,
      totalListPrice: quote.listPrice,
      totalSalePrice: quote.salePrice,
      hasDiscount: quote.hasDiscount,
      breakdownLabel: customSlotsAllowed ? '1 package' : 'Fixed schedule & price',
    };
  }

  const hoursByDate = new Map<string, number>();
  let totalBookedHours = 0;
  slots.forEach((slot, idx) => {
    const hrs = slotDurationHours(slot);
    totalBookedHours += hrs;
    const dk =
      (slot.bookedDate ?? slot.dateKey ?? '').trim() ||
      (slot.startTimeUtc ? slot.startTimeUtc.slice(0, 10) : `day-${idx}`);
    hoursByDate.set(dk, (hoursByDate.get(dk) ?? 0) + hrs);
  });
  totalBookedHours = Math.round(totalBookedHours * 100) / 100;
  const uniqueDaysCount = hoursByDate.size;

  let billingUnits = 1;
  let breakdownLabel = `${slotCount} slot${slotCount === 1 ? '' : 's'} (${totalBookedHours} hr${totalBookedHours === 1 ? '' : 's'})`;

  if (packageType === 'DAY_HIRE') {
    const includedPerDay = Math.max(
      0.25,
      Number(pkg.totalHours ?? pkg.hoursPerDay ?? 0) ||
        Math.max(0.25, Number(pkg.classDurationMinutes ?? 60) / 60),
    );
    let sumUnits = 0;
    for (const dayHrs of hoursByDate.values()) {
      sumUnits += dayHrs <= includedPerDay ? 1 : Math.round((dayHrs / includedPerDay) * 100) / 100;
    }
    billingUnits = Math.max(1, Math.round(sumUnits * 100) / 100);
    breakdownLabel = `${slotCount} slot${slotCount === 1 ? '' : 's'} across ${uniqueDaysCount} day${uniqueDaysCount === 1 ? '' : 's'} (${totalBookedHours} hr${totalBookedHours === 1 ? '' : 's'})`;
  } else if (packageType === 'LEVEL_HIRE') {
    const requiredDays = Math.max(1, Number(pkg.durationDays ?? 1));
    billingUnits = 1;
    breakdownLabel = `${uniqueDaysCount} of ${requiredDays} level day${requiredDays === 1 ? '' : 's'} selected (${totalBookedHours} hr${totalBookedHours === 1 ? '' : 's'})`;
  }

  const totalListPrice = roundMoney(quote.listPrice * billingUnits, currency);
  const totalSalePrice = roundMoney(quote.salePrice * billingUnits, currency);

  return {
    slotCount,
    uniqueDaysCount,
    totalBookedHours,
    billingUnits,
    unitListPrice: quote.listPrice,
    unitSalePrice: quote.salePrice,
    totalListPrice,
    totalSalePrice,
    hasDiscount: totalSalePrice < totalListPrice,
    breakdownLabel,
  };
}
