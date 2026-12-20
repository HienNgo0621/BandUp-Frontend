// Development-only local draft. No credentials, server requests or applicant identity proof.
// Temporary frontend fixture policy; backend must confirm the real policy (NFR-24).
export const EVIDENCE_POLICY = { maxBytes: 5 * 1024 * 1024, maxFiles: 5, accept: '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png' } as const;
const types = new Map([['pdf','application/pdf'], ['jpg','image/jpeg'], ['jpeg','image/jpeg'], ['png','image/png']]);
export function validateEvidence(file: File): string | null {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!types.has(extension) || types.get(extension) !== file.type) return 'Choose a PDF, JPG or PNG file.';
  if (file.size === 0 || file.size > EVIDENCE_POLICY.maxBytes) return 'Each file must be nonempty and no larger than 5 MB.';
  return null;
}
export type ApplicationDraft = { first: string; last: string; email: string; qualification: string; phone?:string; ieltsBand?:string; certificateType?:string; experience?:string; files: File[] };
export interface ApplicationDraftStore { load(): Promise<ApplicationDraft | null>; save(draft: ApplicationDraft): Promise<void>; clear(): Promise<void> }
const DB = 'bandup-application-drafts';
const STORE = 'drafts';
const KEY = 'bandup_application_draft_session';
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    let blocked = false;
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE); };
    request.onerror = () => reject(new Error('Local draft storage is unavailable.'));
    request.onblocked = () => { blocked = true; reject(new Error('Local draft storage is busy.')); };
    request.onsuccess = () => { if (blocked) request.result.close(); else resolve(request.result); };
  });
}
async function transaction<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      let request: IDBRequest<T>;
      tx.onabort = () => reject(new Error('Local draft could not be saved or read.'));
      tx.onerror = () => reject(new Error('Local draft storage failed.'));
      tx.oncomplete = () => resolve(request.result);
      try { request = operation(tx.objectStore(STORE)); } catch (error) { tx.abort(); reject(error); }
    });
  } finally { db.close(); }
}
function sessionKey(create: boolean): string | null {
  const current = sessionStorage.getItem(KEY);
  if (current) return current;
  if (!create) return null;
  const key = crypto.randomUUID(); sessionStorage.setItem(KEY, key);
  if (sessionStorage.getItem(KEY) !== key) throw new Error('Local draft session could not be saved.');
  return key;
}
function validDraft(value: unknown): value is ApplicationDraft {
  if (!value || typeof value !== 'object') return false;
  const d = value as Partial<ApplicationDraft>;
  return typeof d.first === 'string' && typeof d.last === 'string' && typeof d.email === 'string' && typeof d.qualification === 'string' && [d.phone,d.ieltsBand,d.certificateType,d.experience].every(v=>v===undefined||typeof v==='string') &&
    Array.isArray(d.files) && d.files.length <= EVIDENCE_POLICY.maxFiles && d.files.every(file => file instanceof File && !validateEvidence(file));
}
export const applicationDraftStore: ApplicationDraftStore = {
  async load() {
    const key = sessionKey(false); if (!key) return null;
    const value: unknown = await transaction('readonly', store => store.get(key));
    if (value === undefined) return null;
    if (!validDraft(value)) throw new Error('Saved draft requires review.');
    return value;
  },
  async save(draft) {
    if (!validDraft(draft)) throw new Error('Check evidence files before saving.');
    const key = sessionKey(true)!;
    // Explicit projection keeps passwords and other fields out of the file store.
    const { first, last, email, qualification, files } = draft;
    await transaction('readwrite', store => store.put({ first, last, email, qualification, files }, key));
  },
  async clear() {
    const key = sessionKey(false); if (!key) return;
    await transaction('readwrite', store => store.delete(key));
    sessionStorage.removeItem(KEY);
  },
};

// Submitted evidence has a separate key. Clearing the editable draft must never
// remove a submitted application's files. add() refuses to overwrite a record.
export const submittedEvidenceStore = {
  async save(id: string, files: File[]): Promise<void> {
    if (!files.length || files.length > EVIDENCE_POLICY.maxFiles || files.some(file => !(file instanceof File) || validateEvidence(file))) throw new Error('Check your evidence files.');
    await transaction('readwrite', store => store.add([...files], 'submitted:' + id));
  },
  async read(id: string): Promise<File[]> {
    const value: unknown = await transaction('readonly', store => store.get('submitted:' + id));
    if (!Array.isArray(value) || !value.length || value.length > EVIDENCE_POLICY.maxFiles || !value.every(file => file instanceof File && !validateEvidence(file))) throw new Error('Saved evidence is unavailable.');
    return value as File[];
  },
};
