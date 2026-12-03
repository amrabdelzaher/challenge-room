import { create } from 'zustand';
import { I18nManager } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { io, Socket } from 'socket.io-client';
import { apiRequest, WS_BASE_URL } from '../services/api';

export const useAppStore = create<any>((set, get) => ({
  lang: 'ar',
  user: null,
  accessToken: null,
  socket: null,
  room: null,
  activeRound: null,
  countdownSeconds: null,
  lastRoundResults: null,
  winnerData: null,
  notifications: [],

  setLanguage: async (lang: 'ar' | 'en') => {
    const isRTL = lang === 'ar';
    if (I18nManager.isRTL !== isRTL) {
      I18nManager.allowRTL(isRTL);
      I18nManager.forceRTL(isRTL);
    }
    await AsyncStorage.setItem('cr_lang', lang);
    set({ lang });
    if (get().user) {
      await apiRequest('/auth/settings', { method: 'PATCH', body: JSON.stringify({ language: lang }) }).catch(() => {});
    }
  },

  hydrateAuth: async () => {
    const savedLang = await AsyncStorage.getItem('cr_lang');
    if (savedLang) set({ lang: savedLang });
    const token = await AsyncStorage.getItem('cr_access_token');
    if (!token) return false;
    try {
      const user = await apiRequest('/auth/me');
      set({ user, accessToken: token });
      get().connectSocket();
      return true;
    } catch {
      await AsyncStorage.removeItem('cr_access_token');
      return false;
    }
  },

  login: async (email: string, password: string) => {
    const res = await apiRequest('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    await AsyncStorage.setItem('cr_access_token', res.accessToken);
    await AsyncStorage.setItem('cr_refresh_token', res.refreshToken);
    set({ user: res.user, accessToken: res.accessToken });
    get().connectSocket();
  },

  register: async (payload: any) => {
    const res = await apiRequest('/auth/register', { method: 'POST', body: JSON.stringify({ ...payload, language: get().lang }) });
    await AsyncStorage.setItem('cr_access_token', res.accessToken);
    await AsyncStorage.setItem('cr_refresh_token', res.refreshToken);
    set({ user: res.user, accessToken: res.accessToken });
    get().connectSocket();
  },

  logout: async () => {
    get().socket?.disconnect();
    await AsyncStorage.multiRemove(['cr_access_token', 'cr_refresh_token']);
    set({ user: null, accessToken: null, socket: null, room: null, activeRound: null });
  },

  connectSocket: () => {
    const token = get().accessToken;
    if (!token || get().socket?.connected) return;
    const socket: Socket = io(WS_BASE_URL, { auth: { token }, transports: ['websocket'], reconnection: true });
    socket.on('connect', () => {
      const currentRoom = get().room;
      if (currentRoom?.id) socket.emit('room:subscribe', { roomId: currentRoom.id });
    });
    socket.on('room:updated', (roomState) => set({ room: roomState }));
    socket.on('room:countdown', ({ seconds }) => set({ countdownSeconds: seconds }));
    socket.on('round:started', (roundPayload) => set({ activeRound: roundPayload, countdownSeconds: null, lastRoundResults: null }));
    socket.on('submission:verified', () => {
      const room = get().room;
      if (room) apiRequest(`/rooms/${room.id}`).then((fresh) => set({ room: fresh })).catch(() => {});
    });
    socket.on('round:results', (results) => set({ lastRoundResults: results }));
    socket.on('match:winner', (winnerPayload) => set({ winnerData: winnerPayload, activeRound: null }));
    set({ socket });
  },

  createRoom: async () => {
    const room = await apiRequest('/rooms', { method: 'POST', body: JSON.stringify({ language: get().lang }) });
    set({ room, winnerData: null, lastRoundResults: null, activeRound: null });
    get().socket?.emit('room:subscribe', { roomId: room.id });
    return room;
  },

  joinRoom: async (code: string) => {
    const room = await apiRequest('/rooms/join', { method: 'POST', body: JSON.stringify({ code }) });
    set({ room, winnerData: null, lastRoundResults: null });
    get().socket?.emit('room:subscribe', { roomId: room.id });
    return room;
  },

  setReady: async (isReady: boolean) => {
    const room = get().room;
    if (!room) return;
    const updated = await apiRequest(`/rooms/${room.id}/ready`, { method: 'POST', body: JSON.stringify({ isReady }) });
    set({ room: updated });
  },

  leaveRoom: async () => {
    const room = get().room;
    if (!room) return;
    await apiRequest(`/rooms/${room.id}/leave`, { method: 'POST' });
    set({ room: null, activeRound: null, countdownSeconds: null });
  },
}));
