import { useState } from 'react';
import { ArrowRight, MessageSquareText } from 'lucide-react';
import { RulesContent } from './RulesView';
import { BOARD_CHANNELS } from '../lib/rulesData';
import {
  SCHOOL_GRADES,
  SCHOOL_LOGO_PATH,
  SCHOOL_NAME_EN,
  SCHOOL_NAME_TH,
  TOTAL_ROOMS,
  type BoardSelection,
} from '../types/board';

const HERO_IMAGE_PATH = '/src/assets/images/school_corridor_board_1798441312115.jpg';

interface AuthGateProps {
  onEnterBoard: (target?: BoardSelection) => void;
  loading: boolean;
  error: string | null;
  isAuthenticated?: boolean;
}

export function AuthGate({
  onEnterBoard,
  loading,
  error,
  isAuthenticated = false,
}: AuthGateProps) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div className="min-h-screen editorial-grid flex flex-col text-ink">
      <header className="w-full bg-surface border-b-2 border-line sticky top-0 z-30">
        <div className="w-full max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="#top"
            className="flex items-center gap-3 min-w-0 shrink-0 group"
          >
            <img
              src={SCHOOL_LOGO_PATH}
              alt={`ตรา${SCHOOL_NAME_TH}`}
              className="w-10 h-10 object-contain bg-white border-2 border-line p-0.5 shrink-0"
            />
            <div className="flex flex-col leading-tight min-w-0">
              <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-ink whitespace-nowrap">
                ฝากบอก
              </span>
              <span className="hidden sm:block text-[11px] font-medium text-ink-muted whitespace-nowrap truncate">
                {SCHOOL_NAME_TH}
              </span>
            </div>
          </a>

          <nav
            aria-label="เมนูหลัก"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-ink-muted"
          >
            <a
              href="#channels"
              className="hover:text-cobalt hover:underline underline-offset-4 decoration-2 transition-colors whitespace-nowrap shrink-0"
            >
              ช่องทางทั้งหมด
            </a>
            <a
              href="#directory"
              className="hover:text-cobalt hover:underline underline-offset-4 decoration-2 transition-colors whitespace-nowrap shrink-0"
            >
              โครงสร้างห้องเรียน
            </a>
            <a
              href="#rules"
              className="hover:text-cobalt hover:underline underline-offset-4 decoration-2 transition-colors whitespace-nowrap shrink-0"
            >
              กฎและกติกา
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onEnterBoard({ grade: 0, roomNumber: 0 })}
            disabled={loading}
            className="brutal-btn px-4 py-2 text-sm font-semibold text-white bg-cobalt border-2 border-line shadow-brutal-sm hover:bg-cobalt-hover disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            {isAuthenticated
              ? 'กลับเข้าบอร์ด'
              : loading
                ? 'กำลังเข้าสู่ระบบ...'
                : 'เข้าสู่ระบบ'}
          </button>
        </div>
      </header>

      <main id="top" className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-10 lg:py-14 flex flex-col gap-16">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <div className="flex items-center gap-3.5 mb-5">
              <img
                src={SCHOOL_LOGO_PATH}
                alt={`ตราประจำ${SCHOOL_NAME_TH}`}
                className="w-14 h-14 sm:w-16 sm:h-16 object-contain bg-white border-2 border-line shadow-brutal-sm p-1 shrink-0"
              />
              <div className="min-w-0">
                <p className="font-display text-sm sm:text-base font-bold text-ink leading-snug">
                  {SCHOOL_NAME_TH}
                </p>
                <p className="text-xs font-mono font-semibold text-cobalt leading-snug truncate">
                  {SCHOOL_NAME_EN}
                </p>
              </div>
            </div>

            <p className="text-xs font-mono font-semibold text-ink-muted tracking-wide mb-3">
              บอร์ดรวมทั้งโรงเรียน · ช่องคุณครู · {TOTAL_ROOMS} ห้องเรียน
            </p>

            <h1 className="font-display text-[clamp(2.25rem,4.2vw,3.55rem)] leading-[1.18] font-bold tracking-[-0.025em] text-ink mb-6 [text-wrap:balance]">
              ฝากบอกถึงใครในโรงเรียน ส่งได้ทั้งบอร์ดรวม คุณครู และทุกห้อง
            </h1>

            <p className="text-base sm:text-[17px] text-ink-muted leading-[1.7] max-w-[54ch] mb-8">
              จะประชาสัมพันธ์งาน ขายของ ตามหาคนที่ยังไม่รู้ว่าอยู่ห้องไหน ฝากขอบคุณคุณครู หรือส่งตรงถึงห้องเรียนทั้ง {TOTAL_ROOMS} ห้อง ก็เลือกช่องทางและตอบกลับโพสต์ได้ทันที พร้อมตัวกรองคำไม่เหมาะสมและสแปมเพื่อพื้นที่ปลอดภัยของชาวสมุทรสาครวิทยาลัย
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onEnterBoard({ grade: 0, roomNumber: 0 })}
                disabled={loading}
                className="brutal-btn inline-flex items-center gap-2.5 px-6 py-3.5 text-sm sm:text-[15px] font-bold text-white bg-cobalt border-2 border-line shadow-brutal hover:bg-cobalt-hover disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isAuthenticated
                  ? 'เข้าบอร์ดรวมทั้งโรงเรียน'
                  : loading
                    ? 'กำลังเชื่อมต่อ...'
                    : 'เริ่มเข้าบอร์ดด้วย Google'}
                <ArrowRight className="w-4 h-4 stroke-[2.5]" />
              </button>

              <a
                href="#rules"
                className="text-sm font-bold text-ink underline underline-offset-4 decoration-2 hover:text-cobalt whitespace-nowrap shrink-0 py-2"
              >
                อ่านกฎและกติกาก่อนส่ง
              </a>
            </div>

            {error && (
              <p
                className="mt-5 text-sm text-rose font-semibold bg-rose-soft border-2 border-rose px-4 py-2.5 inline-block"
                role="alert"
              >
                {error}
              </p>
            )}
          </div>

          <div className="lg:col-span-6 flex flex-col">
            <div className="relative flex-1 min-h-[300px] lg:min-h-[430px] border-2 border-line bg-surface shadow-brutal-blue flex flex-col overflow-hidden">
              <div className="flex-1 relative overflow-hidden bg-surface-muted">
                {!imageFailed ? (
                  <img
                    src={HERO_IMAGE_PATH}
                    alt="บอร์ดไม้ก๊อกสำหรับติดกระดาษโน้ตฝากข้อความริมทางเดินโรงเรียนในแสงแดดยามเช้า"
                    referrerPolicy="no-referrer"
                    onError={() => setImageFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-cobalt-soft p-8 text-center">
                    <MessageSquareText className="w-12 h-12 text-cobalt mb-4" />
                    <p className="font-display text-xl font-bold text-ink">
                      บอร์ดฝากบอก {SCHOOL_NAME_TH}
                    </p>
                    <p className="text-sm text-ink-muted mt-1.5">
                      บอร์ดรวม · คุณครู · {TOTAL_ROOMS} ห้องเรียน
                    </p>
                  </div>
                )}
              </div>

              <div className="bg-cobalt text-white px-5 py-4 border-t-2 border-line flex items-center justify-between gap-4">
                <p className="font-display text-sm sm:text-[15px] font-semibold leading-snug">
                  เปิดดูและตอบกลับข้อความสดได้ครบทุกช่องทาง
                </p>
                <span className="font-mono text-xs font-semibold tabular-nums shrink-0 opacity-90">
                  SKW · {TOTAL_ROOMS}
                </span>
              </div>
            </div>
          </div>
        </section>

        <section id="channels" className="border-t-2 border-line pt-10 scroll-mt-24">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
            <div>
              <p className="text-xs font-mono font-semibold text-cobalt mb-1">
                เลือกช่องทางฝากบอก
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink">
                3 ช่องทางสำหรับชาวสมุทรสาครวิทยาลัย
              </h2>
            </div>
            <p className="text-xs font-mono font-medium text-ink-muted">
              เลือกแล้วเข้าสู่ช่องทางนั้นทันที
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {BOARD_CHANNELS.map((channel) => {
              const isPrimary = channel.id === 'all';
              return (
                <article
                  key={channel.id}
                  className={`flex flex-col justify-between border-2 border-line p-6 ${
                    isPrimary
                      ? 'bg-cobalt text-white shadow-brutal'
                      : 'bg-surface text-ink shadow-brutal-sm'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <span
                        className={`font-mono text-2xl font-bold tabular-nums leading-none ${
                          isPrimary ? 'text-white' : 'text-cobalt'
                        }`}
                      >
                        {channel.num}.
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          isPrimary ? 'text-white/90' : 'text-ink-subtle'
                        }`}
                      >
                        {channel.subtitle}
                      </span>
                    </div>

                    <h3 className="font-display text-xl font-bold leading-snug mb-2.5">
                      {channel.title}
                    </h3>
                    <p
                      className={`text-sm leading-relaxed mb-6 ${
                        isPrimary ? 'text-white/90' : 'text-ink-muted'
                      }`}
                    >
                      {channel.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onEnterBoard(channel.target)}
                    disabled={loading}
                    className={`brutal-btn w-full inline-flex items-center justify-between gap-2 px-4 py-2.5 text-sm font-bold border-2 border-line cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                      isPrimary
                        ? 'bg-surface text-ink shadow-brutal-sm hover:bg-cobalt-soft'
                        : 'bg-cobalt text-white shadow-brutal-sm hover:bg-cobalt-hover'
                    }`}
                  >
                    <span>{channel.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </article>
              );
            })}
          </div>
        </section>

        <section
          id="directory"
          className="border-t-2 border-line pt-10 scroll-mt-24"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
            <div>
              <p className="text-xs font-mono font-semibold text-cobalt mb-1">
                สารบัญห้องเรียน
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink">
                โครงสร้างห้องเรียนทั้งหมด
              </h2>
            </div>
            <p className="text-sm font-mono font-medium text-ink-muted tabular-nums">
              6 ระดับชั้น / {TOTAL_ROOMS} ห้องเรียน
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-2 border-line bg-surface shadow-brutal">
            {SCHOOL_GRADES.map((g, idx) => (
              <button
                key={g.grade}
                type="button"
                onClick={() => onEnterBoard({ grade: g.grade, roomNumber: 1 })}
                disabled={loading}
                className={`p-5 text-left flex flex-col justify-between gap-4 cursor-pointer disabled:opacity-60 ${
                  idx < SCHOOL_GRADES.length - 1 ? 'border-b-2 lg:border-b-0 lg:border-r-2 border-line' : ''
                } ${idx % 2 === 0 ? 'border-r-2 sm:border-r-2' : 'sm:border-r-2'} ${
                  idx === 2 ? 'sm:border-r-0 lg:border-r-2' : ''
                } ${idx === 5 ? 'border-r-0 border-b-0' : ''} ${idx === 4 ? 'sm:border-b-0' : ''} ${idx === 3 ? 'sm:border-b-0' : ''} hover:bg-cobalt-soft transition-colors`}
              >
                <div className="w-full flex items-start justify-between gap-2">
                  <p className="font-display text-3xl font-bold text-ink tabular-nums leading-none">
                    {g.label}
                  </p>
                  <span className="font-mono text-xs text-cobalt font-semibold tabular-nums">
                    0{g.grade}
                  </span>
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-medium text-ink-muted">
                    {g.groupLabel}
                  </p>
                  <p className="text-xs font-mono font-semibold text-ink tabular-nums">
                    ห้อง 1–{g.roomCount} ({g.roomCount})
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>

        <section
          id="rules"
          className="border-t-2 border-line pt-10 pb-6 scroll-mt-24"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
            <div>
              <p className="text-xs font-mono font-semibold text-cobalt mb-1">
                อ่านก่อนเริ่มใช้งาน
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink">
                กฎและกติกาในการส่งข้อความ
              </h2>
            </div>
            <p className="text-xs text-ink-muted">
              มีระบบตรวจสอบคำหยาบคายและสแปมอัตโนมัติทั้งโพสต์และคำตอบกลับ
            </p>
          </div>

          <RulesContent />
        </section>
      </main>

      <footer className="border-t-2 border-line bg-surface mt-8">
        <div className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-ink-muted">
          <div className="flex items-center gap-3">
            <img
              src={SCHOOL_LOGO_PATH}
              alt={`ตรา${SCHOOL_NAME_TH}`}
              className="w-8 h-8 object-contain bg-white border border-line p-0.5 shrink-0"
            />
            <div>
              <p className="font-display font-bold text-ink text-sm leading-tight">
                ฝากบอก · {SCHOOL_NAME_TH}
              </p>
              <p className="text-[11px] font-mono text-ink-subtle leading-tight">
                {SCHOOL_NAME_EN}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <a href="#channels" className="hover:text-cobalt hover:underline">ช่องทางทั้งหมด</a>
            <a href="#rules" className="hover:text-cobalt hover:underline">กฎและกติกา</a>
            <span className="font-mono tabular-nums">
              บอร์ดรวม · คุณครู · ม.1–ม.6 ({TOTAL_ROOMS} ห้อง)
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
