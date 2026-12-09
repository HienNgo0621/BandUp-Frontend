import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../contexts/AuthContext';
import { SamplePreviewPage } from '../GuestPracticePages';
import { practiceItems } from '../../data/practiceContent';
import { ToastProvider } from '../../components/ui/Toast';

describe('guest sample is view only',()=>{
  for (const skill of ['Reading','Listening'] as const) it(`cannot answer ${skill} sample from a direct URL`,()=>{
    const item=practiceItems[skill].find(x=>!!x.questions?.length);if(!item)throw new Error('Missing sample fixture');
    const view=render(<AuthContext.Provider value={{user:null,role:'guest',isAuthenticated:false,login:async()=>({ok:false,reason:'unavailable'}),logout:vi.fn()}}><ToastProvider><MemoryRouter initialEntries={[`/sample/${skill.toLowerCase()}/${item.id}`]}><Routes><Route path="/sample/:skill/:sampleId" element={<SamplePreviewPage/>}/></Routes></MemoryRouter></ToastProvider></AuthContext.Provider>);
    try { expect(screen.getByText('Sample questions')).toBeInTheDocument();expect(screen.queryByRole('textbox')).not.toBeInTheDocument();expect(screen.queryByRole('radio')).not.toBeInTheDocument();expect(screen.queryByRole('button',{name:'Check my answers'})).not.toBeInTheDocument();expect(screen.queryByRole('button',{name:'Reset'})).not.toBeInTheDocument();
      const listener=vi.fn();window.addEventListener('guest-lock',listener);try{fireEvent.click(screen.getByRole('button',{name:'Start'}));expect(listener).toHaveBeenCalledTimes(1);}finally{window.removeEventListener('guest-lock',listener);}
    }finally{view.unmount();}
  });
});
