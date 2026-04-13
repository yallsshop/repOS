import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Platform, ActivityIndicator, Image, Alert
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import { generateImageWithGemini } from '@/lib/gemini';

const TEMPLATES = [
  {
    id: 'birthday',
    icon: 'gift',
    label: 'Birthday Postcard',
    description: 'Personalized birthday message with their car',
    prompt: (name: string, vehicle: string) =>
      `Create a warm, personalized birthday postcard for a car dealership customer named ${name} who owns a ${vehicle || 'their vehicle'}. Include celebratory elements, the car prominently featured, and text "Happy Birthday ${name}!" in an elegant font. Professional automotive dealership style. Bright, celebratory colors.`,
  },
  {
    id: 'delivery',
    icon: 'truck',
    label: 'Delivery Thank-You',
    description: 'Thank-you card for new car delivery',
    prompt: (name: string, vehicle: string) =>
      `Design a premium automotive thank-you card for ${name} who just purchased ${vehicle || 'a new vehicle'} from us. Show the car with a bow on it or in front of a dealership. Text: "Congratulations ${name}! Welcome to the family." Elegant, professional style with gold accents.`,
  },
  {
    id: 'anniversary',
    icon: 'calendar',
    label: 'Purchase Anniversary',
    description: 'Celebrate their car ownership anniversary',
    prompt: (name: string, vehicle: string) =>
      `Create an automotive service reminder postcard for ${name}'s ${vehicle || 'vehicle'} anniversary. Show the car looking pristine. Text: "Happy 1-Year Anniversary, ${name}! Time for your annual service." Professional dealership branding with blue/silver automotive colors.`,
  },
  {
    id: 'referral',
    icon: 'users',
    label: 'Referral Share Card',
    description: 'Shareable card for referral incentives',
    prompt: (name: string, vehicle: string) =>
      `Design a sleek referral reward card for ${name}. Modern automotive style showing cars and cash rewards. Text: "${name} is sharing a $500 referral bonus! Buy your next vehicle through them and both earn rewards." Bold, attention-grabbing design with gold and black colors.`,
  },
  {
    id: 'payment',
    icon: 'bar-chart-2',
    label: 'Payment Breakdown',
    description: 'Visual payment info graphic',
    prompt: (name: string, vehicle: string) =>
      `Create a clean, professional automotive deal infographic for ${name} showing a ${vehicle || 'vehicle'} purchase breakdown. Display: vehicle image, price $45,000, down payment $5,000, monthly payment $650/mo, 72-month term at 5.9% APR. Modern, minimal design with automotive brand colors. No realistic numbers required.`,
  },
];

export default function MarketingScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { leads, settings } = useApp();

  const [selectedTemplate, setSelectedTemplate] = useState<typeof TEMPLATES[0] | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [vehicleInfo, setVehicleInfo] = useState('');
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [gallery, setGallery] = useState<{ url: string; label: string }[]>([]);

  const topPad = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const botPad = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;

  async function generateAsset() {
    if (!selectedTemplate) { Alert.alert('Select a template first'); return; }
    if (!settings.ai_features_enabled || !settings.gemini_api_key) {
      Alert.alert('AI Required', 'Enable AI features and add your Gemini API key in Settings.');
      return;
    }

    setIsGenerating(true);
    setGeneratedImage(null);

    try {
      const prompt = selectedTemplate.prompt(customerName || 'Customer', vehicleInfo || 'their vehicle');
      const imageUrl = await generateImageWithGemini(
        settings.gemini_api_key,
        settings.preferred_image_model,
        prompt
      );

      if (imageUrl) {
        setGeneratedImage(imageUrl);
        setGallery((prev) => [{ url: imageUrl, label: selectedTemplate.label }, ...prev]);
      } else {
        Alert.alert('Could not generate image. Try a different model in Settings.');
      }
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to generate image');
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={[colors.card, colors.background]}
        style={[styles.header, { paddingTop: topPad + 16 }]}
      >
        <Text style={[styles.title, { color: colors.foreground }]}>Marketing</Text>
        <Text style={[styles.sub, { color: colors.mutedForeground }]}>AI-powered assets & postcards</Text>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: botPad + 100 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Choose Template</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.templateRow}>
            {TEMPLATES.map((t) => (
              <TouchableOpacity
                key={t.id}
                style={[
                  styles.templateCard,
                  {
                    backgroundColor: selectedTemplate?.id === t.id ? colors.primary + '22' : colors.card,
                    borderColor: selectedTemplate?.id === t.id ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => setSelectedTemplate(t)}
              >
                <View style={[styles.templateIcon, { backgroundColor: colors.primary + '18' }]}>
                  <Feather name={t.icon as any} size={20} color={colors.primary} />
                </View>
                <Text style={[styles.templateLabel, { color: colors.foreground }]}>{t.label}</Text>
                <Text style={[styles.templateDesc, { color: colors.mutedForeground }]} numberOfLines={2}>{t.description}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {selectedTemplate && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Personalize</Text>
            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Customer Name</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                value={customerName}
                onChangeText={setCustomerName}
                placeholder="Sarah Chen"
                placeholderTextColor={colors.mutedForeground}
              />
            </View>
            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Vehicle</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                value={vehicleInfo}
                onChangeText={setVehicleInfo}
                placeholder="2025 Chevy Silverado LTZ"
                placeholderTextColor={colors.mutedForeground}
              />
            </View>

            {!settings.ai_features_enabled && (
              <View style={[styles.paywallBanner, { backgroundColor: colors.warning + '18', borderColor: colors.warning + '44' }]}>
                <Feather name="lock" size={14} color={colors.warning} />
                <Text style={[styles.paywallText, { color: colors.warning }]}>
                  Enable AI in Settings to generate images
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={[styles.generateBtn, { backgroundColor: colors.primary, opacity: isGenerating ? 0.7 : 1 }]}
              onPress={generateAsset}
              disabled={isGenerating}
            >
              {isGenerating ? (
                <ActivityIndicator color={colors.primaryForeground} size="small" />
              ) : (
                <>
                  <MaterialCommunityIcons name="auto-fix" size={18} color={colors.primaryForeground} />
                  <Text style={[styles.generateBtnText, { color: colors.primaryForeground }]}>
                    Generate {selectedTemplate.label}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}

        {generatedImage && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Generated Asset</Text>
            <View style={[styles.imageCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Image source={{ uri: generatedImage }} style={styles.generatedImage} resizeMode="contain" />
              <Text style={[styles.imageCaption, { color: colors.mutedForeground }]}>
                {selectedTemplate?.label} for {customerName || 'Customer'}
              </Text>
            </View>
          </View>
        )}

        {gallery.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Asset Gallery</Text>
            <View style={styles.galleryGrid}>
              {gallery.map((item, i) => (
                <View key={i} style={[styles.galleryItem, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Image source={{ uri: item.url }} style={styles.galleryImage} resizeMode="cover" />
                  <Text style={[styles.galleryLabel, { color: colors.mutedForeground }]}>{item.label}</Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  sub: {
    fontSize: 14,
    marginTop: 2,
  },
  scroll: {
    paddingTop: 16,
    gap: 0,
  },
  section: {
    marginBottom: 24,
    paddingHorizontal: 16,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  templateRow: {
    gap: 10,
    paddingRight: 16,
  },
  templateCard: {
    width: 160,
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 8,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 4,
      },
      android: { elevation: 2 },
    }),
  },
  templateIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  templateLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  templateDesc: {
    fontSize: 11,
    lineHeight: 16,
  },
  field: { gap: 6 },
  fieldLabel: { fontSize: 13, fontWeight: '600' },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
  paywallBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  paywallText: {
    fontSize: 13,
    fontWeight: '500',
  },
  generateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 14,
  },
  generateBtnText: {
    fontSize: 16,
    fontWeight: '700',
  },
  imageCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    gap: 8,
    padding: 8,
  },
  generatedImage: {
    width: '100%',
    height: 300,
    borderRadius: 10,
  },
  imageCaption: {
    fontSize: 12,
    textAlign: 'center',
    paddingBottom: 4,
  },
  galleryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  galleryItem: {
    width: '47%',
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  galleryImage: {
    width: '100%',
    height: 120,
  },
  galleryLabel: {
    fontSize: 11,
    padding: 6,
    textAlign: 'center',
  },
});
