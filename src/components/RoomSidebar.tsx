import {
  BookOpen,
  GraduationCap,
  Home,
  LayoutGrid,
  Megaphone,
  Pin,
  Send,
  X,
} from 'lucide-react';
import {
  ALL_BOARD_ID,
  buildRoomId,
  formatRoomLabel,
  SCHOOL_GRADES,
  SCHOOL_LOGO_PATH,
  SCHOOL_NAME_TH,
  TEACHERS_BOARD_ID,
  TOTAL_ROOMS,
  type RoomStats,
} from '../types/board';

export type AppViewMode = 'home' | 'room' | 'sent' | 'rules';

interface RoomSidebarProps {
  activeGrade: number;
  selectedRoomId: string;
  homeRoomId: string | null;
  viewMode: AppViewMode;
  roomStats: Record<string, RoomStats>;
  onSelectGrade: (grade: number) => void;
  onSelectRoom: (grade: number, roomNumber: number) => void;
  onOpenHomeView: () => void;
  onOpenSentView: () => void;
  onOpenRulesView: () => void;
  onJumpHome: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function RoomSidebar({
  activeGrade,
  selectedRoomId,
  homeRoomId,
  viewMode,
  roomStats,
  onSelectGrade,
  onSelectRoom,
  onOpenHomeView,
  onOpenSentView,
  onOpenRulesView,
  onJumpHome,
  mobileOpen,
  onCloseMobile,
}: RoomSidebarProps) {
  const gradeConfig = SCHOOL_GRADES.find((g) => g.grade === activeGrade) ?? SCHOOL_GRADES[0];
  const roomNumbers = Array.from({ length: gradeConfig.roomCount }, (_, idx) => idx + 1);

  const gradeTotalMessages = roomNumbers.reduce((acc, num) => {
    const stat = roomStats[buildRoomId(gradeConfig.grade, num)];
    return acc + (stat?.messageCount ?? 0);
  }, 0);

  const allBoardCount = roomStats[ALL_BOARD_ID]?.messageCount ?? 0;
  const teachersBoardCount = roomStats[TEACHERS_BOARD_ID]?.messageCount ?? 0;

  const totalSchoolMessages = Object.values(roomStats).reduce(
    (acc, stat) => acc + (stat.messageCount ?? 0),
    0
  );

  const sidebarContent = (
    <div className="h-full flex flex-col bg-surface border-r-2 border-line">
      <div className="h-16 px-4 bg-cobalt border-b-2 border-line flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            onOpenHomeView();
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left group"
        >
          <img
            src={SCHOOL_LOGO_PATH}
            alt={`ตรา${SCHOOL_NAME_TH}`}
            className="w-9 h-9 object-contain bg-white border-2 border-line p-0.5 shrink-0"
          />
          <div className="min-w-0 leading-tight">
            <span className="block font-display text-lg font-bold tracking-tight text-white group-hover:underline underline-offset-2 whitespace-nowrap">
              ฝากบอก
            </span>
            <span className="block text-[10px] font-medium text-white/90 truncate">
              สมุทรสาครวิทยาลัย
            </span>
          </div>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="ปิดเมนูห้องเรียน"
          className="lg:hidden p-2 -mr-2 text-white hover:bg-cobalt-hover cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-4 border-b-2 border-line space-y-2 shrink-0 bg-canvas">
        <p className="text-[11px] font-mono font-semibold text-ink-subtle mb-1">
          ช่องทางหลัก
        </p>

        <button
          type="button"
          onClick={() => {
            onSelectRoom(0, 0);
            onCloseMobile();
          }}
          className={`brutal-btn w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-bold border-2 border-line cursor-pointer whitespace-nowrap ${
            viewMode === 'room' && selectedRoomId === ALL_BOARD_ID
              ? 'bg-cobalt text-white shadow-brutal-sm'
              : 'bg-surface text-ink hover:bg-cobalt-soft'
          }`}
        >
          <span className="inline-flex items-center gap-2 truncate">
            <Megaphone className="w-4 h-4 shrink-0" />
            บอร์ดรวมทั้ง รร.
          </span>
          <span
            className={`font-mono text-xs tabular-nums shrink-0 ${
              viewMode === 'room' && selectedRoomId === ALL_BOARD_ID
                ? 'text-white'
                : allBoardCount > 0
                  ? 'text-cobalt'
                  : 'text-ink-subtle'
            }`}
          >
            {allBoardCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectRoom(0, 1);
            onCloseMobile();
          }}
          className={`brutal-btn w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-bold border-2 border-line cursor-pointer whitespace-nowrap ${
            viewMode === 'room' && selectedRoomId === TEACHERS_BOARD_ID
              ? 'bg-cobalt text-white shadow-brutal-sm'
              : 'bg-surface text-ink hover:bg-cobalt-soft'
          }`}
        >
          <span className="inline-flex items-center gap-2 truncate">
            <GraduationCap className="w-4 h-4 shrink-0" />
            ฝากบอกคุณครู
          </span>
          <span
            className={`font-mono text-xs tabular-nums shrink-0 ${
              viewMode === 'room' && selectedRoomId === TEACHERS_BOARD_ID
                ? 'text-white'
                : teachersBoardCount > 0
                  ? 'text-cobalt'
                  : 'text-ink-subtle'
            }`}
          >
            {teachersBoardCount}
          </span>
        </button>

        {homeRoomId && (
          <button
            type="button"
            onClick={() => {
              onJumpHome();
              onCloseMobile();
            }}
            className={`brutal-btn w-full flex items-center justify-between gap-2 px-3 py-2 text-sm font-semibold border-2 border-line cursor-pointer whitespace-nowrap ${
              viewMode === 'room' && selectedRoomId === homeRoomId
                ? 'bg-cobalt text-white shadow-brutal-sm'
                : 'bg-surface text-ink hover:bg-cobalt-soft'
            }`}
          >
            <span className="inline-flex items-center gap-2 truncate">
              <Home className="w-4 h-4 shrink-0" />
              ห้องของฉัน
            </span>
            <span className="font-mono text-xs tabular-nums shrink-0">
              {(() => {
                const [g, r] = homeRoomId.slice(1).split('-');
                return `ม.${g}/${r}`;
              })()}
            </span>
          </button>
        )}

        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => {
              onOpenSentView();
              onCloseMobile();
            }}
            className={`flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-bold border-2 border-line transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'sent'
                ? 'bg-ink text-white shadow-brutal-blue-sm'
                : 'bg-surface text-ink hover:bg-cobalt-soft'
            }`}
          >
            <Send className="w-3.5 h-3.5 shrink-0" />
            ที่ฉันส่ง
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenRulesView();
              onCloseMobile();
            }}
            className={`flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-bold border-2 border-line transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'rules'
                ? 'bg-ink text-white shadow-brutal-blue-sm'
                : 'bg-surface text-ink hover:bg-cobalt-soft'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            กฎกติกา
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onOpenHomeView();
            onCloseMobile();
          }}
          className={`w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            viewMode === 'home'
              ? 'text-cobalt underline underline-offset-4 decoration-2'
              : 'text-ink-muted hover:text-cobalt'
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
          ดูหน้าแรกของเว็บไซต์
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <p className="text-xs font-semibold text-ink">บอร์ดแยกตามห้อง</p>
          <p className="text-xs font-mono font-semibold tabular-nums text-cobalt">
            {TOTAL_ROOMS} ห้อง
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 mb-5" role="tablist" aria-label="เลือกระดับชั้นเรียน">
          {SCHOOL_GRADES.map((g) => {
            const isActive = g.grade === activeGrade;
            return (
              <button
                key={g.grade}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectGrade(g.grade)}
                className={`py-2 px-2 border-2 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                  isActive
                    ? 'bg-ink text-white border-line shadow-brutal-blue-sm'
                    : 'bg-surface text-ink border-line hover:bg-cobalt-soft'
                }`}
              >
                {g.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 pb-2 mb-3 border-b-2 border-line">
          <p className="text-sm font-bold text-ink">
            {gradeConfig.label} · {gradeConfig.roomCount} ห้อง
          </p>
          <p className="text-xs text-ink-muted font-mono font-semibold tabular-nums">
            {gradeTotalMessages} โน้ต
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {roomNumbers.map((num) => {
            const id = buildRoomId(gradeConfig.grade, num);
            const isSelected = viewMode === 'room' && selectedRoomId === id;
            const isHome = homeRoomId === id;
            const count = roomStats[id]?.messageCount ?? 0;

            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onSelectRoom(gradeConfig.grade, num);
                  onCloseMobile();
                }}
                className={`px-3 py-2.5 border-2 text-left transition-colors cursor-pointer flex items-center justify-between gap-1.5 min-h-[42px] ${
                  isSelected
                    ? 'bg-cobalt text-white border-line shadow-brutal-sm'
                    : 'bg-surface border-line text-ink hover:bg-cobalt-soft'
                }`}
              >
                <span className="text-sm font-bold tabular-nums truncate flex items-center gap-1">
                  {formatRoomLabel(gradeConfig.grade, num)}
                  {isHome && (
                    <Pin
                      className={`w-3 h-3 shrink-0 ${
                        isSelected ? 'text-white' : 'text-cobalt'
                      }`}
                    />
                  )}
                </span>
                <span
                  className={`text-xs font-mono font-semibold tabular-nums shrink-0 ${
                    isSelected
                      ? 'text-white'
                      : count > 0
                        ? 'text-cobalt'
                        : 'text-ink-subtle'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="px-5 py-3.5 border-t-2 border-line bg-surface shrink-0 flex items-center justify-between text-xs font-medium text-ink-muted">
        <span>โน้ตทั้งหมดทุกช่องทาง</span>
        <span className="font-mono font-bold tabular-nums text-ink">
          {totalSchoolMessages}
        </span>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[288px] shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-ink/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[300px] max-w-[86vw] h-full shadow-brutal-lg">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
