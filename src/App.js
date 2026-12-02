import { BrowserRouter, Link, NavLink, Outlet, Route, Routes } from 'react-router-dom';
import logo from './assets/bigstar-logo.png';
import { ToastProvider, useToast } from './components/ui';
import { useLive } from './lib/api';
import Contracts from './pages/Contracts';
import NewContract from './pages/NewContract';
import ContractDetail from './pages/ContractDetail';
import Countersign from './pages/Countersign';
import Library from './pages/Library';
import TemplateEditor from './pages/TemplateEditor';
import Sign from './pages/Sign';

const NEWS = {
  signed: (m) => `${m.company} signed a document on ${m.number}.`,
  opened: (m) => `${m.company} opened their signing link.`,
};

function Shell() {
  const toast = useToast();
  useLive('contracts', (m) => NEWS[m.event] && toast(NEWS[m.event](m)));
  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand" aria-label="Big Star Contracts, home"><img src={logo} alt="Big Star Transit" /></Link>
        <nav aria-label="Main">
          <NavLink to="/" end>Contracts</NavLink>
          <NavLink to="/library">Library</NavLink>
        </nav>
        <Link to="/new" className="btn primary">New contract</Link>
      </header>
      <main><Outlet /></main>
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/sign/:token" element={<Sign />} />
          <Route path="/contracts/:id/countersign" element={<Countersign />} />
          <Route element={<Shell />}>
            <Route index element={<Contracts />} />
            <Route path="new" element={<NewContract />} />
            <Route path="contracts/:id" element={<ContractDetail />} />
            <Route path="library" element={<Library />} />
            <Route path="library/:id" element={<TemplateEditor />} />
            <Route path="*" element={<div className="blank"><h2>That page does not exist</h2><Link className="btn" to="/">Go to contracts</Link></div>} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}
