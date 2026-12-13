import { create } from "zustand";

/**
 * The authenticated app has one visual top edge. Fixed security alerts own it
 * while they are visible, so inline PWA notices yield instead of hiding behind
 * them. This store is a side-effect-free claim, not a network probe.
 */
interface TopBannerSlotState {
  securityActive: boolean;
  setSecurityActive: (active: boolean) => void;
}

export const useTopBannerSlot = create<TopBannerSlotState>((set) => ({
  securityActive: false,
  setSecurityActive: (securityActive) => set({ securityActive }),
}));
