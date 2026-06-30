import React, { useEffect, useState } from "react";
import { onAuthStateChanged, User, signOut } from "firebase/auth";
import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  deleteDoc, 
  query, 
  where 
} from "firebase/firestore";
import { 
  auth, 
  db, 
  isUserAdmin, 
  handleFirestoreError, 
  OperationType 
} from "./firebase";
import { Sound, UserProfile, FavoriteSound } from "./types";
import { translations } from "./locales";
import { AuthModal } from "./components/AuthModal";
import { AudioPlayer } from "./components/AudioPlayer";
import { SoundCard } from "./components/SoundCard";
import { DashboardView } from "./components/DashboardView";
import { AdminView } from "./components/AdminView";
import { ReportModal } from "./components/ReportModal";
import { 
  Search, 
  Sparkles, 
  Heart, 
  Music, 
  Info, 
  ChevronLeft, 
  ChevronRight, 
  Compass, 
  Globe, 
  Check, 
  Lock, 
  Volume2, 
  Download, 
  User as UserIcon,
  HelpCircle,
  TrendingUp,
  AlertTriangle,
  Play,
  Flag,
  ShieldCheck,
  MousePointerClick,
  Gamepad2,
  Music4,
  Cpu,
  CloudRain,
  Zap,
  Pause,
  MessageSquare,
  Clock
} from "lucide-react";
import axios from "axios";

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [language, setLanguage] = useState<"en" | "pt">("en");
  
  // Navigation State
  const [activeView, setActiveView] = useState<"home" | "search" | "sound" | "dashboard" | "admin">("home");
  const [selectedSoundId, setSelectedSoundId] = useState<number | null>(null);
  
  // Audio Player State
  const [currentSound, setCurrentSound] = useState<Sound | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  
  // Search State
  const [searchQuery, setSearchQuery] = useState("");
  const [searchedTerm, setSearchedTerm] = useState("");
  const [searchResults, setSearchResults] = useState<Sound[]>([]);
  const [searchTotalCount, setSearchTotalCount] = useState(0);
  const [searchLoading, setSearchLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [durationFilter, setDurationFilter] = useState("all");
  const [licenseFilter, setLicenseFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState("score");
  const [searchError, setSearchError] = useState<string | null>(null);
  const [translatedQueryFrom, setTranslatedQueryFrom] = useState<string | null>(null);
  const [translatedQueryTo, setTranslatedQueryTo] = useState<string | null>(null);

  // Favorites Cache (tracks sound IDs favorited by current user)
  const [userFavorites, setUserFavorites] = useState<Record<string, string>>({}); // Maps soundId to favorite document ID
  
  // Single Sound Details State
  const [soundDetails, setSoundDetails] = useState<Sound | null>(null);
  const [similarSounds, setSimilarSounds] = useState<Sound[]>([]);
  const [detailsLoading, setDetailsLoading] = useState(false);

  // Modal State
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportSound, setReportSound] = useState<Sound | null>(null);

  const t = translations[language];

  // 1. Sync Authentication
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        // Fetch user profile from Firestore
        try {
          const userDocRef = doc(db, "users", user.uid);
          const userDocSnap = await getDoc(userDocRef);
          if (userDocSnap.exists()) {
            const profile = userDocSnap.data() as UserProfile;
            setUserProfile(profile);
            if (profile.preferences?.language) {
              setLanguage(profile.preferences.language);
            }
          } else {
            // Create profile if missing
            const profile: UserProfile = {
              uid: user.uid,
              displayName: user.displayName || "Sound Creator",
              email: user.email || "",
              createdAt: new Date().toISOString(),
              preferences: {
                language,
                theme: "dark"
              },
              isSuspended: false
            };
            await setDoc(userDocRef, profile);
            setUserProfile(profile);
          }

          // Fetch user's favorites list to populate UI hearts
          const favsRef = collection(db, "favorites");
          const qFavs = query(favsRef, where("userId", "==", user.uid));
          const querySnap = await getDocs(qFavs);
          const favsMap: Record<string, string> = {};
          querySnap.forEach((docSnap) => {
            const data = docSnap.data();
            favsMap[String(data.soundId)] = docSnap.id;
          });
          setUserFavorites(favsMap);

        } catch (err) {
          console.error("Error setting up user session:", err);
        }
      } else {
        setUserProfile(null);
        setUserFavorites({});
      }
    });

    return () => unsubscribe();
  }, []);

  // 2. Perform Sound Search
  const handleSearch = async (term: string, pageNum = 1, isNewQuery = true) => {
    if (!term.trim()) return;
    setSearchLoading(true);
    setSearchError(null);
    setTranslatedQueryFrom(null);
    setTranslatedQueryTo(null);
    setSearchedTerm(term);
    
    if (isNewQuery) {
      setCurrentPage(1);
      pageNum = 1;
    } else {
      setCurrentPage(pageNum);
    }

    // Build filter query for FreeSound
    // e.g. filter=duration:[0 TO 10]
    let filterString = "";
    if (durationFilter === "short") {
      filterString = "duration:[0.0 TO 10.0]";
    } else if (durationFilter === "medium") {
      filterString = "duration:[10.0 TO 60.0]";
    } else if (durationFilter === "long") {
      filterString = "duration:[60.0 TO 3600.0]";
    }

    if (licenseFilter === "cc0") {
      const cc0Part = 'license:"Creative Commons 0"';
      filterString = filterString ? `${filterString} AND ${cc0Part}` : cc0Part;
    } else if (licenseFilter === "attribution") {
      const attrPart = 'license:"Attribution"';
      filterString = filterString ? `${filterString} AND ${attrPart}` : attrPart;
    }

    try {
      const response = await axios.get("/api/sounds/search", {
        params: {
          q: term,
          page: pageNum,
          filter: filterString,
          sort: sortOrder
        }
      });

      setSearchResults(response.data.results || []);
      setSearchTotalCount(response.data.count || 0);
      
      if (response.data.translatedFrom && response.data.translatedTo) {
        setTranslatedQueryFrom(response.data.translatedFrom);
        setTranslatedQueryTo(response.data.translatedTo);
      }
      
      setActiveView("search");

      // Save search log to Firestore (non-blocking)
      if (db) {
        const searchId = `search_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
        const searchDocRef = doc(db, "searches", searchId);
        setDoc(searchDocRef, {
          userId: currentUser?.uid || null,
          query: term,
          createdAt: new Date().toISOString()
        }).catch(err => console.error("Failed to log search:", err));
      }

    } catch (err: any) {
      console.error("Search query error:", err);
      const errMsg = err?.response?.data?.details || err?.response?.data?.error || err.message || "Failed to contact search servers";
      setSearchError(errMsg);
      setSearchResults([]);
      setSearchTotalCount(0);
      setActiveView("search");
    } finally {
      setSearchLoading(false);
    }
  };

  // Re-run search whenever filter or sort order changes
  useEffect(() => {
    if (searchedTerm) {
      handleSearch(searchedTerm, 1, true);
    }
  }, [durationFilter, licenseFilter, sortOrder]);

  // 3. Load Sound Details
  const handleLoadSoundDetails = async (soundId: number) => {
    setDetailsLoading(true);
    setSelectedSoundId(soundId);
    setActiveView("sound");
    try {
      const [detailsRes, similarRes] = await Promise.all([
        axios.get(`/api/sounds/${soundId}`),
        axios.get(`/api/sounds/${soundId}/similar`)
      ]);

      setSoundDetails(detailsRes.data);
      setSimilarSounds(similarRes.data.results || []);
    } catch (err) {
      console.error("Error loading sound details:", err);
    } finally {
      setDetailsLoading(false);
    }
  };

  // 4. Download Handler (Proxy file via express server)
  const handleDownload = async (sound: Sound | any) => {
    try {
      // Direct browser download by forcing streaming attachment headers
      const downloadUrl = `/api/sounds/download/${sound.id}?name=${encodeURIComponent(sound.name)}`;
      
      // Open in a new tab or trigger invisible anchor click
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = `${sound.name}.mp3`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      // Log download to Firestore
      if (db) {
        const downloadId = `download_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
        const downloadDocRef = doc(db, "downloads", downloadId);
        await setDoc(downloadDocRef, {
          userId: currentUser?.uid || null,
          soundId: String(sound.id),
          soundName: sound.name,
          createdAt: new Date().toISOString()
        });
      }

    } catch (err) {
      console.error("Download error:", err);
    }
  };

  // 5. Toggle Favorites
  const handleFavoriteToggle = async (sound: Sound | any, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentUser) {
      setAuthModalOpen(true);
      return;
    }

    const soundIdStr = String(sound.id);
    const existingFavId = userFavorites[soundIdStr];

    try {
      if (existingFavId) {
        // Remove Favorite
        await deleteDoc(doc(db, "favorites", existingFavId));
        setUserFavorites(prev => {
          const updated = { ...prev };
          delete updated[soundIdStr];
          return updated;
        });
      } else {
        // Add Favorite
        const favId = `fav_${currentUser.uid}_${sound.id}`;
        await setDoc(doc(db, "favorites", favId), {
          userId: currentUser.uid,
          soundId: soundIdStr,
          soundName: sound.name,
          soundDuration: sound.duration,
          soundTags: sound.tags,
          soundPreviewUrl: sound.previews["preview-hq-mp3"],
          createdAt: new Date().toISOString()
        });
        
        setUserFavorites(prev => ({
          ...prev,
          [soundIdStr]: favId
        }));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `favorites/fav_${currentUser.uid}_${sound.id}`);
    }
  };

  // Playback Toggle
  const handlePlayToggle = (sound: Sound | any) => {
    if (currentSound?.id === sound.id) {
      setIsPlaying(!isPlaying);
    } else {
      setCurrentSound(sound);
      setIsPlaying(true);
    }
  };

  // Language Swapper
  const toggleLanguage = async () => {
    const nextLang = language === "en" ? "pt" : "en";
    setLanguage(nextLang);
    
    // Save to user profile in database
    if (currentUser && userProfile) {
      try {
        await setDoc(doc(db, "users", currentUser.uid), {
          preferences: { language: nextLang }
        }, { merge: true });
        setUserProfile(prev => prev ? { ...prev, preferences: { ...prev.preferences, language: nextLang } } : null);
      } catch (err) {
        console.error("Failed to save language preference:", err);
      }
    }
  };

  const handleSignOut = () => {
    signOut(auth).then(() => {
      setActiveView("home");
    });
  };

  // Category tags mapping
  const popularCategories = [
    { title: "Cinematic", query: "cinematic impact", img: "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=500&auto=format&fit=crop&q=60" },
    { title: "Ambient Nature", query: "forest ambient birds", img: "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=500&auto=format&fit=crop&q=60" },
    { title: "Transitions / Swooshes", query: "whoosh transition", img: "https://images.unsplash.com/photo-1478760329108-5c3ed9d495a0?w=500&auto=format&fit=crop&q=60" },
    { title: "Foley / Industrial", query: "foley machinery mechanical", img: "https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=500&auto=format&fit=crop&q=60" },
    { title: "Sci-Fi / Lasers", query: "sci-fi futuristic laser space", img: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=500&auto=format&fit=crop&q=60" },
    { title: "Instrumental Notes", query: "piano note solo instrumental", img: "https://images.unsplash.com/photo-1520523839897-bd0b52f945a0?w=500&auto=format&fit=crop&q=60" },
  ];

  const devCurationPacks = [
    {
      title: language === "pt" ? "Efeitos de Interface (UI)" : "UI & UX Clicks",
      subtitle: language === "pt" ? "Sons para botões e alertas" : "Perfect click, beep, or slide",
      query: "ui click beep",
      icon: "MousePointerClick",
      color: "from-blue-500/10 to-indigo-500/10 hover:from-blue-500/15 hover:to-indigo-500/15 text-blue-400 border-blue-500/15 shadow-blue-500/5"
    },
    {
      title: language === "pt" ? "Jogos Retro (8-Bit)" : "8-Bit Retro Games",
      subtitle: language === "pt" ? "Arcade, moedas e explosões" : "Vintage chiptunes & sound FX",
      query: "retro 8-bit game laser jump",
      icon: "Gamepad2",
      color: "from-purple-500/10 to-pink-500/10 hover:from-purple-500/15 hover:to-pink-500/15 text-purple-400 border-purple-500/15 shadow-purple-500/5"
    },
    {
      title: language === "pt" ? "Fundos e Loops" : "Ambient Loops",
      subtitle: language === "pt" ? "Drones de sintetizador e pads" : "Perfect backdrops for gameplay",
      query: "ambient drone synth loop",
      icon: "Music4",
      color: "from-emerald-500/10 to-teal-500/10 hover:from-emerald-500/15 hover:to-teal-500/15 text-emerald-400 border-emerald-500/15 shadow-emerald-500/5"
    },
    {
      title: language === "pt" ? "Ficção Científica" : "Sci-Fi & Cyberpunk",
      subtitle: language === "pt" ? "Motores e servos robóticos" : "Space engines & robotic hums",
      query: "scifi spaceship robot futuristic",
      icon: "Cpu",
      color: "from-cyan-500/10 to-blue-500/10 hover:from-cyan-500/15 hover:to-blue-500/15 text-cyan-400 border-cyan-500/15 shadow-cyan-500/5"
    },
    {
      title: language === "pt" ? "Sons da Natureza" : "Nature Drones",
      subtitle: language === "pt" ? "Chuva, vento e floresta" : "Environmental loops",
      query: "nature rain forest wind",
      icon: "CloudRain",
      color: "from-amber-500/10 to-orange-500/10 hover:from-amber-500/15 hover:to-orange-500/15 text-amber-400 border-amber-500/15 shadow-amber-500/5"
    },
    {
      title: language === "pt" ? "Impactos e Transições" : "Cinematic Impacts",
      subtitle: language === "pt" ? "Sub drops e transições" : "Bass drops & epic risers",
      query: "cinematic impact hit sub drop swoosh",
      icon: "Zap",
      color: "from-rose-500/10 to-red-500/10 hover:from-rose-500/15 hover:to-red-500/15 text-rose-400 border-rose-500/15 shadow-rose-500/5"
    }
  ];

  const renderPackIcon = (iconName: string) => {
    switch (iconName) {
      case "MousePointerClick": return <MousePointerClick className="w-5 h-5" />;
      case "Gamepad2": return <Gamepad2 className="w-5 h-5" />;
      case "Music4": return <Music4 className="w-5 h-5" />;
      case "Cpu": return <Cpu className="w-5 h-5" />;
      case "CloudRain": return <CloudRain className="w-5 h-5" />;
      case "Zap": return <Zap className="w-5 h-5" />;
      default: return <Music className="w-5 h-5" />;
    }
  };

  const trendingSoundItems = [
    { id: 184511, name: "Gentle Rain and Thunder in Forest", username: "Freesound", duration: 120, tags: ["rain", "nature", "ambient", "thunder"], previews: { "preview-hq-mp3": "https://freesound.org/data/previews/184/184511_2527025-hq.mp3" }, license: "Creative Commons 0", images: { waveform_m: "https://freesound.org/data/displays/184/184511_waveform_m.png", waveform_l: "https://freesound.org/data/displays/184/184511_waveform_l.png" } },
    { id: 339343, name: "Deep Cinematic Sub Drop Impact", username: "Freesound", duration: 8, tags: ["impact", "sub", "drop", "cinematic"], previews: { "preview-hq-mp3": "https://freesound.org/data/previews/339/339343_5121236-hq.mp3" }, license: "Creative Commons Attribution", images: { waveform_m: "https://freesound.org/data/displays/339/339343_waveform_m.png", waveform_l: "https://freesound.org/data/displays/339/339343_waveform_l.png" } },
    { id: 411460, name: "Retro UI Arcade Sound click", username: "Freesound", duration: 2, tags: ["ui", "click", "beep", "arcade"], previews: { "preview-hq-mp3": "https://freesound.org/data/previews/411/411460_5121236-hq.mp3" }, license: "Creative Commons 0", images: { waveform_m: "https://freesound.org/data/displays/411/411460_waveform_m.png", waveform_l: "https://freesound.org/data/displays/411/411460_waveform_l.png" } }
  ];

  return (
    <div className="min-h-screen bg-[#0b0f19] text-[#f3f4f6] flex flex-col justify-between pb-32">
      
      {/* 1. Navbar */}
      <header className="sticky top-0 z-30 bg-[#0b0f19]/80 backdrop-blur-md border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          
          {/* Logo */}
          <div 
            onClick={() => setActiveView("home")}
            className="flex items-center gap-2 cursor-pointer group shrink-0"
          >
            <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-600/20 group-hover:bg-indigo-500 transition-colors">
              <Music className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-display font-bold text-lg text-white group-hover:text-indigo-400 transition-colors tracking-tight">
                {t.logo}
              </span>
              <p className="text-[9px] text-gray-500 font-mono tracking-wider -mt-1">{t.company}</p>
            </div>
          </div>

          {/* Quick Search Bar in Navbar */}
          {activeView !== "home" && (
            <div className="hidden sm:flex items-center max-w-md flex-1">
              <div className="relative w-full">
                <input
                  type="text"
                  placeholder={t.searchPlaceholder}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch(searchQuery)}
                  className="w-full bg-slate-900 border border-white/5 rounded-xl py-2 pl-4 pr-10 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors"
                />
                <button 
                  onClick={() => handleSearch(searchQuery)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                >
                  <Search className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Nav Controls */}
          <div className="flex items-center gap-3">
            
            {/* Language Toggle Button */}
            <button 
              id="language_toggle_btn"
              onClick={toggleLanguage}
              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white border border-white/5 transition-colors flex items-center gap-1.5 text-xs font-semibold"
              title="Change Language"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{language.toUpperCase()}</span>
            </button>

            {/* Report Button */}
            <button
              onClick={() => {
                setReportSound(null);
                setReportModalOpen(true);
              }}
              className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 border border-rose-500/15 transition-colors flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
              title={t.reportBtn}
            >
              <Flag className="w-3.5 h-3.5 text-rose-400" />
              <span className="hidden sm:inline">{t.reportBtn}</span>
            </button>

            {/* Admin console button (bootstrapped with email match) */}
            {currentUser && isUserAdmin(currentUser.email) && (
              <button
                id="navbar_admin_btn"
                onClick={() => setActiveView("admin")}
                className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 ${
                  activeView === "admin" 
                    ? "bg-indigo-600/20 border-indigo-500/30 text-indigo-400" 
                    : "bg-white/5 border-white/5 text-gray-400 hover:text-white hover:bg-white/10"
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span className="hidden md:inline">{t.navAdmin}</span>
              </button>
            )}

            {currentUser ? (
              <>
                <button
                  id="navbar_dashboard_btn"
                  onClick={() => setActiveView("dashboard")}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 ${
                    activeView === "dashboard" 
                      ? "bg-indigo-600/20 border-indigo-500/30 text-indigo-400" 
                      : "bg-white/5 border-white/5 text-gray-400 hover:text-white hover:bg-white/10"
                  }`}
                >
                  <UserIcon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t.navDashboard}</span>
                </button>

                <button
                  id="navbar_sign_out_btn"
                  onClick={handleSignOut}
                  className="px-3 py-2 text-xs font-semibold rounded-lg bg-red-600/10 hover:bg-red-600/20 text-red-400 hover:text-red-300 border border-red-500/10 transition-colors"
                >
                  {t.navSignOut}
                </button>
              </>
            ) : (
              <button
                id="navbar_sign_in_btn"
                onClick={() => setAuthModalOpen(true)}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
              >
                {t.navSignIn}
              </button>
            )}

          </div>
        </div>
      </header>

      {/* 2. Main Content Views */}
      <main className="flex-1 relative z-10">
        
        {/* VIEW A: HOME PAGE */}
        {activeView === "home" && (
          <div id="home_view">
            
            {/* Hero Section */}
            <section className="relative overflow-hidden py-16 sm:py-24 border-b border-white/5">
              <div className="absolute inset-0 bg-gradient-to-b from-indigo-500/5 via-transparent to-transparent pointer-events-none" />
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-indigo-600/10 rounded-full blur-[120px] pointer-events-none" />
              
              <div className="max-w-4xl mx-auto px-4 text-center space-y-6 relative z-10">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/15 text-xs font-medium tracking-wide">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{t.tagline}</span>
                </div>
                
                <h1 className="font-display font-bold text-4xl sm:text-5xl lg:text-6xl text-white tracking-tight leading-[1.1] max-w-3xl mx-auto">
                  {t.heroTitle}
                </h1>
                
                <p className="text-gray-400 text-base sm:text-lg max-w-2xl mx-auto">
                  {t.heroSubtitle}
                </p>

                {/* Big Search Input */}
                <div className="max-w-2xl mx-auto pt-4">
                  <div className="relative p-1 bg-slate-900 border border-white/10 rounded-2xl flex items-center shadow-xl shadow-black/40">
                    <input
                      type="text"
                      placeholder={t.searchPlaceholder}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleSearch(searchQuery)}
                      className="w-full bg-transparent px-4 py-3 text-sm text-white focus:outline-none placeholder-gray-500"
                    />
                    <button 
                      onClick={() => handleSearch(searchQuery)}
                      disabled={searchLoading}
                      className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {searchLoading ? (
                        <div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                      ) : (
                        <Search className="w-4 h-4" />
                      )}
                      <span>{t.searchBtn}</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Popular Categories Grid */}
            <section className="max-w-7xl mx-auto px-4 py-12 sm:px-6">
              <div className="mb-8">
                <h2 className="font-display font-bold text-xl sm:text-2xl text-white tracking-tight">{t.popularCategories}</h2>
                <p className="text-gray-400 text-xs mt-1">{t.categoriesSubtitle}</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                {popularCategories.map((cat, i) => (
                  <div
                    key={i}
                    onClick={() => {
                      setSearchQuery(cat.query);
                      handleSearch(cat.query);
                    }}
                    className="relative rounded-xl overflow-hidden aspect-[4/3] cursor-pointer group shadow-lg border border-white/5"
                  >
                    <img 
                      src={cat.img} 
                      alt={cat.title} 
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover opacity-40 group-hover:scale-105 group-hover:opacity-60 transition-all duration-300" 
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/30 to-transparent" />
                    <div className="absolute bottom-3 left-3 right-3">
                      <span className="font-display font-bold text-xs text-white block group-hover:text-indigo-300 transition-colors">
                        {cat.title}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* No Copyright CC0 Developer Packs */}
            <section className="max-w-7xl mx-auto px-4 py-12 sm:px-6 border-t border-white/5">
              <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h2 className="font-display font-bold text-xl sm:text-2xl text-white tracking-tight flex items-center gap-2.5">
                    <ShieldCheck className="w-6 h-6 text-emerald-400" />
                    <span>{t.noCopyrightTitle}</span>
                  </h2>
                  <p className="text-gray-400 text-xs mt-1.5 max-w-2xl leading-relaxed">{t.noCopyrightSub}</p>
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/15 text-emerald-400 text-[10px] font-mono font-bold uppercase tracking-wider self-start sm:self-auto">
                  <span>Public Domain CC0</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {devCurationPacks.map((pack, idx) => (
                  <div
                    key={idx}
                    onClick={() => {
                      setLicenseFilter("cc0");
                      setSearchQuery(pack.query);
                      handleSearch(pack.query, 1, true);
                    }}
                    className={`relative overflow-hidden rounded-2xl border bg-gradient-to-br ${pack.color} p-5 cursor-pointer group transition-all duration-300 hover:scale-[1.02] flex flex-col justify-between h-[155px]`}
                  >
                    {/* Glow effect on hover */}
                    <div className="absolute -inset-px bg-gradient-to-r from-transparent via-white/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 rounded-2xl" />

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="p-2.5 rounded-xl bg-slate-950/60 border border-white/5 transition-transform duration-300 group-hover:scale-110">
                          {renderPackIcon(pack.icon)}
                        </div>
                        <span className="text-[9px] font-mono font-semibold opacity-60 tracking-widest uppercase">CC0 Free</span>
                      </div>
                      
                      <div className="space-y-1">
                        <h3 className="font-display font-bold text-sm text-white group-hover:text-indigo-300 transition-colors">{pack.title}</h3>
                        <p className="text-[11px] text-gray-400 leading-normal line-clamp-1">{pack.subtitle}</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-semibold text-white/80 group-hover:text-white pt-2">
                      <span className="font-mono text-[9px] bg-slate-950/40 px-2 py-0.5 rounded-md border border-white/5">q: "{pack.query}"</span>
                      <span className="flex items-center gap-1 text-indigo-400 group-hover:text-indigo-300 transition-all font-display text-[10px] uppercase tracking-wider">
                        {language === "pt" ? "Explorar" : "Browse Pack"} &rarr;
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Dev Notice Banner */}
              <div className="mt-8 p-4 bg-slate-900/40 border border-white/5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3">
                  <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 shrink-0 border border-emerald-500/10">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <p className="text-[11px] text-gray-400 leading-relaxed">
                    <strong>{language === "pt" ? "Aviso de Direitos Autorais:" : "No Copyright Notice:"}</strong> {t.noCopyrightNotice}
                  </p>
                </div>
                <button
                  onClick={() => {
                    setLicenseFilter("cc0");
                    setSearchQuery("game click ui");
                    handleSearch("game click ui", 1, true);
                  }}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold transition-all shrink-0 cursor-pointer text-center"
                >
                  {language === "pt" ? "Ver Todos CC0" : "View All CC0 Sounds"}
                </button>
              </div>
            </section>

            {/* Curated/Trending Sounds */}
            <section className="max-w-7xl mx-auto px-4 py-12 sm:px-6 border-t border-white/5">
              <div className="mb-8 flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-display font-bold text-xl sm:text-2xl text-white tracking-tight flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-indigo-400" />
                    <span>{t.trendingSounds}</span>
                  </h2>
                  <p className="text-gray-400 text-xs mt-1">{t.trendingSubtitle}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {trendingSoundItems.map((sound: any) => (
                  <SoundCard
                    key={sound.id}
                    sound={sound}
                    isPlaying={isPlaying}
                    isCurrent={currentSound?.id === sound.id}
                    isFavorited={!!userFavorites[String(sound.id)]}
                    language={language}
                    onSelect={() => handlePlayToggle(sound)}
                    onFavoriteToggle={(s, e) => handleFavoriteToggle(s, e)}
                    onDownload={(s, e) => { e.stopPropagation(); handleDownload(s); }}
                    onNavigateDetail={(sid) => handleLoadSoundDetails(sid)}
                  />
                ))}
              </div>
            </section>

            {/* Why Choose Us */}
            <section className="max-w-7xl mx-auto px-4 py-16 sm:px-6 border-t border-white/5 bg-slate-900/10 rounded-3xl mb-12">
              <div className="text-center max-w-2xl mx-auto mb-12">
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-white tracking-tight">{t.whyChooseUs}</h2>
                <p className="text-gray-400 text-sm mt-1">{t.whySubtitle}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                
                <div className="glass-panel p-5 rounded-xl border border-white/5 space-y-3">
                  <div className="w-10 h-10 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                    <Compass className="w-5 h-5" />
                  </div>
                  <h3 className="font-display font-semibold text-sm text-white">{t.feature1Title}</h3>
                  <p className="text-xs text-gray-400 leading-relaxed">{t.feature1Desc}</p>
                </div>

                <div className="glass-panel p-5 rounded-xl border border-white/5 space-y-3">
                  <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                    <Volume2 className="w-5 h-5" />
                  </div>
                  <h3 className="font-display font-semibold text-sm text-white">{t.feature2Title}</h3>
                  <p className="text-xs text-gray-400 leading-relaxed">{t.feature2Desc}</p>
                </div>

                <div className="glass-panel p-5 rounded-xl border border-white/5 space-y-3">
                  <div className="w-10 h-10 rounded-lg bg-rose-500/10 flex items-center justify-center text-rose-400">
                    <Heart className="w-5 h-5" />
                  </div>
                  <h3 className="font-display font-semibold text-sm text-white">{t.feature3Title}</h3>
                  <p className="text-xs text-gray-400 leading-relaxed">{t.feature3Desc}</p>
                </div>

                <div className="glass-panel p-5 rounded-xl border border-white/5 space-y-3">
                  <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center text-purple-400">
                    <Clock className="w-5 h-5" />
                  </div>
                  <h3 className="font-display font-semibold text-sm text-white">{t.feature4Title}</h3>
                  <p className="text-xs text-gray-400 leading-relaxed">{t.feature4Desc}</p>
                </div>

              </div>
            </section>

          </div>
        )}

        {/* VIEW B: SEARCH ENGINE RESULTS */}
        {activeView === "search" && (
          <div id="search_results_view" className="max-w-7xl mx-auto px-4 py-8 sm:px-6">
            
            <div className="flex flex-col lg:flex-row gap-6">
              
              {/* Sidebar Filters */}
              <div className="w-full lg:w-64 shrink-0 space-y-6">
                
                <div className="glass-panel rounded-xl p-5 border border-white/5 space-y-5">
                  <h3 className="font-display font-bold text-sm text-white uppercase tracking-wider">Filters</h3>
                  
                  {/* Duration Filter */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{t.filterDuration}</label>
                    <div className="space-y-1.5">
                      {[
                        { key: "all", label: t.allDurations },
                        { key: "short", label: t.under10s },
                        { key: "medium", label: t.between10s60s },
                        { key: "long", label: t.over1m },
                      ].map((dur) => (
                        <button
                          key={dur.key}
                          onClick={() => setDurationFilter(dur.key)}
                          className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-between ${
                            durationFilter === dur.key 
                              ? "bg-indigo-600 text-white" 
                              : "bg-slate-900/50 text-gray-400 hover:text-white hover:bg-slate-900"
                          }`}
                        >
                          <span>{dur.label}</span>
                          {durationFilter === dur.key && <Check className="w-3.5 h-3.5" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* License Filter */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{t.filterLicense}</label>
                    <div className="space-y-1.5">
                      {[
                        { key: "all", label: t.allLicenses },
                        { key: "cc0", label: t.cc0 },
                        { key: "attribution", label: t.attribution },
                      ].map((lic) => (
                        <button
                          key={lic.key}
                          onClick={() => setLicenseFilter(lic.key)}
                          className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-between ${
                            licenseFilter === lic.key 
                              ? "bg-indigo-600 text-white" 
                              : "bg-slate-900/50 text-gray-400 hover:text-white hover:bg-slate-900"
                          }`}
                        >
                          <span>{lic.label}</span>
                          {licenseFilter === lic.key && <Check className="w-3.5 h-3.5" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sort Controls */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{t.sortBy}</label>
                    <select
                      value={sortOrder}
                      onChange={(e) => setSortOrder(e.target.value)}
                      className="w-full bg-slate-900 border border-white/5 rounded-lg py-1.5 px-2.5 text-xs font-semibold text-white focus:outline-none focus:border-indigo-500"
                    >
                      <option value="score">{t.sortScore}</option>
                      <option value="duration_desc">{t.sortDurationDesc}</option>
                      <option value="duration_asc">{t.sortDurationAsc}</option>
                      <option value="created_desc">{t.sortCreatedDesc}</option>
                      <option value="created_asc">{t.sortCreatedAsc}</option>
                      <option value="downloads_desc">{t.sortDownloads}</option>
                    </select>
                  </div>

                </div>

              </div>

              {/* Sound Listings */}
              <div className="flex-1 space-y-6">
                
                {/* Search query header */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display font-bold text-xl text-white">
                      {t.navSearch}: <span className="text-indigo-400">"{searchedTerm}"</span>
                    </h2>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {t.resultsCount.replace("{count}", String(searchTotalCount))}
                    </p>
                  </div>
                  
                  {/* Inline Search update bar */}
                  <div className="w-full sm:w-72 relative">
                    <input
                      type="text"
                      placeholder={t.searchPlaceholder}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleSearch(searchQuery)}
                      className="w-full bg-slate-900 border border-white/5 rounded-xl py-2 pl-4 pr-10 text-xs text-white focus:outline-none focus:border-indigo-500"
                    />
                    <button 
                      onClick={() => handleSearch(searchQuery)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                    >
                      <Search className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                
                {/* Translation Alert Banner */}
                {translatedQueryFrom && translatedQueryTo && (
                  <div className="p-3 bg-indigo-500/10 border border-indigo-500/20 rounded-xl text-xs flex items-center gap-2 text-indigo-300 animate-fade-in">
                    <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
                    <span>
                      Translated query from <span className="font-bold">"{translatedQueryFrom}"</span> to <span className="font-bold font-mono">"{translatedQueryTo}"</span> using Gemini AI to maximize search coverage in Freesound!
                    </span>
                  </div>
                )}

                {searchError ? (
                  <div className="text-center py-16 glass-panel rounded-2xl border border-rose-500/20 bg-rose-500/5 space-y-4">
                    <AlertTriangle className="w-10 h-10 text-rose-400 mx-auto" />
                    <div className="space-y-1.5">
                      <p className="text-sm font-semibold text-rose-300">Search Service Issue</p>
                      <p className="text-xs text-gray-400 max-w-md mx-auto leading-relaxed">
                        {searchError}
                      </p>
                    </div>
                    <div className="flex justify-center gap-3">
                      {(durationFilter !== "all" || licenseFilter !== "all") && (
                        <button
                          onClick={() => {
                            setDurationFilter("all");
                            setLicenseFilter("all");
                            handleSearch(searchedTerm, 1, true);
                          }}
                          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white transition-all"
                        >
                          Clear Active Filters
                        </button>
                      )}
                      <button
                        onClick={() => setActiveView("home")}
                        className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/5 text-xs font-bold text-gray-400 transition-all"
                      >
                        {t.backToHome}
                      </button>
                    </div>
                  </div>
                ) : searchLoading ? (
                  <div className="py-24 flex flex-col items-center justify-center gap-3">
                    <div className="w-8 h-8 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
                    <span className="text-xs text-gray-500 font-mono font-medium">Querying FreeSound servers...</span>
                  </div>
                ) : searchResults.length === 0 ? (
                  <div className="text-center py-16 glass-panel rounded-2xl border border-white/5 space-y-4">
                    <Music className="w-10 h-10 text-gray-600 mx-auto" />
                    <p className="text-sm text-gray-400 max-w-sm mx-auto leading-relaxed">{t.noResults}</p>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-2">
                      {(durationFilter !== "all" || licenseFilter !== "all") && (
                        <button
                          onClick={() => {
                            setDurationFilter("all");
                            setLicenseFilter("all");
                            handleSearch(searchedTerm, 1, true);
                          }}
                          className="px-4 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-400 border border-indigo-500/25 text-xs font-bold transition-all"
                        >
                          Clear Active Filters
                        </button>
                      )}
                      <button
                        onClick={() => setActiveView("home")}
                        className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-white border border-white/5 transition-all"
                      >
                        {t.backToHome}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Sounds grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {searchResults.map((sound) => (
                        <SoundCard
                          key={sound.id}
                          sound={sound}
                          isPlaying={isPlaying}
                          isCurrent={currentSound?.id === sound.id}
                          isFavorited={!!userFavorites[String(sound.id)]}
                          language={language}
                          onSelect={() => handlePlayToggle(sound)}
                          onFavoriteToggle={(s, e) => handleFavoriteToggle(s, e)}
                          onDownload={(s, e) => { e.stopPropagation(); handleDownload(s); }}
                          onNavigateDetail={(sid) => handleLoadSoundDetails(sid)}
                        />
                      ))}
                    </div>

                    {/* Pagination */}
                    {searchTotalCount > 15 && (
                      <div className="flex items-center justify-center gap-4 pt-6 border-t border-white/5">
                        <button
                          disabled={currentPage <= 1}
                          onClick={() => handleSearch(searchedTerm, currentPage - 1, false)}
                          className="p-2 rounded-lg bg-slate-900 border border-white/5 text-gray-400 hover:text-white disabled:opacity-30 transition-opacity"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-xs font-mono text-gray-400">
                          Page {currentPage} of {Math.ceil(searchTotalCount / 15)}
                        </span>
                        <button
                          disabled={currentPage >= Math.ceil(searchTotalCount / 15)}
                          onClick={() => handleSearch(searchedTerm, currentPage + 1, false)}
                          className="p-2 rounded-lg bg-slate-900 border border-white/5 text-gray-400 hover:text-white disabled:opacity-30 transition-opacity"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </>
                )}

              </div>

            </div>

          </div>
        )}

        {/* VIEW C: SINGLE SOUND DETAILS VIEW */}
        {activeView === "sound" && (
          <div id="sound_details_view" className="max-w-4xl mx-auto px-4 py-8 sm:px-6">
            
            {/* Back Button */}
            <button
              onClick={() => searchedTerm ? setActiveView("search") : setActiveView("home")}
              className="flex items-center gap-1.5 text-xs font-semibold text-indigo-400 hover:text-indigo-300 mb-6"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{searchedTerm ? t.backToSearch : t.backToHome}</span>
            </button>

            {detailsLoading ? (
              <div className="py-24 flex flex-col items-center justify-center gap-3">
                <div className="w-8 h-8 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
                <span className="text-xs text-gray-500 font-mono">Loading audio asset details...</span>
              </div>
            ) : !soundDetails ? (
              <div className="text-center py-16">
                <p className="text-gray-400 text-sm">Failed to load sound file characteristics.</p>
              </div>
            ) : (
              <div className="space-y-8">
                
                {/* Main Audio Details Card */}
                <div className="glass-panel rounded-2xl p-6 border border-white/10 relative overflow-hidden space-y-6">
                  <div className="absolute -top-24 -left-24 w-52 h-52 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
                  
                  {/* Waveform Visualization banner */}
                  <div className="h-32 sm:h-44 bg-slate-950 rounded-xl relative overflow-hidden border border-white/5 flex items-center justify-center">
                    <img 
                      src={soundDetails.images.waveform_l} 
                      alt="Large Waveform preview" 
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover opacity-60" 
                    />
                    
                    {/* Play/Pause Button inside Waveform */}
                    <button
                      onClick={() => handlePlayToggle(soundDetails)}
                      className="absolute w-14 h-14 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center shadow-2xl transition-all active:scale-95"
                    >
                      {currentSound?.id === soundDetails.id && isPlaying ? (
                        <Pause className="w-6 h-6 fill-current" />
                      ) : (
                        <Play className="w-6 h-6 fill-current ml-1" />
                      )}
                    </button>
                  </div>

                  {/* Text Header */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                      <h1 className="font-display font-bold text-2xl text-white tracking-tight">{soundDetails.name}</h1>
                      <div className="flex items-center gap-2 text-xs text-gray-400 mt-1">
                        <span className="flex items-center gap-1">
                          <UserIcon className="w-3.5 h-3.5" />
                          <span className="text-indigo-300 font-semibold">{soundDetails.username}</span>
                        </span>
                        <span>•</span>
                        <span className="font-mono">{soundDetails.duration} seconds</span>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      {/* Heart Favorite toggle */}
                      <button
                        onClick={(e) => handleFavoriteToggle(soundDetails, e)}
                        className={`p-2.5 rounded-xl border transition-all ${
                          !!userFavorites[String(soundDetails.id)]
                            ? "bg-rose-500/10 border-rose-500/30 text-rose-500"
                            : "bg-white/5 border-white/5 text-gray-400 hover:text-white"
                        }`}
                      >
                        <Heart className={`w-5 h-5 ${!!userFavorites[String(soundDetails.id)] ? "fill-current" : ""}`} />
                      </button>

                      {/* Download Button */}
                      <button
                        onClick={() => handleDownload(soundDetails)}
                        className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shrink-0"
                      >
                        <Download className="w-4 h-4" />
                        <span>{t.downloadBtn}</span>
                      </button>
                    </div>
                  </div>

                  {/* Description Box */}
                  <div className="space-y-2 pt-4 border-t border-white/5">
                    <h3 className="font-display font-semibold text-sm text-white">Description</h3>
                    <p className="text-xs text-gray-400 leading-relaxed max-w-3xl whitespace-pre-line bg-slate-900/40 p-4 rounded-xl border border-white/5">
                      {soundDetails.description || "No description provided by the creator."}
                    </p>
                  </div>

                  {/* Tag Chips & License metadata info */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4">
                    
                    <div className="space-y-2">
                      <h3 className="font-display font-semibold text-sm text-white">{t.tags}</h3>
                      <div className="flex flex-wrap gap-1.5">
                        {soundDetails.tags.map((tag, i) => (
                          <span
                            key={i}
                            onClick={() => {
                              setSearchQuery(tag);
                              handleSearch(tag);
                            }}
                            className="text-[10px] font-medium bg-white/5 hover:bg-white/10 hover:text-white text-gray-400 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h3 className="font-display font-semibold text-sm text-white">{t.license}</h3>
                      <div className="p-3 bg-slate-900/40 border border-white/5 rounded-xl space-y-1">
                        <span className="text-xs font-semibold text-indigo-300 block">{soundDetails.license}</span>
                        <p className="text-[10px] text-gray-500 leading-normal">{t.licenseNotice}</p>
                        <button
                          onClick={() => {
                            setReportSound(soundDetails);
                            setReportModalOpen(true);
                          }}
                          className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 border border-rose-500/10 text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5 text-rose-400" />
                          <span>{language === "pt" ? "Denunciar este som / DMCA" : "Report this sound / DMCA"}</span>
                        </button>
                      </div>
                    </div>

                  </div>

                </div>

                {/* Similar Recommendations Section */}
                <div className="space-y-4">
                  <div>
                    <h2 className="font-display font-bold text-lg text-white">{t.similarSounds}</h2>
                    <p className="text-xs text-gray-400">{t.similarSubtitle}</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {similarSounds.slice(0, 3).map((sound) => (
                      <SoundCard
                        key={sound.id}
                        sound={sound}
                        isPlaying={isPlaying}
                        isCurrent={currentSound?.id === sound.id}
                        isFavorited={!!userFavorites[String(sound.id)]}
                        language={language}
                        onSelect={() => handlePlayToggle(sound)}
                        onFavoriteToggle={(s, e) => handleFavoriteToggle(s, e)}
                        onDownload={(s, e) => { e.stopPropagation(); handleDownload(s); }}
                        onNavigateDetail={(sid) => handleLoadSoundDetails(sid)}
                      />
                    ))}
                  </div>
                </div>

              </div>
            )}

          </div>
        )}

        {/* VIEW D: CREATOR DASHBOARD PANEL */}
        {activeView === "dashboard" && currentUser && (
          <DashboardView
            user={currentUser}
            language={language}
            onPlaySound={(s) => handlePlayToggle(s)}
            onNavigateDetail={(sid) => handleLoadSoundDetails(sid)}
            onReplaySearch={(q) => { setSearchQuery(q); handleSearch(q); }}
          />
        )}

        {/* VIEW E: ADMIN CONTROL CONSOLE */}
        {activeView === "admin" && currentUser && isUserAdmin(currentUser.email) && (
          <AdminView
            language={language}
            onNavigateDetail={(sid) => handleLoadSoundDetails(sid)}
          />
        )}

      </main>

      {/* 3. Global Audio Stream Player Sticky Controller */}
      <AudioPlayer
        currentSound={currentSound}
        isPlaying={isPlaying}
        onTogglePlay={(playState) => setIsPlaying(prev => playState !== undefined ? playState : !prev)}
        language={language}
        onDownload={(s) => handleDownload(s)}
        onNavigateToSound={(sid) => handleLoadSoundDetails(sid)}
      />

      {/* 4. Auth Modal Overlay Dialog */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        language={language}
        onSuccess={(user) => {
          // Authentication successfully synced
          setCurrentUser(user);
        }}
      />

      {/* Report Modal Overlay Dialog */}
      <ReportModal
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        language={language}
        sound={reportSound}
        currentUser={currentUser}
      />

      {/* 5. Minimalist Footer */}
      <footer className="mt-16 border-t border-white/5 py-8 relative z-10 text-center text-xs text-gray-500 space-y-4">
        <p className="max-w-md mx-auto leading-normal">{t.footerText}</p>
        <div className="flex justify-center gap-4 text-[11px]">
          <button
            onClick={() => {
              setReportSound(null);
              setReportModalOpen(true);
            }}
            className="text-gray-400 hover:text-indigo-400 transition-colors flex items-center gap-1 font-medium cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5 text-rose-400" />
            <span>{t.reportBtn}</span>
          </button>
        </div>
      </footer>

    </div>
  );
}
