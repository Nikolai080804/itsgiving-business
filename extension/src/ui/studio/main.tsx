import { render } from 'preact';
import '../tokens.css';
import '../base.css';
import '../components/components.css';
import './studio.css';
import './pages.css';
import { loadFonts } from '../../engine/draw/fonts.ts';
import { Studio } from './Studio.tsx';

void loadFonts((path) => chrome.runtime.getURL(path));

render(<Studio />, document.getElementById('app')!);
