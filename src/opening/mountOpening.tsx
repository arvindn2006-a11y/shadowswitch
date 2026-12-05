import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AnimatePresence } from 'framer-motion';
import '../styles/opening.css';
import UniversalOpeningSequence from './UniversalOpeningSequence';

function OpeningHost() {
  const [visible, setVisible] = useState(true);

  const handleDone = () => {
    if (!visible) return;
    setVisible(false);
    window.dispatchEvent(new CustomEvent('shadow-switch:intro-done'));
  };

  return (
    <AnimatePresence>
      {visible && (
        <UniversalOpeningSequence
          key="universal-opening"
          gameTitle="SHADOW SWITCH"
          onDone={handleDone}
        />
      )}
    </AnimatePresence>
  );
}

const rootEl = document.getElementById('opening-root');
if (rootEl) {
  createRoot(rootEl).render(<OpeningHost />);
}
