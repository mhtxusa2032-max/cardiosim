import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './index.css';
import App from './App';
import { applySettingsToDocument, useSettingsStore } from '@/store/useSettingsStore';

// Apply persisted accessibility and contrast preferences before the first paint.
applySettingsToDocument(useSettingsStore.getState());

const container = document.getElementById('root');
if (!container) throw new Error('Root element not found.');

createRoot(container).render(<App />);
