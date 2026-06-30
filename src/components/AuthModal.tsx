import React, { useState } from "react";
import { 
  auth, 
  googleProvider, 
  isUserAdmin 
} from "../firebase";
import { 
  signInWithPopup, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  updateProfile,
  sendPasswordResetEmail
} from "firebase/auth";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { X, Mail, Lock, User, Sparkles } from "lucide-react";
import { translations } from "../locales";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: "en" | "pt";
  onSuccess: (user: any) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, language, onSuccess }) => {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [forgotPassword, setForgotPassword] = useState(false);

  const t = translations[language];

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setError("");
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      
      // Save/Update user profile in Firestore
      const userRef = doc(db, "users", user.uid);
      await setDoc(userRef, {
        uid: user.uid,
        displayName: user.displayName || "Creator",
        email: user.email,
        createdAt: user.metadata.creationTime || new Date().toISOString(),
        preferences: {
          language,
          theme: "dark"
        },
        isSuspended: false
      }, { merge: true });

      onSuccess(user);
      onClose();
    } catch (err: any) {
      console.error("Google Auth error:", err);
      setError(err.message || t.authError);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    
    if (isSignUp) {
      if (password !== confirmPassword) {
        setError(t.passwordsDoNotMatch);
        return;
      }
      if (!displayName.trim()) {
        setError("Display name is required.");
        return;
      }
    }

    setLoading(true);
    try {
      if (isSignUp) {
        // Register User
        const result = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(result.user, { displayName });
        
        // Save user profile in Firestore
        const userRef = doc(db, "users", result.user.uid);
        try {
          await setDoc(userRef, {
            uid: result.user.uid,
            displayName,
            email,
            createdAt: new Date().toISOString(),
            preferences: {
              language,
              theme: "dark"
            },
            isSuspended: false
          });
        } catch (dbErr) {
          handleFirestoreError(dbErr, OperationType.CREATE, `users/${result.user.uid}`);
        }

        onSuccess(result.user);
      } else {
        // Login User
        const result = await signInWithEmailAndPassword(auth, email, password);
        onSuccess(result.user);
      }
      onClose();
    } catch (err: any) {
      console.error("Email Auth error:", err);
      setError(err.message || t.authError);
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email);
      setResetSent(true);
    } catch (err: any) {
      setError(err.message || "Failed to send reset link.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div id="auth_modal_overlay" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fade-in">
      <div id="auth_modal_container" className="relative w-full max-w-md glass-panel rounded-2xl border border-white/10 shadow-2xl p-6 overflow-hidden">
        
        {/* Glow Effects */}
        <div className="absolute -top-12 -left-12 w-32 h-32 bg-indigo-500/20 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-12 -right-12 w-32 h-32 bg-purple-500/20 rounded-full blur-2xl pointer-events-none" />

        {/* Header */}
        <div className="flex items-center justify-between mb-6 relative z-10">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-400" />
            <h3 className="font-display font-semibold text-lg text-white">
              {forgotPassword ? "Reset Password" : (isSignUp ? t.signUpBtn : t.signInBtn)}
            </h3>
          </div>
          <button 
            id="auth_modal_close_btn"
            onClick={onClose} 
            className="p-1 rounded-lg hover:bg-white/5 text-gray-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
            {error}
          </div>
        )}

        {forgotPassword ? (
          <form onSubmit={handlePasswordReset} className="space-y-4 relative z-10">
            {resetSent ? (
              <div className="text-center py-4 space-y-3">
                <p className="text-sm text-green-400">Password reset link sent to your email!</p>
                <button
                  type="button"
                  onClick={() => { setForgotPassword(false); setResetSent(false); }}
                  className="text-sm text-indigo-400 hover:underline"
                >
                  Back to Sign In
                </button>
              </div>
            ) : (
              <>
                <p className="text-sm text-gray-400 mb-2">
                  Enter your email address and we'll send you a link to reset your password.
                </p>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">{t.emailLabel}</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-slate-900 border border-white/5 rounded-xl py-2 pl-10 pr-4 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors"
                      placeholder="you@example.com"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-xl py-2.5 text-sm transition-colors mt-4 disabled:opacity-50"
                >
                  {loading ? "Sending..." : "Send Reset Link"}
                </button>
                <div className="text-center mt-2">
                  <button
                    type="button"
                    onClick={() => setForgotPassword(false)}
                    className="text-xs text-indigo-400 hover:underline"
                  >
                    Back to Sign In
                  </button>
                </div>
              </>
            )}
          </form>
        ) : (
          <div className="relative z-10">
            <p className="text-xs text-gray-400 mb-4">{t.authSubtitle}</p>
            
            <form onSubmit={handleSubmit} className="space-y-4">
              {isSignUp && (
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">{t.displayNameLabel}</label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full bg-slate-900 border border-white/5 rounded-xl py-2 pl-10 pr-4 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors"
                      placeholder="Artistic Name"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">{t.emailLabel}</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-slate-900 border border-white/5 rounded-xl py-2 pl-10 pr-4 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors"
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">{t.passwordLabel}</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-slate-900 border border-white/5 rounded-xl py-2 pl-10 pr-4 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors"
                    placeholder="••••••••"
                  />
                </div>
              </div>

              {isSignUp && (
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">{t.confirmPasswordLabel}</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full bg-slate-900 border border-white/5 rounded-xl py-2 pl-10 pr-4 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors"
                      placeholder="••••••••"
                    />
                  </div>
                </div>
              )}

              {!isSignUp && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setForgotPassword(true)}
                    className="text-xs text-indigo-400 hover:underline hover:text-indigo-300"
                  >
                    Forgot Password?
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-xl py-2.5 text-sm transition-colors mt-2 disabled:opacity-50"
              >
                {loading ? "Please wait..." : (isSignUp ? t.signUpBtn : t.signInBtn)}
              </button>
            </form>

            {/* Separator */}
            <div className="flex items-center gap-3 my-4">
              <div className="h-px flex-1 bg-white/5" />
              <span className="text-[10px] text-gray-500 uppercase tracking-widest">{t.orSeparator}</span>
              <div className="h-px flex-1 bg-white/5" />
            </div>

            {/* Google OAuth Button */}
            <button
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 bg-white/5 hover:bg-white/10 text-white font-medium rounded-xl py-2.5 text-sm border border-white/5 hover:border-white/10 transition-colors"
            >
              <svg className="w-4 h-4 text-white" viewBox="0 0 24 24">
                <path
                  fill="currentColor"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="currentColor"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="currentColor"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="currentColor"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              {t.authGoogleBtn}
            </button>

            {/* Toggle */}
            <div className="text-center mt-6">
              <button
                onClick={() => setIsSignUp(!isSignUp)}
                className="text-xs text-gray-400 hover:text-white transition-colors"
              >
                {isSignUp ? t.haveAccount : t.noAccount}{" "}
                <span className="text-indigo-400 hover:underline font-semibold">
                  {isSignUp ? t.signInBtn : t.signUpBtn}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
