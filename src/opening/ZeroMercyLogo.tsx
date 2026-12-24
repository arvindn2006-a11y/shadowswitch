import { motion } from 'framer-motion';
import { EASE } from './fx';

interface ZeroMercyLogoProps {
  phase: 'hidden' | 'emblem' | 'title' | 'full';
  reduced?: boolean;
}

/**
 * Custom ZERO MERCY CREATION studio emblem & metallic wordmark.
 * Precision eclipse geometry + metallic silver typography + crimson corona accent.
 */
export function ZeroMercyLogo({ phase, reduced = false }: ZeroMercyLogoProps) {
  const showEmblem = phase !== 'hidden';
  const showTitle = phase === 'title' || phase === 'full';
  const showSub = phase === 'full';

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      {/* Subtle crimson eclipse atmospheric backlight */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -top-6 h-48 w-48 rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(229,19,43,0.28) 0%, rgba(155,196,226,0.08) 45%, transparent 72%)',
        }}
        initial={{ opacity: 0, scale: 0.7 }}
        animate={showEmblem ? { opacity: 1, scale: 1 } : { opacity: 0 }}
        transition={{ duration: reduced ? 0 : 1.1, ease: EASE }}
      />

      {/* Precision Eclipse Studio Emblem */}
      <motion.div
        className="relative mb-5 flex items-center justify-center"
        initial={reduced ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.84, filter: 'blur(10px)' }}
        animate={
          showEmblem
            ? { opacity: 1, scale: 1, filter: 'blur(0px)' }
            : { opacity: 0, scale: 0.84, filter: 'blur(10px)' }
        }
        transition={{ duration: reduced ? 0 : 0.9, ease: EASE }}
      >
        <svg
          viewBox="0 0 240 240"
          className="h-24 w-24 sm:h-28 sm:w-28 drop-shadow-[0_6px_28px_rgba(229,19,43,0.32)]"
          fill="none"
          role="img"
          aria-label="Zero Mercy Creation Emblem"
        >
          <defs>
            <linearGradient id="zmUiSilver" x1="36" y1="24" x2="204" y2="216" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f4f1ec" />
              <stop offset="50%" stopColor="#c4ccd9" />
              <stop offset="100%" stopColor="#6e7787" />
            </linearGradient>
            <linearGradient id="zmUiCrimson" x1="60" y1="40" x2="180" y2="200" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ff3d5a" />
              <stop offset="55%" stopColor="#e5132b" />
              <stop offset="100%" stopColor="#850918" />
            </linearGradient>
          </defs>
          <circle cx="120" cy="120" r="88" stroke="url(#zmUiSilver)" strokeWidth="2.5" strokeOpacity="0.9" />
          <path d="M 120 24 A 96 96 0 0 1 206 162" stroke="url(#zmUiCrimson)" strokeWidth="4" strokeLinecap="round" />
          <circle cx="114" cy="120" r="58" fill="#07070a" stroke="url(#zmUiSilver)" strokeWidth="1.5" strokeOpacity="0.55" />
          <path
            d="M 76 84 H 158 L 84 156 H 164"
            stroke="url(#zmUiSilver)"
            strokeWidth="7"
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
          <path d="M 148 74 L 166 74 L 92 166 L 74 166" stroke="url(#zmUiCrimson)" strokeWidth="2.5" strokeLinecap="square" />
          <line x1="120" y1="16" x2="120" y2="28" stroke="url(#zmUiSilver)" strokeWidth="2" />
          <line x1="120" y1="212" x2="120" y2="224" stroke="url(#zmUiSilver)" strokeWidth="2" />
          <line x1="16" y1="120" x2="28" y2="120" stroke="url(#zmUiSilver)" strokeWidth="2" />
          <line x1="212" y1="120" x2="224" y2="120" stroke="url(#zmUiSilver)" strokeWidth="2" />
        </svg>
      </motion.div>

      {/* Metallic Silver Wordmark: ZERO MERCY */}
      <motion.div
        className="relative overflow-hidden px-4 text-center"
        initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 10, letterSpacing: '0.45em' }}
        animate={
          showTitle
            ? { opacity: 1, y: 0, letterSpacing: '0.32em' }
            : { opacity: 0, y: 10 }
        }
        transition={{ duration: reduced ? 0 : 0.85, ease: EASE }}
      >
        <div
          className="font-sans text-lg font-extrabold uppercase sm:text-2xl"
          style={{
            background: 'linear-gradient(180deg, #ffffff 0%, #d4dce8 52%, #7d8799 100%)',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            color: 'transparent',
            textShadow: '0 2px 18px rgba(0,0,0,0.6)',
          }}
        >
          ZERO MERCY
        </div>

        {/* Refined metallic light sweep */}
        {!reduced && showTitle && (
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 w-20 -skew-x-12 bg-gradient-to-r from-transparent via-white/35 to-transparent"
            initial={{ left: '-30%' }}
            animate={{ left: '130%' }}
            transition={{ duration: 1.15, delay: 0.15, ease: EASE }}
          />
        )}
      </motion.div>

      {/* Crimson Accent Divider & CREATION */}
      <motion.div
        className="mt-2 flex items-center gap-3"
        initial={reduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
        animate={showSub ? { opacity: 1, y: 0 } : { opacity: 0, y: 6 }}
        transition={{ duration: reduced ? 0 : 0.65, ease: EASE }}
      >
        <span className="h-[1px] w-7 bg-gradient-to-r from-transparent to-[#e5132b]" />
        <span className="font-sans text-[10px] font-semibold uppercase tracking-[0.55em] text-[#a7a6ad] sm:text-xs">
          CREATION
        </span>
        <span className="h-[1px] w-7 bg-gradient-to-l from-transparent to-[#e5132b]" />
      </motion.div>
    </div>
  );
}
