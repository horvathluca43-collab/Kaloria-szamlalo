import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { CameraView, useCameraPermissions } from 'expo-camera';
import Slider from '@react-native-community/slider';
import { addMeal as storeMeal, getProfile as loadProfile, getTodayMeals, saveProfile as storeProfile } from './storage';

type Meal = {
  id: number;
  name: string;
  grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  mealType: string;
  createdAt: string;
};

type Profile = {
  weight: number;
  height: number;
  age: number;
  sex: 'male' | 'female';
  activity: number;
  targetWeight: number;
  pace: number;
};

const DEFAULT_PROFILE: Profile = {
  weight: 75,
  height: 175,
  age: 30,
  sex: 'male',
  activity: 1.55,
  targetWeight: 70,
  pace: 0.5,
};

function calculateCalories(profile: Profile) {
  const sexOffset = profile.sex === 'male' ? 5 : -161;
  const bmr = 10 * profile.weight + 6.25 * profile.height - 5 * profile.age + sexOffset;
  const maintenance = bmr * profile.activity;
  const deficit = profile.pace * 7700 / 7;
  const dailyCalories = Math.max(
    profile.sex === 'male' ? 1500 : 1200,
    Math.round(maintenance - deficit),
  );

  const remainingKg = Math.max(profile.weight - profile.targetWeight, 0);
  const weeks = profile.pace > 0 ? remainingKg / profile.pace : 0;

  return { maintenance: Math.round(maintenance), dailyCalories, remainingKg, weeks };
}

export default function App() {
  const [meals, setMeals] = useState<Meal[]>(() => getTodayMeals());
  const [activeTab, setActiveTab] = useState<'today' | 'add' | 'profile'>('today');
  const [manualVisible, setManualVisible] = useState(false);
  const [scannerVisible, setScannerVisible] = useState(false);
  const [profileVisible, setProfileVisible] = useState(false);
  const [profile, setProfile] = useState<Profile>(() => loadProfile() ?? DEFAULT_PROFILE);
  const [profileDraft, setProfileDraft] = useState<Profile>(() => loadProfile() ?? DEFAULT_PROFILE);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [photoAnalyzing, setPhotoAnalyzing] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [grams, setGrams] = useState('100');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');

  useEffect(() => {
    if (Platform.OS === 'web' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register(new URL('sw.js', window.location.href))
        .catch(() => undefined);
    }
  }, []);

  const saveProfile = () => {
    if (
      profileDraft.weight <= 0 ||
      profileDraft.height <= 0 ||
      profileDraft.age <= 0 ||
      profileDraft.targetWeight <= 0
    ) {
      Alert.alert('Hiányzó adat', 'Adj meg érvényes testsúlyt, magasságot, életkort és cél-súlyt.');
      return;
    }

    storeProfile(profileDraft);
    setProfile(profileDraft);
    setProfileVisible(false);
  };

  const totals = useMemo(
    () =>
      meals.reduce(
        (sum, meal) => ({
          calories: sum.calories + meal.calories,
          protein: sum.protein + meal.protein,
          carbs: sum.carbs + meal.carbs,
          fat: sum.fat + meal.fat,
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 },
      ),
    [meals],
  );

  const addMeal = () => {
    const parsed = {
      grams: Number(grams) || 0,
      calories: Number(calories) || 0,
      protein: Number(protein) || 0,
      carbs: Number(carbs) || 0,
      fat: Number(fat) || 0,
    };

    if (!name.trim() || parsed.grams <= 0) {
      Alert.alert('Hiányzó adat', 'Adj meg nevet és legalább 1 gramm mennyiséget.');
      return;
    }

    const created = storeMeal({
      name: name.trim(),
      grams: parsed.grams,
      calories: parsed.calories,
      protein: parsed.protein,
      carbs: parsed.carbs,
      fat: parsed.fat,
      mealType: 'Egyéb',
      createdAt: new Date().toISOString(),
    });
    setMeals((current) => [created, ...current]);
    setName('');
    setGrams('100');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setManualVisible(false);
  };

  const analyzePhoto = async () => {
    setPhotoError(null);
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setPhotoError('A kamera használatához engedélyezned kell a hozzáférést.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      base64: true,
      quality: 0.7,
    });
    if (result.canceled || !result.assets[0]) return;

    const endpoint = process.env.EXPO_PUBLIC_AI_ENDPOINT;
    if (!endpoint) {
      setPhotoError('A fotófelismerés nincs beállítva. Kérlek, jelezd ezt az alkalmazás készítőjének.');
      return;
    }

    setPhotoAnalyzing(true);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: result.assets[0].base64,
          mimeType: result.assets[0].mimeType || 'image/jpeg',
        }),
      });
      const product = await response.json();
      if (!response.ok) {
        throw new Error(product.error || 'Nem sikerült felismerni az ételt.');
      }

      if (
        product.isFood !== true ||
        typeof product.name !== 'string' ||
        ![product.grams, product.calories, product.protein, product.carbs, product.fat].every(
          (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0,
        )
      ) {
        setPhotoError('Nem sikerült felismerni az ételt. Próbálj élesebb, közelebbi fotót készíteni, vagy add meg kézzel az ételt.');
        return;
      }

      setName(product.name);
      setGrams(String(product.grams));
      setCalories(String(product.calories));
      setProtein(String(product.protein));
      setCarbs(String(product.carbs));
      setFat(String(product.fat));
      setManualVisible(true);
    } catch (error) {
      setPhotoError(
        error instanceof Error ? error.message : 'Nem sikerült feldolgozni a fotót.',
      );
    } finally {
      setPhotoAnalyzing(false);
    }
  };

  const openScanner = async () => {
    if (!cameraPermission?.granted) {
      const response = await requestCameraPermission();
      if (!response.granted) {
        Alert.alert('Engedély szükséges', 'Kapcsold be a kamera hozzáférést.');
        return;
      }
    }
    setScannerVisible(true);
  };

  const lookupBarcode = async (barcode: string) => {
    setScannerVisible(false);
    try {
      const response = await fetch(
        `https://world.openfoodfacts.org/api/v2/product/${barcode}.json`,
      );
      const data = await response.json();
      if (data.status !== 1) {
        Alert.alert('Nem található', `A(z) ${barcode} vonalkód nincs az adatbázisban.`);
        return;
      }

      const product = data.product;
      const nutrients = product.nutriments || {};
      setName(product.product_name_hu || product.product_name || 'Névtelen termék');
      setGrams(String(product.serving_quantity || 100));
      setCalories(String(nutrients['energy-kcal_100g'] || 0));
      setProtein(String(nutrients.proteins_100g || 0));
      setCarbs(String(nutrients.carbohydrates_100g || 0));
      setFat(String(nutrients.fat_100g || 0));
      setManualVisible(true);
    } catch {
      Alert.alert('Hálózati hiba', 'Nem sikerült lekérni a termék adatait.');
    }
  };

  const caloriePlan = calculateCalories(profile);
  const remaining = Math.max(caloriePlan.dailyCalories - totals.calories, 0);
  const progress = Math.min(totals.calories / caloriePlan.dailyCalories, 1);

  return (
    <View style={styles.app}>
      <StatusBar style="dark" />

      {activeTab === 'today' && (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <View>
              <Text style={styles.eyebrow}>MAI NAP</Text>
              <Text style={styles.title}>Kalóriák</Text>
            </View>
            <View style={styles.avatar}><Text style={styles.avatarText}>K</Text></View>
          </View>

          <View style={styles.summaryCard}>
            <View style={styles.ring}>
              <Text style={styles.remaining}>{remaining}</Text>
              <Text style={styles.remainingLabel}>maradt kcal</Text>
            </View>
            <View style={styles.summaryStats}>
              <Text style={styles.goalLabel}>Napi cél</Text>
              <Text style={styles.goalValue}>{caloriePlan.dailyCalories} kcal</Text>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
              </View>
              <Text style={styles.eaten}>{totals.calories} elfogyasztva</Text>
            </View>
          </View>

          <View style={styles.macros}>
            <Macro label="Fehérje" value={totals.protein} unit="g" color="#7C6CF2" />
            <Macro label="Szénhidr." value={totals.carbs} unit="g" color="#F7A84B" />
            <Macro label="Zsír" value={totals.fat} unit="g" color="#EF6B73" />
          </View>

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Ma bevitt étel</Text>
            <Text style={styles.mealCount}>{meals.length} étel</Text>
          </View>

          {meals.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>Még nincs étel hozzáadva</Text>
              <Text style={styles.emptyText}>Fotózz, olvass be vonalkódot vagy adj hozzá kézzel.</Text>
            </View>
          ) : (
            meals.map((meal) => (
              <View key={meal.id} style={styles.mealRow}>
                <View style={styles.mealIcon}><Text>🍽️</Text></View>
                <View style={styles.mealInfo}>
                  <Text style={styles.mealName}>{meal.name}</Text>
                  <Text style={styles.mealMeta}>{meal.grams} g · Fehérje {meal.protein} g</Text>
                </View>
                <Text style={styles.mealCalories}>{meal.calories} kcal</Text>
              </View>
            ))
          )}
        </ScrollView>
      )}

      {activeTab === 'add' && (
        <View style={styles.addPage}>
          <Text style={styles.title}>Étkezés hozzáadása</Text>
          <Text style={styles.addSubtitle}>Válassz a legegyszerűbb módszerből.</Text>
          <ActionCard
            icon="📷"
            title="Fotó készítése"
            text={photoAnalyzing ? 'A fotó elemzése folyamatban…' : 'AI-becslés, amit ellenőrizhetsz'}
            onPress={analyzePhoto}
            loading={photoAnalyzing}
          />
          <ActionCard icon="▥" title="Vonalkód" text="Nyisd meg a termék címkéjét" onPress={openScanner} />
          <ActionCard icon="✎" title="Kézi hozzáadás" text="Adatok 100 g vagy tálalás alapján" onPress={() => setManualVisible(true)} />
        </View>
      )}

      {activeTab === 'profile' && (
        <View style={styles.addPage}>
          <Text style={styles.title}>Profil</Text>
          <View style={styles.profileCard}>
            <Text style={styles.profileTitle}>Napi cél</Text>
            <Text style={styles.profileValue}>{caloriePlan.dailyCalories} kcal</Text>
            <Text style={styles.profileMeta}>
              Karbantartási szükséglet: {caloriePlan.maintenance} kcal/nap
            </Text>
            <Text style={styles.profileMeta}>
              Cél: {profile.targetWeight} kg · hátralévő: {caloriePlan.remainingKg.toFixed(1)} kg
            </Text>
            <Text style={styles.profileMeta}>
              Becsült idő: {caloriePlan.weeks > 0 ? `${Math.ceil(caloriePlan.weeks)} hét` : 'A cél súlyt elérted'}
            </Text>
          </View>
          <Pressable
            style={styles.primaryButton}
            onPress={() => {
              setProfileDraft(profile);
              setProfileVisible(true);
            }}
          >
            <Text style={styles.primaryButtonText}>Adatok szerkesztése</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.tabBar}>
        <TabButton label="Ma" icon="◉" active={activeTab === 'today'} onPress={() => setActiveTab('today')} />
        <Pressable style={styles.addButton} onPress={() => setActiveTab('add')}>
          <Text style={styles.addButtonText}>+</Text>
        </Pressable>
        <TabButton label="Profil" icon="●" active={activeTab === 'profile'} onPress={() => setActiveTab('profile')} />
      </View>

      <Modal visible={manualVisible} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Étel adatai</Text>
            <Text style={styles.addSubtitle}>A fotó alapján becsült értékeket ellenőrizd a csomagoláson.</Text>
            <TextInput style={styles.input} placeholder="Étel neve" value={name} onChangeText={setName} />
            <View style={styles.inputRow}>
              <NumberInput label="Gramm" value={grams} onChange={setGrams} />
              <NumberInput label="Kalória" value={calories} onChange={setCalories} />
            </View>
            <View style={styles.inputRow}>
              <NumberInput label="Fehérje g" value={protein} onChange={setProtein} />
              <NumberInput label="Szénhidrát g" value={carbs} onChange={setCarbs} />
            </View>
            <NumberInput label="Zsír g" value={fat} onChange={setFat} />
            <Pressable style={styles.primaryButton} onPress={addMeal}>
              <Text style={styles.primaryButtonText}>Hozzáadás</Text>
            </Pressable>
            <Pressable style={styles.cancelButton} onPress={() => setManualVisible(false)}>
              <Text style={styles.cancelButtonText}>Mégse</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal
        visible={photoError !== null}
        animationType="fade"
        transparent
        onRequestClose={() => setPhotoError(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Nem sikerült elemezni a fotót</Text>
            <Text style={styles.addSubtitle}>{photoError}</Text>
            <Pressable
              style={styles.primaryButton}
              onPress={() => {
                setPhotoError(null);
                setName('');
                setGrams('100');
                setCalories('');
                setProtein('');
                setCarbs('');
                setFat('');
                setManualVisible(true);
              }}
            >
              <Text style={styles.primaryButtonText}>Kézi bevitel</Text>
            </Pressable>
            <Pressable style={styles.cancelButton} onPress={() => setPhotoError(null)}>
              <Text style={styles.cancelButtonText}>Bezárás</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={profileVisible} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.profileModal} contentContainerStyle={styles.profileModalContent}>
            <Text style={styles.modalTitle}>Cél kalóriaszámítás</Text>
            <View style={styles.inputRow}>
              <NumberInput
                label="Testsúly kg"
                value={String(profileDraft.weight)}
                onChange={(value) => setProfileDraft((current) => ({ ...current, weight: Number(value) || 0 }))}
              />
              <NumberInput
                label="Magasság cm"
                value={String(profileDraft.height)}
                onChange={(value) => setProfileDraft((current) => ({ ...current, height: Number(value) || 0 }))}
              />
            </View>
            <View style={styles.inputRow}>
              <NumberInput
                label="Életkor"
                value={String(profileDraft.age)}
                onChange={(value) => setProfileDraft((current) => ({ ...current, age: Number(value) || 0 }))}
              />
              <NumberInput
                label="Célsúly kg"
                value={String(profileDraft.targetWeight)}
                onChange={(value) => setProfileDraft((current) => ({ ...current, targetWeight: Number(value) || 0 }))}
              />
            </View>

            <Text style={styles.fieldLabel}>Nem</Text>
            <View style={styles.optionRow}>
              <OptionButton
                label="Férfi"
                selected={profileDraft.sex === 'male'}
                onPress={() => setProfileDraft((current) => ({ ...current, sex: 'male' }))}
              />
              <OptionButton
                label="Nő"
                selected={profileDraft.sex === 'female'}
                onPress={() => setProfileDraft((current) => ({ ...current, sex: 'female' }))}
              />
            </View>

            <Text style={styles.fieldLabel}>Aktivitás</Text>
            <View style={styles.optionGrid}>
              {[
                ['Ülő', 1.2],
                ['Kevés mozgás', 1.375],
                ['Közepes', 1.55],
                ['Aktív', 1.725],
              ].map(([label, value]) => (
                <OptionButton
                  key={String(label)}
                  label={String(label)}
                  selected={profileDraft.activity === value}
                  onPress={() => setProfileDraft((current) => ({ ...current, activity: Number(value) }))}
                />
              ))}
            </View>

            <Text style={styles.fieldLabel}>Fogyás üteme</Text>
            <View style={styles.paceCard}>
              <Text style={styles.paceValue}>
                {profileDraft.pace.toFixed(2).replace('.', ',')} kg / hét
              </Text>
              <Slider
                style={styles.slider}
                minimumValue={0.25}
                maximumValue={1}
                step={0.25}
                value={profileDraft.pace}
                minimumTrackTintColor="#6255D9"
                maximumTrackTintColor="#DDE0EA"
                thumbTintColor="#6255D9"
                onValueChange={(value) =>
                  setProfileDraft((current) => ({ ...current, pace: value }))
                }
              />
              <View style={styles.sliderLabels}>
                <Text style={styles.sliderLabel}>0,25 kg</Text>
                <Text style={styles.sliderLabel}>0,50 kg</Text>
                <Text style={styles.sliderLabel}>0,75 kg</Text>
                <Text style={styles.sliderLabel}>1 kg</Text>
              </View>
            </View>

            <Pressable style={styles.primaryButton} onPress={saveProfile}>
              <Text style={styles.primaryButtonText}>Kalória cél mentése</Text>
            </Pressable>
            <Pressable style={styles.cancelButton} onPress={() => setProfileVisible(false)}>
              <Text style={styles.cancelButtonText}>Mégse</Text>
            </Pressable>
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={scannerVisible} animationType="slide">
        <View style={styles.scanner}>
          <CameraView
            style={StyleSheet.absoluteFill}
            barcodeScannerSettings={{
              barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'],
            }}
            onBarcodeScanned={({ data }) => lookupBarcode(data)}
          />
          <View style={styles.scanFrame} />
          <Pressable style={styles.scanClose} onPress={() => setScannerVisible(false)}>
            <Text style={styles.scanCloseText}>Bezárás</Text>
          </Pressable>
        </View>
      </Modal>
    </View>
  );
}

function Macro({ label, value, unit, color }: { label: string; value: number; unit: string; color: string }) {
  return (
    <View style={styles.macro}>
      <View style={[styles.macroDot, { backgroundColor: color }]} />
      <Text style={styles.macroValue}>{value} {unit}</Text>
      <Text style={styles.macroLabel}>{label}</Text>
    </View>
  );
}

function TabButton({ label, icon, active, onPress }: { label: string; icon: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable style={styles.tabButton} onPress={onPress}>
      <Text style={[styles.tabIcon, active && styles.tabIconActive]}>{icon}</Text>
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
    </Pressable>
  );
}

function ActionCard({ icon, title, text, onPress, loading = false }: {
  icon: string;
  title: string;
  text: string;
  onPress: () => void;
  loading?: boolean;
}) {
  return (
    <Pressable style={styles.actionCard} onPress={onPress} disabled={loading}>
      <View style={styles.actionIcon}><Text style={styles.actionIconText}>{icon}</Text></View>
      <View style={styles.actionText}>
        <Text style={styles.actionTitle}>{title}</Text>
        <Text style={styles.actionDescription}>{text}</Text>
      </View>
      {loading ? <ActivityIndicator color="#6255D9" /> : <Text style={styles.chevron}>›</Text>}
    </Pressable>
  );
}

function OptionButton({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      style={[styles.optionButton, selected && styles.optionButtonSelected]}
      onPress={onPress}
    >
      <Text style={[styles.optionButtonText, selected && styles.optionButtonTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function NumberInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <View style={styles.numberField}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.inputCompact}
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        placeholder="0"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: '#F7F8FC' },
  content: { paddingHorizontal: 20, paddingTop: 58, paddingBottom: 110 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  eyebrow: { color: '#8B90A5', fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  title: { color: '#1D2033', fontSize: 28, fontWeight: '800', marginTop: 3 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#E8E5FF', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#6255D9', fontSize: 18, fontWeight: '800' },
  summaryCard: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 18, flexDirection: 'row', alignItems: 'center', shadowColor: '#777DA6', shadowOpacity: 0.08, shadowRadius: 18, elevation: 3 },
  ring: { width: 128, height: 128, borderRadius: 64, borderWidth: 10, borderColor: '#E8E5FF', borderTopColor: '#7668E8', alignItems: 'center', justifyContent: 'center' },
  remaining: { color: '#252840', fontSize: 26, fontWeight: '800' },
  remainingLabel: { color: '#8B90A5', fontSize: 11, marginTop: 2 },
  summaryStats: { flex: 1, marginLeft: 18 },
  goalLabel: { color: '#8B90A5', fontSize: 12 },
  goalValue: { color: '#252840', fontSize: 20, fontWeight: '800', marginTop: 3 },
  progressTrack: { height: 7, borderRadius: 4, backgroundColor: '#ECEEF4', marginTop: 13, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#7668E8', borderRadius: 4 },
  eaten: { color: '#8B90A5', fontSize: 11, marginTop: 8 },
  macros: { flexDirection: 'row', marginTop: 14, gap: 8 },
  macro: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, alignItems: 'center' },
  macroDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 5 },
  macroValue: { color: '#252840', fontSize: 15, fontWeight: '800' },
  macroLabel: { color: '#8B90A5', fontSize: 11, marginTop: 3 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 24, marginBottom: 10 },
  sectionTitle: { color: '#252840', fontSize: 17, fontWeight: '800' },
  mealCount: { color: '#8B90A5', fontSize: 12 },
  empty: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 24, alignItems: 'center' },
  emptyTitle: { color: '#252840', fontWeight: '700' },
  emptyText: { color: '#8B90A5', fontSize: 12, marginTop: 6, textAlign: 'center' },
  mealRow: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  mealIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#F1EFFF', alignItems: 'center', justifyContent: 'center' },
  mealInfo: { flex: 1, marginLeft: 12 },
  mealName: { color: '#252840', fontSize: 14, fontWeight: '700' },
  mealMeta: { color: '#8B90A5', fontSize: 11, marginTop: 4 },
  mealCalories: { color: '#6255D9', fontSize: 13, fontWeight: '800' },
  tabBar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 86, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', borderTopWidth: 1, borderTopColor: '#EEF0F5', paddingBottom: 10 },
  tabButton: { alignItems: 'center', width: 80 },
  tabIcon: { color: '#A9ADBC', fontSize: 16 },
  tabIconActive: { color: '#6255D9' },
  tabLabel: { color: '#A9ADBC', fontSize: 11, marginTop: 4 },
  tabLabelActive: { color: '#6255D9', fontWeight: '700' },
  addButton: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#6255D9', alignItems: 'center', justifyContent: 'center', marginTop: -28, shadowColor: '#6255D9', shadowOpacity: 0.25, shadowRadius: 10, elevation: 6 },
  addButtonText: { color: '#FFFFFF', fontSize: 34, lineHeight: 36 },
  addPage: { flex: 1, paddingHorizontal: 20, paddingTop: 58 },
  addSubtitle: { color: '#8B90A5', marginTop: 8, marginBottom: 18 },
  actionCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  actionIcon: { width: 52, height: 52, borderRadius: 14, backgroundColor: '#F1EFFF', alignItems: 'center', justifyContent: 'center' },
  actionIconText: { fontSize: 23, color: '#6255D9' },
  actionText: { flex: 1, marginLeft: 14 },
  actionTitle: { color: '#252840', fontSize: 16, fontWeight: '800' },
  actionDescription: { color: '#8B90A5', fontSize: 12, marginTop: 4 },
  chevron: { color: '#A9ADBC', fontSize: 28 },
  profileCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 20, marginTop: 18 },
  profileTitle: { color: '#8B90A5' },
  profileValue: { color: '#252840', fontSize: 26, fontWeight: '800', marginTop: 5 },
  profileMeta: { color: '#8B90A5', marginTop: 12 },
  profileModal: { width: '100%', maxHeight: '88%', backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  profileModalContent: { padding: 22, paddingBottom: 36 },
  optionRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  optionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  optionButton: { minHeight: 44, flexGrow: 1, borderRadius: 12, backgroundColor: '#F3F4F8', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 8 },
  optionButtonSelected: { backgroundColor: '#6255D9' },
  optionButtonText: { color: '#70758A', fontSize: 12, fontWeight: '700', textAlign: 'center' },
  optionButtonTextSelected: { color: '#FFFFFF' },
  paceCard: { backgroundColor: '#F3F4F8', borderRadius: 16, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 10, marginBottom: 14 },
  paceValue: { color: '#6255D9', fontSize: 19, fontWeight: '800', textAlign: 'center' },
  slider: { width: '100%', height: 40 },
  sliderLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  sliderLabel: { color: '#8B90A5', fontSize: 10 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(25,27,45,0.45)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 22, paddingBottom: 32 },
  modalTitle: { color: '#252840', fontSize: 20, fontWeight: '800', marginBottom: 16 },
  input: { height: 52, backgroundColor: '#F3F4F8', borderRadius: 12, paddingHorizontal: 14, color: '#252840', marginBottom: 10 },
  inputRow: { flexDirection: 'row', gap: 10 },
  numberField: { flex: 1, marginBottom: 10 },
  fieldLabel: { color: '#8B90A5', fontSize: 11, marginBottom: 5 },
  inputCompact: { height: 52, backgroundColor: '#F3F4F8', borderRadius: 12, paddingHorizontal: 14, color: '#252840' },
  primaryButton: { height: 54, borderRadius: 14, backgroundColor: '#6255D9', alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  cancelButton: { height: 42, alignItems: 'center', justifyContent: 'center' },
  cancelButtonText: { color: '#8B90A5' },
  scanner: { flex: 1, backgroundColor: '#000' },
  scanFrame: { position: 'absolute', left: 55, right: 55, top: 210, height: 220, borderWidth: 2, borderColor: '#FFFFFF', borderRadius: 18 },
  scanClose: { position: 'absolute', bottom: 46, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 20, paddingHorizontal: 22, paddingVertical: 12 },
  scanCloseText: { color: '#FFFFFF', fontWeight: '700' },
});
