import React, { useEffect, useState } from "react";
import { 
  collection, 
  getDocs, 
  doc, 
  updateDoc, 
  deleteDoc, 
  query, 
  limit, 
  orderBy 
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { UserProfile, DownloadLog, SearchLog } from "../types";
import { 
  Users, 
  Download, 
  Search, 
  Shield, 
  AlertTriangle, 
  CheckCircle, 
  Trash2, 
  Clock,
  Sparkles,
  BarChart3
} from "lucide-react";
import { translations } from "../locales";

interface AdminViewProps {
  language: "en" | "pt";
  onNavigateDetail: (soundId: number) => void;
}

export const AdminView: React.FC<AdminViewProps> = ({ language, onNavigateDetail }) => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [downloads, setDownloads] = useState<DownloadLog[]>([]);
  const [searches, setSearches] = useState<SearchLog[]>([]);
  const [loading, setLoading] = useState(true);

  const t = translations[language];

  const fetchAdminData = async () => {
    setLoading(true);
    try {
      // 1. Fetch Users
      const usersRef = collection(db, "users");
      const usersSnap = await getDocs(usersRef);
      const usersList: UserProfile[] = [];
      usersSnap.forEach((docSnap) => {
        usersList.push(docSnap.data() as UserProfile);
      });
      // Sort users
      usersList.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setUsers(usersList);

      // 2. Fetch Global Downloads
      const downloadsRef = collection(db, "downloads");
      const downloadsSnap = await getDocs(query(downloadsRef, limit(30)));
      const downloadsList: DownloadLog[] = [];
      downloadsSnap.forEach((docSnap) => {
        downloadsList.push({ id: docSnap.id, ...docSnap.data() } as DownloadLog);
      });
      downloadsList.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setDownloads(downloadsList);

      // 3. Fetch Global Searches
      const searchesRef = collection(db, "searches");
      const searchesSnap = await getDocs(query(searchesRef, limit(30)));
      const searchesList: SearchLog[] = [];
      searchesSnap.forEach((docSnap) => {
        searchesList.push({ id: docSnap.id, ...docSnap.data() } as SearchLog);
      });
      searchesList.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setSearches(searchesList);

    } catch (err) {
      console.error("Error loading admin console data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, []);

  const handleToggleSuspend = async (userProfile: UserProfile) => {
    const newSuspendedState = !userProfile.isSuspended;
    try {
      const userRef = doc(db, "users", userProfile.uid);
      await updateDoc(userRef, { isSuspended: newSuspendedState });
      
      // Update local state
      setUsers(prev => prev.map(u => u.uid === userProfile.uid ? { ...u, isSuspended: newSuspendedState } : u));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${userProfile.uid}`);
    }
  };

  const handleDeleteUser = async (uid: string) => {
    if (!window.confirm("Are you absolutely sure you want to delete this user profile?")) return;
    try {
      await deleteDoc(doc(db, "users", uid));
      setUsers(prev => prev.filter(u => u.uid !== uid));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
    }
  };

  const formatLogDate = (isoStr: string) => {
    if (!isoStr) return "";
    return new Date(isoStr).toLocaleString(language === "pt" ? "pt-BR" : "en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  };

  return (
    <div id="admin_panel" className="max-w-7xl mx-auto px-4 py-8 sm:px-6">
      
      {/* Intro Header */}
      <div className="mb-8 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-3xl text-white tracking-tight flex items-center gap-2">
            <Shield className="w-8 h-8 text-indigo-400" />
            <span>{t.adminTitle}</span>
          </h1>
          <p className="text-gray-400 text-sm mt-1">{t.adminSubtitle}</p>
        </div>
        <button 
          onClick={fetchAdminData}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-xs font-semibold text-white transition-colors flex items-center gap-1.5"
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Refresh Console</span>
        </button>
      </div>

      {/* Global Admin Analytics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-8">
        
        <div className="glass-panel rounded-xl p-5 border border-white/5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-indigo-500/10 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6 text-indigo-400" />
          </div>
          <div>
            <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">{t.statRegisteredUsers}</p>
            <h2 className="text-2xl font-bold font-display text-white mt-1">{users.length}</h2>
          </div>
        </div>

        <div className="glass-panel rounded-xl p-5 border border-white/5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0">
            <Download className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">{t.statDownloadsCount}</p>
            <h2 className="text-2xl font-bold font-display text-white mt-1">{downloads.length}</h2>
          </div>
        </div>

        <div className="glass-panel rounded-xl p-5 border border-white/5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-purple-500/10 flex items-center justify-center shrink-0">
            <Search className="w-6 h-6 text-purple-400" />
          </div>
          <div>
            <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">{t.statSearchesCount}</p>
            <h2 className="text-2xl font-bold font-display text-white mt-1">{searches.length}</h2>
          </div>
        </div>

      </div>

      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
          <span className="text-xs text-gray-500 font-mono">Loading real-time audit tables...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* User Management Section */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center gap-2 mb-2">
              <Users className="w-5 h-5 text-indigo-400" />
              <h2 className="font-display font-semibold text-lg text-white">{t.userGovernance}</h2>
            </div>

            <div className="glass-panel rounded-xl border border-white/5 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-white/5 text-[10px] font-semibold text-gray-400 uppercase tracking-wider border-b border-white/5">
                      <th className="p-4">{t.userColName}</th>
                      <th className="p-4">{t.userColCreated}</th>
                      <th className="p-4">{t.userColStatus}</th>
                      <th className="p-4 text-right">{t.userColActions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-sm">
                    {users.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="p-8 text-center text-gray-500 font-mono">No users found.</td>
                      </tr>
                    ) : (
                      users.map((u) => (
                        <tr key={u.uid} className="hover:bg-white/5 transition-colors">
                          <td className="p-4">
                            <div className="font-semibold text-white">{u.displayName || "Anonymous"}</div>
                            <div className="text-xs text-gray-400">{u.email}</div>
                          </td>
                          <td className="p-4 text-xs text-gray-400 font-mono">
                            {formatLogDate(u.createdAt)}
                          </td>
                          <td className="p-4">
                            {u.isSuspended ? (
                              <span className="flex items-center gap-1 text-xs text-red-400 font-semibold bg-red-500/10 px-2.5 py-0.5 rounded-full w-fit">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>Suspended</span>
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-xs text-emerald-400 font-semibold bg-emerald-500/10 px-2.5 py-0.5 rounded-full w-fit">
                                <CheckCircle className="w-3.5 h-3.5" />
                                <span>Active</span>
                              </span>
                            )}
                          </td>
                          <td className="p-4 text-right space-x-2">
                            <button
                              onClick={() => handleToggleSuspend(u)}
                              className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-all ${
                                u.isSuspended 
                                  ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20" 
                                  : "bg-red-500/10 border-red-500/20 text-red-400 hover:bg-red-500/20"
                              }`}
                            >
                              {u.isSuspended ? t.btnUnsuspend : t.btnSuspend}
                            </button>
                            <button
                              onClick={() => handleDeleteUser(u.uid)}
                              className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/15 text-gray-400 hover:text-rose-400 border border-white/5 hover:border-rose-500/10 transition-colors"
                              title={t.btnDelete}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* System Logs Sections */}
          <div className="space-y-6">
            
            {/* Global Downloads Logs */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Download className="w-4 h-4 text-emerald-400" />
                <h3 className="font-display font-semibold text-sm text-white">{t.recentDownloadsLog}</h3>
              </div>
              <div className="glass-panel rounded-xl border border-white/5 overflow-hidden text-xs max-h-[300px] overflow-y-auto divide-y divide-white/5">
                {downloads.length === 0 ? (
                  <div className="p-4 text-center text-gray-500 font-mono">No downloads tracked.</div>
                ) : (
                  downloads.map((dl) => (
                    <div 
                      key={dl.id}
                      onClick={() => onNavigateDetail(parseInt(dl.soundId))}
                      className="p-3 hover:bg-white/5 transition-colors cursor-pointer"
                    >
                      <div className="font-semibold text-white truncate">{dl.soundName}</div>
                      <div className="flex items-center justify-between mt-1 text-gray-400 font-mono text-[10px]">
                        <span>ID: {dl.soundId}</span>
                        <span>{formatLogDate(dl.createdAt)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Global Queries Logs */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-purple-400" />
                <h3 className="font-display font-semibold text-sm text-white">{t.recentSearchesLog}</h3>
              </div>
              <div className="glass-panel rounded-xl border border-white/5 overflow-hidden text-xs max-h-[300px] overflow-y-auto divide-y divide-white/5">
                {searches.length === 0 ? (
                  <div className="p-4 text-center text-gray-500 font-mono">No searches tracked.</div>
                ) : (
                  searches.map((s) => (
                    <div key={s.id} className="p-3 hover:bg-white/5 transition-colors">
                      <div className="font-semibold text-white">"{s.query}"</div>
                      <div className="flex items-center justify-between mt-1 text-gray-400 font-mono text-[10px]">
                        <span>User: {s.userId ? s.userId.substring(0,6) + "..." : "Guest"}</span>
                        <span>{formatLogDate(s.createdAt)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

          </div>

        </div>
      )}

    </div>
  );
};
