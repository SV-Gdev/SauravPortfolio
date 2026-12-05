'use client';

import dynamic from 'next/dynamic';

const DynamicSynthwaveCanvas = dynamic(() => import('./SynthwaveCanvas'), {
  ssr: false,
  loading: () => (
    <div
      className="fixed inset-0 z-0"
      style={{
        background:
          'linear-gradient(180deg, #120024 0%, #2a044a 52%, #590d69 80%, #120024 100%)',
      }}
    />
  ),
});

export default DynamicSynthwaveCanvas;
