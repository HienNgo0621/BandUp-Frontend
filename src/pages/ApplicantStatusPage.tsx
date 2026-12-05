import { Navigate } from 'react-router-dom';

/** Keep the old application-status entry point, with one shared credentials form. */
export function ApplicantStatusPage() {
  return <Navigate to="/login?view=application-status" replace/>;
}
