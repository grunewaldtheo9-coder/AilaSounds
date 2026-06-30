import React, { useEffect, useRef, useState } from "react";
import { Sound } from "../types";
import { 
  Play, 
  Pause, 
  Volume2, 
  VolumeX, 
  Download, 
  RotateCcw, 
  Maximize2, 
  Volume1,
  Sparkles
} from "lucide-react";
import { translations } from "../locales";

interface AudioPlayerProps {
  currentSound: Sound | null;
  isPlaying: boolean;
  onTogglePlay: (playState?: boolean) => void;
  language: "en" | "pt";
  onDownload: (sound: Sound) => void;
  onNavigateToSound: (soundId: number) => void;
}

export const AudioPlayer: React.FC<AudioPlayerProps> = ({
  currentSound,
  isPlaying,
  onTogglePlay,
  language,
  onDownload,
  onNavigateToSound
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [prevVolume, setPrevVolume] = useState(0.8);

  const t = translations[language];

  // Sync isPlaying state with HTML audio element
  useEffect(() => {
    if (!currentSound) return;

    const rawSrc = currentSound.previews["preview-hq-mp3"] || currentSound.previews["preview-lq-mp3"] || "";
    const audioSrc = rawSrc ? `/api/sounds/stream?url=${encodeURIComponent(rawSrc)}` : "";

    if (!audioRef.current) {
      audioRef.current = new Audio(audioSrc);
      audioRef.current.volume = isMuted ? 0 : volume;
      
      audioRef.current.addEventListener("timeupdate", handleTimeUpdate);
      audioRef.current.addEventListener("loadedmetadata", handleLoadedMetadata);
      audioRef.current.addEventListener("ended", handleEnded);
    } else {
      // If currentSound changed, load the new source
      // Use URL constructor to compare absolute URLs correctly
      const absoluteAudioSrc = audioSrc.startsWith("http") ? audioSrc : new URL(audioSrc, window.location.origin).href;
      if (audioRef.current.src !== absoluteAudioSrc) {
        audioRef.current.src = audioSrc;
        audioRef.current.load();
      }
    }

    if (isPlaying) {
      audioRef.current.play().catch(err => {
        console.warn("Autoplay was prevented or audio failed to load:", err);
        onTogglePlay(false);
      });
    } else {
      audioRef.current.pause();
    }

    return () => {
      // Don't destroy audio on every toggle, only if unmounted or sound changed
    };
  }, [currentSound, isPlaying]);

  // Handle cleanups on unmount or sound change
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeEventListener("timeupdate", handleTimeUpdate);
        audioRef.current.removeEventListener("loadedmetadata", handleLoadedMetadata);
        audioRef.current.removeEventListener("ended", handleEnded);
        audioRef.current = null;
      }
    };
  }, [currentSound]);

  // Sync volume
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration);
    }
  };

  const handleEnded = () => {
    setCurrentTime(0);
    onTogglePlay(false);
  };

  const formatTime = (time: number) => {
    if (isNaN(time)) return "0:00";
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  };

  const handleProgressChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseFloat(e.target.value);
    setCurrentTime(value);
    if (audioRef.current) {
      audioRef.current.currentTime = value;
    }
  };

  const handleVolumeToggle = () => {
    if (isMuted) {
      setIsMuted(false);
      setVolume(prevVolume);
    } else {
      setPrevVolume(volume);
      setIsMuted(true);
      setVolume(0);
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (val > 0) {
      setIsMuted(false);
    }
  };

  const skipAhead = (seconds: number) => {
    if (audioRef.current) {
      let newTime = audioRef.current.currentTime + seconds;
      if (newTime < 0) newTime = 0;
      if (newTime > duration) newTime = duration;
      audioRef.current.currentTime = newTime;
      setCurrentTime(newTime);
    }
  };

  if (!currentSound) return null;

  return (
    <div 
      id="global_audio_player_bar" 
      className="fixed bottom-0 left-0 right-0 z-40 bg-slate-950/95 border-t border-white/10 shadow-2xl backdrop-blur-xl px-4 py-3 sm:px-6 md:py-4 animate-slide-up"
    >
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3 md:gap-4">
        
        {/* Sound Details (Left) */}
        <div className="w-full md:w-1/3 flex items-center gap-3">
          <div 
            onClick={() => onNavigateToSound(currentSound.id)}
            className="cursor-pointer group relative w-12 h-12 bg-slate-900 border border-white/5 rounded-lg overflow-hidden flex items-center justify-center shrink-0"
          >
            <img 
              src={currentSound.images.waveform_m} 
              alt="Waveform preview" 
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-opacity" 
            />
            <div className="absolute inset-0 bg-indigo-600/10 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
              <Maximize2 className="w-4 h-4 text-white" />
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <h4 
              onClick={() => onNavigateToSound(currentSound.id)}
              className="font-medium text-sm text-white truncate hover:text-indigo-400 cursor-pointer"
            >
              {currentSound.name}
            </h4>
            <p className="text-xs text-gray-400 truncate">
              {t.author}: <span className="text-indigo-300 font-medium">{currentSound.username}</span>
            </p>
          </div>
        </div>

        {/* Playback Controls (Center) */}
        <div className="w-full md:w-2/5 flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-4">
            {/* Skip Back 5s */}
            <button 
              onClick={() => skipAhead(-5)}
              className="p-1.5 rounded-full hover:bg-white/5 text-gray-400 hover:text-white transition-colors"
              title="-5 seconds"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            {/* Play/Pause Button */}
            <button 
              onClick={() => onTogglePlay()}
              className="w-10 h-10 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center shadow-lg shadow-indigo-600/20 transition-all active:scale-95"
            >
              {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
            </button>

            {/* Duration Tag */}
            <div className="text-[10px] font-mono text-indigo-400 bg-indigo-500/10 border border-indigo-500/15 rounded px-1.5 py-0.5 flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              <span>{currentSound.license.replace("Creative Commons ", "CC ")}</span>
            </div>
          </div>

          {/* Scrubber & Timers */}
          <div className="w-full flex items-center gap-3">
            <span className="text-[11px] font-mono text-gray-500 w-10 text-right">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              value={currentTime}
              onChange={handleProgressChange}
              className="flex-1 h-1 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
            />
            <span className="text-[11px] font-mono text-gray-500 w-10">
              {formatTime(duration)}
            </span>
          </div>
        </div>

        {/* Audio volume + download (Right) */}
        <div className="w-full md:w-1/3 flex items-center justify-end gap-4">
          <div className="hidden sm:flex items-center gap-2">
            <button 
              onClick={handleVolumeToggle}
              className="text-gray-400 hover:text-white transition-colors"
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4 text-red-400" />
              ) : volume < 0.4 ? (
                <Volume1 className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={handleVolumeChange}
              className="w-20 h-1 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
            />
          </div>

          <button 
            id="audio_player_download_btn"
            onClick={() => onDownload(currentSound)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 text-xs font-semibold border border-emerald-500/20 transition-all"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.downloadBtn}</span>
          </button>
        </div>

      </div>
    </div>
  );
};
