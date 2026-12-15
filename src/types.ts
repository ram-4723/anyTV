export type ChannelType = "live-candidate" | "replay" | "on-demand" | "official-link" | "platform-link";
export type Category = "News" | "Cartoons" | "Sports" | "Infotainment" | "Movies";
export type Language = "Tamil" | "Hindi" | "English" | "Multiple";

export interface Channel {
  id: string;
  name: string;
  category: Category;
  language: Language;
  type: ChannelType;
  watchUrl: string;
  referenceUrl: string | null;
  candidateWatchUrl: string | null;
  verifiedEmbedId: string | null;
  embedStatus: string;
  access: string;
  art: string;
  badgeArt: string | null;
  note: string;
  candidateTitle?: string;
  candidateCheck?: string;
  directHls?: boolean;
  technicalStatus?: string;
  checkedOn?: string;
  publicReusePermission?: string;
  playbackOnUserDevice?: string;
}
