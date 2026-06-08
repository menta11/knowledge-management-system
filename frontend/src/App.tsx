import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from './layouts/AppLayout';
import AuthLayout from './layouts/AuthLayout';
import KnowledgeBase from './pages/KnowledgeBase';
import DocumentEditor from './pages/DocumentEditor';
import AIChat from './pages/AIChat';
import Tags from './pages/Tags';
import Favorites from './pages/Favorites';
import Recent from './pages/Recent';
import KnowledgeGraph from './pages/KnowledgeGraph';
import Shared from './pages/Shared';
import Settings from './pages/Settings';
import Login from './pages/Login';
import Register from './pages/Register';
import './styles/tokens.css';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Navigate to="/documents" replace />} />
          <Route path="/documents" element={<KnowledgeBase />} />
          <Route path="/documents/:id" element={<DocumentEditor />} />
          <Route path="/ai" element={<AIChat />} />
          <Route path="/ai/:conversationId" element={<AIChat />} />
          <Route path="/tags" element={<Tags />} />
          <Route path="/tags/:id" element={<Tags />} />
          <Route path="/favorites" element={<Favorites />} />
          <Route path="/recent" element={<Recent />} />
          <Route path="/graph" element={<KnowledgeGraph />} />
          <Route path="/shared" element={<Shared />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
