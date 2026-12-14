import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/400-italic.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/jetbrains-mono/700.css';
import { mount } from 'svelte';
import App from './App.svelte';

const appTarget = document.getElementById('app');
if (!appTarget) throw new Error('Cannot find #app element');
const app = mount(App, { target: appTarget });
export default app;
