import {render,screen,fireEvent,waitFor} from '@testing-library/react';
import {expect,it,vi} from 'vitest';
import {ApplicationEvidence} from '../../components/auth/ApplicationEvidence';
import type {DevelopmentApplications} from '../../runtime/developmentApplications';

it('shows actual submitted certificate previews and download, then disposes object URLs',async()=>{
 const oldCreate=URL.createObjectURL,oldRevoke=URL.revokeObjectURL;
 URL.createObjectURL=vi.fn(()=> 'blob:certificate');URL.revokeObjectURL=vi.fn();
 const file=new File(['certificate-bytes'],'certificate.png',{type:'image/png'});
 const service={evidence:vi.fn(async()=>[file])} as unknown as DevelopmentApplications;
 const ready=vi.fn();
 try{
  const view=render(<ApplicationEvidence id="sample" applications={service} onAvailable={ready}/>);
  const thumbnail=await screen.findByRole('img',{name:'certificate.png'});
  expect(thumbnail).toHaveAttribute('src','blob:certificate');
  expect(screen.getByRole('link',{name:'Download'})).toHaveAttribute('download','certificate.png');
  fireEvent.click(screen.getByRole('button',{name:'Preview certificate.png'}));
  expect(screen.getAllByRole('img',{name:'certificate.png'})).toHaveLength(2);
  expect(ready).toHaveBeenLastCalledWith(true);
  view.unmount();expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:certificate');
 }finally{URL.createObjectURL=oldCreate;URL.revokeObjectURL=oldRevoke;}
});
it('reports missing evidence rather than inventing a preview',async()=>{
 const service={evidence:vi.fn(async()=>[])} as unknown as DevelopmentApplications;
 const ready=vi.fn(); const view=render(<ApplicationEvidence id="missing" applications={service} onAvailable={ready}/>);
 expect(await screen.findByRole('alert')).toHaveTextContent('No valid certificate');
 expect(screen.queryByRole('link',{name:'Download'})).not.toBeInTheDocument();
 await waitFor(()=>expect(ready).toHaveBeenLastCalledWith(false));view.unmount();
});
