import { fireEvent,render,screen,within,waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe,it,expect,vi } from 'vitest';
import { PracticeSignInDialog } from '../../components/public/PracticeSignInDialog';
import { ExploreSkills } from '../../components/public/ExploreSkills';
import { PracticeCard } from '../../components/public/PracticeCard';
import { ReadingSplitPane } from '../ReadingSplitPane';
import { elapsedSeconds, formatElapsed } from '../../components/exam/ExamRoomFrame';
import { ExamAudioControls } from '../../components/exam/ExamAudioControls';
import { practiceItems } from '../../data/practiceContent';
const sections=[{id:'p',title:'Passage',content:'Example passage.',groups:[{id:'g',type:'Short Answer' as const,startQuestionNumber:1,questions:[{id:'q',number:1,prompt:'Example question?'}]}]}];
describe('exam experience',()=>{
 it('uses one centered guest sign-in prompt without the item heading',()=>{const close=vi.fn();render(<MemoryRouter><PracticeSignInDialog title="Private selection title" onClose={close}/></MemoryRouter>);const dialog=screen.getByRole('dialog',{name:'Log in to start?'});expect(within(dialog).queryByText('Private selection title')).not.toBeInTheDocument();expect(within(dialog).queryByText('Continue as guest')).not.toBeInTheDocument();fireEvent.click(within(dialog).getByRole('button',{name:'Cancel'}));expect(close).toHaveBeenCalledTimes(1);});
 it('offers all four skills without mock exams in the discovery popup',()=>{render(<MemoryRouter><ExploreSkills/></MemoryRouter>);fireEvent.click(screen.getByRole('button',{name:'Explore more'}));const d=screen.getByRole('dialog');expect(within(d).getAllByRole('link')).toHaveLength(4);expect(within(d).getByRole('link',{name:/Reading/})).toHaveAttribute('href','/practice/reading');});
 it('removes View sample for all skills while keeping Start',()=>{const start=vi.fn();render(<MemoryRouter><PracticeCard skill="Listening" item={practiceItems.Listening[0]} sampleTo="/sample/listening/l1" onPractice={start}/></MemoryRouter>);expect(screen.queryByRole('link',{name:'View sample'})).not.toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Start'}));expect(start).toHaveBeenCalledTimes(1);});
 it('switches contrast, flags a question and opens the notes panel without editing answers',()=>{const edit=vi.fn();render(<ReadingSplitPane sections={sections} values={new Map()} disabled={false} onChange={edit} actions={null}/>);fireEvent.click(screen.getByRole('button',{name:'Options'}));fireEvent.click(screen.getByRole('button',{name:/Contrast/}));fireEvent.click(screen.getByRole('button',{name:/Yellow on black/}));expect(document.querySelector('.exam-frame')).toHaveClass('exam-contrast-yellow');fireEvent.click(screen.getByRole('button',{name:'Close dialog'}));fireEvent.click(screen.getByRole('button',{name:'Flag question 1'}));expect(screen.getByRole('button',{name:/Go to question 1/})).toHaveAttribute('data-flagged','true');fireEvent.click(screen.getByRole('button',{name:'Notes'}));expect(screen.getByRole('complementary',{name:'Notes panel'})).toBeInTheDocument();expect(edit).not.toHaveBeenCalled();});
});

it('creates a text-anchored note and deletes it without changing the answer draft',()=>{
 const edit=vi.fn();render(<ReadingSplitPane sections={sections} values={new Map()} disabled={false} onChange={edit} actions={null}/>);
 const target=within(screen.getByRole('region',{name:'Reading passage'})).getByText('Example passage.');
 const range=document.createRange();range.selectNodeContents(target);const selection=window.getSelection();if(!selection)throw new Error('Selection unavailable');selection.removeAllRanges();selection.addRange(range);fireEvent.mouseUp(target);
 fireEvent.click(screen.getByRole('button',{name:/^Note$/}));
 const notes=screen.getByRole('complementary',{name:'Notes panel'});expect(within(notes).getByText('Example passage.')).toBeInTheDocument();
 fireEvent.change(within(notes).getByRole('textbox',{name:'Note 1'}),{target:{value:'remember this'}});expect(within(notes).getByRole('textbox',{name:'Note 1'})).toHaveValue('remember this');
 fireEvent.click(within(notes).getByRole('button',{name:'Delete note'}));expect(within(notes).queryByRole('textbox')).not.toBeInTheDocument();expect(edit).not.toHaveBeenCalled();
});
it('requires a one-use grant and never presents seek or replay controls in mock audio',async()=>{
 const play=vi.spyOn(HTMLMediaElement.prototype,'play').mockResolvedValue(undefined);const grant=vi.fn(async()=>true);
 try{const view=render(<ExamAudioControls src="/example.mp3" mode="mock" authorizeStart={grant}/>);expect(screen.queryByLabelText('Audio position')).not.toBeInTheDocument();expect(screen.queryByLabelText('Audio speed')).not.toBeInTheDocument();expect(screen.getByLabelText('Volume')).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Start audio'}));await waitFor(()=>expect(play).toHaveBeenCalledTimes(1));fireEvent.ended(view.container.querySelector('audio')!);await waitFor(()=>expect(screen.getByRole('button',{name:'Start audio'})).toBeDisabled());fireEvent.click(screen.getByRole('button',{name:'Start audio'}));expect(grant).toHaveBeenCalledTimes(1);expect(play).toHaveBeenCalledTimes(1);
 }finally{play.mockRestore();}
});

it('removes sample actions from Writing and Speaking cards',()=>{for(const skill of ['Writing','Speaking'] as const){const view=render(<MemoryRouter><PracticeCard skill={skill} item={practiceItems[skill][0]} sampleTo="/sample/example" onPractice={vi.fn()}/></MemoryRouter>);expect(screen.queryByRole('link',{name:'View sample'})).not.toBeInTheDocument();expect(screen.getByRole('button',{name:'Start'})).toBeInTheDocument();view.unmount();}});
it('opens submission actions even when submission is disabled by unsaved answers',()=>{render(<ReadingSplitPane sections={sections} values={new Map()} disabled={false} onChange={vi.fn()} actions={<button type="button">Save answers</button>} submissionDisabled/>);expect(screen.queryByRole('button',{name:'Save answers'})).not.toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Options'}));fireEvent.click(screen.getByRole('button',{name:/Go to submission page/}));expect(within(screen.getByRole('dialog',{name:'Submission'})).getByRole('button',{name:'Save answers'})).toBeEnabled();});
it('calculates elapsed time from the persisted attempt start, not from a render count',()=>{expect(elapsedSeconds(1000,62000)).toBe(61);expect(elapsedSeconds(1000,500)).toBe(0);expect(formatElapsed(3661)).toBe('01:01:01');});
