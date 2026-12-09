import React from 'react';
import { Link } from 'react-router-dom';
import AppLayout from '@/components/AppLayout';
import { AppProvider } from '@/contexts/AppContext';

const Index: React.FC = () => {
  return (
    <AppProvider>
      <AppLayout />
      <aside className="mx-auto max-w-6xl px-6 py-8"><Link className="underline font-semibold" to="/research/literature-extraction">Research &amp; Innovation: Scientific Literature Extraction</Link></aside>
    </AppProvider>
  );
};

export default Index;
