import { SCAN_UNAVAILABLE_MESSAGE } from '../../lib/scan/completeOnServer';
import ScanUnavailableFallback from '../../components/ScanUnavailableFallback';
import { useScanServiceHealth } from '../../lib/hooks/useScanServiceHealth';
import { hasScanCapacity } from '../../lib/plans';
import { acquireScanAttempt } from '../../lib/scanAttemptLock';
import { mapScanToDoseInputs, type ScanResult } from '../../lib/scan';
import { parsePlannerPrefill, concentrationFromDose, insulinVolumes, standardVolumes } from '../../lib/dosing';
import Head from 'expo-router/head';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import type { CameraView } from 'expo-camera';
import { router, useNavigation, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { isMobileWeb, isWeb } from '../../lib/utils';
import { Suspense } from 'react';
import { lazyComponent } from '../../lib/lazyComponent';
const IntroScreen = lazyComponent(() => import('../../components/IntroScreen'));
const BeforeFirstScanScreen = lazyComponent(() => import('../../components/BeforeFirstScanScreen'));
const ScanScreen = lazyComponent(() => import('../../components/ScanScreen'));
const ManualEntryScreen = lazyComponent(() => import('../../components/ManualEntryScreen'));
const InjectionSiteSelector = lazyComponent(() => import('../../components/InjectionSiteSelector'));
const PostDoseFeedbackScreen = lazyComponent(() => import('../../components/PostDoseFeedbackScreen'));
const OnboardingSurvey = lazyComponent(() => import('../../components/OnboardingSurvey'));
const LimitModal = lazyComponent(() => import('../../components/LimitModal'));
const LogLimitModal = lazyComponent(() => import('../../components/LogLimitModal'));
const VolumeErrorModal = lazyComponent(() => import('../../components/VolumeErrorModal'));
const ImagePreviewModal = lazyComponent(() => import('../../components/ImagePreviewModal'));
const SignUpPrompt = lazyComponent(() => import('../../components/SignUpPrompt'));
import useDoseCalculator from '../../lib/hooks/useDoseCalculator';
import { useUsageTracking, type ScanUsage } from '../../lib/hooks/useUsageTracking';
const UpgradeNudge = lazyComponent(() => import('../../components/UpgradeNudge'));
import { isFreeScanPlan, photoUpgradeNudge, recordSuccessfulScan, type UpgradeNudgeKind } from '../../lib/upgradeNudges';
import { useFeedbackStorage } from '../../lib/hooks/useFeedbackStorage';
import { useDoseLogging } from '../../lib/hooks/useDoseLogging';
import { useSignUpPrompt } from '../../lib/hooks/useSignUpPrompt';
import { useAuth } from '../../contexts/AuthContext';
import { recordLandingCtaStart } from '../../lib/landingCtaExperiment';
import { logAnalyticsEvent, ANALYTICS_EVENTS } from '../../lib/analytics';
import { ACTIVATION_EVENTS, trackActivation } from '../../lib/activationEvents';
import { recordFirstScanExperimentSuccess } from '../../lib/firstScanExperiment';
import { useWebOffline } from '../../lib/hooks/useWebOffline';
import { mobileScanCtaEvent, type MobileScanCtaArm } from '../../lib/mobileScanCtaExperiment';
import { DosingPreset } from '../../lib/dosingPresets';
import { loadPrescribedProtocol, protocolOccurrence, upcomingPrescribedDoses } from '../../lib/prescribedProtocol';
import { localDateTimeFields } from '../../lib/protocolPlan';
import { useEvaluationDataCapture } from '../../lib/hooks/useEvaluationDataCapture';

const SCAN_RETAKE_HINT = 'For a clearer photo, use even light, face the label straight on, and avoid glare.';

type ScreenStep = 'intro' | 'beforeFirstScan' | 'scan' | 'manualEntry' | 'injectionSiteSelection' | 'postDoseFeedback';
type MappedScan = ReturnType<typeof import('../../lib/scan').mapScanToDoseInputs>;

export default function NewDoseScreen() {
  const offline = useWebOffline();
  const scanServiceHealth = useScanServiceHealth();
  const { user } = useAuth();
  const navigation = useNavigation();
  const { usageData, hasVerifiedUsage, checkUsageLimit, incrementScansUsed } = useUsageTracking();
  const [scanNudge, setScanNudge] = useState<{
    userId: string;
    kind: ReturnType<typeof photoUpgradeNudge>;
  } | null>(null);
  const scanAttemptInProgress = useRef(false);
  const mobileScanArm = useRef<MobileScanCtaArm>();
  const searchParams = useLocalSearchParams();
  const [showLimitModal, setShowLimitModal] = useState(false);
  const scanLimitOpenRef = useRef(false);
  const [hasInitializedAfterNavigation, setHasInitializedAfterNavigation] = useState(false);
  const isScreenActive = useIsFocused();
  const [navigatingFromIntro, setNavigatingFromIntro] = useState(false);
  const prefillAppliedRef = useRef(false);

  const feedbackStorage = useFeedbackStorage();
  const signUpPrompt = useSignUpPrompt();
  const { getDoseLogHistory } = useDoseLogging();
  const evaluationDataCapture = useEvaluationDataCapture();
  
  const doseCalculator = useDoseCalculator({ 
    checkUsageLimit,
    trackInteraction: signUpPrompt.trackInteraction,
  });
  
  const manualStartAppliedRef = useRef(false);
  useEffect(() => {
    if (searchParams.startManual === 'true' && !manualStartAppliedRef.current) {
      manualStartAppliedRef.current = true;
      doseCalculator.setScreenStep('manualEntry');
    }
  }, [searchParams.startManual, doseCalculator.setScreenStep]);

  useEffect(() => {
    if (!isWeb || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const lockViewport = () => {
      document.body.style.width = '100vw';
      document.body.style.maxWidth = '100vw';
      document.body.style.overflowX = 'hidden';

      const viewport = document.querySelector('meta[name="viewport"]');
      viewport?.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, shrink-to-fit=no');
    };

    const preventZoom = (event: TouchEvent) => {
      if (event.touches.length > 1) {
        event.preventDefault();
      }
    };
    const preventGestureStart = (event: Event) => event.preventDefault();

    lockViewport();
    window.addEventListener('resize', lockViewport);
    document.addEventListener('gesturestart', preventGestureStart);
    document.addEventListener('touchmove', preventZoom, { passive: false });

    return () => {
      window.removeEventListener('resize', lockViewport);
      document.removeEventListener('gesturestart', preventGestureStart);
      document.removeEventListener('touchmove', preventZoom);
    };
  }, []);

  // Handle prefill data from reconstitution planner - runs after doseCalculator is initialized
  useEffect(() => {
    const prefillTotalAmount = searchParams.prefillTotalAmount as string;
    const prefillTotalUnit = searchParams.prefillTotalUnit as string;
    const prefillSolutionVolume = searchParams.prefillSolutionVolume as string;
    const prefillDose = searchParams.prefillDose as string;
    const prefillDoseUnit = searchParams.prefillDoseUnit as string;
    
    // Reset the applied flag when params change
    if (!prefillTotalAmount) {
      prefillAppliedRef.current = false;
    }
    
    // Only apply prefill if we have total amount data, haven't applied it yet, and doseCalculator is on the intro screen
    if (prefillTotalAmount && !prefillAppliedRef.current && doseCalculator.screenStep === 'intro') {
      console.log('[NewDoseScreen] Applying prefilled total amount data from reconstitution planner');
      prefillAppliedRef.current = true;
      
      // Set up the dose calculator with prefilled total amount data (not concentration)
      const prefill = parsePlannerPrefill({ prefillTotalAmount, prefillTotalUnit, prefillSolutionVolume, prefillConcentrationExact: searchParams.prefillConcentrationExact as string });
      doseCalculator.setTotalAmountUnit(prefill.ok ? prefill.value.totalAmountUnit : null);
      doseCalculator.setTotalAmount(prefill.ok ? String(prefill.value.totalAmount) : '');
      doseCalculator.setConcentration(null);
      doseCalculator.setConcentrationAmount('');
      if (prefill.ok) doseCalculator.setConcentrationUnit(prefill.value.concentrationUnit);
      doseCalculator.setMedicationInputType('totalAmount');
      doseCalculator.setTotalAmountHint(prefill.ok ? 'From reconstitution planner' : prefill.error);
      
      // Prefill solution volume if provided
      if (prefillSolutionVolume) {
        doseCalculator.setSolutionVolume(prefillSolutionVolume);
        console.log('[NewDoseScreen] Prefilled solution volume:', prefillSolutionVolume);
      }
      
      doseCalculator.setConcentrationExact(prefill.ok ? prefill.value.concentrationExact || null : null);

      // Prefill dose if provided
      if (prefillDose && prefillDoseUnit) {
        doseCalculator.setDose(prefillDose);
        doseCalculator.setUnit(prefillDoseUnit as any);
        console.log('[NewDoseScreen] Prefilled dose:', prefillDose, prefillDoseUnit);
      }
      
      // Start from dose step - user still needs to enter their dose
      doseCalculator.setManualStep('dose');
      doseCalculator.setScreenStep('manualEntry');
      
      console.log('[NewDoseScreen] ✅ Prefilled total amount data applied, starting from dose step');
    }
  }, [searchParams.prefillTotalAmount, searchParams.prefillTotalUnit, searchParams.prefillSolutionVolume, searchParams.prefillDose, searchParams.prefillDoseUnit, searchParams.prefillConcentrationExact, doseCalculator.screenStep]);
  
  // Special override for setScreenStep to ensure navigation state is tracked
  const handleSetScreenStep = useCallback((step: 'intro' | 'scan' | 'manualEntry') => {
    console.log('[NewDoseScreen] Setting screen step to:', step);
    
    // Track navigation from intro to other screens
    if (doseCalculator.screenStep === 'intro' && step !== 'intro') {
      setNavigatingFromIntro(true);
    }
    
    doseCalculator.setScreenStep(step);
  }, [doseCalculator, setNavigatingFromIntro]);
  
  const { stateHealth: focusStateHealth, screenStep: focusScreenStep,
    resetFullForm: resetOnFocus, setScreenStep: setStepOnFocus } = doseCalculator;

  // Handle screen focus events to ensure state is properly initialized after navigation
  useFocusEffect(
    React.useCallback(() => {
      console.log('[NewDoseScreen] Screen focused', { navigatingFromIntro, screenStep: focusScreenStep });

      // Don't reset state during initial render or when navigating from intro
      if (hasInitializedAfterNavigation && !navigatingFromIntro) {
        if (focusStateHealth === 'recovering') {
          console.log('[NewDoseScreen] Resetting due to recovering state');
          resetOnFocus();
          setStepOnFocus('intro');
        }
      } else {
        setHasInitializedAfterNavigation(true);
      }
      
      // Reset the navigation tracking flag after processing
      if (navigatingFromIntro) {
        setTimeout(() => {
          setNavigatingFromIntro(false);
        }, 500); // Short delay to ensure navigation completes
      }
      
    }, [hasInitializedAfterNavigation, focusStateHealth, focusScreenStep, resetOnFocus, setStepOnFocus, navigatingFromIntro])
  );
  const {
    screenStep,
    setScreenStep,
    manualStep,
    setManualStep,
    dose,
    setDose,
    unit,
    setUnit,
    substanceName,
    setSubstanceName,
    medicationInputType,
    setMedicationInputType,
    concentrationAmount,
    setConcentrationAmount,
    concentrationUnit,
    setConcentrationUnit,
    totalAmount,
    setTotalAmount,
    solutionVolume,
    setSolutionVolume,
    manualSyringe,
    setManualSyringe,
    doseValue,
    setDoseValue,
    concentration,
    setConcentration,
    calculatedVolume,
    setCalculatedVolume,
    calculatedConcentration,
    setCalculatedConcentration,
    recommendedMarking,
    setRecommendedMarking,
    calculationError,
    setCalculationError,
    formError,
    setFormError,
    substanceNameHint,
    setSubstanceNameHint,
    concentrationHint,
    setConcentrationHint,
    totalAmountHint,
    setTotalAmountHint,
    syringeHint,
    setSyringeHint,
    resetFullForm,
    handleNextDose,
    handleNextMedicationSource,
    handleNextConcentrationInput,
    handleNextTotalAmountInput,
    handleNextReconstitution,
    handleCalculateFinal,
    handleNextPreDoseConfirmation,
    handleBack,
    handleStartOver,
    handleGoHome,
    handleCapture,
    // Destructure new state and handlers
    showVolumeErrorModal,
    setShowVolumeErrorModal,
    volumeErrorValue,
    setVolumeErrorValue,
    handleCloseVolumeErrorModal,
    handleReEnterVialData,
    // Feedback context
    feedbackContext,
    handleGoToFeedback,
    handleFeedbackComplete,
    validateDoseInput,
    validateConcentrationInput,
    // Last action tracking
    lastActionType,
    // Log limit modal
    showLogLimitModal,
    logLimitModalTriggerReason,
    handleCloseLogLimitModal,
    handleContinueWithoutSaving,
    logUsageData,
    onboardingSurvey,
    onDoseSaved,
    // Injection site selection
    selectedInjectionSite,
    setSelectedInjectionSite,
    handleInjectionSiteSelected,
    handleInjectionSiteCancel,
  } = doseCalculator;

  const handleIntroScanPress = (arm?: MobileScanCtaArm) => {
    mobileScanArm.current = arm;
    if (offline) handleSetScreenStep('manualEntry');
    else doseCalculator.handleScanNavigation();
  };

  useEffect(() => {
    if (!isScreenActive || (screenStep !== 'scan' && screenStep !== 'beforeFirstScan')) {
      mobileScanArm.current = undefined;
    }
  }, [isScreenActive, screenStep]);

  const surveyPrompt = signUpPrompt.shouldShowPrompt || showLogLimitModal
    ? null
    : onboardingSurvey.prompt;

  useEffect(() => {
    if (offline && (screenStep === 'scan' || screenStep === 'beforeFirstScan')) {
      setScreenStep('manualEntry');
    }
  }, [offline, screenStep, setScreenStep]);

  const [permission, setPermission] = useState<any>(null);
  const cameraPermissionsRef = useRef<null | { request: () => Promise<any>; get: () => Promise<any> }>(null);
  const [permissionStatus, setPermissionStatus] = useState<'undetermined' | 'granted' | 'denied'>('undetermined');
  const [mobileWebPermissionDenied, setMobileWebPermissionDenied] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingMessage, setProcessingMessage] = useState<string>('Processing image... This may take a few seconds');
  const [scanError, setScanError] = useState<string | null>(null);
  const [doseHistory, setDoseHistory] = useState<import('../../types/doseLog').DoseLog[] | null>(null);
  const [webFlashlightEnabled, setWebFlashlightEnabled] = useState(false);
  const [webFlashlightSupported, setWebFlashlightSupported] = useState(false);
  const [lastScreenStep, setLastScreenStep] = useState<ScreenStep>('intro');
  const cameraRef = useRef<CameraView>(null);
  const requestPermission = useCallback(async () => {
    if (!cameraPermissionsRef.current) return null;
    const next = await cameraPermissionsRef.current.request();
    setPermission(next);
    return next;
  }, []);
  const getPermission = useCallback(async () => {
    if (!cameraPermissionsRef.current) return null;
    const current = await cameraPermissionsRef.current.get();
    setPermission(current);
    return current;
  }, []);
  const registerCameraPermissionActions = useCallback((request: () => Promise<any>, get: () => Promise<any>) => {
    cameraPermissionsRef.current = { request, get };
  }, []);
  const webCameraStreamRef = useRef<MediaStream | null>(null);
  const webCameraRequestInFlight = useRef(false);


  // Image preview modal state
  const [pendingScanResult, setPendingScanResult] = useState<ScanResult | null>(null);

  const applyDosingPreset = useCallback((preset: DosingPreset) => {
    if (pendingScanResult) return;
    setDose(preset.dose);
    setUnit(preset.unit);
    setSubstanceName(preset.substanceName);
    setMedicationInputType(preset.medicationInputType);
    setConcentrationAmount(preset.concentrationAmount);
    setConcentrationUnit(preset.concentrationUnit);
    setTotalAmount(preset.totalAmount);
    doseCalculator.setTotalAmountUnit(preset.totalAmountUnit);
    setSolutionVolume(preset.solutionVolume);
    setManualSyringe(preset.manualSyringe);
    setManualStep('dose');
  }, [doseCalculator, pendingScanResult, setConcentrationAmount, setConcentrationUnit, setDose, setManualStep, setManualSyringe, setMedicationInputType, setSolutionVolume, setSubstanceName, setTotalAmount, setUnit]);

  console.log('Usage Data:', usageData);

  useEffect(() => {
    if (screenStep !== 'scan') {
      // Keep the scan failure visible when capture routes to manual entry.
      setScanError(error => screenStep === 'manualEntry' &&
        (error === SCAN_UNAVAILABLE_MESSAGE || error === SCAN_RETAKE_HINT) ? error : null);
      setIsProcessing(false);
      setProcessingMessage('Processing image... This may take a few seconds');
    }
  }, [screenStep]);

  useEffect(() => {
    setFormError(null);
  }, [manualStep]);

  useEffect(() => {
    if (manualStep !== 'finalResult') {
      setCalculatedVolume(null);
      setRecommendedMarking(null);
      setCalculationError(null);
    }
  }, [dose, unit, medicationInputType, concentrationAmount, totalAmount, solutionVolume, manualSyringe, setCalculatedVolume, setRecommendedMarking, setCalculationError]);

  // Control tab bar visibility based on screen step
  useEffect(() => {
    if (navigation?.getParent) {
      const parent = navigation.getParent();
      if (parent?.setOptions) {
        parent.setOptions({
          tabBarStyle: screenStep === 'scan' ? { display: 'none' } : undefined,
        });
      }
    }
  }, [screenStep, navigation]);

  // Define requestWebCameraPermission before the useEffect that uses it
  const requestWebCameraPermission = useCallback(async () => {
    if (!isWeb || webCameraRequestInFlight.current) return;
    webCameraRequestInFlight.current = true;
    
    try {
      // Release any existing stream first to avoid multiple active streams
      if (webCameraStreamRef.current) {
        webCameraStreamRef.current.getTracks().forEach(track => track.stop());
        webCameraStreamRef.current = null;
      }
      
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        console.warn("getUserMedia not supported in this browser");
        setPermissionStatus('denied');
        setMobileWebPermissionDenied(true);
        return;
      }
      
      console.log("[WebCamera] Requesting camera permission");
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          facingMode: "environment" // Prefer back camera on mobile web
        } 
      });
      
      // Permission granted - we got a stream
      console.log("[WebCamera] Camera permission granted");
      // Publish the stream before state updates can trigger the camera effect.
      webCameraStreamRef.current = stream;
      setPermissionStatus('granted');
      setMobileWebPermissionDenied(false);
      
      // Check if torch is supported
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        const capabilities = videoTrack.getCapabilities();
        const torchSupported = !!(capabilities as any).torch;
        setWebFlashlightSupported(torchSupported);
        console.log("[WebCamera] Torch support:", torchSupported);
      }
    } catch (error: any) {
      console.error("[WebCamera] Error requesting camera permission:", error);
      
      // Handle specific error types
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        console.warn("[WebCamera] Camera permission denied by user");
      } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
        console.warn("[WebCamera] No camera device found");
      } else if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
        console.warn("[WebCamera] Camera is in use by another application");
      }
      
      setPermissionStatus('denied');
      setMobileWebPermissionDenied(true);
    } finally {
      webCameraRequestInFlight.current = false;
    }
  }, [isWeb]);

  // Track screen transitions to detect feedback -> scan transitions
  useEffect(() => {
    console.log('[NewDoseScreen] Screen transition:', lastScreenStep, '->', screenStep);
    
    // Force camera re-initialization when returning to scan from feedback
    if (lastScreenStep === 'postDoseFeedback' && screenStep === 'scan' && isWeb) {
      console.log('[NewDoseScreen] 🔄 Detected feedback -> scan transition, forcing camera reset');
      
      // Clean up any existing stream
      if (webCameraStreamRef.current) {
        webCameraStreamRef.current.getTracks().forEach(track => track.stop());
        webCameraStreamRef.current = null;
      }
      
      // Reset permission status to force fresh camera request
      setPermissionStatus('undetermined');
      setMobileWebPermissionDenied(false);
      
      // The camera effect below owns the fresh request. A second delayed
      // request would stop the new preview stream and acquire another one.
    }
    
    setLastScreenStep(screenStep);
  }, [screenStep, lastScreenStep, isWeb, requestWebCameraPermission]);

  useEffect(() => {
    console.log("[WebCamera] Camera useEffect triggered", { 
      screenStep, 
      permissionStatus, 
      hasStream: !!webCameraStreamRef.current,
      isWeb 
    });
    
    if (isWeb && screenStep === 'scan' && !surveyPrompt) {
      // Request camera permission if undetermined, or re-establish stream if permission granted but no active stream
      console.log("[WebCamera] Scan screen active, checking camera state", { 
        permissionStatus, 
        hasStream: !!webCameraStreamRef.current 
      });
      
      if (permissionStatus === 'undetermined' || 
          (permissionStatus === 'granted' && !webCameraStreamRef.current)) {
        console.log("[WebCamera] Requesting camera permission/stream");
        requestWebCameraPermission();
      } else {
        console.log("[WebCamera] Not requesting camera - permissionStatus:", permissionStatus, "hasStream:", !!webCameraStreamRef.current);
      }
    }
    
    // Clean up camera stream when navigating away from scan screen
    if (screenStep !== 'scan' && webCameraStreamRef.current) {
      console.log("[WebCamera] Cleaning up camera stream on screen change from", screenStep);
      webCameraStreamRef.current.getTracks().forEach(track => track.stop());
      webCameraStreamRef.current = null;
    }
  }, [screenStep, permissionStatus, isWeb, requestWebCameraPermission, surveyPrompt]);

  // Add enhanced logging for isProcessing state changes
  useEffect(() => {
    console.log("isProcessing changed to:", isProcessing);
    
    // Log any suspiciously long processing times
    if (isProcessing) {
      const timerId = setTimeout(() => {
        console.warn("Processing taking longer than expected, isProcessing still true after 10 seconds");
      }, 10000);
      
      return () => clearTimeout(timerId);
    }
  }, [isProcessing]);

  // Load dose history when injection site selection screen is shown
  useEffect(() => {
    if (screenStep !== 'injectionSiteSelection') {
      setDoseHistory(null);
      return;
    }

    let active = true;
    const loadDoseHistory = async () => {
      try {
        const history = await getDoseLogHistory();
        if (active) setDoseHistory(history);
      } catch (error) {
        if (!active) return;
        console.error('Error loading dose history for injection site selection:', error);
        setDoseHistory([]);
      }
    };

    loadDoseHistory();
    return () => { active = false; };
  }, [screenStep, getDoseLogHistory]);

  const resetScanDetails = useCallback(() => resetFullForm('dose', { keepScheduledDose: true }), [resetFullForm]);

  const openManualEntryFromScan = (
    mapped: MappedScan,
    confirmedSubstance: string | null = null,
  ) => {
    const needsInput = mapped.status === 'needs-input';
    if (needsInput) {
      resetScanDetails();
      setManualSyringe({ type: 'Standard', volume: '', needsConfirmation: true });
      setSyringeHint('Check the syringe label and select its capacity manually.');
    }

    const scanned = mapped.inputs;
    const scannedSyringe = needsInput ? null : scanned.manualSyringe;
    if (scannedSyringe) {
      setManualSyringe(scannedSyringe);
      setSyringeHint('Detected from image scan');
    }
    const vialHint = needsInput ? 'From photo scan. Check the vial label.' : 'Detected from vial scan';
    if (!needsInput) {
      setSubstanceName(confirmedSubstance ?? '');
      setSubstanceNameHint(confirmedSubstance && confirmedSubstance === scanned.substance
        ? 'Confirmed from vial label'
        : null);
    }
    // Clear previous medication values so an absent field cannot reuse a stale number.
    setConcentrationAmount('');
    setConcentration(null);
    setCalculatedConcentration(null);
    setTotalAmount('');
    doseCalculator.setTotalAmountUnit(null);
    setSolutionVolume('');
    if (scanned.totalAmount !== null && scanned.totalAmountUnit) {
      setTotalAmount(String(scanned.totalAmount));
      doseCalculator.setTotalAmountUnit(scanned.totalAmountUnit);
      setTotalAmountHint(vialHint);
    }
    if (scanned.concentration !== null && scanned.concentrationUnit) {
      setConcentrationAmount(String(scanned.concentration));
      setConcentrationUnit(scanned.concentrationUnit);
      setMedicationInputType('concentration');
      setConcentrationHint(vialHint);
      if (scanned.totalAmount === null) setTotalAmountHint(null);
    } else if (scanned.totalAmount !== null && scanned.totalAmountUnit) {
      setConcentrationUnit(`${scanned.totalAmountUnit}/ml`);
      setMedicationInputType('totalAmount');
      setConcentrationHint(null);
    } else {
      setMedicationInputType(null);
      setConcentrationHint('No concentration detected, please enter manually');
      setTotalAmountHint('No total amount detected, please enter manually');
    }

    doseCalculator.registerScannedFields({
      ...(!needsInput && confirmedSubstance && scanned.substance ? { substanceName: scanned.substance } : {}),
      ...(scannedSyringe ? { manualSyringe: JSON.stringify(scannedSyringe) } : {}),
      ...(scanned.concentration !== null && scanned.concentrationUnit ? {
        concentrationAmount: String(scanned.concentration), concentrationUnit: scanned.concentrationUnit,
      } : {}),
      ...(scanned.totalAmount !== null && scanned.totalAmountUnit ? {
        totalAmount: String(scanned.totalAmount), totalAmountUnit: scanned.totalAmountUnit,
      } : {}),
    });
    if (needsInput) setScanError(SCAN_RETAKE_HINT);
    // Start with an empty dose so the user supplies it for this scan.
    setDose('');
    setDoseValue(null);
    doseCalculator.setGuidance(null);
    setCalculatedVolume(null);
    setRecommendedMarking(null);
    setCalculationError(null);
    setFormError(null);
    // Note: showVolumeErrorModal and volumeErrorValue are managed internally by doseCalculator
    setScreenStep('manualEntry');
    setManualStep('dose');
  };

  // Function to apply last dose from history to form state
  const applyLastDose = async (): Promise<boolean> => {
    try {
      console.log('[applyLastDose] ========== STARTING APPLY LAST DOSE ==========');
      console.log('[applyLastDose] Getting dose history...');
      const doseHistory = await getDoseLogHistory();
      
      if (doseHistory.length === 0) {
        console.log('[applyLastDose] No dose history found');
        return false;
      }
      
      const lastDose = doseHistory[0];
      console.log('[applyLastDose] Found last dose:', JSON.stringify(lastDose, null, 2));
      
      // Validate that we have the minimum required data
      if (!lastDose.doseValue || !lastDose.calculatedVolume) {
        console.log('[applyLastDose] Last dose missing required calculation fields');
        return false;
      }

      console.log('[applyLastDose] ========== APPLYING DOSE DATA ==========');
      
      doseCalculator.setTotalAmountUnit(lastDose.totalAmountUnit || null);

      // Apply basic dose information with fallbacks for missing data
      const substanceNameValue = lastDose.substanceName || 'Previous Substance';
      const doseValue = lastDose.doseValue.toString();
      const unitValue = (lastDose.unit || 'mg') as 'mg' | 'mcg' | 'units' | 'mL';
      
      console.log('[applyLastDose] Applying values:', {
        substanceName: substanceNameValue,
        dose: doseValue,
        unit: unitValue,
        syringeType: lastDose.syringeType,
        injectionSite: lastDose.injectionSite,
        medicationInputType: lastDose.medicationInputType,
        originalData: {
          concentrationAmount: lastDose.concentrationAmount,
          concentrationUnit: lastDose.concentrationUnit,
          totalAmount: lastDose.totalAmount,
          solutionVolume: lastDose.solutionVolume,
        }
      });
      
      // Clear calculation state first
      setCalculatedVolume(null);
      setRecommendedMarking(null);
      setCalculationError(null);
      setFormError(null);
      setShowVolumeErrorModal(false);
      setVolumeErrorValue(null);
      
      // Set basic dose information
      setSubstanceName(substanceNameValue);
      setSubstanceNameHint(lastDose.substanceName ? 'From your last dose' : 'Substance name was not saved - please update');
      setDose(doseValue);
      setUnit(unitValue);
      
      // Apply syringe information if available
      if (lastDose.syringeType) {
        const defaultVolume = lastDose.syringeType === 'Insulin' ? '1 ml' : '3 ml';
        setManualSyringe({ insulinScale: lastDose.insulinScale, type: lastDose.syringeType, volume: defaultVolume });
        setSyringeHint('Syringe type from your last dose');
      } else {
        setManualSyringe({ type: 'Standard', volume: '3 ml' });
        setSyringeHint(null);
      }
      
      // Set injection site if available
      if (lastDose.injectionSite) {
        setSelectedInjectionSite(lastDose.injectionSite);
      }
      
      // Restore original medication input method and values if available
      if (lastDose.medicationInputType && lastDose.medicationInputType === 'concentration') {
        // User originally entered concentration
        setMedicationInputType('concentration');
        setConcentrationAmount(lastDose.concentrationAmount || '');
        setConcentrationUnit((lastDose.concentrationUnit || 'mg/ml') as 'mg/ml' | 'mcg/ml' | 'units/ml');
        setConcentrationHint('From your last dose');
        
        // Clear total amount fields
        setTotalAmount('');
        setSolutionVolume('');
        setTotalAmountHint(null);
        
        console.log('[applyLastDose] Restored concentration inputs:', {
          amount: lastDose.concentrationAmount,
          unit: lastDose.concentrationUnit
        });
        
      } else if (lastDose.medicationInputType && lastDose.medicationInputType === 'totalAmount') {
        // User originally entered total amount
        setMedicationInputType('totalAmount');
        setTotalAmount(lastDose.totalAmount || '');
        setSolutionVolume(lastDose.solutionVolume || '');
        setTotalAmountHint('From your last dose');
        
        // Clear concentration fields
        setConcentrationAmount('');
        if (lastDose.totalAmountUnit) setConcentrationUnit(lastDose.concentrationUnit || `${lastDose.totalAmountUnit}/ml`);
        doseCalculator.setConcentrationExact(lastDose.concentrationExact || null);
        setConcentrationHint(null);
        
        console.log('[applyLastDose] Restored total amount inputs:', {
          totalAmount: lastDose.totalAmount,
          solutionVolume: lastDose.solutionVolume
        });
        
      } else {
        // Fallback for older logs without original input data
        // Try to calculate concentration from dose/volume ratio as before
        console.log('[applyLastDose] No original input data found, falling back to calculated concentration');
        
        if (lastDose.calculatedVolume && lastDose.doseValue) {
          const calculatedConcentration = concentrationFromDose(lastDose.doseValue, lastDose.calculatedVolume);
          const concentrationAmountValue = calculatedConcentration.toString();
          
          setConcentrationAmount(concentrationAmountValue);
          setMedicationInputType('concentration');
          setConcentrationHint('Calculated from your last dose (original input not available)');
          
          // Set concentration unit based on dose unit
          if (lastDose.unit === 'mg') {
            setConcentrationUnit('mg/ml');
          } else if (lastDose.unit === 'mcg') {
            setConcentrationUnit('mcg/ml');
          } else if (lastDose.unit === 'units') {
            setConcentrationUnit('units/ml');
          }
          
          // Clear total amount fields
          setTotalAmount('');
          setSolutionVolume('');
          setTotalAmountHint(null);
        } else {
          // If we can't calculate concentration, default to total amount mode
          setMedicationInputType('totalAmount');
          setConcentrationAmount('');
          setConcentrationUnit('mg/ml');
          setConcentrationHint(null);
          setTotalAmountHint('Please enter the medication strength');
          setTotalAmount('');
          setSolutionVolume('');
        }
      }
      
      // Set to dose step
      setManualStep('dose');
      
      // Add a longer delay to ensure all state updates are complete
      await new Promise(resolve => setTimeout(resolve, 300));
      
      console.log('[applyLastDose] ========== APPLY LAST DOSE COMPLETE ==========');
      console.log('[applyLastDose] Successfully applied last dose, final state should be:', {
        dose: doseValue,
        unit: unitValue,
        substanceName: substanceNameValue,
        medicationInputType: lastDose.medicationInputType || 'concentration',
        manualStep: 'dose'
      });
      
      // Additional debug: Log current state after delay
      console.log('[applyLastDose] 🔍 STATE CHECK: Current dose value after delay:', dose);
      console.log('[applyLastDose] 🔍 STATE CHECK: Current substanceName after delay:', substanceName);
      console.log('[applyLastDose] 🔍 STATE CHECK: Current medicationInputType after delay:', medicationInputType);
      
      return true;
    } catch (error) {
      console.error('[applyLastDose] ========== ERROR IN APPLY LAST DOSE ==========');
      console.error('[applyLastDose] Error applying last dose:', error);
      return false;
    }
  };

  const handleScanAttempt = async () => {
    if (offline) {
      setScanError(SCAN_UNAVAILABLE_MESSAGE);
      setManualStep('dose');
      setScreenStep('manualEntry');
      return;
    }
    console.log('handleScanAttempt: Called', { isProcessing, scansUsed: usageData.scansUsed, limit: usageData.limit });
    
    // A missing guest session is not an exhausted scan allowance.
    if (!user?.uid) {
      setScanError('Could not start the scan. Please try again in a moment.');
      return;
    }

    // Don't proceed if already processing
    if (!acquireScanAttempt(scanAttemptInProgress, isProcessing)) {
      console.log('handleScanAttempt: Already processing, ignoring request');
      return;
    }

    const startArm = mobileScanArm.current;

    // Log scan attempt
    logAnalyticsEvent(ANALYTICS_EVENTS.SCAN_ATTEMPT);
    trackActivation(ACTIVATION_EVENTS.SCAN_START);
    
    setScanNudge(null);
    try {
      const checked: { usage?: ScanUsage } = {};
      const canProceed = await handleCapture(usage => { checked.usage = usage; });
      console.log('handleScanAttempt: canProceed=', canProceed);
      if (!canProceed) {
        console.log('handleScanAttempt: Showing LimitModal');
        openScanLimit();
        return;
      }

      recordLandingCtaStart('scan');
      console.log('handleScanAttempt: Processing image');
    const { captureAndProcessImage } = await import('../../lib/cameraUtils');
    const result = await captureAndProcessImage({
        cameraRef,
        permission,
        isMobileWeb,
        webCameraStream: webCameraStreamRef.current,
        setIsProcessing,
        setProcessingMessage,
        setScanError,
        incrementScansUsed,
        returnIncompleteScan: true,
        onImageReady: startArm ? () => {
          if (mobileScanArm.current === startArm) {
            logAnalyticsEvent(mobileScanCtaEvent('start', startArm));
            mobileScanArm.current = undefined;
          }
        } : undefined,
        onScanUnavailable: () => {
          setManualStep('dose');
          setScreenStep('manualEntry');
        },
      });

      if (result) {
        const mapped = mapScanToDoseInputs(result);
        if (mapped.status === 'needs-input') {
          openManualEntryFromScan(mapped);
          return;
        }
        console.log('handleScanAttempt: Applying scan results', result);
        logAnalyticsEvent(ANALYTICS_EVENTS.SCAN_SUCCESS);
        trackActivation(ACTIVATION_EVENTS.SCAN_SUCCESS);
        recordFirstScanExperimentSuccess();
        const firstLocalScan = await recordSuccessfulScan(user.uid);
        if (checked.usage) {
          setScanNudge({ userId: user.uid, kind: photoUpgradeNudge(checked.usage, firstLocalScan) });
        }
        
        // Track interaction for sign-up prompt
        signUpPrompt.trackInteraction();

        // Capture evaluation data for scan result
        if (evaluationDataCapture && !evaluationDataCapture.isCapturing) {
          const prompt = `Analyze image for syringe and vial details. Identify syringe type, volume, markings and vial substance, concentration, total amount.`;
          
          evaluationDataCapture.captureUserInteraction({
            image: result.capturedImage ? {
              uri: result.capturedImage.uri,
              mimeType: result.capturedImage.mimeType
            } : undefined,
            prompt,
            userIntent: 'scan',
            inputParameters: {
              scanMode: 'ai_vision'
            },
            result: {
              scanResult: {
                syringe: result.syringe,
                vial: result.vial
              },
              success: !!(result.syringe || result.vial)
            }
          }).catch(error => {
            console.error('[NewDoseScreen] Error capturing scan evaluation data:', error);
          });
        }
        
        setPendingScanResult(result);
      } else {
        logAnalyticsEvent(ANALYTICS_EVENTS.SCAN_FAILURE, { reason: 'No results returned' });
        // The capture utility supplies a specific error. Keep it visible on Scan;
        // never replace the user's form with defaults after a failed photo.
        setScanError(error => error || 'We could not read this photo. Try another photo or enter the details manually.');
      }
    } catch (error) {
      console.error('handleScanAttempt: Error=', error);
      
      // Log scan failure with error details
      logAnalyticsEvent(ANALYTICS_EVENTS.SCAN_FAILURE, { 
        reason: error instanceof Error ? error.message : 'Unknown error' 
      });
      
      // Log error event
      logAnalyticsEvent(ANALYTICS_EVENTS.ERROR_OCCURRED, { 
        error_type: 'scan_error',
        error_message: error instanceof Error ? error.message : 'Unknown scan error'
      });
      
      // Ensure isProcessing is reset in case of errors
      setIsProcessing(false);
      
      setScanError('We could not process this photo. Please try again or enter the details manually.');
    } finally {
      scanAttemptInProgress.current = false;
    }
  };

  const openScanLimit = useCallback(() => {
    if (scanLimitOpenRef.current) return;
    scanLimitOpenRef.current = true;
    logAnalyticsEvent(ANALYTICS_EVENTS.SCAN_LIMIT_REACHED);
    logAnalyticsEvent(ANALYTICS_EVENTS.REACH_SCAN_LIMIT);
    setShowLimitModal(true);
  }, []);

  const startScanAppliedRef = useRef<string | null>(null);
  const { handleScanNavigation, beforeFirstScanPrompt, startScheduledDose } = doseCalculator;
  useEffect(() => {
    const scheduled = typeof searchParams.scheduledDose === 'string' ? searchParams.scheduledDose : null;
    const entry = scheduled ?? (searchParams.startScan === 'true' ? 'scan' : null);
    if (!entry) {
      startScanAppliedRef.current = null;
      return;
    }
    if (!isScreenActive || (!scheduled && screenStep !== 'intro') || beforeFirstScanPrompt.isLoading ||
        startScanAppliedRef.current === entry) return;

    let active = true;
    async function start() {
      if (scheduled) {
        const [protocol, history] = await Promise.all([
          loadPrescribedProtocol(user?.uid).catch(() => null),
          getDoseLogHistory(),
        ]);
        if (!active) return;
        const next = protocol && upcomingPrescribedDoses(protocol, history)[0];
        if (!protocol || next !== localDateTimeFields(new Date()).date ||
            protocolOccurrence(protocol, next) !== scheduled) {
          router.replace('/protocol-schedule');
          return;
        }
        resetFullForm();
        startScheduledDose(scheduled);
      }
      startScanAppliedRef.current = entry;
      if (offline) {
        handleSetScreenStep('manualEntry');
      } else if (!hasScanCapacity(usageData.scansUsed, usageData.limit)) {
        openScanLimit();
      } else {
        setNavigatingFromIntro(true);
        void handleScanNavigation();
      }
    }
    void start();
    return () => { active = false; };
  }, [searchParams.startScan, searchParams.scheduledDose, isScreenActive, screenStep, beforeFirstScanPrompt.isLoading,
    offline, handleSetScreenStep, usageData.scansUsed, usageData.limit, openScanLimit, handleScanNavigation,
    startScheduledDose, getDoseLogHistory, resetFullForm, user?.uid]);

  const handleTryAIScan = useCallback(async () => {
    console.log('handleTryAIScan: Called from teaser');
    
    // Check if user has remaining scans
    const canProceed = hasScanCapacity(usageData.scansUsed, usageData.limit);
    if (!canProceed) {
      console.log('handleTryAIScan: Showing LimitModal');
      openScanLimit();
      return;
    }

    // Log that user tried AI scan from teaser
    logAnalyticsEvent(ANALYTICS_EVENTS.SCAN_ATTEMPT, { source: 'teaser' });
    trackActivation(ACTIVATION_EVENTS.SCAN_START, { source: 'teaser' });
    
    // Transition to scan screen
    setScreenStep('scan');
  }, [usageData.scansUsed, usageData.limit, setScreenStep, openScanLimit]);

  const toggleWebFlashlight = async () => {
    if (!isWeb || !webCameraStreamRef.current) return;
    
    try {
      const videoTrack = webCameraStreamRef.current.getVideoTracks()[0];
      if (!videoTrack) {
        console.warn("[WebFlashlight] No video track available");
        return;
      }

      // Check if torch capability is supported
      const capabilities = videoTrack.getCapabilities();
      if (!(capabilities as any).torch) {
        console.warn("[WebFlashlight] Torch not supported on this device");
        return;
      }

      const newFlashlightState = !webFlashlightEnabled;
      console.log(`[WebFlashlight] Setting torch to: ${newFlashlightState}`);
      
      await videoTrack.applyConstraints({
        advanced: [{ torch: newFlashlightState } as any]
      });
      
      setWebFlashlightEnabled(newFlashlightState);
      console.log(`[WebFlashlight] Torch successfully set to: ${newFlashlightState}`);
    } catch (error) {
      console.error("[WebFlashlight] Error toggling flashlight:", error);
      // Silently fail - flashlight is a nice-to-have feature
    }
  };

  // Image preview modal handlers
  const handleImagePreviewRetake = useCallback(() => {
    console.log('[ImagePreview] User chose to retake image');
    setPendingScanResult(null);
    setScanNudge(null);
    // Stay on scan screen for retake
  }, []);

  const handleImagePreviewVerified = (confirmedSubstance: string | null) => {
    if (!pendingScanResult) return;
    openManualEntryFromScan(
      mapScanToDoseInputs(pendingScanResult, { syringeAndVialVerified: true }),
      confirmedSubstance,
    );
    setPendingScanResult(null);
  };

  // Feedback handlers
  const handleFeedbackSubmit = useCallback(async (feedbackType: any, notes?: string) => {
    console.log('[NewDoseScreen] handleFeedbackSubmit called', { feedbackType, feedbackContext });
    if (!feedbackContext) return;
    
    await feedbackStorage.submitFeedback(
      feedbackType,
      feedbackContext.doseInfo,
      notes
    );
    
    // Clear any scan errors before navigating
    setScanError(null);
    console.log('[NewDoseScreen] About to call handleFeedbackComplete');
    handleFeedbackComplete();
  }, [feedbackContext, feedbackStorage, handleFeedbackComplete]);

  const handleFeedbackSkip = useCallback(() => {
    console.log('[NewDoseScreen] handleFeedbackSkip called', { feedbackContext });
    // Clear any scan errors before navigating 
    setScanError(null);
    console.log('[NewDoseScreen] About to call handleFeedbackComplete');
    handleFeedbackComplete();
  }, [handleFeedbackComplete]);

  // Clean up camera resources when component unmounts
  useEffect(() => {
    return () => {
      if (webCameraStreamRef.current) {
        console.log("[WebCamera] Cleaning up camera stream on unmount");
        webCameraStreamRef.current.getTracks().forEach(track => track.stop());
        webCameraStreamRef.current = null;
      }
    };
  }, []);

  console.log('[NewDoseScreen] Rendering', { screenStep });

  const canOfferUpgrade = user?.uid && hasVerifiedUsage && !offline && isFreeScanPlan(usageData);
  const showScanNudge = manualStep === 'dose' && pendingScanResult === null && scanNudge?.userId === user?.uid;
  const showManualNudge = manualStep === 'finalResult' && !calculationError && recommendedMarking &&
    lastActionType !== 'scan' && usageData.scansUsed === 0;
  let nudgeKind: UpgradeNudgeKind | null = null;
  if (screenStep === 'manualEntry' && canOfferUpgrade) {
    if (showScanNudge) nudgeKind = scanNudge?.kind ?? null;
    if (showManualNudge) nudgeKind = 'manualEntry';
  }

  // Tabs retain mounted screens. Hide the entire dose flow and its modals on blur.
  if (!isScreenActive) return null;

  return (
    <View style={styles.container}>
      <Head><title>New Dose | SafeDose</title></Head>
      {offline && (
        <Text accessibilityRole="alert" style={{ padding: 12, color: '#333333', backgroundColor: '#FFF3CD' }}>
          Offline. Manual entry is available. Photo scans and account sync need internet.
        </Text>
      )}
      <View style={styles.header}>
        <Text style={styles.title}>SafeDose</Text>
        {/* Only show subtitle for non-intro screens to avoid redundant "Welcome" text */}
        {screenStep !== 'intro' && (
          <Text style={styles.subtitle}>
            {screenStep === 'beforeFirstScan' && 'Before You Scan'}
            {screenStep === 'scan' && 'Scan Syringe & Vial'}
            {screenStep === 'injectionSiteSelection' && 'Select Injection Site'}
            {screenStep === 'postDoseFeedback' && 'Share Your Experience'}
            {screenStep === 'manualEntry' && (
              `${
                manualStep === 'dose' ? 'Enter Dose' :
                manualStep === 'medicationSource' ? 'Select Medication Type' :
                manualStep === 'concentrationInput' ? 'Enter Concentration' :
                manualStep === 'totalAmountInput' ? 'Enter Total Amount' :
                manualStep === 'reconstitution' ? 'Reconstitution' :
                manualStep === 'syringe' ? 'Select Syringe' :
                manualStep === 'preDoseConfirmation' ? 'Pre-Dose Safety Review' :
                'Calculation Result'
              }`
            )}
          </Text>
        )}
        
        {/* Recovery button that only shows if state health is recovering */}
        {doseCalculator.stateHealth === 'recovering' && (
          <TouchableOpacity 
            onPress={() => {
              doseCalculator.resetFullForm();
              doseCalculator.setScreenStep('intro');
            }}
            style={styles.recoveryButton}
          >
            <Text style={styles.recoveryButtonText}>Reset App</Text>
          </TouchableOpacity>
        )}
      </View>
      <Suspense fallback={null}>{screenStep === 'intro' && (
        <IntroScreen
          setScreenStep={handleSetScreenStep}
          resetFullForm={resetFullForm}
          setNavigatingFromIntro={setNavigatingFromIntro}
          applyLastDose={applyLastDose}
          lastCalculation={doseCalculator.lastCalculation}
          onScanLimit={openScanLimit}
          onScanPress={handleIntroScanPress}
          offline={offline}
          scanAvailable={scanServiceHealth === 'available'}
          scanHealthChecking={scanServiceHealth === 'checking'}
        />
      )}
      {screenStep === 'beforeFirstScan' && (
        <BeforeFirstScanScreen
          onContinue={doseCalculator.handleBeforeFirstScanContinue}
          onBack={doseCalculator.handleBeforeFirstScanBack}
          onDontShowAgain={
            doseCalculator.beforeFirstScanPrompt.showCount > 0
              ? doseCalculator.handleBeforeFirstScanDontShowAgain
              : undefined
          }
          showDontShowAgain={doseCalculator.beforeFirstScanPrompt.showCount > 0}
        />
      )}
      {screenStep === 'scan' && !surveyPrompt && (
        <ScanScreen
          permission={permission}
          onCameraPermissionState={setPermission}
          onCameraPermissionActions={registerCameraPermissionActions}
          permissionStatus={permissionStatus}
          mobileWebPermissionDenied={mobileWebPermissionDenied}
          isProcessing={isProcessing}
          scanError={scanError}
          cameraRef={cameraRef}
          webCameraStream={webCameraStreamRef.current}
          setScreenStep={handleSetScreenStep}
          setManualStep={setManualStep}
          setManualSyringe={(syringe) => setManualSyringe(syringe.volume)}
          setSyringeHint={setSyringeHint}
          setSubstanceName={setSubstanceName}
          setSubstanceNameHint={setSubstanceNameHint}
          setConcentrationAmount={setConcentrationAmount}
          setConcentrationUnit={setConcentrationUnit}
          setConcentrationHint={setConcentrationHint}
          setTotalAmount={setTotalAmount}
          setTotalAmountHint={setTotalAmountHint}
          setMedicationInputType={setMedicationInputType}
          setIsProcessing={setIsProcessing}
          setProcessingMessage={setProcessingMessage}
          setScanError={setScanError}
          resetFullForm={resetScanDetails}
          requestNativeCameraPermission={requestPermission}
          getNativeCameraPermission={getPermission}
          requestWebCameraPermission={requestWebCameraPermission}
          handleGoHome={handleGoHome}
          onCapture={handleScanAttempt}
          webFlashlightEnabled={webFlashlightEnabled}
          webFlashlightSupported={webFlashlightSupported}
          toggleWebFlashlight={toggleWebFlashlight}
        />
      )}
      {screenStep === 'manualEntry' && scanError === SCAN_UNAVAILABLE_MESSAGE && (
        <ScanUnavailableFallback onRetry={() => {
          setScanError(null);
          setScreenStep('scan');
        }} />
      )}
      {screenStep === 'manualEntry' && scanError && scanError !== SCAN_UNAVAILABLE_MESSAGE && (
        <Text accessibilityRole="alert">{scanError}</Text>
      )}
      {scanServiceHealth === 'available' && nudgeKind && user?.uid && (
        <UpgradeNudge key={`${user.uid}:${nudgeKind}`} userId={user.uid} kind={nudgeKind} />
      )}
      {screenStep === 'manualEntry' && (
        <ManualEntryScreen
          manualStep={manualStep}
          dose={dose}
          setDose={setDose}
          unit={unit}
          setUnit={setUnit}
          substanceName={substanceName}
          setSubstanceName={setSubstanceName}
          medicationInputType={medicationInputType}
          setMedicationInputType={setMedicationInputType}
          concentrationAmount={concentrationAmount}
          setConcentrationAmount={setConcentrationAmount}
          concentrationUnit={concentrationUnit}
          setConcentrationUnit={setConcentrationUnit}
          totalAmountUnit={doseCalculator.totalAmountUnit}
          setTotalAmountUnit={doseCalculator.setTotalAmountUnit}
          totalAmount={totalAmount}
          setTotalAmount={setTotalAmount}
          solutionVolume={solutionVolume}
          setSolutionVolume={setSolutionVolume}
          manualSyringe={manualSyringe}
          setManualSyringe={setManualSyringe}
          doseValue={doseValue}
          calculatedVolume={calculatedVolume}
          calculatedConcentration={calculatedConcentration}
          recommendedMarking={recommendedMarking}
          guidance={doseCalculator.guidance}
          calculationError={calculationError}
          formError={formError}
          substanceNameHint={substanceNameHint}
          setSubstanceNameHint={setSubstanceNameHint}
          concentrationHint={concentrationHint}
          setConcentrationHint={setConcentrationHint}
          totalAmountHint={totalAmountHint}
          setTotalAmountHint={setTotalAmountHint}
          syringeHint={syringeHint}
          setSyringeHint={setSyringeHint}
          handleNextDose={handleNextDose}
          handleNextMedicationSource={handleNextMedicationSource}
          handleNextConcentrationInput={handleNextConcentrationInput}
          handleNextTotalAmountInput={handleNextTotalAmountInput}
          handleNextReconstitution={handleNextReconstitution}
          handleCalculateFinal={handleCalculateFinal}
          handleNextPreDoseConfirmation={handleNextPreDoseConfirmation}
          handleBack={handleBack}
          handleStartOver={handleStartOver}
          setScreenStep={handleSetScreenStep}
          handleGoToFeedback={handleGoToFeedback}
          resolveScheduledDose={doseCalculator.resolveScheduledDose}
          onDoseSaved={onDoseSaved}
          lastActionType={lastActionType}
          validateDoseInput={validateDoseInput}
          validateConcentrationInput={validateConcentrationInput}
          usageData={usageData}
          onTryAIScan={handleTryAIScan}
          onApplyPreset={applyDosingPreset}
        />
      )}
      {screenStep === 'injectionSiteSelection' && (
        <InjectionSiteSelector
          doseHistory={doseHistory}
          selectedSite={selectedInjectionSite}
          onSiteSelect={setSelectedInjectionSite}
          onConfirm={handleInjectionSiteSelected}
          onCancel={handleInjectionSiteCancel}
        />
      )}
      {screenStep === 'postDoseFeedback' && feedbackContext && (
        <PostDoseFeedbackScreen
          context={feedbackContext}
          onSubmit={handleFeedbackSubmit}
          onSkip={handleFeedbackSkip}
          isMobileWeb={isMobileWeb}
        />
      )}
      <LimitModal
        visible={showLimitModal}
        isAnonymous={user?.isAnonymous ?? true}
        isPremium={usageData.plan !== 'free'}
        getEmailCaptureToken={user && !hasScanCapacity(usageData.scansUsed, usageData.limit)
          ? () => user.getIdToken()
          : undefined}
        onClose={() => {
          scanLimitOpenRef.current = false;
          setShowLimitModal(false);
        }}
      />
      <LogLimitModal
        visible={showLogLimitModal}
        isAnonymous={user?.isAnonymous ?? true}
        isPremium={logUsageData.plan !== 'free'}
        onClose={handleCloseLogLimitModal}
        onContinueWithoutSaving={handleContinueWithoutSaving}
        triggerReason={logLimitModalTriggerReason}
      />
      <VolumeErrorModal
        message={calculationError}
        visible={showVolumeErrorModal}
        onClose={handleCloseVolumeErrorModal}
        onReEnterVialData={handleReEnterVialData}
        // volumeErrorValue={volumeErrorValue} // Pass if needed by the modal for display
      />
      <ImagePreviewModal
        visible={pendingScanResult !== null}
        imageUri={pendingScanResult?.capturedImage?.uri ?? ''}
        scanResult={pendingScanResult}
        onRetake={handleImagePreviewRetake}
        onVerify={handleImagePreviewVerified}
      />
      {isProcessing && (
        <View style={styles.loadingOverlay}>
          <Text style={styles.loadingText}>{processingMessage}</Text>
        </View>
      )}
      {surveyPrompt && (
        <OnboardingSurvey
          includeWhyHere={surveyPrompt.includeWhyHere}
          sessionCount={surveyPrompt.sessionCount}
          onComplete={onboardingSurvey.finishSurvey}
          isMobileWeb={isMobileWeb}
        />
      )}
      <SignUpPrompt
        visible={signUpPrompt.shouldShowPrompt}
        onSignUp={signUpPrompt.handlePromptClick}
        onDismiss={signUpPrompt.dismissPrompt}
        onShow={signUpPrompt.markPromptShown}
      />
      </Suspense>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: '#F2F2F7',
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden'
  },
  header: { marginTop: 70, marginBottom: 20, paddingHorizontal: 16 },
  title: { fontSize: 28, fontWeight: 'bold', color: '#000000', textAlign: 'center' },
  subtitle: { fontSize: 16, color: '#8E8E93', textAlign: 'center', marginTop: 8 },
  loadingOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0, 0, 0, 0.8)', zIndex: 1000 },
  loadingText: { color: '#fff', marginTop: 15, fontSize: 16 },
  recoveryButton: { backgroundColor: '#ff3b30', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 8, marginTop: 8, alignSelf: 'center' },
  recoveryButtonText: { color: '#ffffff', fontSize: 14, fontWeight: '600' },
});
