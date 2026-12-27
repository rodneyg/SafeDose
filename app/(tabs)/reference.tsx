import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, TextInput, Modal, Platform } from 'react-native';
import { Star, MessageSquare, X } from 'lucide-react-native';
import { addDocWithEnv } from '../../lib/firestoreWithEnv';
import { isMobileWeb } from '../../lib/utils';

interface CommonDose {
  compound: string;
  dosageRange: string;
  notes: string;
  isPopular?: boolean;
}

const COMMON_DOSES: CommonDose[] = [
  {
    compound: 'BPC-157',
    dosageRange: '200–500mcg daily',
    notes: 'Often used for injury healing',
    isPopular: true,
  },
  {
    compound: 'CJC-1295',
    dosageRange: '1000mcg 2–3x/week',
    notes: 'Growth hormone support',
    isPopular: true,
  },
  {
    compound: 'TB-500',
    dosageRange: '2.0–2.5mg weekly',
    notes: 'Tissue and injury recovery',
    isPopular: true,
  },
  {
    compound: 'Semaglutide',
    dosageRange: '0.25–1mg weekly',
    notes: 'GLP-1 agonist for weight management',
    isPopular: true,
  },
  {
    compound: 'Tirzepatide',
    dosageRange: '2.5–15mg weekly',
    notes: 'Dual GLP-1/GIP agonist for weight loss',
    isPopular: true,
  },
  {
    compound: 'Ipamorelin',
    dosageRange: '200–300mcg 2–3x/day',
    notes: 'Growth hormone releasing peptide',
  },
  {
    compound: 'Melanotan II',
    dosageRange: '0.25–1mg daily',
    notes: 'Tanning and appetite suppression',
  },
  {
    compound: 'PT-141',
    dosageRange: '0.5–2mg as needed',
    notes: 'Sexual enhancement',
  },
  {
    compound: 'IGF-1 LR3',
    dosageRange: '20–40mcg daily',
    notes: 'Muscle growth and recovery',
  },
  {
    compound: 'Hexarelin',
    dosageRange: '100mcg 2–3x/day',
    notes: 'Growth hormone release',
  },
  {
    compound: 'Liraglutide',
    dosageRange: '0.6–3mg daily',
    notes: 'GLP-1 agonist for appetite control',
  },
  {
    compound: 'Dulaglutide',
    dosageRange: '0.75–1.5mg weekly',
    notes: 'GLP-1 agonist for metabolic support',
  },
  {
    compound: 'Exenatide',
    dosageRange: '5–10mcg 2x/day',
    notes: 'GLP-1 agonist for blood sugar control',
  },
  {
    compound: 'GHK-Cu',
    dosageRange: '1–3mg daily',
    notes: 'Copper peptide for skin repair and anti-aging',
    isPopular: true,
  },
  {
    compound: 'Matrixyl',
    dosageRange: '0.5–2mg topically',
    notes: 'Palmitoyl pentapeptide for collagen synthesis',
  },
  {
    compound: 'SNAP-8',
    dosageRange: '1–5mg topically',
    notes: 'Acetyl octapeptide for wrinkle reduction',
  },
  {
    compound: 'Epithalon',
    dosageRange: '5–10mg daily',
    notes: 'Tetrapeptide for anti-aging and longevity',
  },
  {
    compound: 'Thymosin Alpha-1',
    dosageRange: '1.6mg 2x/week',
    notes: 'Immune support and anti-aging peptide',
  },
  // Stem Cell and Advanced Recovery Therapies
  {
    compound: 'NAD+',
    dosageRange: '50–500mg IV',
    notes: 'Cellular energy and anti-aging (clinical administration)',
    isPopular: true,
  },
  {
    compound: 'Exosomes',
    dosageRange: 'Clinical protocols vary',
    notes: 'Regenerative therapy (professional administration only)',
  },
  {
    compound: 'PRP (Platelet-Rich Plasma)',
    dosageRange: 'Clinical protocols vary',
    notes: 'Autologous healing therapy (medical procedure)',
  },
  // Performance and Recovery Compounds
  {
    compound: 'Cerebrolysin',
    dosageRange: '5–30ml IV',
    notes: 'Neuroprotection and cognitive support (clinical use)',
  },
  {
    compound: 'Thymosin Beta-4',
    dosageRange: '2–5mg weekly',
    notes: 'Advanced tissue repair and recovery',
  },
  {
    compound: 'Follistatin 344',
    dosageRange: '100mcg daily',
    notes: 'Muscle growth and myostatin inhibition',
  },
  {
    compound: 'AOD 9604',
    dosageRange: '300mcg daily',
    notes: 'Fat loss peptide derived from growth hormone',
  },
  {
    compound: 'MOTS-c',
    dosageRange: '5–10mg weekly',
    notes: 'Mitochondrial peptide for metabolic enhancement',
  },
  {
    compound: 'Humanin',
    dosageRange: '2–5mg weekly',
    notes: 'Mitochondrial-derived longevity peptide',
  },
  {
    compound: 'Dihexa',
    dosageRange: '1–10mg daily',
    notes: 'Cognitive enhancement and neuroprotection',
  },
];

function showSuggestionAlert(title: string, message: string, onDismiss?: () => void) {
  if (Platform.OS === 'web') {
    window.alert(`${title}\n\n${message}`);
    onDismiss?.();
    return;
  }

  Alert.alert(title, message, [{ text: 'OK', onPress: onDismiss }]);
}

export default function ReferenceScreen() {
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [compoundName, setCompoundName] = useState('');
  const [dosageRange, setDosageRange] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const cancelButton = useRef<View>(null);
  const submitButton = useRef<View>(null);

  const wrapReverseTab = (event: React.KeyboardEvent) => {
    if (event.key === 'Tab' && event.shiftKey) {
      // The web modal's default reverse wrap can land on the scroll container.
      event.preventDefault();
      (isSubmitting ? cancelButton : submitButton).current?.focus();
    }
  };

  const handleSuggestCompound = () => {
    setShowFeedbackModal(true);
  };

  const handleSubmitSuggestion = async () => {
    if (!compoundName.trim()) {
      showSuggestionAlert('Error', 'Please enter a compound name.');
      return;
    }

    console.log('[SuggestCompound] Starting submission...', {
      compoundName: compoundName.trim(),
      dosageRange: dosageRange.trim(),
      notes: notes.trim(),
    });

    setIsSubmitting(true);
    try {
      // Store suggestion in Firebase
      const docData = {
        compoundName: compoundName.trim(),
        dosageRange: dosageRange.trim(),
        notes: notes.trim(),
        timestamp: new Date(),
        userAgent: typeof window !== 'undefined' ? window.navigator.userAgent : 'Unknown',
      };

      console.log('[SuggestCompound] Submitting to Firebase...', docData);
      
      const [{ collection }, { getDbInstance }] = await Promise.all([import('firebase/firestore'), import('../../lib/firebase')]);
      const docRef = await addDocWithEnv(collection(await getDbInstance(), 'compound-suggestions'), docData);
      
      console.log('[SuggestCompound] Successfully submitted to Firebase', { docId: docRef.id });

      showSuggestionAlert(
        'Thank you!',
        'Your compound suggestion has been submitted successfully.',
        () => setShowFeedbackModal(false)
      );

      // Reset form
      setCompoundName('');
      setDosageRange('');
      setNotes('');
    } catch (error) {
      console.error('[SuggestCompound] Error submitting compound suggestion:', error);
      console.error('[SuggestCompound] Error details:', {
        message: (error as Error)?.message || 'Unknown error',
        stack: (error as Error)?.stack,
        name: (error as Error)?.name || 'Error'
      });
      
      showSuggestionAlert('Error', 'Failed to submit suggestion. Please try again later.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCloseFeedbackModal = () => {
    setShowFeedbackModal(false);
    setCompoundName('');
    setDosageRange('');
    setNotes('');
  };

  const renderDoseRow = (dose: CommonDose, index: number) => (
    <View key={index} style={[styles.tableRow, index % 2 === 0 && styles.tableRowEven]}>
      <View style={styles.compoundCell}>
        <View style={styles.compoundHeader}>
          <Text style={styles.compoundName}>{dose.compound}</Text>
          {dose.isPopular && (
            <View style={styles.popularBadge}>
              <Star size={12} color="#fff" fill="#fff" />
              <Text style={styles.popularText}>Most Searched</Text>
            </View>
          )}
        </View>
      </View>
      <View style={styles.dosageCell}>
        <Text style={styles.dosageText}>{dose.dosageRange}</Text>
      </View>
      <View style={styles.notesCell}>
        <Text style={styles.notesText}>{dose.notes}</Text>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Fixed Disclaimer */}
      <View style={styles.disclaimerContainer}>
        <Text style={styles.disclaimerText}>
          ⚠️ This information is for educational purposes only. SafeDose is NOT a medical device and does NOT provide medical advice, diagnose conditions, or recommend dosages. These dosage ranges are typical examples only - always follow your healthcare provider's prescription exactly. Many of these interventions require professional medical supervision.
        </Text>
      </View>

      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Performance & Recovery Reference</Text>
          <Text style={styles.subtitle}>
            Peptides, hormones, stem cells, and advanced interventions
          </Text>
        </View>

        {/* Table Header */}
        <View style={styles.tableHeader}>
          <View style={styles.compoundHeaderCell}>
            <Text style={styles.headerText}>Compound</Text>
          </View>
          <View style={styles.dosageHeaderCell}>
            <Text style={styles.headerText}>Common Range</Text>
          </View>
          <View style={styles.notesHeaderCell}>
            <Text style={styles.headerText}>Notes / Use Cases</Text>
          </View>
        </View>

        {/* Table Content */}
        <View style={styles.tableContainer}>
          {COMMON_DOSES.map((dose, index) => renderDoseRow(dose, index))}
        </View>

        {/* Feedback Section */}
        <View nativeID="suggest-compound-section" style={styles.feedbackSection}>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.feedbackButton}
            onPress={handleSuggestCompound}
          >
            <MessageSquare size={16} color="#005DBF" />
            <Text style={styles.feedbackButtonText}>
              Suggest a compound to add
            </Text>
          </TouchableOpacity>
        </View>

        {/* Additional Info */}
        <View style={styles.additionalInfo}>
          <Text style={styles.infoTitle}>Important Notes:</Text>
          <Text style={styles.infoText}>
            • Dosages can vary significantly based on individual factors
          </Text>
          <Text style={styles.infoText}>
            • Start with lower doses and adjust as needed
          </Text>
          <Text style={styles.infoText}>
            • Frequency and timing may vary by compound and individual goals
          </Text>
          <Text style={styles.infoText}>
            • Many advanced therapies require clinical administration
          </Text>
          <Text style={styles.infoText}>
            • Always verify compound purity and authenticity
          </Text>
          <Text style={styles.infoText}>
            • Professional athletic use may be subject to anti-doping regulations
          </Text>
        </View>
      </ScrollView>

      {/* Feedback Modal */}
      <Modal
        accessibilityLabel="Suggest a Compound"
        visible={showFeedbackModal}
        animationType="fade"
        transparent
        onRequestClose={handleCloseFeedbackModal}
      >
        <View style={styles.modalOverlay}>
          <View nativeID="suggest-compound-dialog" style={[styles.modalContainer, isMobileWeb && styles.modalContainerMobile]}>
            <View
              style={styles.modalHeader}
              {...(Platform.OS === 'web' && { onKeyDown: wrapReverseTab })}
            >
              <Text style={styles.modalTitle}>Suggest a Compound</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close suggestion form"
                style={styles.closeButton}
                onPress={handleCloseFeedbackModal}
              >
                <X size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalContent} showsVerticalScrollIndicator={false}>
              <Text style={styles.modalDescription}>
                Help us expand our reference list by suggesting a compound and its common dosage information.
              </Text>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Compound Name *</Text>
                <TextInput
                  style={styles.textInput}
                  accessibilityLabel="Compound Name"
                  {...(Platform.OS === 'web' && { 'aria-required': true })}
                  value={compoundName}
                  onChangeText={setCompoundName}
                  placeholder="e.g., GHRP-6"
                  placeholderTextColor="#62626D"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Common Dosage Range</Text>
                <TextInput
                  style={styles.textInput}
                  accessibilityLabel="Common Dosage Range"
                  value={dosageRange}
                  onChangeText={setDosageRange}
                  placeholder="e.g., 100-200mcg 2x/day"
                  placeholderTextColor="#62626D"
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Notes / Use Cases</Text>
                <TextInput
                  style={[styles.textInput, styles.textArea]}
                  accessibilityLabel="Notes / Use Cases"
                  value={notes}
                  onChangeText={setNotes}
                  placeholder="e.g., Growth hormone releasing peptide"
                  placeholderTextColor="#62626D"
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                />
              </View>

              <View style={styles.buttonContainer}>
                <TouchableOpacity
                  ref={cancelButton}
                  accessibilityRole="button"
                  style={styles.cancelButton}
                  onPress={handleCloseFeedbackModal}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
                
                <TouchableOpacity
                  ref={submitButton}
                  accessibilityRole="button"
                  style={[styles.submitButton, isSubmitting && styles.submitButtonDisabled]}
                  onPress={handleSubmitSuggestion}
                  disabled={isSubmitting}
                >
                  <Text style={[styles.submitButtonText, isSubmitting && styles.submitButtonTextDisabled]}>
                    {isSubmitting ? 'Submitting...' : 'Submit Suggestion'}
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  disclaimerContainer: {
    backgroundColor: '#FFF3CD',
    borderBottomWidth: 1,
    borderBottomColor: '#FFEAA7',
    paddingHorizontal: 16,
    paddingVertical: 12,
    ...(!isMobileWeb && {
      paddingTop: 16, // Extra padding for mobile status bar
    }),
  },
  disclaimerText: {
    fontSize: 13,
    color: '#856404',
    textAlign: 'center',
    fontWeight: '500',
    lineHeight: 18,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 20,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#000',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#F8F9FA',
    borderBottomWidth: 2,
    borderBottomColor: '#E5E5EA',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  compoundHeaderCell: {
    flex: 2,
  },
  dosageHeaderCell: {
    flex: 2,
    paddingLeft: 8,
  },
  notesHeaderCell: {
    flex: 3,
    paddingLeft: 8,
  },
  headerText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  tableContainer: {
    backgroundColor: '#fff',
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
    minHeight: 60,
  },
  tableRowEven: {
    backgroundColor: '#FAFAFA',
  },
  compoundCell: {
    flex: 2,
    justifyContent: 'center',
  },
  compoundHeader: {
    flexDirection: 'column',
    gap: 4,
  },
  compoundName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
  },
  popularBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#6D3CC3',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
    alignSelf: 'flex-start',
    gap: 3,
  },
  popularText: {
    fontSize: 10,
    color: '#fff',
    fontWeight: '500',
  },
  dosageCell: {
    flex: 2,
    paddingLeft: 8,
    justifyContent: 'center',
  },
  dosageText: {
    fontSize: 14,
    color: '#005DBF',
    fontWeight: '500',
  },
  notesCell: {
    flex: 3,
    paddingLeft: 8,
    justifyContent: 'center',
  },
  notesText: {
    fontSize: 14,
    color: '#666',
    lineHeight: 18,
  },
  feedbackSection: {
    paddingHorizontal: 16,
    paddingVertical: 24,
    backgroundColor: '#fff',
    marginTop: 16,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#E5E5EA',
  },
  feedbackButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: '#F8F9FA',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E5EA',
    gap: 8,
  },
  feedbackButtonText: {
    fontSize: 14,
    color: '#005DBF',
    fontWeight: '500',
  },
  additionalInfo: {
    paddingHorizontal: 16,
    paddingVertical: 20,
    backgroundColor: '#fff',
    marginTop: 16,
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
    marginBottom: 12,
  },
  infoText: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
    marginBottom: 6,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContainer: {
    backgroundColor: '#fff',
    borderRadius: 16,
    margin: 20,
    maxWidth: 500,
    width: '90%',
    maxHeight: '80%',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  modalContainerMobile: {
    margin: 16,
    width: '95%',
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#000',
  },
  closeButton: {
    padding: 8,
    marginRight: -8,
  },
  modalContent: {
    flex: 1,
    paddingHorizontal: 24,
    paddingVertical: 20,
  },
  modalDescription: {
    fontSize: 16,
    color: '#666',
    lineHeight: 24,
    marginBottom: 28,
  },
  inputGroup: {
    marginBottom: 24,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
    marginBottom: 8,
  },
  textInput: {
    backgroundColor: '#F8F9FA',
    borderWidth: 1.5,
    borderColor: '#858590',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: '#000',
    lineHeight: 20,
  },
  textArea: {
    height: 90,
    textAlignVertical: 'top',
    paddingTop: 14,
  },
  buttonContainer: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
    marginBottom: 24,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: '#F8F9FA',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E5E5EA',
  },
  cancelButtonText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '600',
  },
  submitButton: {
    flex: 1.2,
    backgroundColor: '#005DBF',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#005DBF',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  submitButtonDisabled: {
    backgroundColor: '#C7C7CC',
    shadowOpacity: 0,
    elevation: 0,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  submitButtonTextDisabled: {
    color: '#8E8E93',
  },
});
