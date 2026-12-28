import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  Bell,
  BellOff,
  BookOpen,
  LogOut,
  Menu,
  PenLine,
  Pin,
  Search,
  X,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { ComposerModal } from './components/ComposerModal';
import { NoteCard } from './components/NoteCard';
import { RoomSidebar, type AppViewMode } from './components/RoomSidebar';
import { RulesView } from './components/RulesView';
import { SentHistoryView } from './components/SentHistoryView';
import {
  deleteRoomMessage,
  fetchMyHearts,
  fetchMySentNotes,
  fetchRoomStats,
  mapMessageDoc,
  toggleMessageHeart,
} from './lib/boardService';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import { playIncomingChime } from './lib/sound';
import {
  ADMIN_EMAIL,
  ALL_BOARD_ID,
  buildHeartKey,
  buildRoomId,
  formatBoardTitle,
  formatRoomLabel,
  getBoardTargetType,
  getRoomCountForGrade,
  isSpecialBoard,
  NOTE_CATEGORIES,
  parseRoomId,
  type BoardSelection,
  type NoteCategory,
  type RoomMessage,
  type RoomStats,
  type SentNoteRef,
} from './types/board';

const HOME_ROOM_KEY = 'fakbok_home_room_id';
const SOUND_PREF_KEY = 'fakbok_sound_enabled';

function loadInitialBoard(): {
  activeGrade: number;
  selection: BoardSelection;
  homeRoomId: string | null;
} {
  try {
    const saved = localStorage.getItem(HOME_ROOM_KEY);
    if (saved) {
      const parsed = parseRoomId(saved);
      if (parsed && !isSpecialBoard(saved)) {
        return { activeGrade: parsed.grade, selection: parsed, homeRoomId: saved };
      }
    }
  } catch {
    // Ignore storage errors
  }
  return {
    activeGrade: 5,
    selection: { grade: 0, roomNumber: 0 },
    homeRoomId: null,
  };
}

export default function App() {
  const initialBoard = useMemo(() => loadInitialBoard(), []);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeGrade, setActiveGrade] = useState(initialBoard.activeGrade);
  const [selectedRoom, setSelectedRoom] = useState<BoardSelection>(initialBoard.selection);
  const [homeRoomId, setHomeRoomId] = useState<string | null>(initialBoard.homeRoomId);
  const [viewMode, setViewMode] = useState<AppViewMode>('room');

  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [roomStats, setRoomStats] = useState<Record<string, RoomStats>>({});
  const [myHearts, setMyHearts] = useState<Set<string>>(new Set());
  const [sentNotes, setSentNotes] = useState<SentNoteRef[]>([]);
  const [loadingSent, setLoadingSent] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<NoteCategory | 'all'>('all');
  const [composerOpen, setComposerOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SOUND_PREF_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const [arrivedToast, setArrivedToast] = useState<{
    messageId: string;
    recipientName: string;
    roomLabel: string;
  } | null>(null);
  const [justArrivedIds, setJustArrivedIds] = useState<Set<string>>(new Set());
  const [boardError, setBoardError] = useState<string | null>(null);

  const knownIdsRef = useRef<Set<string>>(new Set());
  const hydratedRoomRef = useRef<string | null>(null);
  const pendingTargetRef = useRef<BoardSelection | null>(null);

  const selectedRoomId = buildRoomId(selectedRoom.grade, selectedRoom.roomNumber);
  const selectedBoardType = getBoardTargetType(selectedRoom.grade, selectedRoom.roomNumber, selectedRoomId);
  const selectedBoardTitle = formatBoardTitle(selectedRoom.grade, selectedRoom.roomNumber, selectedRoomId);
  const selectedRoomLabel = formatRoomLabel(selectedRoom.grade, selectedRoom.roomNumber, selectedRoomId);
  const isHomeRoom = !isSpecialBoard(selectedRoomId) && homeRoomId === selectedRoomId;
  const isAdmin = Boolean(user?.emailVerified && user.email === ADMIN_EMAIL);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser && pendingTargetRef.current) {
        const next = pendingTargetRef.current;
        pendingTargetRef.current = null;
        if (next.grade >= 1) {
          setActiveGrade(next.grade);
        }
        setSelectedRoom(next);
        setViewMode('room');
      }
    });
    return unsub;
  }, []);

  // Load room stats and user's liked notes once authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;

    void (async () => {
      try {
        const [statsMap, heartsSet] = await Promise.all([
          fetchRoomStats(),
          fetchMyHearts(user.uid),
        ]);
        if (!cancelled) {
          setRoomStats(statsMap);
          setMyHearts(heartsSet);
        }
      } catch (err) {
        if (!cancelled && err instanceof Error) {
          console.error('Initial hydration failed:', err.message);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Live subscription to the currently opened board (all, teachers, or classroom)
  useEffect(() => {
    if (!authReady || !user || viewMode !== 'room') return;

    setLoadingMessages(true);
    setBoardError(null);
    setArrivedToast(null);
    setJustArrivedIds(new Set());
    knownIdsRef.current = new Set();
    hydratedRoomRef.current = null;

    const path = `rooms/${selectedRoomId}/messages`;
    const roomQuery = query(
      collection(db, 'rooms', selectedRoomId, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(40)
    );

    const unsubscribe = onSnapshot(
      roomQuery,
      (snapshot) => {
        const nextMessages = snapshot.docs.map(mapMessageDoc);
        const isInitialLoad = hydratedRoomRef.current !== selectedRoomId;

        if (isInitialLoad) {
          knownIdsRef.current = new Set(nextMessages.map((m) => m.id));
          hydratedRoomRef.current = selectedRoomId;
          setMessages(nextMessages);
          setLoadingMessages(false);
          return;
        }

        const freshMessages = nextMessages.filter((m) => !knownIdsRef.current.has(m.id));
        if (freshMessages.length > 0) {
          freshMessages.forEach((m) => knownIdsRef.current.add(m.id));
          const newest = freshMessages[0];
          setArrivedToast({
            messageId: newest.id,
            recipientName: newest.recipientName,
            roomLabel: formatRoomLabel(newest.grade, newest.roomNumber, newest.roomId),
          });
          setJustArrivedIds((prev) => {
            const copy = new Set(prev);
            freshMessages.forEach((m) => copy.add(m.id));
            return copy;
          });
          if (soundEnabledRef.current) {
            playIncomingChime();
          }
          setRoomStats((prev) => ({
            ...prev,
            [selectedRoomId]: {
              roomId: selectedRoomId,
              grade: selectedRoom.grade,
              roomNumber: selectedRoom.roomNumber,
              isActive: true,
              messageCount: Math.max(
                nextMessages.length,
                (prev[selectedRoomId]?.messageCount ?? 0) + freshMessages.length
              ),
              lastMessageAt: newest.createdAt,
              lastRecipient: newest.recipientName,
            },
          }));
        }

        setMessages(nextMessages);
        setLoadingMessages(false);
      },
      (error) => {
        setLoadingMessages(false);
        setBoardError('โหลดข้อความของช่องทางนี้ไม่สำเร็จ กรุณาลองรีเฟรชหน้า');
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, [authReady, user, viewMode, selectedRoomId, selectedRoom.grade, selectedRoom.roomNumber]);

  // Auto-dismiss incoming toast after 6 seconds
  useEffect(() => {
    if (!arrivedToast) return;
    const timer = window.setTimeout(() => {
      setArrivedToast(null);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [arrivedToast]);

  // Load private sent history only when viewing Sent tab
  useEffect(() => {
    if (!authReady || !user || viewMode !== 'sent') return;
    let cancelled = false;
    setLoadingSent(true);

    void (async () => {
      try {
        const list = await fetchMySentNotes(user.uid);
        if (!cancelled) {
          setSentNotes(list);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to load sent notes:', err);
        }
      } finally {
        if (!cancelled) {
          setLoadingSent(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, viewMode]);

  const handleEnterBoard = async (target?: BoardSelection) => {
    const next = target ?? { grade: 0, roomNumber: 0 };
    if (user) {
      if (next.grade >= 1) {
        setActiveGrade(next.grade);
      }
      setSelectedRoom(next);
      setViewMode('room');
      setSearchQuery('');
      setCategoryFilter('all');
      return;
    }

    pendingTargetRef.current = next;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      pendingTargetRef.current = null;
      if (err instanceof Error && err.message.includes('popup-closed-by-user')) {
        setAuthError(null);
      } else {
        setAuthError('เข้าสู่ระบบไม่สำเร็จ กรุณาลองกดอีกครั้ง');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setMessages([]);
      setRoomStats({});
      setMyHearts(new Set());
      setSentNotes([]);
      setViewMode('room');
    } catch (err) {
      console.error('Sign out failed:', err);
    }
  };

  const handleSelectRoom = (grade: number, roomNumber: number) => {
    if (grade >= 1) {
      setActiveGrade(grade);
    }
    setSelectedRoom({ grade, roomNumber });
    setViewMode('room');
    setSearchQuery('');
    setCategoryFilter('all');
  };

  const handleToggleHomeRoom = () => {
    if (isSpecialBoard(selectedRoomId)) return;
    const next = isHomeRoom ? null : selectedRoomId;
    setHomeRoomId(next);
    try {
      if (next) {
        localStorage.setItem(HOME_ROOM_KEY, next);
      } else {
        localStorage.removeItem(HOME_ROOM_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const handleJumpHome = () => {
    if (!homeRoomId) return;
    const parsed = parseRoomId(homeRoomId);
    if (parsed) {
      handleSelectRoom(parsed.grade, parsed.roomNumber);
    }
  };

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SOUND_PREF_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      if (next) {
        playIncomingChime();
      }
      return next;
    });
  };

  const handleToggleHeart = async (note: RoomMessage) => {
    const key = buildHeartKey(note.roomId, note.id);
    const wasHearted = myHearts.has(key);

    setMyHearts((prev) => {
      const next = new Set(prev);
      if (wasHearted) next.delete(key);
      else next.add(key);
      return next;
    });

    try {
      const nowHearted = await toggleMessageHeart(note.roomId, note.id);
      setMyHearts((prev) => {
        const next = new Set(prev);
        if (nowHearted) next.add(key);
        else next.delete(key);
        return next;
      });
    } catch {
      setMyHearts((prev) => {
        const next = new Set(prev);
        if (wasHearted) next.add(key);
        else next.delete(key);
        return next;
      });
      setBoardError('กดถูกใจไม่สำเร็จ กรุณาลองอีกครั้ง');
    }
  };

  const handleDeleteRoomNote = async (note: RoomMessage) => {
    const isOwn = user?.uid === note.senderUid;
    try {
      await deleteRoomMessage(note.roomId, note.id, isOwn);
      setRoomStats((prev) => {
        const existing = prev[note.roomId];
        if (!existing) return prev;
        return {
          ...prev,
          [note.roomId]: {
            ...existing,
            messageCount: Math.max(0, existing.messageCount - 1),
          },
        };
      });
    } catch {
      setBoardError('ลบข้อความไม่สำเร็จ กรุณาลองอีกครั้ง');
    }
  };

  const handleDeleteSentNote = async (note: SentNoteRef) => {
    try {
      await deleteRoomMessage(note.roomId, note.messageId, true);
      setSentNotes((prev) => prev.filter((item) => item.messageId !== note.messageId));
      setRoomStats((prev) => {
        const existing = prev[note.roomId];
        if (!existing) return prev;
        return {
          ...prev,
          [note.roomId]: {
            ...existing,
            messageCount: Math.max(0, existing.messageCount - 1),
          },
        };
      });
    } catch {
      setBoardError('ลบข้อความไม่สำเร็จ กรุณาลองอีกครั้ง');
    }
  };

  const handleRefreshStats = async () => {
    try {
      const statsMap = await fetchRoomStats();
      setRoomStats(statsMap);
    } catch {
      // Keep existing stats silently
    }
  };

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return messages.filter((note) => {
      if (categoryFilter !== 'all' && note.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        note.recipientName.toLowerCase().includes(q) ||
        note.message.toLowerCase().includes(q) ||
        note.senderDisplay.toLowerCase().includes(q)
      );
    });
  }, [messages, searchQuery, categoryFilter]);

  if (!authReady) {
    return (
      <div className="min-h-screen editorial-grid flex items-center justify-center p-6">
        <p className="text-sm font-bold text-ink bg-surface border-2 border-line shadow-brutal-sm px-5 py-3">
          กำลังเตรียมบอร์ดฝากบอก...
        </p>
      </div>
    );
  }

  if (!user || viewMode === 'home') {
    return (
      <AuthGate
        onEnterBoard={(target) => void handleEnterBoard(target)}
        loading={authBusy}
        error={authError}
        isAuthenticated={Boolean(user)}
      />
    );
  }

  const gradeRoomCount = getRoomCountForGrade(selectedRoom.grade);
  const currentRoomCount = roomStats[selectedRoomId]?.messageCount ?? messages.length;

  const boardKicker =
    selectedBoardType === 'all'
      ? 'โรงเรียนสมุทรสาครวิทยาลัย · เปิดอ่านและตอบกลับได้ทั้งโรงเรียน'
      : selectedBoardType === 'teachers'
        ? 'โรงเรียนสมุทรสาครวิทยาลัย · ช่องทางส่งข้อความถึงคุณครู'
        : 'โรงเรียนสมุทรสาครวิทยาลัย · บอร์ดประจำห้องเรียน';

  const boardDescription =
    selectedBoardType === 'all'
      ? 'ประชาสัมพันธ์กิจกรรม ขายของ/ซื้อขาย หรือตามหาคอนแทคคนที่ยังไม่รู้ว่าอยู่ห้องไหน'
      : selectedBoardType === 'teachers'
        ? 'ฝากคำขอบคุณ ชมเชย ข้อเสนอแนะอย่างสุภาพ หรือสอบถามเรื่องเรียนถึงคุณครู'
        : null;

  const emptyStateDesc =
    selectedBoardType === 'all'
      ? 'เป็นคนแรกที่ประชาสัมพันธ์ ลงขายของ หรือตามหาเพื่อนบนบอร์ดรวมทั้งโรงเรียนได้เลย'
      : selectedBoardType === 'teachers'
        ? 'เป็นคนแรกที่ฝากคำขอบคุณ ชมเชย หรือส่งข้อความสุภาพถึงคุณครูได้เลย'
        : `เป็นคนแรกที่ฝากบอกเพื่อนหรือรุ่นพี่ในห้อง ${selectedRoomLabel} ได้เลย พอมีคนส่งเข้ามา ข้อความจะเด้งขึ้นมาบนหน้านี้ทันที`;

  const searchPlaceholder =
    selectedBoardType === 'all'
      ? 'ค้นหาสินค้า หัวข้อ หรือชื่อที่ตามหา...'
      : selectedBoardType === 'teachers'
        ? 'ค้นหาชื่อคุณครูหรือข้อความ...'
        : 'ค้นหาชื่อผู้รับหรือข้อความ...';

  return (
    <div className="min-h-screen editorial-grid flex text-ink">
      <RoomSidebar
        activeGrade={activeGrade}
        selectedRoomId={selectedRoomId}
        homeRoomId={homeRoomId}
        viewMode={viewMode}
        roomStats={roomStats}
        onSelectGrade={setActiveGrade}
        onSelectRoom={handleSelectRoom}
        onOpenHomeView={() => setViewMode('home')}
        onOpenSentView={() => setViewMode('sent')}
        onOpenRulesView={() => setViewMode('rules')}
        onJumpHome={handleJumpHome}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-8 bg-surface border-b-2 border-line sticky top-0 z-30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="เปิดรายการช่องทางและห้องเรียน"
              className="lg:hidden p-2 -ml-2 text-ink border-2 border-line hover:bg-cobalt-soft cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-display text-base font-bold text-ink whitespace-nowrap truncate">
                {viewMode === 'sent'
                  ? 'ข้อความที่ฉันส่ง'
                  : viewMode === 'rules'
                    ? 'กฎและกติกา'
                    : selectedBoardTitle}
              </span>
              {viewMode === 'room' && selectedBoardType === 'room' && (
                <span className="hidden sm:inline text-xs text-ink-muted whitespace-nowrap font-mono font-medium tabular-nums">
                  / ม.{selectedRoom.grade} ({gradeRoomCount} ห้อง)
                </span>
              )}
              {viewMode === 'room' && selectedRoomId === ALL_BOARD_ID && (
                <span className="hidden sm:inline text-xs text-ink-muted whitespace-nowrap font-mono font-medium">
                  / ทุกคนในโรงเรียน
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('rules')}
              aria-label="อ่านกฎและกติกา"
              title="กฎและกติกาในการส่งข้อความ"
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-2 border-line cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'rules'
                  ? 'bg-ink text-white'
                  : 'bg-surface text-ink hover:bg-cobalt-soft'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              กฎกติกา
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={soundEnabled ? 'ปิดเสียงแจ้งเตือนข้อความใหม่' : 'เปิดเสียงแจ้งเตือนข้อความใหม่'}
              title={soundEnabled ? 'เปิดเสียงเตือนเมื่อมีข้อความใหม่' : 'ปิดเสียงเตือน'}
              className={`brutal-btn p-2 border-2 border-line cursor-pointer ${
                soundEnabled
                  ? 'bg-cobalt text-white shadow-brutal-sm'
                  : 'bg-surface text-ink hover:bg-cobalt-soft'
              }`}
            >
              {soundEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setComposerOpen(true)}
              className="brutal-btn inline-flex items-center gap-2 px-4 py-2 text-sm font-bold text-white bg-cobalt border-2 border-line shadow-brutal-sm hover:bg-cobalt-hover cursor-pointer whitespace-nowrap shrink-0"
            >
              <PenLine className="w-4 h-4" />
              ฝากบอกใหม่
            </button>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label="ออกจากระบบ"
              title={`ออกจากระบบ (${user.email ?? ''})`}
              className="p-2 text-ink border-2 border-transparent hover:border-line hover:bg-cobalt-soft transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-8 py-6 sm:py-10">
          {viewMode === 'sent' ? (
            <SentHistoryView
              notes={sentNotes}
              loading={loadingSent}
              onOpenRoom={handleSelectRoom}
              onDelete={handleDeleteSentNote}
              onOpenComposer={() => setComposerOpen(true)}
            />
          ) : viewMode === 'rules' ? (
            <RulesView onOpenComposer={() => setComposerOpen(true)} />
          ) : (
            <div className="space-y-6">
              {arrivedToast && (
                <div
                  role="status"
                  aria-live="polite"
                  className="bg-cobalt text-white border-2 border-line shadow-brutal-sm px-4 py-3 flex items-center justify-between gap-4 animate-note-arrive"
                >
                  <p className="text-sm font-semibold truncate">
                    มีข้อความใหม่ถึง {arrivedToast.recipientName} ที่ {arrivedToast.roomLabel}
                  </p>
                  <button
                    type="button"
                    onClick={() => setArrivedToast(null)}
                    aria-label="ปิดการแจ้งเตือน"
                    className="p-1 text-white hover:bg-cobalt-hover cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <section className="bg-surface border-2 border-line shadow-brutal-blue p-6 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
                <div>
                  <p className="text-xs font-mono font-semibold text-cobalt mb-1.5">
                    {boardKicker}
                  </p>
                  <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-[-0.025em] text-ink tabular-nums leading-[1.12]">
                    {selectedBoardTitle}
                  </h1>
                  {boardDescription && (
                    <p className="text-sm text-ink-muted mt-2.5 max-w-[60ch] leading-relaxed">
                      {boardDescription}
                    </p>
                  )}
                  <p className="text-sm font-mono font-medium text-ink-muted mt-3 tabular-nums">
                    {currentRoomCount} ข้อความบนบอร์ดนี้
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {selectedBoardType === 'room' ? (
                    <button
                      type="button"
                      onClick={handleToggleHomeRoom}
                      className={`brutal-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold border-2 border-line cursor-pointer whitespace-nowrap ${
                        isHomeRoom
                          ? 'bg-ink text-white shadow-brutal-blue-sm'
                          : 'bg-surface text-ink hover:bg-cobalt-soft'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" />
                      {isHomeRoom ? 'ปักหมุดเป็นห้องของฉันแล้ว' : 'ตั้งเป็นห้องของฉัน'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setComposerOpen(true)}
                      className="brutal-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-ink text-white border-2 border-line shadow-brutal-blue-sm cursor-pointer whitespace-nowrap"
                    >
                      <PenLine className="w-3.5 h-3.5" />
                      โพสต์ลง{selectedRoomLabel}
                    </button>
                  )}
                </div>
              </section>

              <section className="flex flex-col gap-3 pt-1">
                <div className="relative max-w-md w-full">
                  <Search className="w-4 h-4 text-ink absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="w-full h-10 pl-9 pr-3 text-sm bg-surface border-2 border-line text-ink placeholder:text-ink-subtle focus:bg-canvas"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('all')}
                    className={`px-3 py-1.5 text-xs font-bold border-2 border-line transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      categoryFilter === 'all'
                        ? 'bg-cobalt text-white shadow-brutal-sm'
                        : 'bg-surface text-ink hover:bg-cobalt-soft'
                    }`}
                  >
                    ทั้งหมด
                  </button>
                  {NOTE_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      className={`px-3 py-1.5 text-xs font-bold border-2 border-line transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        categoryFilter === cat.id
                          ? 'bg-cobalt text-white shadow-brutal-sm'
                          : 'bg-surface text-ink hover:bg-cobalt-soft'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </section>

              {boardError && (
                <p
                  className="text-sm text-rose font-semibold bg-rose-soft border-2 border-rose px-4 py-2.5"
                  role="alert"
                >
                  {boardError}
                </p>
              )}

              {loadingMessages ? (
                <div className="space-y-4">
                  {[1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="h-36 bg-surface border-2 border-line shadow-brutal-sm animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredMessages.length === 0 ? (
                <div className="bg-surface border-2 border-line shadow-brutal p-10 sm:p-12 text-center">
                  <h2 className="font-display text-xl font-bold text-ink mb-2">
                    {messages.length === 0
                      ? `${selectedBoardTitle} ยังไม่มีข้อความ`
                      : 'ไม่พบข้อความที่ตรงกับคำค้นหา'}
                  </h2>
                  <p className="text-sm text-ink-muted mb-6 max-w-md mx-auto leading-relaxed">
                    {messages.length === 0
                      ? emptyStateDesc
                      : 'ลองล้างคำค้นหาหรือเปลี่ยนหมวดข้อความดูอีกครั้ง'}
                  </p>
                  {messages.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setComposerOpen(true)}
                      className="brutal-btn inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-cobalt border-2 border-line shadow-brutal-sm hover:bg-cobalt-hover cursor-pointer whitespace-nowrap"
                    >
                      <PenLine className="w-4 h-4" />
                      ส่งข้อความแรกไปที่{selectedRoomLabel}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setCategoryFilter('all');
                      }}
                      className="brutal-btn px-4 py-2 text-sm font-bold text-ink bg-surface border-2 border-line shadow-brutal-sm hover:bg-cobalt-soft cursor-pointer whitespace-nowrap"
                    >
                      ล้างตัวกรอง
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  {filteredMessages.map((note) => {
                    const heartKey = buildHeartKey(note.roomId, note.id);
                    const canDelete = note.senderUid === user.uid || isAdmin;
                    return (
                      <NoteCard
                        key={note.id}
                        note={note}
                        isHearted={myHearts.has(heartKey)}
                        canDelete={canDelete}
                        currentUserUid={user.uid}
                        defaultUserName={user.displayName ?? ''}
                        isAdmin={isAdmin}
                        isJustArrived={justArrivedIds.has(note.id)}
                        onToggleHeart={handleToggleHeart}
                        onDelete={handleDeleteRoomNote}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      <ComposerModal
        open={composerOpen}
        defaultGrade={selectedRoom.grade}
        defaultRoomNumber={selectedRoom.roomNumber}
        defaultUserName={user.displayName ?? ''}
        onClose={() => {
          setComposerOpen(false);
          void handleRefreshStats();
        }}
        onSent={(grade, roomNumber) => {
          handleSelectRoom(grade, roomNumber);
          void handleRefreshStats();
        }}
      />
    </div>
  );
}
