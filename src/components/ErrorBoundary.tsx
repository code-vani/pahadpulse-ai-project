import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { I18N, LanguageCode } from '../lib/i18n';

interface State {
  hasError: boolean;
  message: string;
}

function getBoundaryLanguage(): LanguageCode {
  try {
    return localStorage.getItem('pahadpulse_lang') === 'hi' ? 'hi' : 'en';
  } catch {
    return 'en';
  }
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || '' };
  }

  render() {
    if (this.state.hasError) {
      const lang = getBoundaryLanguage();
      const copy = I18N[lang].errorBoundary;
      let friendly = this.state.message || copy.fallbackMsg;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string; path?: string };
        if (parsed.error && parsed.operationType) {
          friendly =
            lang === 'hi'
              ? `डेटाबेस संचालन (${parsed.operationType} · ${parsed.path || 'record'}) पूरा नहीं हो सका: ${parsed.error}`
              : `Database operation (${parsed.operationType} on ${parsed.path || 'record'}) could not complete: ${parsed.error}`;
        }
      } catch {
        // plain error message
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F7F5ED] dark:bg-[#101714] p-6">
          <div className="max-w-lg w-full bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 rounded-2xl p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-[#173F35] dark:text-[#F7F5ED] mb-2">{copy.heading}</h2>
            <p className="text-sm text-[#252C29]/75 dark:text-[#F2EFE5]/75 mb-6 break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#173F35] text-[#F7F5ED] text-sm font-medium hover:bg-[#285B48] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              {copy.reloadBtn}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
