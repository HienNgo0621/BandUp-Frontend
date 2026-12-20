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
import './styles/listening-and-result-layout.css';
import './styles/workspace-feature-layouts.css';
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

import './styles/responsive-layout.css';
import './styles/exam-and-review-layout.css';
import './styles/workspace-density.css';

import './styles/workspace-controls-and-auth.css';

import "./styles/navigation-and-account-layout.css";

import './styles/forum-and-notes-layout.css';
import './styles/button-system.css';
import './styles/workspace-filters-and-dashboard.css';
import './styles/forum-grading-and-admin-layout.css';
import './styles/moderation-and-table-layout.css';

import './styles/grading-and-practice-layout.css';

import './styles/upload-controls-and-grading-styles.css';

import './styles/workspace-navigation-and-headings.css';

import './styles/filter-layout-and-page-spacing.css';

import './styles/item-typography-and-note-actions.css';
