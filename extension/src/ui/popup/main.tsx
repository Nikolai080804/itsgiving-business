import { render } from 'preact';
import '../tokens.css';
import '../base.css';
import '../components/components.css';
import './popup.css';
import { Popup } from './Popup.tsx';

render(<Popup />, document.getElementById('app')!);
