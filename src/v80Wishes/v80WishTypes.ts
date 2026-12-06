export const V80_WISH_CATEGORIES = [
  "安康",
  "静心",
  "祈福",
  "学业",
  "合家",
] as const;

export type V80WishCategory = (typeof V80_WISH_CATEGORIES)[number];

export interface V80PrayerWishItem {
  id: string;
  category: V80WishCategory;
  text: string;
  authorLabel: string;
  createdAt: number;
  slotIndex: number;
  canDelete?: boolean;
}

export const V80_MAX_PRAYER_RACK_SLOTS = 24;
