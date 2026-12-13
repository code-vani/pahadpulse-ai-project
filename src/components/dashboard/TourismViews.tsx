import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, Compass, Leaf, MapPin, RefreshCw, Sprout } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { TOURISM_DESTINATIONS } from '../../data/uttarakhandData';
import { ResilientImage } from '../../lib/assets';
import {
  getCategoryDisplayName,
  getDistrictDisplayName,
  getProductDisplayName,
  LanguageCode,
} from '../../lib/i18n';

function sanitizeReadableError(status: number, rawMessage: string | undefined, language: LanguageCode): string {
  const msg = (rawMessage || '').trim();
  const looksLikeJson = msg.startsWith('{') || msg.includes('"error"') || msg.includes('"status":');
  if (status === 503 || msg.toLowerCase().includes('503') || msg.toLowerCase().includes('unavailable')) {
    return language === 'hi'
      ? 'लाइव Gemini एआई सेवा अभी व्यस्त या अनुपलब्ध है (503)। कृपया पुनः प्रयास करें या नीचे ऑफ़लाइन नमूना सुझाव देखें।'
      : 'Live Gemini AI is temporarily busy or unavailable (503). Please click Retry or explore clearly labeled offline sample suggestions below.';
  }
  if (status === 429 || msg.toLowerCase().includes('429') || msg.toLowerCase().includes('rate limit')) {
    return language === 'hi'
      ? 'Gemini एआई दर सीमा (429) पूरी हो गई है। कृपया कुछ क्षण प्रतीक्षा करें और पुनः प्रयास करें।'
      : 'Gemini AI rate limit reached (429). Please wait briefly and click Retry.';
  }
  if (!looksLikeJson && msg.length > 0 && msg.length < 240) {
    return msg;
  }
  return language === 'hi'
    ? 'लाइव Gemini एआई अभी यह अनुरोध पूरा नहीं कर सका। कृपया पुनः प्रयास करें या ऑफ़लाइन नमूना सुझाव देखें।'
    : 'Live Gemini AI could not complete this request right now. Please retry or view offline sample suggestions.';
}

function buildOfflineTourismFallback(destinationLabel: string, language: LanguageCode): string {
  const target = TOURISM_DESTINATIONS.find((d) => d.name === destinationLabel);
  if (language === 'hi') {
    if (target) {
      const prods = target.localProductsInDemand
        .slice(0, 2)
        .map((p) => getProductDisplayName(p, 'hi'))
        .join(' और ');
      const distHi = getDistrictDisplayName(target.district, 'hi');
      return [
        `1. फार्म-से-होमस्टे मौसमी टोकरी (${target.name}, ${distHi}): प्रमुख पर्यटन सीज़न (${target.peakSeasons.join(', ')}) से पहले स्थानीय ${prods} उत्पादकों को सत्यापित इको-स्टे से सीधे जोड़ें।`,
        `2. पादप-आधारित पहाड़ी स्वाद मेनू: मंडुआ रोटी, झंगोरा और बुरांश रस जैसे पारंपरिक शाकाहारी/वीगन भोजन को फार्म भ्रमण के साथ परोसें।`,
        `3. शून्य-प्लास्टिक हर्बल एवं शहद पैक: ${distHi} में बने पुनः भरने योग्य हर्बल चाय और वन शहद के सैंपल पैक अतिथियों को उपलब्ध कराएं।`,
      ].join('\n\n');
    }
    return [
      '1. बगीचे-से-होमस्टे सीधी आपूर्ति (अल्मोड़ा और नैनीताल): छोटे पहाड़ी सेब, काफल और जंगली शहद उत्पादकों को सामुदायिक इको-स्टे से जोड़ें।',
      '2. पादप-आधारित कुमाऊंनी और गढ़वाली वेलनेस भोजन (ऋषिकेश और मसूरी): जैविक मंडुआ, भट की दाल और बिच्छू बूटी (नेट्टल) चाय को इको-रिट्रीट मेनू में शामिल करें।',
      '3. निर्देशित कृषि-पर्यटन एवं वनस्पति भ्रमण: स्थानीय महिला स्वयं सहायता समूहों के नेतृत्व में शून्य-अपशिष्ट फसल चखने की कार्यशालाएं आयोजित करें।',
    ].join('\n\n');
  }

  if (target) {
    return [
      `1. Farm-to-Homestay Seasonal Basket (${target.name}, ${target.district}): Partner local ${target.localProductsInDemand.slice(0, 2).join(' and ')} growers directly with verified eco-stays ahead of ${target.peakSeasons.join(' & ')} peaks.`,
      `2. Plant-Based Mountain Tasting Menu: Pair curated Pahadi vegan/vegetarian meals (Mandua flatbreads, Jhangora, Buransh nectar) with guided farm walks.`,
      `3. Zero-Plastic Trail Refill & Herbal Kits: Offer refillable botanical tea and wild honey tasting packs sourced within ${target.district}.`,
    ].join('\n\n');
  }
  return [
    '1. Orchard-to-Homestay Direct Supply (Almora & Nainital): Connect small-scale Himalayan Apple, Kafal, and Raw Forest Honey producers directly with community eco-stays.',
    '2. Plant-Based Kumaoni & Garhwali Wellness Dining (Rishikesh & Mussoorie): Feature organic Mandua millet, Bhatt dal, and nettle herbal infusions as signature eco-retreat menus.',
    '3. Guided Foraging & Agrotourism Walks: Pair morning botanical walks with zero-waste harvest tasting workshops led by local women SHGs.',
  ].join('\n\n');
}

export const TourismIntelligenceView: React.FC = () => {
  const { language, t, setActiveFiltersSummary } = useApp();
  const [category, setCategory] = useState<string>('All');
  const [selectedId, setSelectedId] = useState<string>('nainital');

  const categories = ['All', 'Hill Station', 'Eco & Alpine', 'Pilgrimage', 'Adventure & Wellness', 'Heritage & Rural'];
  const filtered =
    category === 'All' ? TOURISM_DESTINATIONS : TOURISM_DESTINATIONS.filter((d) => d.category === category);

  const active = TOURISM_DESTINATIONS.find((d) => d.id === selectedId) || TOURISM_DESTINATIONS[0];

  useEffect(() => {
    setActiveFiltersSummary(`Page=Tourism Intelligence, Category=${category}, SelectedDestination=${active.name}`);
  }, [category, active.name, setActiveFiltersSummary]);

  const chartData = TOURISM_DESTINATIONS.map((d) => ({
    name: d.name.replace('Valley of Flowers', 'Valley of Fl.'),
    eco: d.ecoOpportunityScore,
    pilgrimage: d.pilgrimageIndex,
    adventure: d.adventureIndex,
    rural: d.ruralIndex,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-[#EFEEE4] dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
        <div>
          <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.tourism.title}</h2>
          <p className="text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70">{t.tourism.subtitle}</p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                category === cat
                  ? 'bg-[#173F35] text-[#F7F5ED]'
                  : 'bg-white dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15'
              }`}
            >
              {getCategoryDisplayName(cat, language)}
            </button>
          ))}
        </div>
      </div>

      {/* Destination Comparison Chart */}
      <div className="p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
        <h3 className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.tourism.chartTitle}</h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar
                dataKey="eco"
                name={language === 'hi' ? 'इको तत्परता' : 'Eco Readiness'}
                fill="#173F35"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="rural"
                name={language === 'hi' ? 'ग्रामीण पर्यटन' : 'Rural Tourism'}
                fill="#285B48"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="pilgrimage"
                name={language === 'hi' ? 'तीर्थयात्रा' : 'Pilgrimage'}
                fill="#C5A66A"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Destination Grid + Detail Panel */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4">
          {filtered.map((dest) => (
            <button
              key={dest.id}
              type="button"
              onClick={() => setSelectedId(dest.id)}
              className={`text-left rounded-2xl overflow-hidden border transition-all cursor-pointer ${
                active.id === dest.id
                  ? 'border-[#173F35] dark:border-[#C5A66A] bg-white dark:bg-[#17211D] ring-2 ring-[#285B48]/25'
                  : 'border-[#252C29]/10 dark:border-white/10 bg-white dark:bg-[#17211D]'
              }`}
            >
              <div className="h-36 overflow-hidden">
                <ResilientImage imageKey={dest.imageKey} alt={`${dest.name} in ${dest.district}`} className="w-full h-full object-cover" />
              </div>
              <div className="p-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#252C29]/60 dark:text-[#F2EFE5]/60">
                  <span>
                    {getDistrictDisplayName(dest.district, language)} ·{' '}
                    {language === 'hi' ? (dest.region === 'Kumaon' ? 'कुमाऊं' : 'गढ़वाल') : dest.region}
                  </span>
                  <span className="tabular-nums font-semibold text-[#285B48] dark:text-[#C5A66A]">
                    {dest.ecoOpportunityScore}/100
                  </span>
                </div>
                <p className="font-bold text-base text-[#173F35] dark:text-[#F7F5ED]">{dest.name}</p>
                <p className="text-xs text-[#252C29]/75 dark:text-[#F2EFE5]/75">
                  {t.tourism.peak}: {dest.peakSeasons.join(', ')} · {t.tourism.homestay}: {dest.homestayDemand}
                </p>
              </div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-5 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-5 h-fit sticky top-20">
          <div className="h-44 rounded-xl overflow-hidden">
            <ResilientImage imageKey={active.imageKey} alt={active.name} className="w-full h-full object-cover" />
          </div>
          <div>
            <p className="text-xs text-[#285B48] dark:text-[#C5A66A] font-medium">
              {getCategoryDisplayName(active.category, language)} · {getDistrictDisplayName(active.district, language)} (
              {language === 'hi' ? (active.region === 'Kumaon' ? 'कुमाऊं' : 'गढ़वाल') : active.region})
            </p>
            <h3 className="text-xl font-bold text-[#173F35] dark:text-[#F7F5ED] mt-1">{active.name}</h3>
            <p className="text-xs text-[#252C29]/75 dark:text-[#F2EFE5]/75 mt-1">{active.annualFootfallNote}</p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#F7F5ED] dark:bg-[#101714]">
              <p className="text-[#252C29]/60 dark:text-[#F2EFE5]/60">{t.tourism.homestayDemand}</p>
              <p className="font-bold mt-0.5">{active.homestayDemand}</p>
            </div>
            <div className="p-3 rounded-xl bg-[#F7F5ED] dark:bg-[#101714]">
              <p className="text-[#252C29]/60 dark:text-[#F2EFE5]/60">{t.tourism.adventureRural}</p>
              <p className="font-bold tabular-nums mt-0.5">
                {active.adventureIndex} / {active.ruralIndex}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#173F35] dark:text-[#F7F5ED]">{t.tourism.localDemandProducts}</p>
            <p className="text-xs text-[#252C29]/80 dark:text-[#F2EFE5]/80">
              {active.localProductsInDemand.map((p) => getProductDisplayName(p, language)).join(' · ')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export const SustainableTourismView: React.FC = () => {
  const { language, t, setActiveFiltersSummary } = useApp();
  const [selectedDest, setSelectedDest] = useState('All');
  const [expFilter, setExpFilter] = useState('All');
  const [aiSuggestion, setAiSuggestion] = useState<string | null>(null);
  const [fallbackSuggestion, setFallbackSuggestion] = useState<string | null>(null);
  const [aiError, setAiError] = useState<{ message: string; retryable: boolean } | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);

  const expTypes = ['All', 'Plant-Based Cuisine', 'Organic Farm Visit', 'Herbal & Medicinal Walk', 'Eco-Stay', 'Village Trail'];

  useEffect(() => {
    setActiveFiltersSummary(`Page=Sustainable Tourism, Destination=${selectedDest}, ExperienceType=${expFilter}`);
  }, [selectedDest, expFilter, setActiveFiltersSummary]);

  const items = TOURISM_DESTINATIONS.flatMap((dest) =>
    dest.plantBasedExperiences.map((exp, idx) => ({
      id: `${dest.id}-${idx}`,
      destination: dest.name,
      district: dest.district,
      products: dest.localProductsInDemand,
      imageKey: dest.imageKey,
      ...exp,
    }))
  ).filter((item) => {
    const destMatch = selectedDest === 'All' || item.destination === selectedDest;
    const typeMatch = expFilter === 'All' || item.type === expFilter;
    return destMatch && typeMatch;
  });

  const handleGenerateAiIdeas = async () => {
    if (loadingAi) return;
    setLoadingAi(true);
    setAiSuggestion(null);
    setFallbackSuggestion(null);
    setAiError(null);

    try {
      const target = selectedDest === 'All' ? 'Almora and Rishikesh' : selectedDest;
      const district =
        selectedDest === 'All'
          ? 'Almora'
          : TOURISM_DESTINATIONS.find((d) => d.name === selectedDest)?.district || 'Nainital';

      const promptMsg =
        language === 'hi'
          ? `उत्तराखंड के ${target} क्षेत्र के लिए स्थानीय उत्पादकों और इको-स्टे को जोड़ने वाले 3 व्यावहारिक पादप-आधारित और सतत इको-पर्यटन सुझाव हिंदी में दें।`
          : `Suggest 3 practical plant-based and sustainable eco-tourism product-to-homestay opportunities for ${target} in Uttarakhand, connecting local growers and eco-stays.`;

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: promptMsg,
          district,
          language,
          contextMeta: {
            currentPage: 'sustainable',
            activeFilters: `Destination=${selectedDest}, Type=${expFilter}`,
          },
        }),
      });

      let json: { reply?: string; error?: string; retryable?: boolean } = {};
      try {
        json = await res.json();
      } catch {
        throw { status: res.status, message: 'Server returned an invalid response.' };
      }

      if (!res.ok || !json.reply) {
        setAiError({
          message: sanitizeReadableError(res.status, json.error, language),
          retryable: json.retryable ?? true,
        });
        return;
      }

      setAiSuggestion(json.reply);
    } catch {
      setAiError({
        message:
          language === 'hi'
            ? 'Gemini एआई सेवा से संपर्क करते समय नेटवर्क त्रुटि हुई। कृपया कनेक्शन जांचें और पुनः प्रयास करें।'
            : 'Network interruption while contacting the Gemini AI service. Please check your connection and click Retry.',
        retryable: true,
      });
    } finally {
      setLoadingAi(false);
    }
  };

  const handleShowOfflineFallback = () => {
    setFallbackSuggestion(buildOfflineTourismFallback(selectedDest, language));
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl overflow-hidden bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 grid lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-5 h-60 lg:h-auto">
          <ResilientImage
            imageKey="cuisine"
            alt="Plant-based Uttarakhand dining with mandua millet and buransh nectar"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#285B48] dark:text-[#C5A66A]">{t.sustainable.eyebrow}</p>
            <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#173F35] dark:text-[#F7F5ED]">
              {t.sustainable.title}
            </h2>
            <p className="text-sm text-[#252C29]/75 dark:text-[#F2EFE5]/75 leading-relaxed">{t.sustainable.desc}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedDest}
              onChange={(e) => setSelectedDest(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-xs font-medium cursor-pointer"
            >
              <option value="All">{t.sustainable.allDestinations}</option>
              {TOURISM_DESTINATIONS.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name} ({getDistrictDisplayName(d.district, language)})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleGenerateAiIdeas}
              disabled={loadingAi}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#173F35] text-[#F7F5ED] text-xs font-semibold hover:bg-[#285B48] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Sprout className="w-3.5 h-3.5 text-[#C5A66A]" />
              {loadingAi ? t.sustainable.generatingIdeas : t.sustainable.generateIdeas}
            </button>
          </div>
        </div>
      </div>

      {/* Type Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {expTypes.map((et) => (
          <button
            key={et}
            type="button"
            onClick={() => setExpFilter(et)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              expFilter === et
                ? 'bg-[#285B48] text-white'
                : 'bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10'
            }`}
          >
            {getCategoryDisplayName(et, language)}
          </button>
        ))}
      </div>

      {aiError && (
        <div
          role="alert"
          className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/70 dark:border-amber-700/60 space-y-3"
        >
          <div className="flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <p className="font-bold">{t.sustainable.serviceUnavailableTitle}</p>
              <p className="leading-relaxed">{aiError.message}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loadingAi}
              onClick={handleGenerateAiIdeas}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#173F35] text-[#F7F5ED] text-xs font-semibold hover:bg-[#285B48] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {loadingAi ? t.sustainable.retrying : t.sustainable.retryGemini}
            </button>
            <button
              type="button"
              onClick={handleShowOfflineFallback}
              className="px-3.5 py-1.5 rounded-lg border border-amber-800/30 dark:border-amber-500/40 text-xs font-medium text-amber-950 dark:text-amber-100 hover:bg-amber-100/70 dark:hover:bg-amber-900/30 cursor-pointer"
            >
              {t.sustainable.viewOfflineFallback}
            </button>
          </div>
        </div>
      )}

      {aiSuggestion && (
        <div className="p-6 rounded-2xl bg-[#EFEEE4] dark:bg-[#17211D] border border-[#285B48]/35 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#173F35] dark:text-[#C5A66A]">
            <Compass className="w-4 h-4" />
            {t.sustainable.liveGeminiHeader}
          </div>
          <p className="text-sm whitespace-pre-line text-[#252C29]/85 dark:text-[#F2EFE5]/85 leading-relaxed">
            {aiSuggestion}
          </p>
        </div>
      )}

      {fallbackSuggestion && (
        <div className="p-6 rounded-2xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/20 dark:border-white/15 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#252C29] dark:text-[#F7F5ED]">
            <span className="inline-flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#C5A66A]" />
              {t.sustainable.offlineFallbackHeader}
            </span>
          </div>
          <p className="text-sm whitespace-pre-line text-[#252C29]/80 dark:text-[#F2EFE5]/80 leading-relaxed">
            {fallbackSuggestion}
          </p>
        </div>
      )}

      {/* Curated Cards */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        {items.map((item) => (
          <div
            key={item.id}
            className="rounded-2xl overflow-hidden bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 flex flex-col justify-between"
          >
            <div>
              <div className="h-44 overflow-hidden">
                <ResilientImage imageKey={item.imageKey} alt={item.title} className="w-full h-full object-cover" />
              </div>
              <div className="p-5 space-y-2">
                <div className="flex items-center gap-2 text-xs text-[#285B48] dark:text-[#C5A66A]">
                  <Leaf className="w-3.5 h-3.5" />
                  <span>{getCategoryDisplayName(item.type, language)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{t.sustainable.curatedTag}</span>
                </div>
                <h3 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">{item.title}</h3>
                <p className="text-xs text-[#252C29]/75 dark:text-[#F2EFE5]/75 leading-relaxed">{item.summary}</p>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-[#252C29]/8 dark:border-white/8 text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>
                {item.destination} ({getDistrictDisplayName(item.district, language)})
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
