import { Link } from 'expo-router';
import { Text, View } from 'react-native';
import HelpPage, { helpLinkStyle } from '../components/HelpPage';

const sectionStyle = { fontSize: 18, fontWeight: '700' as const, color: '#111827' };
const bodyStyle = { fontSize: 16, lineHeight: 24, color: '#1f2937' };

export default function InstitutionsPage() {
  return (
    <HelpPage
      title="SafeDose for care and education teams"
      backHref="/"
      backLabel="Back to SafeDose"
      description="A simple way to review syringe measurements and reconstitution math with people who use prescribed injectable medication."
    >
      <View style={{ gap: 8 }}>
        <Text style={sectionStyle}>Clinics and hospital systems</Text>
        <Text style={bodyStyle}>
          Share SafeDose as a patient education aid when someone needs to check the relationship between a prescribed amount, medication strength, and syringe volume.
        </Text>
      </View>
      <View style={{ gap: 8 }}>
        <Text style={sectionStyle}>University health programs</Text>
        <Text style={bodyStyle}>
          Offer learners a clear, self-guided way to practice measurement math and understand why mg, mL, and syringe units are different.
        </Text>
      </View>
      <View style={{ gap: 8 }}>
        <Text style={sectionStyle}>School nurses</Text>
        <Text style={bodyStyle}>
          Point families to a measurement aid for their own review of a prescribed dose, alongside the student’s care plan and the school’s medication procedures.
        </Text>
      </View>
      <Text style={bodyStyle}>
        SafeDose is an educational measurement aid. It does not determine whether a medication or dose is clinically appropriate, replace a prescription label or professional guidance, or serve as a clinical record system. Confirm every result with the prescription and a licensed clinician or pharmacist. Do not enter student or patient information.
      </Text>
      <Link href="/support" style={helpLinkStyle}>Contact SafeDose about organizational use</Link>
    </HelpPage>
  );
}
