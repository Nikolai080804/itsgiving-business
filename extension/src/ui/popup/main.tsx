import { render } from 'preact';
import '../tokens.css';
import '../base.css';
import '../components/components.css';
import './popup.css';
import { loadFonts } from '../../engine/draw/fonts.ts';
import { Popup } from './Popup.tsx';

void loadFonts((path) => chrome.runtime.getURL(path));

render(<Popup />, document.getElementById('app')!);
