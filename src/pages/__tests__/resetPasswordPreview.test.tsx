import {render,screen,fireEvent} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {describe,it,expect,vi} from 'vitest';
import {ResetPasswordPreview} from '../ResetPasswordPreview';
vi.mock('../../runtime/developmentMode',()=>({developmentRequested:()=>true}));
describe('Password reset FE preview',()=>{
 it('never allows submission using an unverified token',()=>{
  render(<MemoryRouter initialEntries={['/reset-password?token=invalid']}><ResetPasswordPreview/></MemoryRouter>);
  expect(screen.getByRole('status')).toHaveTextContent('No password can be changed here.');
  expect(screen.queryByLabelText('New password',{exact:true})).not.toBeInTheDocument();
 });
 it('validates sample matching passwords but does not claim to change them',()=>{
  render(<MemoryRouter initialEntries={['/reset-password?preview=1']}><ResetPasswordPreview/></MemoryRouter>);
  const input=screen.getByLabelText('New password',{exact:true}),confirm=screen.getByLabelText('Confirm new password',{exact:true});
  fireEvent.change(input,{target:{value:'Testing123'}});
  fireEvent.change(confirm,{target:{value:'Different123'}});
  fireEvent.click(screen.getByRole('button',{name:'Validate form'}));
  expect(screen.getByRole('alert')).toHaveTextContent('Passwords do not match.');
  fireEvent.change(confirm,{target:{value:'Testing123'}});
  fireEvent.click(screen.getByRole('button',{name:'Validate form'}));
  expect(screen.getByRole('status')).toHaveTextContent('No password was changed.');
  expect(input).toHaveValue('');
 });
});
