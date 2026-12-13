import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  ChevronDown,
  Compass,
  Leaf,
  MapPin,
  Menu,
  Moon,
  Sprout,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ResilientImage } from '../lib/assets';
import { REGIONAL_PRODUCTS, TOURISM_DESTINATIONS, UTTARAKHAND_DISTRICTS } from '../data/uttarakhandData';
import { formatCurrency, getProductDisplayName, LanguageCode } from '../lib/i18n';

const FAQS_BY_LANG: Record<LanguageCode, { q: string; a: string }[]> = {
  en: [
    {
      q: 'Are the machine learning forecasts real or AI-text guesses?',
      a: 'PahadPulse AI 2.0 separates ML inference from language explanation. The FastAPI ML service runs XGBoost, Random Forest, Prophet, and Isolation Forest pipelines, while Gemini explains retrieved numerical forecasts rather than inventing predictions.',
    },
    {
      q: 'How do I know if I am viewing sample development data or live feeds?',
      a: 'Every chart and prediction banner explicitly labels its active engine mode (FastAPI ML Service vs. Sample Statistical Baseline) and distinguishes live Open-Meteo weather from curated regional benchmarks.',
    },
    {
      q: 'What makes Plant-Based and Sustainable Tourism central to this platform?',
      a: 'Uttarakhand eco-stays, retreats, and rural homestays drive localized demand for mountain millets, buransh nectar, forest honey, and heirloom rajma. Connecting tourism seasonality directly to orchard supply benefits both growers and hosts.',
    },
    {
      q: 'Can farmers, researchers, and administrators use different workflows?',
      a: 'Yes. Accounts support role-aware dashboards for Farmers/Producers, Business Owners, Researchers/Analysts, General Users, and verified Administrators with strict Firestore data isolation.',
    },
  ],
  hi: [
    {
      q: 'क्या मशीन लर्निंग पूर्वानुमान वास्तविक हैं या केवल एआई टेक्स्ट अनुमान?',
      a: 'पहाड़पल्स एआई 2.0 में ML अनुमान और भाषा व्याख्या को अलग रखा गया है। FastAPI ML सेवा XGBoost, Random Forest, Prophet और Isolation Forest पाइपलाइन चलाती है, जबकि Gemini आंकड़े गढ़े बिना वास्तविक डेटा की व्याख्या करता है।',
    },
    {
      q: 'मुझे कैसे पता चलेगा कि मैं नमूना डेटा देख रहा हूँ या लाइव फ़ीड?',
      a: 'प्रत्येक चार्ट और पूर्वानुमान बैनर स्पष्ट रूप से सक्रिय इंजन मोड (FastAPI ML सेवा बनाम नमूना सांख्यिकीय आधार रेखा) दिखाता है और लाइव Open-Meteo मौसम को क्यूरेटेड मानकों से अलग रखता है।',
    },
    {
      q: 'इस प्लेटफ़ॉर्म में पादप-आधारित और सतत पर्यटन क्यों प्रमुख है?',
      a: 'उत्तराखंड के इको-स्टे, वेलनेस रिट्रीट और ग्रामीण होमस्टे में पहाड़ी मंडुआ, बुरांश रस, जंगली शहद और पहाड़ी राजमा की स्थानीय मांग लगातार बढ़ती है। पर्यटन सीज़न को सीधे उत्पादकों से जोड़ने से दोनों को लाभ मिलता है।',
    },
    {
      q: 'क्या किसान, शोधकर्ता और प्रशासक अलग-अलग कार्यक्षेत्र उपयोग कर सकते हैं?',
      a: 'हाँ। प्रत्येक खाता किसान/उत्पादक, व्यवसाय स्वामी, शोधकर्ता/विश्लेषक, सामान्य उपयोगकर्ता और सत्यापित प्रशासक की भूमिका के अनुसार सुरक्षित Firestore डेटा अलगाव के साथ काम करता है।',
    },
  ],
};

const PERSPECTIVES_BY_LANG: Record<LanguageCode, { name: string; role: string; quote: string; label: string }[]> = {
  en: [
    {
      name: 'Devendra Singh Bisht',
      role: 'Apple Grower Collective, Harsil (Uttarkashi)',
      quote:
        'Comparing Haldwani and Niranjanpur mandi spreads ahead of October harvest helps us time cold-storage dispatch rather than selling at peak local glut.',
      label: 'Sample Illustrative Scenario',
    },
    {
      name: 'Meera Joshi',
      role: 'Eco-Homestay Host, Kasar Devi (Almora)',
      quote:
        'Pairing seasonal plant-based Kumaoni menus with direct sourcing of mandua and mountain turmeric cuts middleman transport while enriching guest experiences.',
      label: 'Sample Illustrative Scenario',
    },
    {
      name: 'Dr. Anirudh Negi',
      role: 'Horticulture Supply Researcher, Dehradun',
      quote:
        'Having transparent MAE/RMSE metrics alongside Open-Meteo microclimate indicators lets analysts audit model behavior before advising cooperatives.',
      label: 'Sample Illustrative Scenario',
    },
  ],
  hi: [
    {
      name: 'देवेंद्र सिंह बिष्ट',
      role: 'सेब उत्पादक समूह, हर्षिल (उत्तरकाशी)',
      quote:
        'अक्टूबर की कटाई से पहले हल्द्वानी और निरंजनपुर मंडी के अंतर की तुलना करने से हमें कोल्ड-स्टोरेज और बिक्री का सही समय चुनने में मदद मिलती है।',
      label: 'नमूना क्षेत्रीय परिदृश्य',
    },
    {
      name: 'मीरा जोशी',
      role: 'इको-होमस्टे संचालक, कसार देवी (अल्मोड़ा)',
      quote:
        'मौसमी पादप-आधारित कुमाऊंनी मेनू के लिए किसानों से सीधे मंडुआ और पहाड़ी हल्दी लेने से बिचौलियों की लागत घटती है और अतिथियों को प्रामाणिक स्वाद मिलता है।',
      label: 'नमूना क्षेत्रीय परिदृश्य',
    },
    {
      name: 'डॉ. अनिरुद्ध नेगी',
      role: 'बागवानी आपूर्ति शोधकर्ता, देहरादून',
      quote:
        'Open-Meteo मौसम संकेतकों के साथ पारदर्शी MAE/RMSE मेट्रिक्स होने से शोधकर्ता सहकारी समितियों को सलाह देने से पहले मॉडल का सटीक मूल्यांकन कर सकते हैं।',
      label: 'नमूना क्षेत्रीय परिदृश्य',
    },
  ],
};

const FEATURES_BY_LANG: Record<
  LanguageCode,
  { icon: React.ComponentType<{ className?: string }>; title: string; desc: string }[]
> = {
  en: [
    {
      icon: TrendingUp,
      title: '5-Model ML Suite',
      desc: 'Python FastAPI service running XGBoost, Random Forest, Prophet, and Isolation Forest with MAE/RMSE/R² tracking.',
    },
    {
      icon: Compass,
      title: 'Interactive Uttarakhand Map',
      desc: 'Explore all 12 districts on a live Leaflet map with demand layers, weather metrics, and eco-tourism hotspots.',
    },
    {
      icon: Sprout,
      title: 'Grounded Gemini Assistant',
      desc: 'Ask questions in English or Hindi—Gemini explains retrieved ML forecasts and weather without fabricating figures.',
    },
    {
      icon: BarChart3,
      title: 'Multi-District Comparison',
      desc: 'Compare mandi prices, seasonal swings, and AI comparison summaries across Garhwal and Kumaon markets.',
    },
    {
      icon: Leaf,
      title: 'Profit & Break-Even Planner',
      desc: 'Automatically sync observed mandi prices and AI forecasts to compute break-even rates and margins in Firestore.',
    },
    {
      icon: MapPin,
      title: 'PDF Reports & Smart Alerts',
      desc: 'Export structured analytical PDF briefs and receive alerts on weather shifts, anomalies, and selling windows.',
    },
  ],
  hi: [
    {
      icon: TrendingUp,
      title: '5-मॉडल ML पाइपलाइन',
      desc: 'XGBoost, Random Forest, Prophet और Isolation Forest चलाने वाली Python FastAPI सेवा, सत्यापित MAE/RMSE/R² सहित।',
    },
    {
      icon: Compass,
      title: 'इंटरैक्टिव उत्तराखंड मानचित्र',
      desc: 'मांग स्तर, लाइव मौसम और इको-पर्यटन स्थलों के साथ सभी 12 जिलों को Leaflet मानचित्र पर देखें।',
    },
    {
      icon: Sprout,
      title: 'प्रमाणित Gemini एआई सहायक',
      desc: 'हिंदी, अंग्रेज़ी या हिंग्लिश में पूछें — Gemini बिना आंकड़े गढ़े लाइव मौसम और ML अनुमान समझाता है।',
    },
    {
      icon: BarChart3,
      title: 'बहु-जिला मंडी तुलना',
      desc: 'गढ़वाल और कुमाऊं मंडियों में मूल्य अंतर, मौसमी बदलाव और एआई तुलना सारांश देखें।',
    },
    {
      icon: Leaf,
      title: 'लाभ एवं ब्रेक-ईवन योजनाकार',
      desc: 'नवीनतम मंडी मूल्य और AI पूर्वानुमान स्वचालित लाकर कुल निवेश, ब्रेक-ईवन मूल्य और लाभ की गणना करें।',
    },
    {
      icon: MapPin,
      title: 'पीडीएफ रिपोर्ट और स्मार्ट अलर्ट',
      desc: 'विश्लेषणात्मक पीडीएफ रिपोर्ट डाउनलोड करें और मौसम, विसंगति तथा बिक्री समय के अलर्ट पाएं।',
    },
  ],
};

export const LandingPage: React.FC = () => {
  const { navigate, user, theme, toggleTheme, language, setLanguage, t } = useApp();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handlePrimaryCta = () => {
    navigate(user ? 'overview' : 'signup');
  };

  const faqs = FAQS_BY_LANG[language];
  const perspectives = PERSPECTIVES_BY_LANG[language];
  const features = FEATURES_BY_LANG[language];

  return (
    <div className="min-h-screen bg-[#F7F5ED] text-[#252C29] dark:bg-[#101714] dark:text-[#F2EFE5]">
      {/* Sticky Top Navigation Bar */}
      <header
        className={`sticky top-0 z-40 transition-colors duration-200 ${
          scrolled
            ? 'bg-[#F7F5ED]/95 dark:bg-[#101714]/95 backdrop-blur-md border-b border-[#252C29]/10 dark:border-white/10'
            : 'bg-[#F7F5ED]/85 dark:bg-[#101714]/85 backdrop-blur-sm'
        }`}
      >
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <a
            href="#home"
            className="font-display text-lg font-bold tracking-tight text-[#173F35] dark:text-[#F7F5ED] whitespace-nowrap shrink-0"
          >
            {t.brand}
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#252C29]/80 dark:text-[#F2EFE5]/80">
            <a href="#home" className="hover:text-[#173F35] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t.landing.navHome}
            </a>
            <a href="#markets" className="hover:text-[#173F35] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t.landing.navMarkets}
            </a>
            <a href="#tourism" className="hover:text-[#173F35] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t.landing.navTourism}
            </a>
            <a href="#features" className="hover:text-[#173F35] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t.landing.navFeatures}
            </a>
            <a href="#about" className="hover:text-[#173F35] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t.landing.navAbout}
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-3 shrink-0">
            <button
              type="button"
              data-testid="landing-language-toggle"
              onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#17211D] border border-[#252C29]/15 dark:border-white/15 text-xs font-semibold hover:bg-[#EFEEE4] dark:hover:bg-[#1E2B26] cursor-pointer whitespace-nowrap"
            >
              {language === 'en' ? 'EN / हिं' : 'हिं / EN'}
            </button>
            {!user && (
              <button
                type="button"
                onClick={() => navigate('login')}
                className="text-sm font-medium text-[#173F35] dark:text-[#A8B99A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.landing.login}
              </button>
            )}
            <button
              type="button"
              onClick={handlePrimaryCta}
              className="px-4 py-2 rounded-lg bg-[#173F35] text-[#F7F5ED] text-sm font-semibold hover:bg-[#285B48] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user ? t.landing.openDashboard : t.landing.getStarted}
            </button>
          </div>

          <div className="flex items-center gap-2 md:hidden">
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#17211D] border border-[#252C29]/15 dark:border-white/15 text-xs font-semibold cursor-pointer"
            >
              {language === 'en' ? 'EN / हिं' : 'हिं / EN'}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={t.shell.openNav}
              className="p-2 rounded-lg text-[#173F35] dark:text-[#F7F5ED] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#252C29]/10 dark:border-white/10 bg-[#F7F5ED] dark:bg-[#101714] px-6 py-4 space-y-3">
            <a href="#home" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium py-1">
              {t.landing.navHome}
            </a>
            <a href="#markets" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium py-1">
              {t.landing.navMarkets}
            </a>
            <a href="#tourism" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium py-1">
              {t.landing.navTourism}
            </a>
            <a href="#features" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium py-1">
              {t.landing.navFeatures}
            </a>
            <a href="#about" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium py-1">
              {t.landing.navAbout}
            </a>
            <div className="pt-2 flex items-center gap-3">
              {!user && (
                <button
                  type="button"
                  onClick={() => navigate('login')}
                  className="px-4 py-2 rounded-lg border border-[#173F35]/25 text-sm font-medium cursor-pointer"
                >
                  {t.landing.login}
                </button>
              )}
              <button
                type="button"
                onClick={handlePrimaryCta}
                className="px-4 py-2 rounded-lg bg-[#173F35] text-[#F7F5ED] text-sm font-semibold cursor-pointer"
              >
                {user ? t.landing.openDashboard : t.landing.getStarted}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section id="home" className="relative overflow-hidden">
        <div className="relative min-h-[580px] lg:min-h-[640px] flex items-center">
          <div className="absolute inset-0">
            <ResilientImage
              imageKey="hero"
              alt="Terraced Himalayan farms and deodar forests across Uttarakhand at dawn"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#101714]/92 via-[#173F35]/78 to-[#101714]/45" />
          </div>

          <div className="relative max-w-7xl mx-auto px-6 py-16 lg:py-20 w-full grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 text-[#F7F5ED] space-y-6">
              <p className="text-sm font-medium text-[#C5A66A]">{t.landing.heroBadge}</p>
              <h1
                className="font-display font-bold tracking-tight leading-[1.1] text-[#F7F5ED]"
                style={{ fontSize: 'clamp(2.15rem, 4vw, 3.6rem)', textWrap: 'balance' }}
              >
                {t.landing.heroTitle}
              </h1>
              <p className="text-base sm:text-lg text-[#F7F5ED]/88 leading-relaxed max-w-2xl">
                {t.landing.heroSubtitle}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => navigate(user ? 'overview' : 'login')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C5A66A] text-[#101714] text-sm font-bold hover:bg-[#d3b67d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.landing.exploreIntelligence}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#features"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl border border-[#F7F5ED]/35 text-[#F7F5ED] text-sm font-medium hover:bg-[#F7F5ED]/10 transition-colors whitespace-nowrap shrink-0"
                >
                  {t.landing.discoverFeatures}
                </a>
              </div>
            </div>

            {/* Clean Dashboard Preview Panel */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-[#17211D]/92 border border-white/15 p-6 text-[#F7F5ED] space-y-5">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div>
                    <p className="text-xs text-[#A8B99A]">{t.landing.snapshotTitle}</p>
                    <p className="text-sm font-semibold">{t.landing.snapshotSubtitle}</p>
                  </div>
                  <span className="text-xs text-[#C5A66A]">{t.landing.sampleBenchmark}</span>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                    <p className="text-xs text-[#F7F5ED]/70">{getProductDisplayName('Himalayan Apple', language)}</p>
                    <p className="text-xl font-bold tabular-nums mt-1">
                      {formatCurrency(115, language, 0)} / {t.common.kgUnit}
                    </p>
                    <p className="text-xs text-[#A8B99A] mt-1">{t.landing.peakAugOct}</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                    <p className="text-xs text-[#F7F5ED]/70">{getProductDisplayName('Raw Forest Honey', language)}</p>
                    <p className="text-xl font-bold tabular-nums mt-1">
                      {formatCurrency(540, language, 0)} / {t.common.kgUnit}
                    </p>
                    <p className="text-xs text-[#C5A66A] mt-1">{t.landing.ecoStayDemandHigh}</p>
                  </div>
                </div>

                <div className="space-y-2 text-xs text-[#F7F5ED]/80">
                  <div className="flex justify-between py-1.5 border-b border-white/10">
                    <span>{t.landing.activePipelines}</span>
                    <span className="tabular-nums font-semibold">{t.landing.fiveMlModels}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-white/10">
                    <span>{t.landing.weatherGroundingSource}</span>
                    <span className="font-semibold">{t.landing.openMeteoLive}</span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span>{t.landing.conversationalAdvisory}</span>
                    <span className="font-semibold">{t.landing.geminiGroundedRag}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Benchmark Strip */}
        <div className="bg-[#EFEEE4] dark:bg-[#17211D] border-y border-[#252C29]/10 dark:border-white/10">
          <div className="max-w-7xl mx-auto px-6 py-6 grid grid-cols-2 md:grid-cols-4 gap-6">
            <div>
              <p className="text-2xl font-bold tabular-nums text-[#173F35] dark:text-[#F7F5ED]">
                {UTTARAKHAND_DISTRICTS.length}
              </p>
              <p className="text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70 mt-0.5">{t.landing.statDistricts}</p>
            </div>
            <div>
              <p className="text-2xl font-bold tabular-nums text-[#173F35] dark:text-[#F7F5ED]">
                {REGIONAL_PRODUCTS.length}
              </p>
              <p className="text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70 mt-0.5">{t.landing.statCommodities}</p>
            </div>
            <div>
              <p className="text-2xl font-bold tabular-nums text-[#173F35] dark:text-[#F7F5ED]">
                {TOURISM_DESTINATIONS.length}
              </p>
              <p className="text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70 mt-0.5">{t.landing.statHubs}</p>
            </div>
            <div>
              <p className="text-2xl font-bold tabular-nums text-[#173F35] dark:text-[#F7F5ED]">
                {t.landing.statModels}
              </p>
              <p className="text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70 mt-0.5">{t.landing.statModelsDesc}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Agricultural Market Intelligence */}
      <section id="markets" className="max-w-7xl mx-auto px-6 py-20 space-y-12">
        <div className="max-w-2xl space-y-3">
          <p className="text-sm font-medium text-[#285B48] dark:text-[#A8B99A]">{t.landing.sec1Eyebrow}</p>
          <h2 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#173F35] dark:text-[#F7F5ED]">
            {t.landing.sec1Title}
          </h2>
          <p className="text-base text-[#252C29]/75 dark:text-[#F2EFE5]/75 leading-relaxed">{t.landing.sec1Desc}</p>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 rounded-2xl overflow-hidden bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 flex flex-col">
            <div className="h-64 sm:h-72 overflow-hidden">
              <ResilientImage
                imageKey="apples"
                alt="High-altitude organic apple orchard in Harsil Uttarakhand"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <p className="text-xs text-[#252C29]/60 dark:text-[#F2EFE5]/60">{t.landing.card1Meta}</p>
                <h3 className="text-xl font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.landing.card1Title}</h3>
                <p className="text-sm text-[#252C29]/75 dark:text-[#F2EFE5]/75 leading-relaxed">{t.landing.card1Desc}</p>
              </div>
              <button
                type="button"
                onClick={handlePrimaryCta}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#173F35] dark:text-[#C5A66A] hover:underline w-fit cursor-pointer"
              >
                {t.landing.card1Cta}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl overflow-hidden bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 flex flex-col">
            <div className="h-64 sm:h-72 overflow-hidden">
              <ResilientImage
                imageKey="honey"
                alt="Raw Himalayan forest honey, red mountain rice, and Kumaoni turmeric"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <p className="text-xs text-[#252C29]/60 dark:text-[#F2EFE5]/60">{t.landing.card2Meta}</p>
                <h3 className="text-xl font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.landing.card2Title}</h3>
                <p className="text-sm text-[#252C29]/75 dark:text-[#F2EFE5]/75 leading-relaxed">{t.landing.card2Desc}</p>
              </div>
              <button
                type="button"
                onClick={handlePrimaryCta}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#173F35] dark:text-[#C5A66A] hover:underline w-fit cursor-pointer"
              >
                {t.landing.card2Cta}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Tourism & Plant-Based Sustainable Tourism */}
      <section id="tourism" className="bg-[#EFEEE4] dark:bg-[#17211D]/60 border-y border-[#252C29]/10 dark:border-white/10 py-20">
        <div className="max-w-7xl mx-auto px-6 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <p className="text-sm font-medium text-[#285B48] dark:text-[#A8B99A]">{t.landing.sec2Eyebrow}</p>
              <h2 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#173F35] dark:text-[#F7F5ED]">
                {t.landing.sec2Title}
              </h2>
              <p className="text-base text-[#252C29]/75 dark:text-[#F2EFE5]/75 leading-relaxed">{t.landing.sec2Desc}</p>
            </div>
            <button
              type="button"
              onClick={handlePrimaryCta}
              className="px-5 py-2.5 rounded-xl bg-[#173F35] text-[#F7F5ED] text-sm font-semibold hover:bg-[#285B48] transition-colors whitespace-nowrap shrink-0 w-fit cursor-pointer"
            >
              {t.landing.sec2Cta}
            </button>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="rounded-2xl overflow-hidden bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
              <div className="h-52 overflow-hidden">
                <ResilientImage imageKey="chopta" alt="Eco-lodge overlooking Chopta valley" className="w-full h-full object-cover" />
              </div>
              <div className="p-6 space-y-2">
                <p className="text-xs text-[#252C29]/60 dark:text-[#F2EFE5]/60">{t.landing.tour1Loc}</p>
                <h3 className="text-lg font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.landing.tour1Title}</h3>
                <p className="text-sm text-[#252C29]/75 dark:text-[#F2EFE5]/75">{t.landing.tour1Desc}</p>
              </div>
            </div>

            <div className="rounded-2xl overflow-hidden bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
              <div className="h-52 overflow-hidden">
                <ResilientImage imageKey="cuisine" alt="Traditional plant-based Uttarakhand meal" className="w-full h-full object-cover" />
              </div>
              <div className="p-6 space-y-2">
                <p className="text-xs text-[#252C29]/60 dark:text-[#F2EFE5]/60">{t.landing.tour2Loc}</p>
                <h3 className="text-lg font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.landing.tour2Title}</h3>
                <p className="text-sm text-[#252C29]/75 dark:text-[#F2EFE5]/75">{t.landing.tour2Desc}</p>
              </div>
            </div>

            <div className="rounded-2xl overflow-hidden bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
              <div className="h-52 overflow-hidden">
                <ResilientImage imageKey="nainital" alt="Emerald Nainital mountain lake at dawn" className="w-full h-full object-cover" />
              </div>
              <div className="p-6 space-y-2">
                <p className="text-xs text-[#252C29]/60 dark:text-[#F2EFE5]/60">{t.landing.tour3Loc}</p>
                <h3 className="text-lg font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.landing.tour3Title}</h3>
                <p className="text-sm text-[#252C29]/75 dark:text-[#F2EFE5]/75">{t.landing.tour3Desc}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Platform Capabilities */}
      <section id="features" className="max-w-7xl mx-auto px-6 py-20 space-y-12">
        <div className="max-w-2xl space-y-3">
          <p className="text-sm font-medium text-[#285B48] dark:text-[#A8B99A]">{t.landing.sec3Eyebrow}</p>
          <h2 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#173F35] dark:text-[#F7F5ED]">
            {t.landing.sec3Title}
          </h2>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((item) => (
            <div
              key={item.title}
              className="p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-3"
            >
              <item.icon className="w-5 h-5 text-[#285B48] dark:text-[#C5A66A]" />
              <h3 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">{item.title}</h3>
              <p className="text-sm text-[#252C29]/75 dark:text-[#F2EFE5]/75 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Sample Illustrative Perspectives */}
      <section id="about" className="bg-[#EFEEE4] dark:bg-[#17211D]/60 border-y border-[#252C29]/10 dark:border-white/10 py-20">
        <div className="max-w-7xl mx-auto px-6 space-y-10">
          <div className="max-w-2xl space-y-2">
            <p className="text-sm font-medium text-[#285B48] dark:text-[#A8B99A]">{t.landing.sec4Eyebrow}</p>
            <h2 className="font-editorial text-3xl font-semibold text-[#173F35] dark:text-[#F7F5ED]">
              {t.landing.sec4Title}
            </h2>
            <p className="text-sm text-[#252C29]/70 dark:text-[#F2EFE5]/70">{t.landing.sec4Note}</p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {perspectives.map((item) => (
              <div
                key={item.name}
                className="p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <p className="text-xs text-[#285B48] dark:text-[#C5A66A] font-medium">{item.label}</p>
                  <p className="text-sm text-[#252C29]/85 dark:text-[#F2EFE5]/85 leading-relaxed">“{item.quote}”</p>
                </div>
                <div className="pt-3 border-t border-[#252C29]/10 dark:border-white/10">
                  <p className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">{item.name}</p>
                  <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{item.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="max-w-4xl mx-auto px-6 py-20 space-y-8">
        <div className="text-center space-y-2">
          <h2 className="font-editorial text-3xl font-semibold text-[#173F35] dark:text-[#F7F5ED]">
            {t.landing.faqTitle}
          </h2>
          <p className="text-sm text-[#252C29]/70 dark:text-[#F2EFE5]/70">{t.landing.faqSubtitle}</p>
        </div>

        <div className="divide-y divide-[#252C29]/10 dark:divide-white/10 border-y border-[#252C29]/10 dark:border-white/10">
          {faqs.map((faq, idx) => (
            <div key={faq.q} className="py-4">
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                className="w-full flex items-center justify-between gap-4 text-left py-2 cursor-pointer"
              >
                <span className="text-base font-semibold text-[#173F35] dark:text-[#F7F5ED]">{faq.q}</span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`}
                />
              </button>
              {openFaq === idx && (
                <p className="text-sm text-[#252C29]/75 dark:text-[#F2EFE5]/75 pt-2 pb-1 leading-relaxed">{faq.a}</p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-[#173F35] text-[#F7F5ED] py-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="space-y-1.5">
            <p className="font-display text-lg font-bold">{t.brandFull}</p>
            <p className="text-sm text-[#A8B99A]">{t.tagline}</p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {theme === 'dark' ? t.common.lightMode : t.common.darkMode}
            </button>
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium cursor-pointer"
            >
              {language === 'en' ? 'हिन्दी' : 'English'}
            </button>
            <button
              type="button"
              onClick={handlePrimaryCta}
              className="px-4 py-1.5 rounded-lg bg-[#C5A66A] text-[#101714] text-xs font-bold hover:bg-[#d3b67d] cursor-pointer"
            >
              {user ? t.landing.openDashboard : t.landing.getStarted}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
