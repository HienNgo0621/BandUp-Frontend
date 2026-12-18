import {render,screen,fireEvent,within} from '@testing-library/react';
import {useState} from 'react';
import {createMemoryRouter,RouterProvider} from 'react-router-dom';
import {it,expect,vi} from 'vitest';
import {ExcelPreview,removeImportRows} from '../../features/question-bank/ExcelPreview';
import {emptyRow} from '../../features/question-bank/excelImport';
import {QuestionBankEditor} from '../../features/question-bank/QuestionBankEditor';
import {newStandalonePart,newGroup,reindex,toQuestionBank} from '../../services/domain/questionAuthoring';
import {AuthContext} from '../../contexts/AuthContext';
import {RepositoryIntegrationProvider} from '../../contexts/RepositoryIntegrationContext';
import {QuestionBankInventory} from '../QuestionBankInventory';
import {createRepositoryFixture} from '../../services/repositories/mockFixtures';
import {repositoryHarness} from '../../test/repositoryHarness';
const rows=[
 {...emptyRow(),Part:'1',Group_Instruction:'First group',Question_Type:'SHORT_ANSWER',Question_Number:'1',Question_Text:'Question one',Correct_Answers:'One',Context_Content:'Shared passage'},
 {...emptyRow(),Part:'1',Group_Instruction:'First group',Question_Type:'SHORT_ANSWER',Question_Number:'2',Question_Text:'Question two',Correct_Answers:'Two'},
 {...emptyRow(),Part:'1',Group_Instruction:'Second group',Question_Type:'SHORT_ANSWER',Question_Number:'3',Question_Text:'Question three',Correct_Answers:'Three'},
];
it('selects imported complete groups, cancels safely and deletes only selected rows, retaining shared passage',()=>{
 function Wrapper(){const [items,setItems]=useState(rows);return <ExcelPreview rows={items} skill="READING" change={setItems} description="Review"/>;}
 render(<Wrapper/>);
 fireEvent.click(screen.getByText('Select complete groups (2)'));
 fireEvent.click(screen.getByRole('checkbox',{name:/First group/}));
 expect(screen.getByRole('checkbox',{name:'Select row 1'})).toBeChecked();
 expect(screen.getByRole('checkbox',{name:'Select row 2'})).toBeChecked();
 fireEvent.click(screen.getByRole('button',{name:'Delete selected rows'}));
 fireEvent.click(screen.getByRole('button',{name:'Cancel'}));
 expect(screen.getByRole('textbox',{name:'Row 3 Question_Text'})).toHaveValue('Question three');
 fireEvent.click(screen.getByRole('button',{name:'Delete selected rows'}));
 fireEvent.click(screen.getByRole('button',{name:'Confirm deletion'}));
 expect(screen.queryByRole('textbox',{name:'Row 2 Question_Text'})).not.toBeInTheDocument();
 expect(screen.getByRole('textbox',{name:'Row 1 Question_Text'})).toHaveValue('Question three');
 expect(screen.getByRole('textbox',{name:'Row 1 Context_Content'})).toHaveValue('Shared passage');
 expect(rows[2].Context_Content).toBe('');
});
it('preserves a sole group content carrier without mutating the input',()=>{
 const input=[{...rows[0],Group_Content:'Shared content'},{...rows[1]}];
 expect(removeImportRows(input,new Set([0]))[0].Group_Content).toBe('Shared content');
 expect(input[1].Group_Content).toBe('');
});
it('bulk removes selected groups from an editable section only after confirmation',()=>{
 const h=repositoryHarness(),user=h.fixture.users.find(u=>u.role==='admin')!;
 const t=newStandalonePart('READING',2);t.title='Bulk section';
 t.sections[0].question_groups=[newGroup('SHORT_ANSWER'),newGroup('SHORT_ANSWER'),newGroup('SHORT_ANSWER')];
 const router=createMemoryRouter([{path:'*',element:<QuestionBankEditor initial={reindex(t)} revision={0} isNew={false} onClose={vi.fn()} onSaved={vi.fn()}/>}]);
 const view=render(<AuthContext.Provider value={{user,role:user.role,isAuthenticated:true,login:async()=>({ok:false,reason:'unavailable'}),logout:vi.fn()}}><RepositoryIntegrationProvider createAccess={h.createAccess}><RouterProvider router={router}/></RepositoryIntegrationProvider></AuthContext.Provider>);
 try{
 fireEvent.click(screen.getByRole('checkbox',{name:'Select group 1'}));fireEvent.click(screen.getByRole('checkbox',{name:'Select group 3'}));
 fireEvent.click(screen.getByRole('button',{name:'Delete selected groups'}));
 fireEvent.click(within(screen.getByRole('dialog',{name:'Delete selected groups?'})).getByRole('button',{name:'Cancel'}));
 expect(screen.getByRole('checkbox',{name:'Select group 3'})).toBeChecked();
 fireEvent.click(screen.getByRole('button',{name:'Delete selected groups'}));
 fireEvent.click(within(screen.getByRole('dialog',{name:'Delete selected groups?'})).getByRole('button',{name:'Delete groups'}));
 expect(screen.queryByRole('checkbox',{name:'Select group 2'})).not.toBeInTheDocument();
 expect(screen.getByRole('checkbox',{name:'Select group 1'})).not.toBeChecked();
 expect(h.memory.writes).toBe(0);
 }finally{view.unmount();h.storage.dispose();}
});

it('filters standalone sections by actual section number, with a separate full-test option',async()=>{
 const fixture=createRepositoryFixture();fixture.attempts=[];
 fixture.questionBank=[1,2].map(n=>{const t=newStandalonePart('SPEAKING',n);t.title='Standalone section '+n;return toQuestionBank(t,[],1,1);});
 const h=repositoryHarness(fixture),user=h.fixture.users.find(u=>u.role==='admin')!;
 const router=createMemoryRouter([{path:'*',element:<QuestionBankInventory/>}]);
 const view=render(<AuthContext.Provider value={{user,role:user.role,isAuthenticated:true,login:async()=>({ok:false,reason:'unavailable'}),logout:vi.fn()}}><RepositoryIntegrationProvider createAccess={h.createAccess}><RouterProvider router={router}/></RepositoryIntegrationProvider></AuthContext.Provider>);
 try{
 await screen.findByText('Standalone section 1');
 fireEvent.change(screen.getByLabelText('Section'),{target:{value:'2'}});
 expect(screen.queryByText('Standalone section 1')).not.toBeInTheDocument();
 expect(screen.getByText('Standalone section 2')).toBeInTheDocument();
 expect(screen.getByRole('button',{name:'+ Create section'})).toBeEnabled();
 }finally{view.unmount();h.storage.dispose();}
});
