import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, ScrollView, Switch, Alert, StyleSheet, FlatList } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAppStore } from './src/store/useAppStore';
import { TRANSLATIONS } from './src/i18n/translations';
import { COLORS } from './src/theme/tokens';
import { GlassCard } from './src/components/GlassCard';
import { NeonButton } from './src/components/NeonButton';
import { apiRequest } from './src/services/api';

const Stack = createNativeStackNavigator();

function SplashScreen({ navigation }: any) {
  const hydrateAuth = useAppStore((s: any) => s.hydrateAuth);
  useEffect(() => { hydrateAuth().then((ok: boolean) => navigation.replace(ok ? 'Home' : 'Onboarding')); }, []);
  return <View style={s.center}><Text style={s.brand}>CHALLENGE ROOM AI</Text><Text style={s.tagline}>PLAY. PROVE. SURVIVE.</Text></View>;
}

function OnboardingScreen({ navigation }: any) {
  const { lang, setLanguage } = useAppStore();
  const t = TRANSLATIONS[lang as 'ar' | 'en'];
  return (
    <View style={s.center}>
      <Text style={s.brand}>{t.appName}</Text>
      <Text style={s.tagline}>{t.slogan}</Text>
      <NeonButton title={t.login} style={s.fullBtn} onPress={() => navigation.navigate('Login')} />
      <NeonButton title={t.register} variant="secondary" style={s.fullBtn} onPress={() => navigation.navigate('Register')} />
      <NeonButton title={lang === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'} variant="secondary" style={s.fullBtn} onPress={() => setLanguage(lang === 'ar' ? 'en' : 'ar')} />
    </View>
  );
}

function LoginScreen({ navigation }: any) {
  const { lang, login } = useAppStore();
  const t = TRANSLATIONS[lang as 'ar' | 'en'];
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  return (
    <View style={s.page}>
      <Text style={s.pageTitle}>{t.login}</Text>
      <TextInput placeholder={t.email} placeholderTextColor="#64748B" value={email} onChangeText={setEmail} style={s.input} autoCapitalize="none" />
      <TextInput placeholder={t.password} placeholderTextColor="#64748B" value={password} onChangeText={setPassword} style={s.input} secureTextEntry />
      <NeonButton title={t.login} loading={loading} onPress={async () => {
        setLoading(true);
        try { await login(email, password); navigation.replace('Home'); } catch (e: any) { Alert.alert('Error', e.message); } finally { setLoading(false); }
      }} />
    </View>
  );
}

function RegisterScreen({ navigation }: any) {
  const { lang, register } = useAppStore();
  const t = TRANSLATIONS[lang as 'ar' | 'en'];
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [birthYear, setBirthYear] = useState('2004');
  const [parentalConsent, setParentalConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  return (
    <ScrollView style={s.page} contentContainerStyle={{ gap: 12 }}>
      <Text style={s.pageTitle}>{t.register}</Text>
      <TextInput placeholder={t.username} placeholderTextColor="#64748B" value={username} onChangeText={setUsername} style={s.input} />
      <TextInput placeholder={t.email} placeholderTextColor="#64748B" value={email} onChangeText={setEmail} style={s.input} autoCapitalize="none" />
      <TextInput placeholder={t.password} placeholderTextColor="#64748B" value={password} onChangeText={setPassword} style={s.input} secureTextEntry />
      <TextInput placeholder={t.birthYear} placeholderTextColor="#64748B" value={birthYear} onChangeText={setBirthYear} style={s.input} keyboardType="numeric" />
      <View style={s.switchRow}><Text style={{ color: '#FFF', flex: 1 }}>{t.parentalConsent}</Text><Switch value={parentalConsent} onValueChange={setParentalConsent} /></View>
      <NeonButton title={t.register} loading={loading} onPress={async () => {
        setLoading(true);
        try { await register({ email, username, password, birthYear: Number(birthYear), parentalConsent }); navigation.replace('Home'); } catch (e: any) { Alert.alert('Error', e.message); } finally { setLoading(false); }
      }} />
    </ScrollView>
  );
}

function HomeScreen({ navigation }: any) {
  const { lang, user, createRoom, logout } = useAppStore();
  const t = TRANSLATIONS[lang as 'ar' | 'en'];
  const [busy, setBusy] = useState(false);
  return (
    <ScrollView style={s.page} contentContainerStyle={{ gap: 14 }}>
      <Text style={s.brand}>{t.appName}</Text>
      <GlassCard glow>
        <Text style={{ color: '#FFF', fontSize: 18, fontWeight: '800' }}>{user?.username}</Text>
        <Text style={{ color: COLORS.electricBlue }}>{user?.playerTag} • {user?.title}</Text>
        <Text style={{ color: COLORS.textSecondary, marginTop: 4 }}>LVL {user?.level} • {user?.xp} XP • Wins: {user?.matchesWon}</Text>
      </GlassCard>
      <NeonButton title={t.createRoom} loading={busy} onPress={async () => {
        setBusy(true);
        try { await createRoom(); navigation.navigate('Lobby'); } catch (e: any) { Alert.alert('Error', e.message); } finally { setBusy(false); }
      }} />
      <NeonButton title={t.joinRoom} variant="secondary" onPress={() => navigation.navigate('JoinRoom')} />
      <NeonButton title="Logout" variant="danger" onPress={async () => { await logout(); navigation.replace('Onboarding'); }} />
    </ScrollView>
  );
}

function JoinRoomScreen({ navigation }: any) {
  const { lang, joinRoom } = useAppStore();
  const t = TRANSLATIONS[lang as 'ar' | 'en'];
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  return (
    <View style={s.page}>
      <Text style={s.pageTitle}>{t.joinRoom}</Text>
      <TextInput placeholder={t.enterCode} placeholderTextColor="#64748B" value={code} onChangeText={setCode} maxLength={6} autoCapitalize="characters" style={[s.input, { textAlign: 'center', fontSize: 24, letterSpacing: 6 }]} />
      <NeonButton title={t.joinRoom} loading={loading} onPress={async () => {
        setLoading(true);
        try { await joinRoom(code); navigation.replace('Lobby'); } catch (e: any) { Alert.alert('Error', e.message); } finally { setLoading(false); }
      }} />
    </View>
  );
}

function LobbyScreen({ navigation }: any) {
  const { lang, room, user, setReady, leaveRoom } = useAppStore();
  const t = TRANSLATIONS[lang as 'ar' | 'en'];
  if (!room) return null;
  const me = room.players?.find((p: any) => p.userId === user?.id);
  return (
    <View style={s.page}>
      <Text style={s.brand}>{t.lobbyTitle} • {room.code}</Text>
      <FlatList
        data={room.players || []}
        keyExtractor={(item) => item.userId}
        contentContainerStyle={{ gap: 10 }}
        renderItem={({ item }) => (
          <GlassCard>
            <Text style={{ color: '#FFF', fontWeight: '800' }}>{item.user.username} {item.isHost ? '👑' : ''}</Text>
            <Text style={{ color: item.isReady ? COLORS.success : COLORS.warning }}>{item.isReady ? t.ready : t.notReady}</Text>
          </GlassCard>
        )}
      />
      <NeonButton title={me?.isReady ? t.notReady : t.ready} onPress={() => setReady(!me?.isReady)} />
      <NeonButton title={t.leaveRoom} variant="secondary" onPress={async () => { await leaveRoom(); navigation.replace('Home'); }} />
    </View>
  );
}

export default function App() {
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Splash" component={SplashScreen} />
        <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Register" component={RegisterScreen} />
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen name="JoinRoom" component={JoinRoomScreen} />
        <Stack.Screen name="Lobby" component={LobbyScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, backgroundColor: COLORS.bgPrimary, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 14 },
  page: { flex: 1, backgroundColor: COLORS.bgPrimary, padding: 20, paddingTop: 56, gap: 12 },
  brand: { color: COLORS.electricBlue, fontSize: 26, fontWeight: '900', letterSpacing: 2, textAlign: 'center' },
  tagline: { color: COLORS.neonPurple, fontSize: 14, fontWeight: '800', letterSpacing: 3, marginBottom: 16 },
  pageTitle: { color: '#FFF', fontSize: 24, fontWeight: '900', marginBottom: 12 },
  input: { backgroundColor: COLORS.bgSecondary, color: '#FFF', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: COLORS.glassBorder },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  fullBtn: { width: '100%' },
});
