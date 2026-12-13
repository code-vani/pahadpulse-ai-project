import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, reload, sendEmailVerification, signOut, User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  addChatMessage,
  ChatMessageRecord,
  ChatSessionRecord,
  checkIsAdmin,
  createChatSession,
  createOrSyncUserProfile,
  deleteChatSession,
  getUserProfile,
  listChatMessages,
  listChatSessions,
  updateUserProfile,
  UserProfile,
  UserRole,
} from '../lib/firestoreService';
import { I18N, LanguageCode, TranslationDict } from '../lib/i18n';

export type AppRoute =
  | 'landing'
  | 'login'
  | 'signup'
  | 'forgot-password'
  | 'overview'
  | 'markets'
  | 'demand'
  | 'price'
  | 'yield'
  | 'tourism'
  | 'sustainable'
  | 'comparison'
  | 'heatmap'
  | 'assistant'
  | 'alerts'
  | 'calculator'
  | 'reports'
  | 'products'
  | 'settings'
  | 'admin';

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface AppContextValue {
  route: AppRoute;
  navigate: (next: AppRoute) => void;
  navigateToPricePrediction: (product: string, district: string, horizonDays?: number) => void;
  user: User | null;
  authReady: boolean;
  profile: UserProfile | null;
  isAdmin: boolean;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: TranslationDict;
  selectedDistrict: string;
  setSelectedDistrict: (d: string) => void;
  activeProduct: string;
  setActiveProduct: (p: string) => void;
  activeHorizonDays: number;
  setActiveHorizonDays: (days: number) => void;
  activeFiltersSummary: string;
  setActiveFiltersSummary: (summary: string) => void;
  marketDataVersion: number;
  notifyMarketDataChanged: () => void;
  toasts: ToastMessage[];
  showToast: (message: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  resendVerification: () => Promise<void>;
  checkVerificationStatus: () => Promise<void>;
  pendingSignupMeta: { role: UserRole; district: string; fullName: string } | null;
  setPendingSignupMeta: (meta: { role: UserRole; district: string; fullName: string } | null) => void;
  // Shared AI Assistant State (mounted only in authenticated DashboardShell)
  assistantOpen: boolean;
  setAssistantOpen: (open: boolean) => void;
  assistantMinimized: boolean;
  setAssistantMinimized: (minimized: boolean) => void;
  chatSessions: ChatSessionRecord[];
  activeChatSessionId: string | null;
  chatMessages: ChatMessageRecord[];
  chatSending: boolean;
  chatError: string | null;
  lastPromptText: string | null;
  sendChatMessage: (promptText: string) => Promise<void>;
  retryLastChatMessage: () => Promise<void>;
  startNewChatSession: () => Promise<void>;
  selectChatSession: (sessionId: string) => void;
  deleteChatSessionById: (sessionId: string) => Promise<void>;
  clearActiveChat: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function getStoredLanguage(): LanguageCode | null {
  try {
    const val = localStorage.getItem('pahadpulse_lang');
    return val === 'hi' || val === 'en' ? val : null;
  } catch {
    return null;
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<AppRoute>('landing');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('pahadpulse_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [language, setLanguageState] = useState<LanguageCode>(() => getStoredLanguage() ?? 'en');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('Nainital');
  const [activeProduct, setActiveProduct] = useState<string>('Himalayan Apple');
  const [activeHorizonDays, setActiveHorizonDays] = useState<number>(30);
  const [activeFiltersSummary, setActiveFiltersSummary] = useState<string>('');
  const [marketDataVersion, setMarketDataVersion] = useState<number>(0);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [pendingSignupMeta, setPendingSignupMeta] = useState<{ role: UserRole; district: string; fullName: string } | null>(null);

  // Shared Gemini AI Assistant state
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantMinimized, setAssistantMinimized] = useState(false);
  const [chatSessions, setChatSessions] = useState<ChatSessionRecord[]>([]);
  const [activeChatSessionId, setActiveChatSessionId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessageRecord[]>([]);
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [lastPromptText, setLastPromptText] = useState<string | null>(null);

  const t = I18N[language];

  const notifyMarketDataChanged = useCallback(() => {
    setMarketDataVersion((v) => v + 1);
  }, []);

  const showToast = useCallback((message: string, type: ToastMessage['type'] = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('pahadpulse_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem('pahadpulse_lang', language);
    } catch {
      // ignore storage errors
    }
  }, [language]);

  const syncUserState = useCallback(
    async (firebaseUser: User | null) => {
      if (!firebaseUser) {
        setProfile(null);
        setIsAdmin(false);
        return;
      }

      const adminStatus = await checkIsAdmin(firebaseUser.uid, firebaseUser.email, firebaseUser.emailVerified);
      setIsAdmin(adminStatus);
      const storedLang = getStoredLanguage();

      if (firebaseUser.emailVerified) {
        try {
          let existing = await getUserProfile(firebaseUser.uid);
          if (!existing) {
            existing = await createOrSyncUserProfile({
              uid: firebaseUser.uid,
              fullName: pendingSignupMeta?.fullName || firebaseUser.displayName || 'Himalayan User',
              email: firebaseUser.email || '',
              photoUrl: firebaseUser.photoURL || undefined,
              role: pendingSignupMeta?.role || 'farmer',
              district: pendingSignupMeta?.district || 'Nainital',
              isAdminUser: adminStatus,
              language: storedLang ?? language,
            });
          }

          if (storedLang) {
            setLanguageState(storedLang);
            if (existing.language !== storedLang) {
              updateUserProfile(firebaseUser.uid, { language: storedLang }, adminStatus).catch(() => {});
              existing = { ...existing, language: storedLang };
            }
          } else if (existing.language === 'hi' || existing.language === 'en') {
            setLanguageState(existing.language);
          }

          setProfile(existing);
          if (existing.district) setSelectedDistrict(existing.district);
        } catch (err) {
          console.error('Failed loading profile:', err);
        }
      } else {
        setProfile({
          uid: firebaseUser.uid,
          fullName: pendingSignupMeta?.fullName || firebaseUser.displayName || 'New Member',
          email: firebaseUser.email || '',
          role: pendingSignupMeta?.role || 'farmer',
          district: pendingSignupMeta?.district || 'Nainital',
          preferredProducts: ['Himalayan Apple', 'Raw Forest Honey'],
          language: storedLang ?? language,
          theme,
          alertsEnabled: true,
        });
      }
    },
    [pendingSignupMeta, theme, language]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      await syncUserState(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, [syncUserState]);

  // Load Firestore chat sessions for verified signed-in users
  useEffect(() => {
    if (!user?.uid || !user.emailVerified) {
      setChatSessions([]);
      setActiveChatSessionId(null);
      return;
    }
    listChatSessions(user.uid)
      .then((list) => {
        setChatSessions(list);
        if (list.length > 0) {
          setActiveChatSessionId((prev) => prev || list[0].id);
        }
      })
      .catch(() => {});
  }, [user?.uid, user?.emailVerified]);

  // Load messages when activeChatSessionId changes
  useEffect(() => {
    if (!activeChatSessionId || !user?.emailVerified) return;
    listChatMessages(activeChatSessionId)
      .then((msgs) => {
        if (msgs.length > 0) {
          setChatMessages(msgs);
        }
      })
      .catch(() => {});
  }, [activeChatSessionId, user?.emailVerified]);

  const startNewChatSession = useCallback(async () => {
    setChatError(null);
    if (!user?.emailVerified) {
      setActiveChatSessionId(null);
      setChatMessages([]);
      return;
    }
    try {
      const prefix = language === 'hi' ? 'परामर्श' : 'Consultation';
      const created = await createChatSession(user.uid, `${prefix} · ${selectedDistrict}`);
      setChatSessions((prev) => [created, ...prev]);
      setActiveChatSessionId(created.id);
      setChatMessages([]);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : language === 'hi'
          ? 'नया चैट सत्र बनाया नहीं जा सका।'
          : 'Unable to create chat session.',
        'error'
      );
    }
  }, [user, selectedDistrict, language, showToast]);

  const selectChatSession = useCallback((sessionId: string) => {
    setChatError(null);
    setChatMessages([]);
    setActiveChatSessionId(sessionId);
  }, []);

  const deleteChatSessionById = useCallback(
    async (id: string) => {
      try {
        await deleteChatSession(id);
        setChatSessions((prev) => prev.filter((s) => s.id !== id));
        if (activeChatSessionId === id) {
          setActiveChatSessionId(null);
          setChatMessages([]);
        }
        showToast(language === 'hi' ? 'बातचीत हटाई गई।' : 'Conversation deleted.', 'info');
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : language === 'hi'
            ? 'बातचीत हटाई नहीं जा सकी।'
            : 'Could not delete conversation.',
          'error'
        );
      }
    },
    [activeChatSessionId, language, showToast]
  );

  const clearActiveChat = useCallback(() => {
    setChatMessages([]);
    setChatError(null);
    setLastPromptText(null);
  }, []);

  const dispatchAssistantQuery = useCallback(
    async (text: string, appendUserBubble: boolean) => {
      const cleanText = text.trim();
      if (!cleanText || chatSending) return;

      setChatSending(true);
      setChatError(null);
      setLastPromptText(cleanText);

      let sessionId = activeChatSessionId;
      if (!sessionId && user?.emailVerified) {
        try {
          const created = await createChatSession(user.uid, cleanText.slice(0, 60));
          setChatSessions((prev) => [created, ...prev]);
          sessionId = created.id;
          setActiveChatSessionId(created.id);
        } catch {
          // continue transiently if session create fails
        }
      }

      if (appendUserBubble) {
        const userMsg: ChatMessageRecord = {
          id: `local_${Date.now()}`,
          ownerId: user?.uid || 'guest',
          sender: 'user',
          content: cleanText,
        };
        setChatMessages((prev) => [...prev, userMsg]);

        if (sessionId && user?.emailVerified) {
          addChatMessage(sessionId, user.uid, { sender: 'user', content: cleanText }).catch(() => {});
        }
      }

      try {
        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: cleanText,
            district: selectedDistrict,
            language,
            contextMeta: {
              currentPage: route,
              selectedProduct: activeProduct,
              horizonDays: activeHorizonDays,
              activeFilters: activeFiltersSummary || `District=${selectedDistrict}, Commodity=${activeProduct}, Horizon=${activeHorizonDays}d`,
            },
            history: chatMessages.slice(-8).map((m) => ({ sender: m.sender, content: m.content })),
          }),
        });

        let json: { reply?: string; groundedContextSummary?: string; error?: string } = {};
        try {
          json = await res.json();
        } catch {
          throw new Error(
            language === 'hi'
              ? 'सहायक सेवा से अमान्य उत्तर प्राप्त हुआ। कृपया पुनः प्रयास करें।'
              : 'Assistant service returned an unreadable response. Please retry.'
          );
        }

        if (!res.ok || !json.reply) {
          throw new Error(
            json.error ||
              (language === 'hi'
                ? 'लाइव Gemini सहायक अस्थायी रूप से अनुपलब्ध है। कृपया पुनः प्रयास करें।'
                : 'Live Gemini assistant is temporarily unavailable. Please retry.')
          );
        }

        const assistantMsg: ChatMessageRecord = {
          id: `local_ai_${Date.now()}`,
          ownerId: user?.uid || 'guest',
          sender: 'assistant',
          content: json.reply,
          groundedContext: json.groundedContextSummary,
        };
        setChatMessages((prev) => [...prev, assistantMsg]);
        setChatError(null);

        if (sessionId && user?.emailVerified) {
          addChatMessage(sessionId, user.uid, {
            sender: 'assistant',
            content: json.reply,
            groundedContext: json.groundedContextSummary,
          }).catch(() => {});
        }
      } catch (err) {
        const errMsg =
          err instanceof Error
            ? err.message
            : language === 'hi'
            ? 'Gemini सहायक से संपर्क नहीं हो सका।'
            : 'Unable to reach Gemini assistant.';
        setChatError(errMsg);
        showToast(errMsg, 'error');
      } finally {
        setChatSending(false);
      }
    },
    [
      chatSending,
      activeChatSessionId,
      user,
      selectedDistrict,
      language,
      route,
      activeProduct,
      activeHorizonDays,
      activeFiltersSummary,
      chatMessages,
      showToast,
    ]
  );

  const sendChatMessage = useCallback(
    async (promptText: string) => {
      await dispatchAssistantQuery(promptText, true);
    },
    [dispatchAssistantQuery]
  );

  const retryLastChatMessage = useCallback(async () => {
    if (!lastPromptText || chatSending) return;
    await dispatchAssistantQuery(lastPromptText, false);
  }, [lastPromptText, chatSending, dispatchAssistantQuery]);

  const navigate = useCallback(
    (next: AppRoute) => {
      const publicRoutes: AppRoute[] = ['landing', 'login', 'signup', 'forgot-password'];
      if (!publicRoutes.includes(next) && !user) {
        setRoute('login');
        showToast(
          language === 'hi'
            ? 'अपने पहाड़पल्स कार्यक्षेत्र तक पहुंचने के लिए साइन इन करें।'
            : 'Please sign in to access your PahadPulse intelligence workspace.',
          'info'
        );
        return;
      }
      if (next === 'admin' && !isAdmin) {
        setRoute('overview');
        showToast(
          language === 'hi'
            ? 'इस अनुभाग के लिए प्रशासक अनुमति आवश्यक है।'
            : 'Administrator access required for that section.',
          'error'
        );
        return;
      }
      setRoute(next);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [user, isAdmin, language, showToast]
  );

  const navigateToPricePrediction = useCallback(
    (product: string, district: string, horizonDays = 30) => {
      setSelectedDistrict(district);
      setActiveProduct(product);
      setActiveHorizonDays(horizonDays);
      navigate('price');
    },
    [navigate]
  );

  const toggleTheme = useCallback(() => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    if (user?.emailVerified) {
      updateUserProfile(user.uid, { theme: next }, isAdmin).catch(() => {});
    }
  }, [theme, user, isAdmin]);

  const setLanguage = useCallback(
    (lang: LanguageCode) => {
      setLanguageState(lang);
      document.documentElement.lang = lang;
      try {
        localStorage.setItem('pahadpulse_lang', lang);
      } catch {
        // ignore
      }
      if (user?.emailVerified) {
        updateUserProfile(user.uid, { language: lang }, isAdmin).catch(() => {});
      }
    },
    [user, isAdmin]
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setIsAdmin(false);
    setAssistantOpen(false);
    setAssistantMinimized(false);
    setChatSessions([]);
    setActiveChatSessionId(null);
    setChatMessages([]);
    setChatError(null);
    setLastPromptText(null);
    setRoute('landing');
    showToast(language === 'hi' ? 'पहाड़पल्स एआई से लॉग आउट हो गए।' : 'Signed out of PahadPulse AI.', 'info');
  }, [language, showToast]);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    await syncUserState(user);
  }, [user, syncUserState]);

  const resendVerification = useCallback(async () => {
    if (!user) return;
    try {
      await sendEmailVerification(user);
      showToast(
        language === 'hi'
          ? 'सत्यापन लिंक आपके ईमेल पते पर भेज दिया गया है।'
          : 'Verification link sent to your email address.',
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : language === 'hi'
          ? 'सत्यापन ईमेल भेजा नहीं जा सका।'
          : 'Unable to send verification email.',
        'error'
      );
    }
  }, [user, language, showToast]);

  const checkVerificationStatus = useCallback(async () => {
    if (!user) return;
    await reload(user);
    const refreshed = auth.currentUser;
    if (refreshed?.emailVerified) {
      setUser({ ...refreshed });
      await syncUserState(refreshed);
      showToast(
        language === 'hi'
          ? 'ईमेल सत्यापित हो गया। आपका Firestore कार्यक्षेत्र अब सक्रिय है।'
          : 'Email verified. Your Firestore workspace is now active.',
        'success'
      );
    } else {
      showToast(
        language === 'hi'
          ? 'ईमेल अभी सत्यापित नहीं है। कृपया अपना इनबॉक्स जांचें और सत्यापन लिंक पर क्लिक करें।'
          : 'Email is not verified yet. Please check your inbox and click the verification link.',
        'info'
      );
    }
  }, [user, syncUserState, language, showToast]);

  return (
    <AppContext.Provider
      value={{
        route,
        navigate,
        navigateToPricePrediction,
        user,
        authReady,
        profile,
        isAdmin,
        theme,
        toggleTheme,
        language,
        setLanguage,
        t,
        selectedDistrict,
        setSelectedDistrict,
        activeProduct,
        setActiveProduct,
        activeHorizonDays,
        setActiveHorizonDays,
        activeFiltersSummary,
        setActiveFiltersSummary,
        marketDataVersion,
        notifyMarketDataChanged,
        toasts,
        showToast,
        dismissToast,
        logout,
        refreshProfile,
        resendVerification,
        checkVerificationStatus,
        pendingSignupMeta,
        setPendingSignupMeta,
        assistantOpen,
        setAssistantOpen,
        assistantMinimized,
        setAssistantMinimized,
        chatSessions,
        activeChatSessionId,
        chatMessages,
        chatSending,
        chatError,
        lastPromptText,
        sendChatMessage,
        retryLastChatMessage,
        startNewChatSession,
        selectChatSession,
        deleteChatSessionById,
        clearActiveChat,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
