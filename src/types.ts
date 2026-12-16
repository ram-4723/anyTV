export type ChannelType = "direct-hls";
export type Category = "News" | "Music" | "Comedy" | "Infotainment" | "Cartoons" | "Sports" | "Movies" | "Documentaries" | "Travel";
export type Language = "Tamil" | "Hindi" | "English" | "Multiple";

export interface Channel {
  id: string;
  name: string;
  category: Category;
  language: Language;
  type: ChannelType;
  watchUrl: string;
  art: string;
  badgeArt: string | null;
  note: string;
  directHls: true;
  kind: "direct-hls";
  sourcePack: string;
  publicReusePermission?: string;
  playbackOnUserDevice?: string;
  technicalStatus?: string;
  checkedOn?: string;
  sampledVariantHeight?: number | null;
  requiresInsecureHttp?: boolean;
  browserOk?: boolean;
  needsHeaders?: boolean;
  country?: string;
}
