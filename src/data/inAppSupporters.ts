// In-app supporter credits shown in Settings -> About & Licenses (Gold, Platinum, Titanium, Diamond).
// Update this list before building each new Anilyze release.
export interface InAppSupporter {
  name: string;
  role?: string;
}

export const IN_APP_SUPPORTERS: {
  diamond: InAppSupporter[];
  titanium: InAppSupporter[];
  platinum: InAppSupporter[];
  gold: InAppSupporter[];
} = {
  diamond: [],
  titanium: [],
  platinum: [],
  gold: [],
};
