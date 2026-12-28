import { useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Music,
  Paperclip,
  Video,
  X,
} from 'lucide-react';
import { formatFileSize, getFileExtension } from '../lib/attachments';
import type { PostAttachment } from '../types/board';

interface AttachmentViewerProps {
  attachments: PostAttachment[];
}

function FileIcon({ name }: { name: string }) {
  const ext = getFileExtension(name);
  if (ext === 'zip' || ext === 'rar' || ext === '7z') {
    return <FileArchive className="w-5 h-5 text-cobalt shrink-0" />;
  }
  if (ext === 'xls' || ext === 'xlsx' || ext === 'csv') {
    return <FileSpreadsheet className="w-5 h-5 text-cobalt shrink-0" />;
  }
  if (ext === 'pdf' || ext === 'doc' || ext === 'docx' || ext === 'txt' || ext === 'ppt' || ext === 'pptx') {
    return <FileText className="w-5 h-5 text-cobalt shrink-0" />;
  }
  return <Paperclip className="w-5 h-5 text-cobalt shrink-0" />;
}

export function AttachmentViewer({ attachments }: AttachmentViewerProps) {
  const [lightboxImage, setLightboxImage] = useState<PostAttachment | null>(null);

  useEffect(() => {
    if (!lightboxImage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxImage(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxImage]);

  if (!attachments || attachments.length === 0) return null;

  const images = attachments.filter((item) => item.kind === 'image');
  const videos = attachments.filter((item) => item.kind === 'video');
  const audios = attachments.filter((item) => item.kind === 'audio');
  const files = attachments.filter((item) => item.kind === 'file');

  return (
    <div className="space-y-3 mb-5">
      {images.length > 0 && (
        <div
          className={`grid gap-2 ${
            images.length === 1
              ? 'grid-cols-1'
              : images.length === 2
                ? 'grid-cols-2'
                : 'grid-cols-2'
          }`}
        >
          {images.map((img, idx) => (
            <button
              key={img.id || img.url}
              type="button"
              onClick={() => setLightboxImage(img)}
              aria-label={`ดูรูปภาพ ${img.name} ขนาดเต็ม`}
              className={`group relative overflow-hidden bg-surface-muted border-2 border-line cursor-pointer text-left ${
                images.length === 3 && idx === 0 ? 'col-span-2 aspect-[16/9]' : images.length === 1 ? 'max-h-[420px]' : 'aspect-[4/3]'
              }`}
            >
              <img
                src={img.url}
                alt={img.name}
                loading="lazy"
                className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
              />
            </button>
          ))}
        </div>
      )}

      {videos.map((vid) => (
        <div
          key={vid.id || vid.url}
          className="border-2 border-line bg-ink overflow-hidden"
        >
          <video
            controls
            preload="metadata"
            playsInline
            className="w-full max-h-[380px] bg-black"
          >
            <source src={vid.url} type={vid.contentType || 'video/mp4'} />
            เบราว์เซอร์ของคุณไม่รองรับการเล่นวิดีโอนี้
          </video>
          <div className="bg-canvas border-t-2 border-line px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink truncate min-w-0">
              <Video className="w-3.5 h-3.5 text-cobalt shrink-0" />
              <span className="truncate">{vid.name}</span>
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono text-ink-subtle tabular-nums">
                {formatFileSize(vid.size)}
              </span>
              <a
                href={vid.url}
                target="_blank"
                rel="noopener noreferrer"
                download={vid.name}
                aria-label={`ดาวน์โหลด ${vid.name}`}
                className="text-cobalt hover:underline font-bold inline-flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                เปิด
              </a>
            </div>
          </div>
        </div>
      ))}

      {audios.map((audio) => (
        <div
          key={audio.id || audio.url}
          className="border-2 border-line bg-canvas p-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-ink truncate min-w-0">
              <Music className="w-4 h-4 text-cobalt shrink-0" />
              <span className="truncate">{audio.name}</span>
            </span>
            <span className="font-mono text-ink-subtle tabular-nums shrink-0">
              {formatFileSize(audio.size)}
            </span>
          </div>
          <audio controls preload="metadata" className="w-full h-9">
            <source src={audio.url} type={audio.contentType || 'audio/mpeg'} />
            เบราว์เซอร์ของคุณไม่รองรับการเล่นไฟล์เสียงนี้
          </audio>
        </div>
      ))}

      {files.map((file) => {
        const ext = getFileExtension(file.name).toUpperCase() || 'FILE';
        return (
          <a
            key={file.id || file.url}
            href={file.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-3 border-2 border-line bg-canvas hover:bg-cobalt-soft transition-colors px-3.5 py-2.5 group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <FileIcon name={file.name} />
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink truncate group-hover:text-cobalt">
                  {file.name}
                </p>
                <p className="text-[11px] font-mono text-ink-subtle tabular-nums">
                  {ext} · {formatFileSize(file.size)}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-cobalt shrink-0 whitespace-nowrap">
              เปิดไฟล์
              <ExternalLink className="w-3.5 h-3.5" />
            </span>
          </a>
        );
      })}

      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`ดูรูปภาพ ${lightboxImage.name}`}
          className="fixed inset-0 z-50 bg-ink/85 p-4 flex flex-col items-center justify-center gap-3"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="max-w-5xl w-full flex items-center justify-between gap-4 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm font-semibold truncate">{lightboxImage.name}</p>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={lightboxImage.url}
                target="_blank"
                rel="noopener noreferrer"
                download={lightboxImage.name}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-cobalt text-white border-2 border-white hover:bg-cobalt-hover whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                เปิดเต็ม/ดาวน์โหลด
              </a>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="ปิดรูปภาพ"
                className="p-1.5 bg-white text-ink border-2 border-line hover:bg-cobalt-soft cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <img
            src={lightboxImage.url}
            alt={lightboxImage.name}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[82vh] object-contain border-2 border-white bg-black"
          />
        </div>
      )}
    </div>
  );
}
