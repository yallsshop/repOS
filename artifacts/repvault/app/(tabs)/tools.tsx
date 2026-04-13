import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Alert, Platform, Modal, KeyboardAvoidingView,
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';

function calcMonthly(principal: number, rate: number, months: number): number {
  if (principal <= 0) return 0;
  if (rate === 0) return principal / months;
  const r = rate / 100 / 12;
  return (principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
}

export default function ToolsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { settings, estimateCommission, calcOTDPrice } = useApp();

  const [showPayCalc, setShowPayCalc] = useState(false);
  const [showCommCalc, setShowCommCalc] = useState(false);
  const [showTestDrive, setShowTestDrive] = useState(false);
  const [showVinInfo, setShowVinInfo] = useState(false);

  const [price, setPrice] = useState('');
  const [tradeIn, setTradeIn] = useState('0');
  const [downPayment, setDownPayment] = useState('0');
  const [rate, setRate] = useState('6.9');
  const [term, setTerm] = useState('60');
  const [payResult, setPayResult] = useState<{ monthly: number; otdPrice: number; fees: Record<string, number> } | null>(null);

  const [salePrice, setSalePrice] = useState('');
  const [invoice, setInvoice] = useState('');
  const [backEndGross, setBackEndGross] = useState('0');
  const [commResult, setCommResult] = useState<{ frontGross: number; commission: number } | null>(null);

  const [tdName, setTdName] = useState('');
  const [tdVehicle, setTdVehicle] = useState('');
  const [tdNotes, setTdNotes] = useState('');
  const [tdLogs, setTdLogs] = useState<{ name: string; vehicle: string; notes: string; time: string }[]>([]);

  const [vin, setVin] = useState('');
  const [vinData, setVinData] = useState<Record<string, string> | null>(null);

  const topPad = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const botPad = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;

  const { dealer_fees, commission_formula } = settings;
  const hasCustomFees = dealer_fees.doc_fee > 0 || dealer_fees.tax_rate > 0;

  function computePayment() {
    const p = parseFloat(price) || 0;
    const t = parseFloat(tradeIn) || 0;
    const d = parseFloat(downPayment) || 0;
    const r = parseFloat(rate) || 0;
    const mo = parseInt(term) || 60;
    const { otdPrice, fees } = calcOTDPrice(p, t, d);
    const financedAmount = otdPrice;
    const monthly = calcMonthly(financedAmount, r, mo);
    setPayResult({ monthly, otdPrice, fees });
  }

  function computeCommission() {
    const sp = parseFloat(salePrice) || 0;
    const inv = parseFloat(invoice) || 0;
    const beg = parseFloat(backEndGross) || 0;
    const result = estimateCommission(sp, inv, beg);
    setCommResult({ frontGross: result.frontGross, commission: result.commission });
  }

  function logTestDrive() {
    if (!tdName) { Alert.alert('Enter customer name'); return; }
    setTdLogs((prev) => [{ name: tdName, vehicle: tdVehicle, notes: tdNotes, time: new Date().toLocaleTimeString() }, ...prev]);
    setTdName(''); setTdVehicle(''); setTdNotes('');
    Alert.alert('Logged!', 'Test drive recorded.');
  }

  function lookupVin() {
    if (vin.length < 17) { Alert.alert('Enter a valid 17-character VIN'); return; }
    setVinData({ Year: '2025', Make: 'Toyota', Model: 'Tacoma', Trim: 'TRD Off-Road', Engine: '2.4L Turbo 4-cyl', Drivetrain: '4WD', Fuel: 'Gasoline', 'Body Style': 'Pickup Truck' });
  }

  const toolCards = [
    { icon: 'calculator', label: 'Payment Calculator', sub: hasCustomFees ? 'True OTD pricing' : 'Estimate monthly payments', onPress: () => setShowPayCalc(true), color: colors.info },
    { icon: 'trending-up', label: 'Commission Forecaster', sub: `${commission_formula.front_end_pct}% front / ${commission_formula.back_end_pct}% back`, onPress: () => setShowCommCalc(true), color: colors.success },
    { icon: 'navigation', label: 'Test Drive Logger', sub: 'Log and track test drives', onPress: () => setShowTestDrive(true), color: colors.warning },
    { icon: 'search', label: 'VIN Lookup', sub: 'Decode vehicle info', onPress: () => setShowVinInfo(true), color: colors.primary },
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LinearGradient colors={[colors.card, colors.background]} style={[styles.header, { paddingTop: topPad + 16 }]}>
        <Text style={[styles.title, { color: colors.foreground }]}>Tools</Text>
        <Text style={[styles.sub, { color: colors.mutedForeground }]}>Lot & sales utilities</Text>
      </LinearGradient>

      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: botPad + 100 }]} showsVerticalScrollIndicator={false}>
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

        {hasCustomFees && (
          <View style={[styles.feeBanner, { backgroundColor: colors.primary + '12', borderColor: colors.primary + '33' }]}>
            <Feather name="info" size={14} color={colors.primary} />
            <Text style={[styles.feeBannerText, { color: colors.primary }]}>
              Your fees: Doc ${dealer_fees.doc_fee} · Title ${dealer_fees.title_fee} · Tax {dealer_fees.tax_rate}% are applied automatically
            </Text>
          </View>
        )}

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

              {hasCustomFees && (
                <View style={[styles.feesNote, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={[styles.feesNoteTitle, { color: colors.foreground }]}>Your Dealer Fees Applied</Text>
                  {[
                    { label: 'Doc Fee', value: `$${dealer_fees.doc_fee}` },
                    { label: 'Title Fee', value: `$${dealer_fees.title_fee}` },
                    { label: `Tax (${dealer_fees.tax_rate}%)`, value: 'auto-calculated' },
                    ...(dealer_fees.store_pack > 0 ? [{ label: 'Store Pack', value: `$${dealer_fees.store_pack}` }] : []),
                  ].map((row) => (
                    <View key={row.label} style={styles.feeRow}>
                      <Text style={[styles.feeLabel, { color: colors.mutedForeground }]}>{row.label}</Text>
                      <Text style={[styles.feeVal, { color: colors.foreground }]}>{row.value}</Text>
                    </View>
                  ))}
                </View>
              )}

              <TouchableOpacity style={[styles.calcBtn, { backgroundColor: colors.primary }]} onPress={computePayment}>
                <Text style={[styles.calcBtnText, { color: colors.primaryForeground }]}>Calculate</Text>
              </TouchableOpacity>

              {payResult !== null && (
                <View style={[styles.result, { backgroundColor: colors.card, borderColor: colors.primary + '55' }]}>
                  <Text style={[styles.resultLabel, { color: colors.mutedForeground }]}>Estimated Monthly</Text>
                  <Text style={[styles.resultValue, { color: colors.primary }]}>${payResult.monthly.toFixed(2)}/mo</Text>
                  <Text style={[styles.resultSub, { color: colors.mutedForeground }]}>{term} months @ {rate}% APR</Text>
                  {hasCustomFees && (
                    <>
                      <View style={[styles.divider, { backgroundColor: colors.border }]} />
                      <Text style={[styles.otdLabel, { color: colors.mutedForeground }]}>True Out-the-Door</Text>
                      <Text style={[styles.otdValue, { color: colors.foreground }]}>${payResult.otdPrice.toLocaleString(undefined, { maximumFractionDigits: 0 })}</Text>
                      {Object.entries(payResult.fees).map(([k, v]) => (
                        <View key={k} style={styles.feeRow}>
                          <Text style={[styles.feeLabel, { color: colors.mutedForeground }]}>{k}</Text>
                          <Text style={[styles.feeVal, { color: colors.foreground }]}>${typeof v === 'number' ? v.toFixed(0) : v}</Text>
                        </View>
                      ))}
                    </>
                  )}
                </View>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={showCommCalc} animationType="slide" presentationStyle="pageSheet">
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <View style={[styles.modal, { backgroundColor: colors.background }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>Commission Forecaster</Text>
              <TouchableOpacity onPress={() => setShowCommCalc(false)}>
                <Feather name="x" size={22} color={colors.foreground} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.modalBody}>
              <View style={[styles.formulaBadge, { backgroundColor: colors.primary + '12', borderColor: colors.primary + '33' }]}>
                <MaterialCommunityIcons name="cash-multiple" size={14} color={colors.primary} />
                <Text style={[styles.formulaBadgeText, { color: colors.primary }]}>
                  {commission_formula.front_end_pct}% front / {commission_formula.back_end_pct}% back / ${commission_formula.mini_flat} mini / ${commission_formula.pack_amount} pack
                </Text>
              </View>

              {[
                { label: 'Sale Price ($)', value: salePrice, setter: setSalePrice, placeholder: '50000' },
                { label: 'Invoice / Cost ($)', value: invoice, setter: setInvoice, placeholder: '46000' },
                { label: 'Back-End / F&I Gross ($)', value: backEndGross, setter: setBackEndGross, placeholder: '0' },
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

              <TouchableOpacity style={[styles.calcBtn, { backgroundColor: colors.primary }]} onPress={computeCommission}>
                <Text style={[styles.calcBtnText, { color: colors.primaryForeground }]}>Calculate My Commission</Text>
              </TouchableOpacity>

              {commResult !== null && (
                <View style={[styles.result, { backgroundColor: colors.card, borderColor: colors.success + '55' }]}>
                  <Text style={[styles.resultLabel, { color: colors.mutedForeground }]}>My Commission</Text>
                  <Text style={[styles.resultValue, { color: colors.success }]}>${commResult.commission.toFixed(2)}</Text>
                  <View style={[styles.divider, { backgroundColor: colors.border }]} />
                  <View style={styles.feeRow}>
                    <Text style={[styles.feeLabel, { color: colors.mutedForeground }]}>Front Gross (after pack)</Text>
                    <Text style={[styles.feeVal, { color: colors.foreground }]}>${commResult.frontGross.toLocaleString()}</Text>
                  </View>
                  <View style={styles.feeRow}>
                    <Text style={[styles.feeLabel, { color: colors.mutedForeground }]}>Pack Deducted</Text>
                    <Text style={[styles.feeVal, { color: colors.foreground }]}>${commission_formula.pack_amount.toLocaleString()}</Text>
                  </View>
                  <View style={styles.feeRow}>
                    <Text style={[styles.feeLabel, { color: colors.mutedForeground }]}>Mini Applied?</Text>
                    <Text style={[styles.feeVal, { color: colors.foreground }]}>
                      {commResult.commission === commission_formula.mini_flat ? `Yes ($${commission_formula.mini_flat})` : 'No'}
                    </Text>
                  </View>
                </View>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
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
  header: { paddingHorizontal: 20, paddingBottom: 20 },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  sub: { fontSize: 14, marginTop: 2 },
  scroll: { paddingHorizontal: 16, paddingTop: 16, gap: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  toolCard: {
    width: '47%', borderRadius: 14, borderWidth: 1, padding: 16, gap: 8,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4 },
      android: { elevation: 2 },
    }),
  },
  toolIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  toolLabel: { fontSize: 14, fontWeight: '700' },
  toolSub: { fontSize: 12 },
  feeBanner: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', borderRadius: 10, borderWidth: 1, padding: 12 },
  feeBannerText: { flex: 1, fontSize: 12, fontWeight: '500', lineHeight: 17 },
  logsSection: { gap: 8, marginTop: 4 },
  logsTitle: { fontSize: 16, fontWeight: '700' },
  logItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 10, borderWidth: 1, padding: 12 },
  logInfo: { flex: 1, gap: 2 },
  logName: { fontSize: 14, fontWeight: '600' },
  logVehicle: { fontSize: 12 },
  logNotes: { fontSize: 12, marginTop: 2 },
  modal: { flex: 1 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 60, paddingBottom: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  modalTitle: { fontSize: 20, fontWeight: '700' },
  modalBody: { padding: 20, gap: 14 },
  formulaBadge: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, borderWidth: 1, padding: 10 },
  formulaBadgeText: { flex: 1, fontSize: 12, fontWeight: '600' },
  feesNote: { borderRadius: 12, borderWidth: 1, padding: 14, gap: 8 },
  feesNoteTitle: { fontSize: 13, fontWeight: '700' },
  feeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  feeLabel: { fontSize: 12 },
  feeVal: { fontSize: 12, fontWeight: '600' },
  field: { gap: 6 },
  fieldLabel: { fontSize: 13, fontWeight: '600' },
  fieldInput: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15 },
  calcBtn: { borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  calcBtnText: { fontSize: 16, fontWeight: '700' },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 6 },
  result: { borderRadius: 12, borderWidth: 1, padding: 16, alignItems: 'center', gap: 6 },
  resultLabel: { fontSize: 13, fontWeight: '600' },
  resultValue: { fontSize: 32, fontWeight: '800' },
  resultSub: { fontSize: 12 },
  otdLabel: { fontSize: 13, fontWeight: '600', marginTop: 4 },
  otdValue: { fontSize: 22, fontWeight: '800' },
  vinResult: { borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  vinRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  vinKey: { fontSize: 13 },
  vinVal: { fontSize: 13, fontWeight: '600' },
});
