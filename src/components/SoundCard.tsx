import React from "react";
import { Sound } from "../types";
import { 
  Play, 
  Pause, 
  Heart, 
  Clock, 
  User, 
  Tag, 
  Download 
} from "lucide-react";
import { translations } from "../locales";

interface SoundCardProps {
  sound: Sound;
  isPlaying: boolean;
  isCurrent: boolean;
  isFavorited: boolean;
  language: "en" | "pt";
  onSelect: () => void;
  onFavoriteToggle: (sound: Sound, e: React.MouseEvent) => void;
  onDownload: (sound: Sound, e: React.MouseEvent) => void;
  onNavigateDetail: (soundId: number) => void;
}

export const SoundCard: React.FC<SoundCardProps> = ({
  sound,
  isPlaying,
  isCurrent,
  isFavorited,
  language,
  onSelect,
  onFavoriteToggle,
  onDownload,
  onNavigateDetail
}) => {
  const t = translations[language];

  const formatDuration = (seconds: number) => {
    if (isNaN(seconds)) return "0s";
    if (seconds < 60) return `${Math.round(seconds)}s`;
    const m = Math.floor(seconds / 60);
    const s = Math.round(seconds % 60);
    return `${m}m ${s}s`;
  };

  const getCleanLicense = (lic: string) => {
    return lic.replace("Creative Commons ", "CC ");
  };

  return (
    <div 
      id={`sound_card_${sound.id}`}
      className={`glass-card rounded-xl p-4 flex flex-col justify-between h-[250px] relative overflow-hidden group ${
        isCurrent ? "ring-2 ring-indigo-500/50 bg-slate-900/60" : ""
      }`}
    >
      {/* Waveform watermark background */}
      <div className="absolute inset-x-0 bottom-0 h-16 opacity-[0.06] group-hover:opacity-[0.12] transition-opacity pointer-events-none">
        <img 
          src={sound.images.waveform_m} 
          alt="Waveform preview" 
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover" 
        />
      </div>

      {/* Top Header */}
      <div className="flex items-start justify-between gap-2 relative z-10">
        <span className="text-[10px] font-mono font-medium tracking-wide text-indigo-400 bg-indigo-500/10 border border-indigo-500/15 rounded px-2 py-0.5">
          {getCleanLicense(sound.license)}
        </span>
        
        {/* Favorite heart toggle */}
        <button
          onClick={(e) => onFavoriteToggle(sound, e)}
          className={`p-2 rounded-full border transition-all ${
            isFavorited 
              ? "bg-rose-500/10 border-rose-500/30 text-rose-500" 
              : "bg-white/5 border-white/5 text-gray-400 hover:text-white hover:bg-white/10"
          }`}
          title={isFavorited ? t.favoritedBtn : t.favoriteBtn}
        >
          <Heart className={`w-4 h-4 ${isFavorited ? "fill-current" : ""}`} />
        </button>
      </div>

      {/* Middle info */}
      <div className="my-3 relative z-10 flex-1 min-w-0 flex flex-col justify-center">
        <h4 
          onClick={() => onNavigateDetail(sound.id)}
          className="font-display font-medium text-sm text-white truncate hover:text-indigo-400 cursor-pointer transition-colors"
          title={sound.name}
        >
          {sound.name}
        </h4>
        
        <div className="flex items-center gap-2 mt-1.5 text-xs text-gray-400">
          <span className="flex items-center gap-1">
            <User className="w-3.5 h-3.5 text-gray-500" />
            <span className="truncate max-w-[100px]">{sound.username}</span>
          </span>
          <span className="text-gray-600">•</span>
          <span className="flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-gray-500" />
            <span>{formatDuration(sound.duration)}</span>
          </span>
        </div>

        {/* Tags Row */}
        <div className="flex flex-wrap gap-1 mt-3 overflow-hidden max-h-[28px]">
          {sound.tags.slice(0, 3).map((tag, i) => (
            <span 
              key={i} 
              className="text-[9px] font-medium bg-white/5 text-gray-400 px-2 py-0.5 rounded-md hover:bg-white/10 transition-colors"
            >
              #{tag}
            </span>
          ))}
        </div>
      </div>

      {/* Bottom control row */}
      <div className="flex items-center justify-between mt-2 pt-3 border-t border-white/5 relative z-10">
        <button
          onClick={onSelect}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-lg shadow-indigo-600/10 transition-all active:scale-95"
        >
          {isCurrent && isPlaying ? (
            <>
              <Pause className="w-3.5 h-3.5 fill-current" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
              <span>Play Preview</span>
            </>
          )}
        </button>

        <button
          onClick={(e) => onDownload(sound, e)}
          className="p-2 rounded-lg bg-white/5 border border-white/5 text-gray-400 hover:text-white hover:bg-white/10 hover:border-white/10 transition-colors"
          title={t.downloadBtn}
        >
          <Download className="w-4 h-4" />
        </button>
      </div>

    </div>
  );
};
