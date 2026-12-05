'use client';

import { useEffect, useMemo, useState } from 'react';
import type { ProjectMediaItem } from '@/data/portfolio';

interface ProjectMediaPlayerProps {
  fallbackImage: string;
  title: string;
  mediaGallery?: ProjectMediaItem[];
  className?: string;
}

/**
 * Walks an animated GIF's binary block structure (Header -> LSD -> Blocks)
 * to compute exact total frame duration in milliseconds without false matches.
 */
async function measureGifDurationMs(url: string): Promise<number | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const b = new Uint8Array(await res.arrayBuffer());
    if (b.length < 14 || b[0] !== 0x47 || b[1] !== 0x49 || b[2] !== 0x46) {
      return null;
    }

    let pos = 6;
    const packed = b[pos + 4];
    pos += 7;
    if (packed & 0x80) {
      pos += 3 * (1 << ((packed & 0x07) + 1));
    }

    let frames = 0;
    let totalCs = 0;
    let lastDelay = 10;

    while (pos < b.length) {
      const block = b[pos++];
      if (block === 0x3b) break;
      if (block === 0x21) {
        const label = b[pos++];
        if (label === 0xf9 && b[pos] === 4) {
          const d = b[pos + 2] | (b[pos + 3] << 8);
          lastDelay = d > 1 ? d : 10;
        }
        while (pos < b.length && b[pos] !== 0) {
          pos += b[pos] + 1;
        }
        pos++;
      } else if (block === 0x2c) {
        frames++;
        totalCs += lastDelay;
        lastDelay = 10;
        const lp = b[pos + 8];
        pos += 9;
        if (lp & 0x80) {
          pos += 3 * (1 << ((lp & 0x07) + 1));
        }
        pos++;
        while (pos < b.length && b[pos] !== 0) {
          pos += b[pos] + 1;
        }
        pos++;
      } else {
        break;
      }
    }

    if (frames <= 1) return null;
    return Math.max(1500, totalCs * 10);
  } catch {
    return null;
  }
}

function isDrivePreviewUrl(src: string): boolean {
  return src.includes('drive.google.com');
}

function getDrivePreviewUrl(src: string): string {
  if (src.includes('/preview')) return src;
  return src.replace(/\/view.*$/, '/preview');
}

function isDirectVideoSrc(item: ProjectMediaItem): boolean {
  if (isDrivePreviewUrl(item.src)) return false;
  return (
    item.type === 'video' ||
    /\.(mp4|webm|mov|ogg)(\?.*)?$/i.test(item.src)
  );
}

function isVideoEntry(item: ProjectMediaItem): boolean {
  return item.type === 'video' || isDrivePreviewUrl(item.src) || isDirectVideoSrc(item);
}

function isGifSrc(item: ProjectMediaItem): boolean {
  return item.type === 'gif' || /\.gif(\?.*)?$/i.test(item.src);
}

export default function ProjectMediaPlayer({
  fallbackImage,
  title,
  mediaGallery,
  className = '',
}: ProjectMediaPlayerProps) {
  const playlist = useMemo<ProjectMediaItem[]>(() => {
    if (mediaGallery && mediaGallery.length > 0) return mediaGallery;
    return [{ type: 'image', src: fallbackImage, alt: title }];
  }, [mediaGallery, fallbackImage, title]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [resolvedDurations, setResolvedDurations] = useState<Record<string, number>>({});

  useEffect(() => {
    setActiveIndex(0);
  }, [playlist]);

  useEffect(() => {
    if (playlist.length <= 2) return;
    let cancelled = false;
    playlist.forEach((item) => {
      if (isGifSrc(item) && !item.durationMs && !resolvedDurations[item.src]) {
        measureGifDurationMs(item.src).then((ms) => {
          if (!cancelled && ms) {
            setResolvedDurations((prev) => ({ ...prev, [item.src]: ms }));
          }
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [playlist, resolvedDurations]);

  const currentItem = playlist[activeIndex] ?? playlist[0];
  const hasMultiple = playlist.length > 1;
  const isDrive = currentItem ? isDrivePreviewUrl(currentItem.src) : false;
  const isDirectVideo = currentItem ? isDirectVideoSrc(currentItem) : false;

  // Front photo shows for 3s, then switches to clip 1.
  // If only 1 video/GIF clip is present (length === 2), stay on it cleanly.
  // If multiple clips are present (length > 2), advance after durationMs (for Drive/GIF) or onEnded (for <video>).
  useEffect(() => {
    if (!hasMultiple || !currentItem || isDirectVideo) return;
    if (playlist.length === 2 && activeIndex === 1) return;

    const defaultDelay = activeIndex === 0 ? 3000 : 70000;
    const delayMs =
      currentItem.durationMs ??
      resolvedDurations[currentItem.src] ??
      defaultDelay;

    const timer = window.setTimeout(() => {
      setActiveIndex((prev) => {
        if (playlist.length > 2 && prev >= playlist.length - 1) {
          return 1;
        }
        return (prev + 1) % playlist.length;
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [activeIndex, currentItem, hasMultiple, isDirectVideo, playlist.length, resolvedDurations]);

  const handleVideoEnded = () => {
    if (playlist.length <= 2) return;
    setActiveIndex((prev) => (prev >= playlist.length - 1 ? 1 : prev + 1));
  };

  return (
    <div className={`relative w-full h-full overflow-hidden bg-black ${className}`}>
      {isDrive ? (
        <iframe
          key={`${currentItem.src}-${activeIndex}`}
          src={getDrivePreviewUrl(currentItem.src)}
          title={currentItem.alt || title}
          className="w-full h-full border-0"
          allow="autoplay; fullscreen"
          allowFullScreen
        />
      ) : isDirectVideo ? (
        <video
          key={`${currentItem.src}-${activeIndex}`}
          src={currentItem.src}
          autoPlay
          loop={playlist.length <= 2}
          muted
          playsInline
          controls={false}
          disableRemotePlayback
          onVolumeChange={(e) => {
            if (!e.currentTarget.muted || e.currentTarget.volume !== 0) {
              e.currentTarget.muted = true;
              e.currentTarget.volume = 0;
            }
          }}
          onEnded={handleVideoEnded}
          className="w-full h-full object-cover pointer-events-none"
        />
      ) : (
        <img
          key={`${currentItem.src}-${activeIndex}`}
          src={currentItem.src}
          alt={currentItem.alt || title}
          className="w-full h-full object-cover transition-opacity duration-300"
        />
      )}

      {hasMultiple && (
        <div className="absolute top-3 left-3 z-20 flex items-center gap-1.5 bg-[#120024]/88 backdrop-blur-md border border-[#00e5ff]/55 px-2.5 py-1.5">
          {playlist.map((item, idx) => {
            const label =
              idx === 0
                ? 'FRONT'
                : isVideoEntry(item)
                ? `VID ${idx}`
                : isGifSrc(item)
                ? `GIF ${idx}`
                : `DEMO ${idx}`;
            const isActive = idx === activeIndex;
            return (
              <button
                key={`${item.src}-${idx}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIndex(idx);
                }}
                aria-label={`Show ${label} media`}
                className={`px-2 py-0.5 font-mono text-[10px] font-bold cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-[#ff2bd6] text-white'
                    : 'bg-transparent text-white/75 hover:text-[#00e5ff]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
