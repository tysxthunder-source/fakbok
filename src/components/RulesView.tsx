import { AlertTriangle, Check, PenLine, ShieldCheck } from 'lucide-react';
import { ALLOWED_RULES, MODERATION_NOTES, PROHIBITED_RULES } from '../lib/rulesData';

interface RulesContentProps {
  compact?: boolean;
}

export function RulesContent({ compact = false }: RulesContentProps) {
  return (
    <div className={compact ? 'space-y-5' : 'space-y-8'}>
      <div className={`grid grid-cols-1 ${compact ? 'gap-4' : 'lg:grid-cols-2 gap-6'}`}>
        <section className="bg-surface border-2 border-line shadow-brutal-blue-sm p-5 sm:p-6">
          <div className="flex items-center gap-2.5 pb-3 mb-4 border-b-2 border-line">
            <ShieldCheck className="w-5 h-5 text-cobalt shrink-0" />
            <h3 className="font-display text-lg font-bold text-ink">
              ข้อความที่ส่งได้ / แนะนำ
            </h3>
          </div>
          <ul className="space-y-3">
            {ALLOWED_RULES.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-ink leading-relaxed">
                <Check className="w-4 h-4 text-cobalt stroke-[2.5] mt-1 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-surface border-2 border-line shadow-brutal-sm p-5 sm:p-6">
          <div className="flex items-center gap-2.5 pb-3 mb-4 border-b-2 border-line">
            <AlertTriangle className="w-5 h-5 text-rose shrink-0" />
            <h3 className="font-display text-lg font-bold text-ink">
              สิ่งที่ไม่เหมาะสม / ห้ามโพสต์
            </h3>
          </div>
          <ul className="space-y-3.5">
            {PROHIBITED_RULES.map((rule) => (
              <li key={rule.title} className="text-sm leading-relaxed">
                <p className="font-bold text-rose">{rule.title}</p>
                <p className="text-ink-muted mt-0.5">{rule.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="bg-cobalt-soft border-2 border-line p-5 sm:p-6">
        <h3 className="font-display text-base font-bold text-ink mb-3">
          การดูแลและความเป็นส่วนตัว
        </h3>
        <ul className="space-y-2 text-sm text-ink-muted leading-relaxed">
          {MODERATION_NOTES.map((note, idx) => (
            <li key={note} className="flex items-start gap-2.5">
              <span className="font-mono text-xs font-bold text-cobalt mt-0.5 shrink-0 tabular-nums">
                0{idx + 1}.
              </span>
              <span>{note}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

interface RulesViewProps {
  onOpenComposer: () => void;
}

export function RulesView({ onOpenComposer }: RulesViewProps) {
  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b-2 border-line pb-5">
        <div>
          <p className="text-xs font-mono font-semibold text-cobalt mb-1">
            ข้อตกลงการใช้งานร่วมกัน
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-ink">
            กฎและกติกาในการส่งข้อความ
          </h1>
          <p className="text-sm text-ink-muted mt-1.5 max-w-[62ch] leading-relaxed">
            ช่วยให้บอร์ดฝากบอกเป็นพื้นที่ปลอดภัยและน่าใช้งานสำหรับทั้งเพื่อน พี่ น้อง และคุณครูทั่วโรงเรียน
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenComposer}
          className="brutal-btn inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-cobalt border-2 border-line shadow-brutal-sm hover:bg-cobalt-hover cursor-pointer whitespace-nowrap shrink-0"
        >
          <PenLine className="w-4 h-4" />
          เข้าใจแล้ว เริ่มฝากบอก
        </button>
      </div>

      <RulesContent />
    </div>
  );
}
