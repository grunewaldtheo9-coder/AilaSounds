import React, { useState, useEffect } from "react";
import { X, Send, AlertCircle, CheckCircle2, Flag } from "lucide-react";
import { Sound } from "../types";
import { translations } from "../locales";

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: "en" | "pt";
  sound: Sound | null;
  currentUser?: { displayName?: string; email?: string } | null;
}

export const ReportModal: React.FC<ReportModalProps> = ({
  isOpen,
  onClose,
  language,
  sound,
  currentUser
}) => {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState("broken_link");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const t = translations[language];

  // Pre-fill user data if signed in
  useEffect(() => {
    if (currentUser) {
      setName(currentUser.displayName || "");
      setEmail(currentUser.email || "");
    } else {
      setName("");
      setEmail("");
    }
    // Reset status on open
    if (isOpen) {
      setSuccess(false);
      setError(null);
      setMessage("");
    }
  }, [isOpen, currentUser]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const accessKey = "722bbad3-9474-4fc2-ad09-e3d99eb9310e";

    try {
      // Build a detailed message description
      let formattedMessage = `Category: ${category}\n`;
      if (sound) {
        formattedMessage += `Sound Name: ${sound.name}\n`;
        formattedMessage += `Sound ID: ${sound.id}\n`;
        formattedMessage += `Freesound Link: https://freesound.org/people/${sound.username}/sounds/${sound.id}/\n\n`;
      }
      formattedMessage += `User Description:\n${message}`;

      const subjectLine = sound 
        ? `[Report] ${category.toUpperCase()} - ${sound.name} (ID: ${sound.id})`
        : `[Feedback] ${category.toUpperCase()} - General`;

      const response = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({
          access_key: accessKey,
          name,
          email,
          subject: subjectLine,
          message: formattedMessage,
          from_name: "Aila Sounds Applet",
          sound_id: sound?.id || "N/A",
          sound_name: sound?.name || "N/A"
        })
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setSuccess(true);
      } else {
        setError(data.message || "Failed to submit report. Please try again later.");
      }
    } catch (err: any) {
      console.error("Web3Forms error:", err);
      setError("Something went wrong connecting to reporting servers. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const getCategoryLabel = (cat: string) => {
    switch (cat) {
      case "broken_link":
        return language === "pt" ? "Prévia ou download quebrado" : "Broken preview or download";
      case "copyright":
        return language === "pt" ? "Direitos autorais / DMCA" : "Copyright infringement / DMCA";
      case "quality":
        return language === "pt" ? "Problema de qualidade de áudio" : "Audio quality issue";
      case "incorrect_info":
        return language === "pt" ? "Tags ou informações incorretas" : "Incorrect tags/details";
      default:
        return language === "pt" ? "Outros / Feedback geral" : "Other / General feedback";
    }
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md transition-all animate-fade-in"
      onClick={onClose}
    >
      <div 
        className="glass-card rounded-2xl w-full max-w-lg p-6 relative border border-white/10 shadow-2xl overflow-hidden bg-slate-950/90"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header decoration */}
        <div className="absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-indigo-500 via-rose-500 to-indigo-500" />
        
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg bg-white/5 border border-white/5 text-gray-400 hover:text-white hover:bg-white/10 transition-all"
        >
          <X className="w-4 h-4" />
        </button>

        {success ? (
          <div className="text-center py-10 space-y-4">
            <div className="w-16 h-16 bg-emerald-500/10 border border-emerald-500/20 rounded-full flex items-center justify-center mx-auto text-emerald-400 animate-bounce">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="font-display font-bold text-xl text-white">
              {language === "pt" ? "Relatório Enviado!" : "Report Submitted Successfully!"}
            </h3>
            <p className="text-xs text-gray-400 max-w-sm mx-auto leading-relaxed">
              {language === "pt" 
                ? "Agradecemos o seu envio. Nossa equipe analisará as informações o mais rápido possível para manter a plataforma segura." 
                : "Thank you for letting us know. Our safety and quality team will review the details as quickly as possible to keep the library pristine."}
            </p>
            <button
              onClick={onClose}
              className="mt-6 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-all shadow-lg shadow-indigo-600/10"
            >
              {language === "pt" ? "Fechar Janela" : "Close Window"}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/15">
                <Flag className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-lg text-white">
                  {language === "pt" ? "Reportar Problema / Direitos Autorais" : "Report Issue / Copyright Claim"}
                </h3>
                <p className="text-xs text-gray-400">
                  {language === "pt" 
                    ? "Ajude-nos a manter o Aila Sounds seguro e limpo para todos os desenvolvedores." 
                    : "Help us keep Aila Sounds clean, valid, and copyright-safe for all creators."}
                </p>
              </div>
            </div>

            {sound && (
              <div className="p-3 bg-indigo-950/40 border border-indigo-500/20 rounded-xl space-y-1">
                <span className="text-[10px] font-mono text-indigo-300 uppercase tracking-wider font-semibold">
                  {language === "pt" ? "Item Selecionado" : "Target Sound"}
                </span>
                <p className="text-xs font-medium text-white truncate">{sound.name}</p>
                <p className="text-[10px] text-gray-400">ID: {sound.id} • {language === "pt" ? "Por" : "By"} {sound.username}</p>
              </div>
            )}

            {error && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/25 rounded-xl text-xs text-rose-400 flex items-start gap-2 animate-fade-in">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-gray-400">
                  {language === "pt" ? "Seu Nome" : "Your Name"}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={language === "pt" ? "Nome Completo" : "Full Name"}
                  className="w-full bg-slate-900 border border-white/5 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500/50"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-gray-400">
                  {language === "pt" ? "Seu Email" : "Your Email"}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full bg-slate-900 border border-white/5 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500/50"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-gray-400">
                {language === "pt" ? "Categoria da Ocorrência" : "Report Category"}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-slate-900 border border-white/5 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500/50"
              >
                <option value="broken_link">{getCategoryLabel("broken_link")}</option>
                <option value="copyright">{getCategoryLabel("copyright")}</option>
                <option value="quality">{getCategoryLabel("quality")}</option>
                <option value="incorrect_info">{getCategoryLabel("incorrect_info")}</option>
                <option value="other">{getCategoryLabel("other")}</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-gray-400">
                {language === "pt" ? "Detalhes / Explicação" : "Explanation / Details"}
              </label>
              <textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={
                  category === "copyright"
                    ? (language === "pt" 
                        ? "Por favor, inclua provas ou links de propriedade de direitos autorais para iniciarmos o processo de remoção..." 
                        : "Please include proof of copyright ownership, links, or contact info for taking down the file...")
                    : (language === "pt" 
                        ? "Por favor, descreva em detalhes o problema ocorrido com o som..." 
                        : "Please details the issue in depth so we can solve it...")
                }
                className="w-full bg-slate-900 border border-white/5 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500/50 resize-none leading-relaxed"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/5 text-xs font-semibold text-gray-400 hover:text-white transition-all disabled:opacity-50"
              >
                {language === "pt" ? "Cancelar" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-all shadow-lg shadow-indigo-600/10 active:scale-95 disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <div className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                    <span>{language === "pt" ? "Enviando..." : "Submitting..."}</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>{language === "pt" ? "Enviar Denúncia" : "Submit Report"}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
