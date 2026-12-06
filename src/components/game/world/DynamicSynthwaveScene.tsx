'use client';

import dynamic from 'next/dynamic';

const DynamicSynthwaveCanvas = dynamic(() => import('./SynthwaveCanvas'), {
  ssr: false,
  loading: () => (
    <div
      className="fixed inset-0 z-0"
      style={{
        background:
          'linear-gradient(180deg, #1e3a5f 0%, #2a5a8a 20%, #3a7bd5 40%, #5aa3d8 60%, #7cc0e8 80%, #a8e0f0 100%)',
      }}
    />
  ),
});

export default DynamicSynthwaveCanvas;
