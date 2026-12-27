// app/_layout.tsx
import { Slot, SplashScreen } from 'expo-router';
import { useEffect } from 'react';
import { OnboardingProvider } from '../contexts/OnboardingContext';
import { AuthProvider } from '../contexts/AuthContext';
import { UserProfileProvider } from '../contexts/UserProfileContext';
import { startFirstScanExperiment } from '../lib/firstScanExperiment';
import { AppErrorBoundary } from '../components/AppErrorBoundary';
import { WebAnalytics } from '../lib/WebAnalytics';
import SeoHead from '../components/SeoHead';
import "../global.css";

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  console.log('[RootLayout] ========== ROOT LAYOUT RENDER ==========');
  
  useEffect(() => {
    console.log('[RootLayout] Root layout effect running - hiding native splash screen');
    // Hide the native splash screen to show our custom animated one
    SplashScreen.hideAsync();
    
    return startFirstScanExperiment();
  }, []);
  
  console.log('[RootLayout] Rendering providers and slot');
  return (
    <AppErrorBoundary>
      <SeoHead />
      <AuthProvider>
        <UserProfileProvider>
          <OnboardingProvider>
            <Slot />
            <WebAnalytics />
          </OnboardingProvider>
        </UserProfileProvider>
      </AuthProvider>
    </AppErrorBoundary>
  );
}
