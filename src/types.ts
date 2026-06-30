export interface Sound {
  id: number;
  name: string;
  tags: string[];
  description: string;
  duration: number; // in seconds
  created: string; // ISO date string
  license: string;
  previews: {
    "preview-lq-mp3": string;
    "preview-hq-mp3": string;
    "preview-lq-ogg"?: string;
    "preview-hq-ogg"?: string;
  };
  username: string;
  images: {
    waveform_m: string;
    waveform_l: string;
    spectral_m?: string;
    spectral_l?: string;
  };
  download: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  createdAt: string;
  preferences: {
    language: "en" | "pt";
    theme: "light" | "dark";
  };
  isSuspended: boolean;
}

export interface FavoriteSound {
  id?: string;
  userId: string;
  soundId: string;
  soundName: string;
  soundDuration: number;
  soundTags: string[];
  soundPreviewUrl: string;
  createdAt: string;
}

export interface DownloadLog {
  id?: string;
  userId?: string;
  soundId: string;
  soundName: string;
  createdAt: string;
}

export interface SearchLog {
  id?: string;
  userId?: string;
  query: string;
  createdAt: string;
}

export type AppLanguage = "en" | "pt";
