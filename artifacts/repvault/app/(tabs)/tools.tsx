import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Alert, Platform, Modal, KeyboardAvoidingView
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';

function calcMonthly(price: number, tradeIn: number, downPayment: number, rate: number, months: number): number {
  const principal = price - tradeIn - downPayment;
  if (principal <= 0) return 0;
  if (rate === 0) return principal / months;
  const r = rate / 100 / 12;
  return (principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
}

function calcCommission(salePrice: number, invoice: number, commissionPct: number, minFlat: number): number {
  const grossProfit = salePrice - invoice;
  const gross = grossProfit * (commissionPct / 100);
  return Math.max(gross, minFlat);
}

export default function ToolsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  const [showPayCalc, setShowPayCalc] = useState(false);
  const [showCommCalc, setShowCommCalc] = useState(false);
  const [showTestDrive, setShowTestDrive] = useState(false);
  const [showVinInfo, setShowVinInfo] = useState(false);

  const [price, setPrice] = useState('');
  const [tradeIn, setTradeIn] = useState('0');
  const [downPayment, setDownPayment] = useState('0');
  const [rate, setRate] = useState('6.9');
  const [term, setTerm] = useState('60');
  const [monthly, setMonthly] = useState<number | null>(null);

  const [salePrice, setSalePrice] = useState('');
  const [invoice, setInvoice] = useState('');
  const [commPct, setCommPct] = useState('25');
  const [minFlat, setMinFlat] = useState('150');
  const [commResult, setCommResult] = useState<number | null>(null);

  const [tdName, setTdName] = useState('');
  const [tdVehicle, setTdVehicle] = useState('');
  const [tdNotes, setTdNotes] = useState('');
  const [tdLogs, setTdLogs] = useState<{ name: string; vehicle: string; notes: string; time: string }[]>([]);

  const [vin, setVin] = useState('');
  const [vinData, setVinData] = useState<Record<string, string> | null>(null);

  const topPad = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const botPad = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;

  function computePayment() {
    const p = parseFloat(price) || 0;
    const t = parseFloat(tradeIn) || 0;
    const d = parseFloat(downPayment) || 0;
    const r = parseFloat(rate) || 0;
    const mo = parseInt(term) || 60;
    setMonthly(calcMonthly(p, t, d, r, mo));
  }

  function computeCommission() {
    const sp = parseFloat(salePrice) || 0;
    const inv = parseFloat(invoice) || 0;
    const cp = parseFloat(commPct) || 25;
    const mf = parseFloat(minFlat) || 150;
    setCommResult(calcCommission(sp, inv, cp, mf));
  }

  function logTestDrive() {
    if (!tdName) { Alert.alert('Enter customer name'); return; }
    setTdLogs((prev) => [{
      name: tdName, vehicle: tdVehicle, notes: tdNotes,
      time: new Date().toLocaleTimeString(),
    }, ...prev]);
    setTdName(''); setTdVehicle(''); setTdNotes('');
    Alert.alert('Test drive logged!');
  }

  function lookupVin() {
    if (vin.length < 17) { Alert.alert('Enter a valid 17-character VIN'); return; }
    setVinData({
      Year: '2025',
      Make: 'Toyota',
      Model: 'Tacoma',
      Trim: 'TRD Off-Road',
      Engine: '2.4L Turbo 4-cyl',
      Drivetrain: '4WD',
      Fuel: 'Gasoline',
      'Body Style': 'Pickup Truck',
    });
  }

  const toolCards = [
    {
      icon: 'calculator',
      label: 'Payment Calculator',
      sub: 'Estimate monthly payments',
      onPress: () => setShowPayCalc(true),
      color: colors.info,
    },
    {
      icon: 'trending-up',
      label: 'Commission Forecaster',
      sub: 'Estimate your gross',
      onPress: () => setShowCommCalc(true),
      color: colors.success,
    },
    {
      icon: 'navigation',
      label: 'Test Drive Logger',
      sub: 'Log and track test drives',
      onPress: () => setShowTestDrive(true),
      color: colors.warning,
    },
    {
      icon: 'search',
      label: 'VIN Lookup',
      sub: 'Decode vehicle info',
      onPress: () => setShowVinInfo(true),
      color: colors.primary,
    },
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={[colors.card, colors.background]}
        style={[styles.header, { paddingTop: topPad + 16 }]}
      >
        <Text style={[styles.title, { color: colors.foreground }]}>Tools</Text>
        <Text style={[styles.sub, { color: colors.mutedForeground }]}>Lot & sales utilities</Text>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: botPad + 100 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.grid}>
          {toolCards.map((card) => (
            <TouchableOpacity
              key={card.label}
              style={[styles.toolCard, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={card.onPress}
              activeOpacity={0.75}
            >
              <View style={[styles.toolIcon, { backgroundColor: card.color + '18' }]}>
                <Feather name={card.icon as any} size={22} color={card.color} />
              </View>
              <Text style={[styles.toolLabel, { color: colors.foreground }]}>{card.label}</Text>
              <Text style={[styles.toolSub, { color: colors.mutedForeground }]}>{card.sub}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {tdLogs.length > 0 && (
          <View style={styles.logsSection}>
            <Text style={[styles.logsTitle, { color: colors.foreground }]}>Today's Test Drives</Text>
            {tdLogs.map((log, i) => (
              <View key={i} style={[styles.logItem, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <MaterialCommunityIcons name="car" size={16} color={colors.primary} />
                <View style={styles.logInfo}>
                  <Text style={[styles.logName, { color: colors.foreground }]}>{log.name}</Text>
                  <Text style={[styles.logVehicle, { color: colors.mutedForeground }]}>{log.vehicle} · {log.time}</Text>
                  {log.notes ? <Text style={[styles.logNotes, { color: colors.mutedForeground }]}>{log.notes}</Text> : null}
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <Modal visible={showPayCalc} animationType="slide" presentationStyle="pageSheet">
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <View style={[styles.modal, { backgroundColor: colors.background }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>Payment Calculator</Text>
              <TouchableOpacity onPress={() => setShowPayCalc(false)}>
                <Feather name="x" size={22} color={colors.foreground} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.modalBody}>
              {[
                { label: 'Vehicle Price ($)', value: price, setter: setPrice, placeholder: '50000' },
                { label: 'Trade-In Value ($)', value: tradeIn, setter: setTradeIn, placeholder: '0' },
                { label: 'Down Payment ($)', value: downPayment, setter: setDownPayment, placeholder: '0' },
                { label: 'Interest Rate (%)', value: rate, setter: setRate, placeholder: '6.9' },
                { label: 'Term (months)', value: term, setter: setTerm, placeholder: '60' },
              ].map(({ label, value, setter, placeholder }) => (
                <View key={label} style={styles.field}>
                  <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>{label}</Text>
                  <TextInput
                    style={[styles.fieldInput, { backgroundColor: colors.muted, color: colors.foreground, borderColor: colors.border }]}
                    value={value}
                    onChangeText={setter}
                    keyboardType="decimal-pad"
                    placeholder={placeholder}
                    placeholderTextColor={colors.mutedForeground}
                  />
                </View>
              ))}
              <TouchableOpacity style={[styles.calcBtn, { backgroundColor: colors.primary }]} onPress={computePayment}>
                <Text style={[styles.calcBtnText, { color: colors.primaryForeground }]}>Calculate</Text>
              </TouchableOpacity>
              {monthly !== null && (
                <View style={[styles.result, { backgroundColor: colors.card, borderColor: colors.primary + '55' }]}>
                  <Text style={[styles.resultLabel, { color: colors.mutedForeground }]}>Estimated Monthly</Text>
                  <Text style={[styles.resultValue, { color: colors.primary }]}>${monthly.toFixed(2)}/mo</Text>
                  <Text style={[styles.resultSub, { color: colors.mutedForeground }]}>
                    {term} months @ {rate}% APR
                  </Text>
                </View>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={showCommCalc} animationType="slide" presentationStyle="pageSheet">
        <View style={[styles.modal, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Commission Forecaster</Text>
            <TouchableOpacity onPress={() => setShowCommCalc(false)}>
              <Feather name="x" size={22} color={colors.foreground} />
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody}>
            {[
              { label: 'Sale Price ($)', value: salePrice, setter: setSalePrice },
              { label: 'Invoice / Cost ($)', value: invoice, setter: setInvoice },
              { label: 'Commission % of Gross', value: commPct, setter: setCommPct },
              { label: 'Minimum Flat ($)', value: minFlat, setter: setMinFlat },
            ].map(({ label, value, setter }) => (
              <View key={label} style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>{label}</Text>
                <TextInput
                  style={[styles.fieldInput, { backgroundColor: colors.muted, color: colors.foreground, borderColor: colors.border }]}
                  value={value}
                  onChangeText={setter}
                  keyboardType="decimal-pad"
                  placeholderTextColor={colors.mutedForeground}
                />
              </View>
            ))}
            <TouchableOpacity style={[styles.calcBtn, { backgroundColor: colors.primary }]} onPress={computeCommission}>
              <Text style={[styles.calcBtnText, { color: colors.primaryForeground }]}>Calculate</Text>
            </TouchableOpacity>
            {commResult !== null && (
              <View style={[styles.result, { backgroundColor: colors.card, borderColor: colors.success + '55' }]}>
                <Text style={[styles.resultLabel, { color: colors.mutedForeground }]}>Estimated Commission</Text>
                <Text style={[styles.resultValue, { color: colors.success }]}>${commResult.toFixed(2)}</Text>
                <Text style={[styles.resultSub, { color: colors.mutedForeground }]}>
                  Gross: ${(parseFloat(salePrice || '0') - parseFloat(invoice || '0')).toLocaleString()}
                </Text>
              </View>
            )}
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={showTestDrive} animationType="slide" presentationStyle="pageSheet">
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <View style={[styles.modal, { backgroundColor: colors.background }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>Log Test Drive</Text>
              <TouchableOpacity onPress={() => setShowTestDrive(false)}>
                <Feather name="x" size={22} color={colors.foreground} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.modalBody}>
              {[
                { label: 'Customer Name', value: tdName, setter: setTdName, placeholder: 'John Smith' },
                { label: 'Vehicle', value: tdVehicle, setter: setTdVehicle, placeholder: '2025 Toyota Tacoma' },
                { label: 'Notes', value: tdNotes, setter: setTdNotes, placeholder: 'Customer feedback, next steps...' },
              ].map(({ label, value, setter, placeholder }) => (
                <View key={label} style={styles.field}>
                  <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>{label}</Text>
                  <TextInput
                    style={[styles.fieldInput, { backgroundColor: colors.muted, color: colors.foreground, borderColor: colors.border }]}
                    value={value}
                    onChangeText={setter}
                    placeholder={placeholder}
                    placeholderTextColor={colors.mutedForeground}
                    multiline={label === 'Notes'}
                    numberOfLines={label === 'Notes' ? 3 : 1}
                  />
                </View>
              ))}
              <TouchableOpacity style={[styles.calcBtn, { backgroundColor: colors.primary }]} onPress={logTestDrive}>
                <Text style={[styles.calcBtnText, { color: colors.primaryForeground }]}>Log Test Drive</Text>
              </TouchableOpacity>
              {tdLogs.slice(0, 3).map((log, i) => (
                <View key={i} style={[styles.logItem, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={[styles.logName, { color: colors.foreground }]}>{log.name} · {log.time}</Text>
                  <Text style={[styles.logVehicle, { color: colors.mutedForeground }]}>{log.vehicle}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={showVinInfo} animationType="slide" presentationStyle="pageSheet">
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <View style={[styles.modal, { backgroundColor: colors.background }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>VIN Lookup</Text>
              <TouchableOpacity onPress={() => setShowVinInfo(false)}>
                <Feather name="x" size={22} color={colors.foreground} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.modalBody}>
              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>VIN Number</Text>
                <TextInput
                  style={[styles.fieldInput, { backgroundColor: colors.muted, color: colors.foreground, borderColor: colors.border }]}
                  value={vin}
                  onChangeText={(t) => setVin(t.toUpperCase())}
                  placeholder="Enter 17-digit VIN"
                  placeholderTextColor={colors.mutedForeground}
                  maxLength={17}
                  autoCapitalize="characters"
                />
              </View>
              <TouchableOpacity style={[styles.calcBtn, { backgroundColor: colors.primary }]} onPress={lookupVin}>
                <Text style={[styles.calcBtnText, { color: colors.primaryForeground }]}>Lookup VIN</Text>
              </TouchableOpacity>
              {vinData && (
                <View style={[styles.vinResult, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  {Object.entries(vinData).map(([key, val]) => (
                    <View key={key} style={[styles.vinRow, { borderBottomColor: colors.border }]}>
                      <Text style={[styles.vinKey, { color: colors.mutedForeground }]}>{key}</Text>
                      <Text style={[styles.vinVal, { color: colors.foreground }]}>{val}</Text>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 16,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  toolCard: {
    width: '47%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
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
  toolIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  toolSub: {
    fontSize: 12,
  },
  logsSection: {
    gap: 8,
    marginTop: 8,
  },
  logsTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  logItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
  },
  logInfo: { flex: 1, gap: 2 },
  logName: { fontSize: 14, fontWeight: '600' },
  logVehicle: { fontSize: 12 },
  logNotes: { fontSize: 12, marginTop: 2 },
  modal: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  modalBody: {
    padding: 20,
    gap: 16,
  },
  field: { gap: 6 },
  fieldLabel: { fontSize: 13, fontWeight: '600' },
  fieldInput: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
  calcBtn: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  calcBtnText: {
    fontSize: 16,
    fontWeight: '700',
  },
  result: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
    gap: 4,
  },
  resultLabel: { fontSize: 13, fontWeight: '600' },
  resultValue: { fontSize: 32, fontWeight: '800' },
  resultSub: { fontSize: 12 },
  vinResult: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  vinRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  vinKey: { fontSize: 13 },
  vinVal: { fontSize: 13, fontWeight: '600' },
});
