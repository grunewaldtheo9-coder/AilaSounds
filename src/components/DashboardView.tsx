import React, { useEffect, useState } from "react";
import { User } from "firebase/auth";
import { 
  collection, 
  query, 
  where, 
  getDocs, 
  deleteDoc, 
  doc, 
  limit 
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { FavoriteSound, DownloadLog, SearchLog } from "../types";
import { 
  Heart, 
  Download, 
  Search, 
  Clock, 
  User as UserIcon, 
  Calendar, 
  Play, 
  Trash2,
  ListMusic,
  Activity,
  ArrowRight
} from "lucide-react";
import { translations } from "../locales";

interface DashboardViewProps {
  user: User;
  language: "en" | "pt";
  onPlaySound: (sound: any) => void;
  onNavigateDetail: (soundId: number) => void;
  onReplaySearch: (query: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  language,
  onPlaySound,
  onNavigateDetail,
  onReplaySearch
}) => {
  const [favorites, setFavorites] = useState<FavoriteSound[]>([]);
  const [downloads, setDownloads] = useState<DownloadLog[]>([]);
  const [searches, setSearches] = useState<SearchLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"favs" | "downloads" | "searches">("favs");

  const t = translations[language];

  // Load user dashboard records
  useEffect(() => {
    const fetchDashboardData = async () => {
      setLoading(true);
      try {
        // 1. Fetch Favorites
        const favsRef = collection(db, "favorites");
        const favsQuery = query(favsRef, where("userId", "==", user.uid));
        const favsSnap = await getDocs(favsQuery);
        const favsList: FavoriteSound[] = [];
        favsSnap.forEach((docSnap) => {
          favsList.push({ id: docSnap.id, ...docSnap.data() } as FavoriteSound);
        });
        // Sort client side to avoid needing custom firestore composite index
        favsList.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setFavorites(favsList);

        // 2. Fetch Downloads
        const downloadsRef = collection(db, "downloads");
        const downloadsQuery = query(downloadsRef, where("userId", "==", user.uid), limit(20));
        const downloadsSnap = await getDocs(downloadsQuery);
        const downloadsList: DownloadLog[] = [];
        downloadsSnap.forEach((docSnap) => {
          downloadsList.push({ id: docSnap.id, ...docSnap.data() } as DownloadLog);
        });
        downloadsList.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setDownloads(downloadsList);

        // 3. Fetch Searches
        const searchesRef = collection(db, "searches");
        const searchesQuery = query(searchesRef, where("userId", "==", user.uid), limit(20));
        const searchesSnap = await getDocs(searchesQuery);
        const searchesList: SearchLog[] = [];
        searchesSnap.forEach((docSnap) => {
          searchesList.push({ id: docSnap.id, ...docSnap.data() } as SearchLog);
        });
        searchesList.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setSearches(searchesList);

      } catch (err) {
        console.error("Error loading dashboard data:", err);
        // Silently fail or track
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, [user.uid]);

  const handleDeleteFavorite = async (favId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await deleteDoc(doc(db, "favorites", favId));
      setFavorites(prev => prev.filter(f => f.id !== favId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `favorites/${favId}`);
    }
  };

  const handlePlayFromFav = (fav: FavoriteSound) => {
    // Map favorite schema back into sound structure enough for player
    const soundMock = {
      id: parseInt(fav.soundId),
      name: fav.soundName,
      tags: fav.soundTags,
      description: "",
      duration: fav.soundDuration,
      created: fav.createdAt,
      license: "Creative Commons Attribution",
      previews: {
        "preview-hq-mp3": fav.soundPreviewUrl,
        "preview-lq-mp3": fav.soundPreviewUrl
      },
      username: "Freesound",
      images: {
        waveform_m: "https://freesound.org/data/displays/178/178875_waveform_m.png",
        waveform_l: "https://freesound.org/data/displays/178/178875_waveform_l.png"
      },
      download: ""
    };
    onPlaySound(soundMock);
  };

  const formattedDate = (isoStr: string) => {
    if (!isoStr) return "";
    return new Date(isoStr).toLocaleDateString(language === "pt" ? "pt-BR" : "en-US", {
      year: "numeric",
      month: "long",
      day: "numeric"
    });
  };

  return (
    <div id="creator_dashboard" className="max-w-7xl mx-auto px-4 py-8 sm:px-6">
      
      {/* Intro Header */}
      <div className="mb-8">
        <h1 className="font-display font-bold text-3xl text-white tracking-tight">{t.dashboardTitle}</h1>
        <p className="text-gray-400 text-sm mt-1">{t.dashboardSubtitle}</p>
      </div>

      {/* Profile Overview Card & Metric Badges */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        
        {/* Profile Details Card */}
        <div className="glass-panel rounded-xl p-6 border border-white/10 relative overflow-hidden flex flex-col justify-between">
          <div className="absolute -top-12 -right-12 w-28 h-28 bg-indigo-500/10 rounded-full blur-2xl" />
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 p-0.5 flex items-center justify-center shrink-0 shadow-lg shadow-indigo-500/20">
              <div className="w-full h-full rounded-full bg-slate-950 flex items-center justify-center text-white font-display font-semibold text-xl">
                {user.displayName ? user.displayName.substring(0, 2).toUpperCase() : "CR"}
              </div>
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-semibold text-lg text-white truncate">{user.displayName || "Sound Creator"}</h3>
              <p className="text-xs text-gray-400 truncate flex items-center gap-1 mt-0.5">
                <UserIcon className="w-3.5 h-3.5" />
                <span>{user.email}</span>
              </p>
            </div>
          </div>
          <div className="mt-5 pt-4 border-t border-white/5 flex items-center justify-between text-xs text-gray-500">
            <span className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              <span>{t.memberSince}: {user.metadata.creationTime ? new Date(user.metadata.creationTime).getFullYear() : 2026}</span>
            </span>
            <span className="text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full font-medium">Active</span>
          </div>
        </div>

        {/* Dynamic Metric Badges */}
        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
          
          <div className="glass-card rounded-xl p-5 border border-white/5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{t.totalFavs}</span>
              <Heart className="w-5 h-5 text-rose-400 fill-current" />
            </div>
            <div className="mt-4">
              <h2 className="text-4xl font-display font-bold text-white tracking-tight">{favorites.length}</h2>
              <p className="text-[10px] text-gray-500 mt-1">Saved sound tracks</p>
            </div>
          </div>

          <div className="glass-card rounded-xl p-5 border border-white/5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{t.totalDownloads}</span>
              <Download className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="mt-4">
              <h2 className="text-4xl font-display font-bold text-white tracking-tight">{downloads.length}</h2>
              <p className="text-[10px] text-gray-500 mt-1">Tracked audio files</p>
            </div>
          </div>

          <div className="glass-card rounded-xl p-5 border border-white/5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{t.totalSearches}</span>
              <Search className="w-5 h-5 text-indigo-400" />
            </div>
            <div className="mt-4">
              <h2 className="text-4xl font-display font-bold text-white tracking-tight">{searches.length}</h2>
              <p className="text-[10px] text-gray-500 mt-1">Logged searches</p>
            </div>
          </div>

        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="border-b border-white/10 mb-6 flex gap-6">
        <button
          onClick={() => setActiveTab("favs")}
          className={`pb-3 text-sm font-semibold tracking-wide relative transition-colors flex items-center gap-1.5 ${
            activeTab === "favs" ? "text-indigo-400" : "text-gray-400 hover:text-white"
          }`}
        >
          <Heart className="w-4 h-4" />
          <span>{t.myFavorites}</span>
          {activeTab === "favs" && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-500" />}
        </button>
        <button
          onClick={() => setActiveTab("downloads")}
          className={`pb-3 text-sm font-semibold tracking-wide relative transition-colors flex items-center gap-1.5 ${
            activeTab === "downloads" ? "text-indigo-400" : "text-gray-400 hover:text-white"
          }`}
        >
          <Download className="w-4 h-4" />
          <span>{t.downloadHistory}</span>
          {activeTab === "downloads" && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-500" />}
        </button>
        <button
          onClick={() => setActiveTab("searches")}
          className={`pb-3 text-sm font-semibold tracking-wide relative transition-colors flex items-center gap-1.5 ${
            activeTab === "searches" ? "text-indigo-400" : "text-gray-400 hover:text-white"
          }`}
        >
          <Search className="w-4 h-4" />
          <span>{t.searchHistory}</span>
          {activeTab === "searches" && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-500" />}
        </button>
      </div>

      {/* Content Rendering */}
      {loading ? (
        <div className="py-12 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
          <span className="text-xs text-gray-500 font-mono">Loading dynamic assets...</span>
        </div>
      ) : (
        <div id="dashboard_tab_content" className="space-y-4">
          
          {/* Favorites Tab */}
          {activeTab === "favs" && (
            favorites.length === 0 ? (
              <div className="text-center py-12 glass-panel rounded-xl border border-white/5 space-y-3">
                <ListMusic className="w-8 h-8 text-gray-600 mx-auto" />
                <p className="text-gray-400 text-sm font-medium">{t.noFavsYet}</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {favorites.map((fav) => (
                  <div 
                    key={fav.id}
                    onClick={() => onNavigateDetail(parseInt(fav.soundId))}
                    className="glass-card rounded-xl p-4 border border-white/5 flex items-center justify-between gap-4 cursor-pointer hover:bg-slate-900/40"
                  >
                    <div className="min-w-0 flex-1 flex items-center gap-3">
                      <button
                        onClick={(e) => { e.stopPropagation(); handlePlayFromFav(fav); }}
                        className="w-8 h-8 rounded-full bg-indigo-500/10 hover:bg-indigo-500 text-indigo-400 hover:text-white flex items-center justify-center transition-colors shrink-0"
                      >
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </button>
                      <div className="min-w-0">
                        <h4 className="font-semibold text-sm text-white truncate hover:text-indigo-400 transition-colors">{fav.soundName}</h4>
                        <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                          <span>{fav.soundDuration}s</span>
                          <span>•</span>
                          <span>{formattedDate(fav.createdAt)}</span>
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={(e) => handleDeleteFavorite(fav.id!, e)}
                      className="p-2 text-gray-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors shrink-0"
                      title="Remove Favorite"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )
          )}

          {/* Downloads History Tab */}
          {activeTab === "downloads" && (
            downloads.length === 0 ? (
              <div className="text-center py-12 glass-panel rounded-xl border border-white/5 space-y-3">
                <Download className="w-8 h-8 text-gray-600 mx-auto" />
                <p className="text-gray-400 text-sm font-medium">{t.noDownloadsYet}</p>
              </div>
            ) : (
              <div className="glass-panel rounded-xl border border-white/5 overflow-hidden">
                <div className="divide-y divide-white/5">
                  {downloads.map((dl) => (
                    <div 
                      key={dl.id}
                      onClick={() => onNavigateDetail(parseInt(dl.soundId))}
                      className="p-4 flex items-center justify-between gap-4 cursor-pointer hover:bg-white/5 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <h4 className="font-semibold text-sm text-white truncate">{dl.soundName}</h4>
                        <p className="text-xs text-gray-500 mt-0.5">Sound ID: {dl.soundId}</p>
                      </div>
                      <div className="text-right text-xs text-gray-400 flex items-center gap-1.5 shrink-0">
                        <Clock className="w-3.5 h-3.5 text-gray-500" />
                        <span>{formattedDate(dl.createdAt)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )
          )}

          {/* Search Queries History Tab */}
          {activeTab === "searches" && (
            searches.length === 0 ? (
              <div className="text-center py-12 glass-panel rounded-xl border border-white/5 space-y-3">
                <Search className="w-8 h-8 text-gray-600 mx-auto" />
                <p className="text-gray-400 text-sm font-medium">{t.noSearchesYet}</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {searches.map((s) => (
                  <div 
                    key={s.id}
                    onClick={() => onReplaySearch(s.query)}
                    className="glass-card rounded-xl p-3.5 border border-white/5 flex items-center justify-between gap-4 cursor-pointer hover:bg-slate-900/40"
                  >
                    <div className="min-w-0 flex-1 flex items-center gap-3">
                      <Search className="w-4 h-4 text-gray-500" />
                      <span className="text-sm font-medium text-white truncate">"{s.query}"</span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-gray-500" />
                  </div>
                ))}
              </div>
            )
          )}

        </div>
      )}

    </div>
  );
};
