import { render } from 'preact';
import '../tokens.css';
import '../base.css';
import '../components/components.css';
import './studio.css';
import './pages.css';
import { Studio } from './Studio.tsx';

render(<Studio />, document.getElementById('app')!);
