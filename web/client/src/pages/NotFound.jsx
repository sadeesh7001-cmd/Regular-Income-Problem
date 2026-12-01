import { Link } from 'react-router-dom';
import { Rain } from '../components/ui.jsx';
export default function NotFound() {
  return (<div className="hero" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}><Rain />
    <div style={{ position: 'relative' }}><div style={{ fontSize: 80 }}>☂️</div><div className="huge">404</div>
      <p style={{ opacity: 0.8, margin: '10px 0 24px' }}>This page got washed away by the rain.</p><Link to="/" className="btn amb">Back to safety</Link></div></div>);
}
