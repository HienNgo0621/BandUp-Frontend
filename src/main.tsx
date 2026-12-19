import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/tokens.css';
import './styles/index.css';
import './styles/base.css';
import './styles/components.css';
import './styles/app.css';
import './styles/public.css';
import './styles/layout.css';
import './styles/auth.css';
import './styles/controls.css';
import './styles/listening-integration.css';
import './styles/workspace-refresh.css';
import './styles/design-system.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element #root was not found in index.html.');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

import './styles/responsive-polish.css';
import './styles/workflow-polish.css';
import './styles/density-refinement.css';

import './styles/final-ui-refinements.css';

import "./styles/ui-completion-v6.css";

import './styles/ui-consistency-v7.css';
import './styles/button-system.css';
import './styles/ui-refinement-v8.css';
import './styles/ui-refinement-v9.css';
import './styles/ui-refinement-v10.css';
