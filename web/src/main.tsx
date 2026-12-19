import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createStore } from './data/createStore';
import '@fontsource-variable/inter';
import './styles.css';

createStore().then((store) => {
  createRoot(document.getElementById('root')!).render(<StrictMode><App store={store} /></StrictMode>);
});
