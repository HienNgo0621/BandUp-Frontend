import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
const root=process.cwd();
const mode=process.argv[2];
const map={
 'First name':'e.g. Alex','Last name':'e.g. Nguyen','Your name':'Enter your full name','Full name':'Enter your full name','Display name':'e.g. Alex Nguyen',
 'Email address':'e.g. alex@example.com','Email':'e.g. alex@example.com','User ID or email':'Enter your email or user ID',
 'Password':'Enter your password','Confirm password':'Re-enter your password','Current password':'Enter your current password','New password':'Create a new password','Confirm new password':'Re-enter your new password',
 'Contact phone':'e.g. +84 912 345 678','Phone number':'e.g. +84 912 345 678','IELTS band':'e.g. 8.0','Certificate type':'e.g. IELTS Academic, CELTA or TESOL',
 'Teaching experience':'e.g. 3 years of teaching IELTS Writing and Speaking','Qualifications':'e.g. IELTS 8.0, CELTA or a teaching degree',
 'Title':'Enter a title','Content':'Write your discussion here','Tags':'e.g. grammar, task 2','Explain the reason':'Explain why you are reporting this post',
 'Decision reason':'Explain the review decision','Feedback':'Strengths, areas to improve, and a practical next step',
 'Word, rule or mistake':'e.g. mitigate','Meaning / explanation':'Explain the meaning, rule or correction','Example':'Write an example sentence','Source':'e.g. Cambridge IELTS 18, Test 1',
 'Question':'Enter the help question','Answer':'Write a clear answer to the question','Question text':'Enter the question text','Question wording':'Enter the revised question wording',
 'Group instructions':'Enter instructions for this question group','Explanation':'Explain why the answer is correct','Accepted answers (one per line)':'Enter one accepted answer per line',
 'Mock test title':'e.g. IELTS Academic Mock Test 1','Timestamp (seconds)':'e.g. 45.5','Duration (minutes, optional for draft)':'e.g. 40','Start':'e.g. 0','End':'e.g. 120',
 'Test title':'e.g. Academic Reading – Test 1','Section title':'e.g. Reading Passage 1','Tags (comma-separated)':'e.g. academic, practice','Message':'Write your message here',
 'Search':'Enter a keyword','Search accounts':'Name or email','Search applications':'Name, email or qualification','Search help articles':'Search questions or answers','Search help topics':'Search help topics','Search feedback':'Band or feedback','Search notes':'Search notes','Search discussions':'Search discussions','Search practice history':'Search practice history',
};
const fields={
 'RepositoryForum.tsx':{'draft.title':'Enter a discussion title','editing.title':'Enter a discussion title','draft.body':'Write your question or discussion here','editing.body':'Write your question or discussion here','editing.tags':'e.g. grammar, task 2','tagText':'e.g. grammar, task 2','reportDetail':'Explain why you are reporting this post'},
 'RepositoryNotesPage.tsx':{'draft.meaning':'Explain the meaning, rule or correction',"draft.example??''":'Write an example sentence',"draft.source??''":'e.g. Cambridge IELTS 18, Test 1'},
 'WorkspaceSupportPages.tsx':{'editing.article.question':'e.g. How do I reset my password?','editing.article.answer':'Write a clear answer to the question'},
 'PracticeSubmissionManagement.tsx':{'title':'Enter a title for your submission','tags':'e.g. writing, task 2','a.text':'Write your response here'},
 'TestLifecycleDialog.tsx':{'test.title':'Enter the test title','test.source':'e.g. Cambridge IELTS 18, Test 1','tags':'e.g. academic, practice','g.instruction':'Enter instructions for the question group','q.question_text':'Enter the revised question wording','q.explanation':'Explain why the answer is correct',"q.correct_answers.join('\\n')":'Enter one accepted answer per line'},
 'QuestionBankEditor.tsx':{'test.source':'e.g. Cambridge IELTS 18, Test 1','r?.start??0':'e.g. 0','r?.end??0':'e.g. 120'},
 'QuestionGroupEditor.tsx':{'q.question_text':'Enter the question text',"q.audio_timestamp??''":'e.g. 45.5'},
 'MockTestDraftEditor.tsx':{'draft.title':'e.g. IELTS Academic Mock Test 1',"selected.minutes??''":'e.g. 40'},
 'EditHistoryGrade.tsx':{'feedback':'Strengths, areas to improve, and a practical next step'},
 'TeacherApplicationDraft.tsx':{"draft.phone??''":'e.g. +84 912 345 678',"draft.experience??''":'e.g. 3 years of teaching IELTS Writing and Speaking'},
 'ProfilePage.tsx':{'professional.phone':'e.g. +84 912 345 678','professional.certificateType':'e.g. IELTS Academic, CELTA or TESOL','professional.experience':'e.g. 3 years of teaching IELTS Writing and Speaking','professional.qualification':'e.g. Bachelor of English Language, IELTS 8.0, CELTA'},
};
const normalize=s=>s.replace(/\s*\(optional\)\s*$/i,'').replace(/\s*\*\s*$/,'').trim();
const compact=s=>s.replace(/\s+/g,'');
function run(args){const r=process.platform==='win32'?spawnSync(process.env.ComSpec||'cmd.exe',['/d','/s','/c','npm '+args.join(' ')],{cwd:root,stdio:'inherit'}):spawnSync('npm',args,{cwd:root,stdio:'inherit'});if(r.error||r.status!==0)throw Error('npm '+args.join(' ')+' failed');}
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?(['__tests__','test','node_modules'].includes(e.name)?[]:walk(path.join(dir,e.name))):e.name.endsWith('.tsx')&&!/\.(test|spec)\.tsx$/.test(e.name)?[path.join(dir,e.name)]:[]);}
try{
 if(!['--dry-run','--apply'].includes(mode)||process.argv.length!==3)throw Error('Usage: node bandup-form-placeholders/apply.mjs --dry-run | --apply');
 if(JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).name!=='bandup-ielts-frontend')throw Error('Run from the BandUp project root.');
 const ts=createRequire(path.join(root,'package.json'))('typescript');
 const changes=new Map(),unmapped=[],audit=[];let added=0,existing=0,scanned=0;
 const attr=(n,key)=>n.attributes.properties.find(p=>ts.isJsxAttribute(p)&&p.name.getText()===key);
 const str=(n,key)=>{const a=attr(n,key);return a?.initializer&&ts.isStringLiteral(a.initializer)?a.initializer.text:undefined;};
 const expr=(n,key)=>{const a=attr(n,key);return a?.initializer&&ts.isJsxExpression(a.initializer)?a.initializer.expression?.getText():undefined;};
 function parentLabel(n){for(let p=n.parent;p&&!ts.isSourceFile(p);p=p.parent){if(ts.isJsxElement(p)){const tag=p.openingElement.tagName.getText();if(tag==='Field'){return str(p.openingElement,'name')??'';}if(tag==='label'){const parts=[];for(const c of p.children){if(ts.isJsxText(c))parts.push(c.getText().trim());else if(ts.isJsxElement(c)&&c.openingElement.tagName.getText()==='span'&&str(c.openingElement,'className')==='sr-only')parts.push(c.children.filter(ts.isJsxText).map(v=>v.getText()).join(''));}return parts.join(' ').trim();}if(['form','section','article'].includes(tag))break;}}return '';}
 function patchFile(file){const rel=path.relative(root,file).split(path.sep).join('/'),base=path.basename(file),before=fs.readFileSync(file,'utf8');const sf=ts.createSourceFile(file,before,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);if(sf.parseDiagnostics.length)throw Error('Existing syntax error: '+rel);const inserts=[];
  const visit=n=>{
   if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)){
    const tag=n.tagName.getText();
    if(['Input','PasswordField','input','textarea'].includes(tag)){
     const type=str(n,'type')??(tag==='PasswordField'?'password':undefined);
     const fileExcluded=rel.startsWith('src/components/exam/')||base==='ReadingSplitPane.tsx'||base==='RepositoryPracticePage.tsx'||base==='Input.tsx'||base==='PasswordField.tsx';
     const dynamicType=expr(n,'type');
     if(!fileExcluded&&!dynamicType&&(!type||['text','email','password','search','tel','url','number'].includes(type))&&!attr(n,'hidden')&&!attr(n,'readOnly')&&!attr(n,'checked')){
      scanned++;
      if(attr(n,'placeholder'))existing++;
      else if(!n.attributes.properties.some(ts.isJsxSpreadAttribute)){
       const rawLabel=str(n,'label')??str(n,'aria-label')??parentLabel(n),label=normalize(rawLabel),value=compact(expr(n,'value')??'');let hint=fields[base]?.[value]??map[label],dynamic;
       const aria=expr(n,'aria-label')??'';
       if(!hint&&base==='QuestionGroupEditor.tsx'){if(aria.includes('Accepted answer'))hint='Enter an accepted answer';else if(aria.includes('Shared choice'))hint='Enter a shared answer choice';else if(aria.includes('Option'))hint='Enter an answer option';}
       if(!hint&&base==='RepositoryAdminPages.tsx'&&aria.includes('Decision reason'))hint=map['Decision reason'];
       if(tag==='PasswordField'&&base==='AuthPages.tsx'&&expr(n,'label')?.includes('confirmation'))dynamic="{confirmation ? 'Re-enter your password' : 'Create a password'}";
       if(tag==='PasswordField'&&base==='StudentRegistrationForm.tsx'&&label==='Password'&&expr(n,'autoComplete')?.includes('verification'))dynamic="{verification ? 'Enter your password' : 'Create a password'}";
       if(tag==='PasswordField'&&label==='Password'&&str(n,'autoComplete')==='new-password')hint='Create a password';
       if(!hint&&!dynamic&&type==='search'&&label)hint='Search '+label.replace(/^Search\s*/i,'').toLowerCase();
       if(hint||dynamic){inserts.push({at:n.tagName.end,text:' placeholder='+(dynamic??JSON.stringify(hint))});added++;audit.push(`${rel}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line+1} | ${label||value||tag} | ${dynamic??hint}`);}
       else unmapped.push(`${rel}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line+1} | ${tag} | ${label||value||'(no static label)'}`);
      }
     }
    }
   }
   ts.forEachChild(n,visit);
  };visit(sf);
  let after=before;for(const edit of inserts.sort((a,b)=>b.at-a.at))after=after.slice(0,edit.at)+edit.text+after.slice(edit.at);
  // A contenteditable is not an input. Add a non-persisted visual hint using its existing stylesheet.
  if(base==='EditorFields.tsx'&&rel==='src/features/question-bank/EditorFields.tsx'){
   const anchor='aria-label={name} className="bu-rich-area" contentEditable';
   const next='aria-label={name} aria-placeholder={richPlaceholder(name,blank)} data-placeholder={richPlaceholder(name,blank)} className="bu-rich-area" contentEditable';
   if(!after.includes(next)){
    if(after.split(anchor).length!==2||after.includes('function richPlaceholder('))throw Error('Unexpected rich editor markup; review '+rel);
    const fn='function richPlaceholder(name:string,blank:boolean){\n if(name===\'Group content\')return blank?\'Enter group content and insert blanks where answers belong\':\'Enter the shared question content\';\n if(name===\'Group instructions\')return \'Enter instructions for this question group\';\n if(name===\'Context content\')return \'Enter the passage, task prompt or context\';\n if(name===\'Transcript\')return \'Enter the listening transcript\';\n if(name===\'Explanation\')return \'Explain the answer or provide examiner guidance\';\n return \'Enter content here\';\n}\n';
    const a='export function Rich(';if(after.split(a).length!==2)throw Error('Unexpected Rich signature.');after=after.replace(a,fn+a).replace(anchor,next);added++;audit.push(rel+' | rich content editor | context-specific hint');
   }
  }
  if(after!==before){const parsed=ts.createSourceFile(file,after,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);if(parsed.parseDiagnostics.length)throw Error('Generated syntax error: '+rel);changes.set(file,{before,after});}
 }
 const files=walk(path.join(root,'src'));for(const file of files)patchFile(file);
 const cssFile=path.join(root,'src/features/question-bank/rich-editor.css');
 if(fs.existsSync(cssFile)&&files.some(f=>path.basename(f)==='EditorFields.tsx')){const before=fs.readFileSync(cssFile,'utf8'),marker='/* Empty rich editor: display the hint without modifying the saved HTML. */';if(!before.includes(marker)){const after=before+'\n'+marker+'\n.bu-rich-area[data-placeholder]:empty::before,\n.bu-rich-area[data-placeholder]:has(> br:only-child)::before { content: attr(data-placeholder); color: var(--color-text-secondary, #64748b); opacity: .75; pointer-events: none; user-select: none; }\n';changes.set(cssFile,{before,after});}}
 console.log(`Scanned ${files.length} TSX files, ${scanned} eligible controls; ${existing} existing placeholders preserved; ${added} new hints; ${changes.size} changed files.`);
 for(const a of audit)console.log('ADD '+a);
 if(unmapped.length){console.log('REVIEW: fields without a safe automatic hint (unchanged):');for(const a of unmapped)console.log('  '+a);}
 if(mode==='--dry-run'){console.log('CHECK PASSED. No files changed.');process.exit(0);}
 if(!changes.size){console.log('SUCCESS. Already applied.');process.exit(0);}
 const backup=fs.mkdtempSync(path.join(os.tmpdir(),'bandup-form-placeholders-'));for(const [file,{before}] of changes){const target=path.join(backup,path.relative(root,file));fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,before);}
 try{for(const [file,{after}] of changes)fs.writeFileSync(file,after);run(['run','typecheck']);run(['test']);run(['run','build']);console.log('SUCCESS. Backup: '+backup);}catch(e){for(const [file,{before}] of changes)fs.writeFileSync(file,before);console.error('Source restored. Backup: '+backup);throw e;}
}catch(e){console.error(e.message);process.exitCode=1;}
