import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
export type PracticeDestination = { pathname:string; search?:string };
export function PracticeSignInDialog({title,destination,onClose,practice=true}:{title:string|null;destination?:PracticeDestination;onClose:()=>void;practice?:boolean}) {
  const close=useCallback(()=>onClose(),[onClose]);
  return <Modal open={title!==null} title={practice?'Log in to start?':'Log in to continue?'} description={practice?'Log in with a student account to start practising.':'Log in to use this feature.'} size="sm" onClose={close} className="practice-centered-dialog" footer={<><Button variant="outline" size="sm" onClick={close}>Cancel</Button><Link className="btn b1 button-size-sm" to="/login" state={destination?{from:destination}:undefined} onClick={close}>Log in</Link></>}>{null}</Modal>;
}
