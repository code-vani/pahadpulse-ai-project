/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React from 'react';
import { AppProvider, useApp } from './contexts/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer } from './components/ToastContainer';
import { LandingPage } from './components/LandingPage';
import { AuthPages } from './components/AuthPages';
import { DashboardShell } from './components/dashboard/DashboardShell';
import { OverviewView } from './components/dashboard/OverviewView';
import {
  CropYieldView,
  DemandForecastingView,
  MarketIntelligenceView,
  PricePredictionView,
} from './components/dashboard/ForecastingViews';
import { SustainableTourismView, TourismIntelligenceView } from './components/dashboard/TourismViews';
import { GeographicHeatmapView, MarketComparisonView } from './components/dashboard/ComparisonAndMapViews';
import {
  MyProductsView,
  ProfitCalculatorView,
  ReportsAnalyticsView,
  SmartAlertsView,
} from './components/dashboard/ToolsViews';
import { AdminConsoleView, ProfileSettingsView } from './components/dashboard/SettingsAndAdminViews';

const AppRouter: React.FC = () => {
  const { route, authReady, user, t } = useApp();

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F5ED] dark:bg-[#101714] text-[#173F35] dark:text-[#F7F5ED]">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#285B48] border-t-transparent animate-spin mx-auto" />
          <p className="text-xs font-medium tracking-wide">{t.common.loadingApp}</p>
        </div>
      </div>
    );
  }

  if (route === 'landing') return <LandingPage />;
  if (route === 'login' || route === 'signup' || route === 'forgot-password') {
    return <AuthPages mode={route} />;
  }

  if (!user) {
    return <AuthPages mode="login" />;
  }

  const renderDashboardView = () => {
    switch (route) {
      case 'overview':
        return <OverviewView />;
      case 'markets':
        return <MarketIntelligenceView />;
      case 'demand':
        return <DemandForecastingView />;
      case 'price':
        return <PricePredictionView />;
      case 'yield':
        return <CropYieldView />;
      case 'tourism':
        return <TourismIntelligenceView />;
      case 'sustainable':
        return <SustainableTourismView />;
      case 'comparison':
        return <MarketComparisonView />;
      case 'heatmap':
        return <GeographicHeatmapView />;
      case 'alerts':
        return <SmartAlertsView />;
      case 'calculator':
        return <ProfitCalculatorView />;
      case 'reports':
        return <ReportsAnalyticsView />;
      case 'products':
        return <MyProductsView />;
      case 'settings':
        return <ProfileSettingsView />;
      case 'admin':
        return <AdminConsoleView />;
      default:
        return <OverviewView />;
    }
  };

  return <DashboardShell>{renderDashboardView()}</DashboardShell>;
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppRouter />
        <ToastContainer />
      </AppProvider>
    </ErrorBoundary>
  );
}
