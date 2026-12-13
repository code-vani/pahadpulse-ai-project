import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { ArrowLeft, Eye, EyeOff, Lock, Mail, MapPin, User as UserIcon } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { UserRole } from '../lib/firestoreService';
import { UTTARAKHAND_DISTRICTS } from '../data/uttarakhandData';
import { useApp } from '../contexts/AppContext';
import { ResilientImage } from '../lib/assets';
import { getDistrictDisplayName, LanguageCode } from '../lib/i18n';

function mapAuthError(err: unknown, language: LanguageCode): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
    return language === 'hi'
      ? 'अमान्य ईमेल या पासवर्ड। कृपया अपना विवरण जांचें और पुनः प्रयास करें।'
      : 'Invalid email or password. Please verify your credentials and try again.';
  }
  if (msg.includes('auth/user-not-found')) {
    return language === 'hi'
      ? 'इस ईमेल पते से कोई खाता नहीं मिला।'
      : 'No account found with this email address.';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return language === 'hi'
      ? 'इस ईमेल से पहले ही एक खाता मौजूद है। कृपया साइन इन करें।'
      : 'An account with this email already exists. Try signing in instead.';
  }
  if (msg.includes('auth/weak-password')) {
    return language === 'hi'
      ? 'कृपया कम से कम 6 अक्षरों वाला मजबूत पासवर्ड चुनें।'
      : 'Please choose a stronger password with at least 6 characters.';
  }
  if (msg.includes('auth/operation-not-allowed')) {
    return language === 'hi'
      ? 'इस प्रोजेक्ट के Firebase Console में ईमेल/पासवर्ड साइन-इन अभी सक्षम नहीं है। नीचे Google साइन-इन का उपयोग करें या Authentication > Sign-in method में Email/Password सक्षम करें।'
      : 'Email/Password sign-in is not yet enabled in the Firebase Console for this project. Use Google Sign-In below or enable Email/Password under Authentication > Sign-in method.';
  }
  if (msg.includes('auth/unauthorized-domain')) {
    return language === 'hi'
      ? 'यह ऐप डोमेन Firebase Authentication > Settings > Authorized domains में जोड़ा नहीं गया है।'
      : 'This app domain is not yet added under Firebase Authentication > Settings > Authorized domains.';
  }
  if (msg.includes('auth/popup-blocked')) {
    return language === 'hi'
      ? 'ब्राउज़र ने Google साइन-इन पॉपअप ब्लॉक कर दिया। कृपया पॉपअप की अनुमति दें और पुनः प्रयास करें।'
      : 'Browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
  }
  if (msg.includes('auth/invalid-email')) {
    return language === 'hi'
      ? 'कृपया एक मान्य ईमेल पता दर्ज करें।'
      : 'Please enter a valid email address.';
  }
  if (msg.includes('auth/too-many-requests')) {
    return language === 'hi'
      ? 'बहुत अधिक प्रयास किए गए हैं। कृपया कुछ देर प्रतीक्षा करके पुनः प्रयास करें।'
      : 'Too many attempts. Please wait a moment and try again.';
  }
  if (msg.includes('auth/popup-closed-by-user')) {
    return language === 'hi'
      ? 'Google साइन-इन पॉपअप पूरा होने से पहले बंद कर दिया गया।'
      : 'Google sign-in popup was closed before completing.';
  }
  return msg;
}

export const AuthPages: React.FC<{ mode: 'login' | 'signup' | 'forgot-password' }> = ({ mode }) => {
  const { navigate, showToast, setPendingSignupMeta, language, setLanguage, t } = useApp();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>('farmer');
  const [district, setDistrict] = useState('Nainital');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      setPendingSignupMeta({
        fullName: fullName.trim() || 'Himalayan User',
        role,
        district,
      });
      await signInWithPopup(auth, googleProvider);
      showToast(language === 'hi' ? 'Google के साथ साइन इन सफल रहा।' : 'Signed in with Google.', 'success');
      navigate('overview');
    } catch (err) {
      setError(mapAuthError(err, language));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError(language === 'hi' ? 'कृपया एक मान्य ईमेल पता दर्ज करें।' : 'Please enter a valid email address.');
      return;
    }

    if (mode === 'forgot-password') {
      setLoading(true);
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        setResetSent(true);
        showToast(
          language === 'hi'
            ? 'पासवर्ड रीसेट लिंक आपके ईमेल पर भेज दिया गया है।'
            : 'Password reset link sent to your email.',
          'success'
        );
      } catch (err) {
        setError(mapAuthError(err, language));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (password.length < 6) {
      setError(
        language === 'hi' ? 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।' : 'Password must be at least 6 characters.'
      );
      return;
    }

    if (mode === 'signup' && !fullName.trim()) {
      setError(language === 'hi' ? 'कृपया अपना पूरा नाम दर्ज करें।' : 'Please enter your full name.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        setPendingSignupMeta({ fullName: fullName.trim(), role, district });
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, { displayName: fullName.trim() });
        await sendEmailVerification(cred.user);
        showToast(
          language === 'hi'
            ? 'खाता बन गया। क्लाउड सिंक शुरू करने के लिए कृपया भेजा गया सत्यापन ईमेल सत्यापित करें।'
            : 'Account created. Verification email sent—please verify to unlock cloud sync.',
          'success'
        );
        navigate('overview');
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
        showToast(
          language === 'hi' ? 'पहाड़पल्स एआई में पुनः स्वागत है।' : 'Welcome back to PahadPulse AI.',
          'success'
        );
        navigate('overview');
      }
    } catch (err) {
      setError(mapAuthError(err, language));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F7F5ED] dark:bg-[#101714]">
      {/* Left Visual Column */}
      <div className="hidden lg:block lg:col-span-6 relative overflow-hidden">
        <ResilientImage
          imageKey={mode === 'signup' ? 'apples' : 'chopta'}
          alt="Terraced Himalayan orchards and forest lodges in Uttarakhand"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#101714]/90 via-[#173F35]/50 to-[#101714]/30 flex flex-col justify-between p-12 text-[#F7F5ED]">
          <button
            type="button"
            onClick={() => navigate('landing')}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#F7F5ED]/90 hover:text-white transition-colors w-fit cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {t.auth.backToBrand}
          </button>

          <div className="max-w-md space-y-4">
            <p className="text-sm font-medium text-[#C5A66A]">{t.auth.heroTag}</p>
            <h2 className="font-editorial text-3xl leading-snug text-[#F7F5ED]">{t.auth.heroHeadline}</h2>
            <p className="text-sm text-[#F7F5ED]/80 leading-relaxed">{t.auth.heroSubtext}</p>
          </div>
        </div>
      </div>

      {/* Right Form Column */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => navigate('landing')}
              className="lg:hidden inline-flex items-center gap-2 text-sm font-medium text-[#173F35] dark:text-[#A8B99A] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              {t.auth.home}
            </button>
            <span className="lg:hidden font-display font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.brand}</span>
            <button
              type="button"
              data-testid="auth-language-toggle"
              onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
              className="ml-auto px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#17211D] border border-[#252C29]/15 dark:border-white/15 text-xs font-semibold hover:bg-[#EFEEE4] dark:hover:bg-[#1E2B26] cursor-pointer whitespace-nowrap"
            >
              {language === 'en' ? 'EN / हिं' : 'हिं / EN'}
            </button>
          </div>

          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#173F35] dark:text-[#F7F5ED]">
              {mode === 'login' ? t.auth.loginTitle : mode === 'signup' ? t.auth.signupTitle : t.auth.resetTitle}
            </h1>
            <p className="text-sm text-[#252C29]/70 dark:text-[#F2EFE5]/70 mt-1.5">
              {mode === 'login' ? t.auth.loginSub : mode === 'signup' ? t.auth.signupSub : t.auth.resetSub}
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 text-sm text-red-800 dark:text-red-200">
              {error}
            </div>
          )}

          {resetSent && mode === 'forgot-password' && (
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 text-sm text-emerald-900 dark:text-emerald-200">
              {t.auth.resetSentMsg} <strong>{email}</strong>. {t.auth.resetSentSuffix}
            </div>
          )}

          {mode !== 'forgot-password' && (
            <>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl bg-white dark:bg-[#17211D] border border-[#252C29]/15 dark:border-white/15 text-sm font-medium text-[#252C29] dark:text-[#F7F5ED] hover:bg-[#EFEEE4] dark:hover:bg-[#1E2B26] transition-colors cursor-pointer disabled:opacity-60"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                {t.auth.continueGoogle}
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#252C29]/12 dark:border-white/12" />
                <span className="shrink-0 mx-3 text-xs text-[#252C29]/55 dark:text-[#F2EFE5]/55">
                  {t.auth.orWithEmail}
                </span>
                <div className="flex-grow border-t border-[#252C29]/12 dark:border-white/12" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#252C29]/80 dark:text-[#F2EFE5]/80 mb-1.5">
                    {t.auth.fullName}
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-[#252C29]/45 dark:text-[#F2EFE5]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={t.auth.fullNamePlaceholder}
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-[#17211D] border border-[#252C29]/15 dark:border-white/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#285B48]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#252C29]/80 dark:text-[#F2EFE5]/80 mb-1.5">
                      {t.auth.primaryRole}
                    </label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-[#17211D] border border-[#252C29]/15 dark:border-white/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#285B48]"
                    >
                      <option value="farmer">{t.roles.farmer}</option>
                      <option value="business">{t.roles.business}</option>
                      <option value="researcher">{t.roles.researcher}</option>
                      <option value="general">{t.roles.general}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#252C29]/80 dark:text-[#F2EFE5]/80 mb-1.5">
                      {t.auth.district}
                    </label>
                    <div className="relative">
                      <MapPin className="w-3.5 h-3.5 text-[#252C29]/45 dark:text-[#F2EFE5]/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        value={district}
                        onChange={(e) => setDistrict(e.target.value)}
                        className="w-full pl-8 pr-2 py-2.5 rounded-xl bg-white dark:bg-[#17211D] border border-[#252C29]/15 dark:border-white/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#285B48]"
                      >
                        {UTTARAKHAND_DISTRICTS.map((d) => (
                          <option key={d.name} value={d.name}>
                            {getDistrictDisplayName(d.name, language)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[#252C29]/80 dark:text-[#F2EFE5]/80 mb-1.5">
                {t.auth.emailAddress}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#252C29]/45 dark:text-[#F2EFE5]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-[#17211D] border border-[#252C29]/15 dark:border-white/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#285B48]"
                />
              </div>
            </div>

            {mode !== 'forgot-password' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-[#252C29]/80 dark:text-[#F2EFE5]/80">
                    {t.auth.password}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => navigate('forgot-password')}
                      className="text-xs font-medium text-[#285B48] dark:text-[#C5A66A] hover:underline cursor-pointer"
                    >
                      {t.auth.forgotPassword}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#252C29]/45 dark:text-[#F2EFE5]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.auth.passwordPlaceholder}
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white dark:bg-[#17211D] border border-[#252C29]/15 dark:border-white/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#285B48]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#252C29]/50 dark:text-[#F2EFE5]/50 hover:text-[#173F35] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-5 rounded-xl bg-[#173F35] text-[#F7F5ED] text-sm font-semibold hover:bg-[#285B48] transition-colors cursor-pointer disabled:opacity-60"
            >
              {loading
                ? t.auth.pleaseWait
                : mode === 'login'
                ? t.auth.signInBtn
                : mode === 'signup'
                ? t.auth.createAccountBtn
                : t.auth.sendResetBtn}
            </button>
          </form>

          <div className="text-center text-sm text-[#252C29]/70 dark:text-[#F2EFE5]/70">
            {mode === 'login' ? (
              <>
                {t.auth.newUserPrompt}{' '}
                <button
                  type="button"
                  onClick={() => navigate('signup')}
                  className="font-semibold text-[#173F35] dark:text-[#C5A66A] hover:underline cursor-pointer"
                >
                  {t.auth.createAccountLink}
                </button>
              </>
            ) : (
              <>
                {t.auth.alreadyRegistered}{' '}
                <button
                  type="button"
                  onClick={() => navigate('login')}
                  className="font-semibold text-[#173F35] dark:text-[#C5A66A] hover:underline cursor-pointer"
                >
                  {t.auth.signInLink}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
