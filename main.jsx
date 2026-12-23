import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import ProductionApp from './ProductionApp.jsx';
import { isSupabaseConfigured } from './lib/supabase.js';
import './styles.css';

const EntryApp = import.meta.env.DEV && !isSupabaseConfigured ? App : ProductionApp;

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <EntryApp />
  </React.StrictMode>,
);
